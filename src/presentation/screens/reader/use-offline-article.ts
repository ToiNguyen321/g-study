import { useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';

import type { ReaderDocument } from '@/domain/entities/reader/reader';
import type { SegmentTranslation } from '@/domain/entities/translation/translation';
import { runOfflineArticleTranslation } from '@/domain/use-cases/translation/offline-article';
import { translate } from '@/locales/i18n';
import { useOfflineTranslation } from '@/presentation/hooks/use-offline-translation';
import { useTranslation } from '@/presentation/hooks/use-translation';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { useLearning } from '@/presentation/features/learning/use-learning';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { offlineTranslationErrorKeys } from '@/presentation/utils/offline-translation-error';
import { translationErrorKey } from '@/presentation/components/translation-editor/labels';
import { TranslationModelCard } from '@/presentation/features/offline-translation/model-card';
import { createElement } from 'react';

/** Owns explicit sentence/article translation without opening an editing form.
 * Existing manual/catalog results are reused; new machine results commit through
 * F04 revision guards. The SDK model remains installed between requests.
 */
export function useOfflineArticle({
  document,
  translations,
  locked,
  onSaved,
}: {
  document: ReaderDocument | null;
  translations: ReadonlyMap<string, SegmentTranslation> | null;
  locked: boolean;
  onSaved: (value: SegmentTranslation) => void;
}) {
  const local = useOfflineTranslation();
  const { lessons } = useLearning();
  const translation = useTranslation();
  const { languageProfile } = useLocalWorkspace();
  const navigation = useNavigation();
  const { showToast, showBottomSheet } = useOverlays();
  const focused = useIsFocused();
  const pending = useRef<AbortController | null>(null);
  const modelSheet = useRef<{ dismiss(): void } | null>(null);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [sentenceId, setSentenceId] = useState<string | null>(null);
  const active = useRef(true);
  const currentContext = useRef({ document, service: local.service });
  currentContext.current = { document, service: local.service };
  useEffect(() => {
    active.current = focused;
    setProgress(null);
    setSentenceId(null);
    return () => {
      active.current = false;
      pending.current?.abort();
      pending.current = null;
      modelSheet.current?.dismiss();
      modelSheet.current = null;
    };
  }, [focused, document?.id, document?.contentVersion, local.service]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', value => {
      active.current = focused && value === 'active';
      if (value !== 'active') pending.current?.abort();
    });
    return () => subscription.remove();
  }, [focused]);

  async function start(replaceConfirmed: boolean, selectedSegmentId?: string) {
    if (
      pending.current ||
      locked ||
      !active.current ||
      !document ||
      !translations ||
      currentContext.current.service !== local.service ||
      currentContext.current.document?.id !== document.id ||
      currentContext.current.document?.contentVersion !==
        document.contentVersion
    )
      return;
    const controller = new AbortController();
    pending.current = controller;
    setSentenceId(selectedSegmentId ?? null);
    const publication = local.service.publicationGuard();
    const canPublish = () =>
      active.current && pending.current === controller && publication();
    try {
      // Catalog translations live in T21 snapshots, not in F04's translations table.
      // Preserve that separate ownership; never synthesize fake manual/AI rows for them.
      const catalog = await lessons.forReader(document.id);
      if (!canPublish() || controller.signal.aborted) return;
      const outcome = await runOfflineArticleTranslation({
        document: selectedSegmentId
          ? {
              ...document,
              segments: document.segments.filter(
                segment => segment.id === selectedSegmentId,
              ),
            }
          : document,
        existing: translations,
        replaceConfirmed,
        service: local.service,
        priority: selectedSegmentId ? 'interactive' : 'article',
        catalogSegmentIds: catalog
          ? new Set(document.segments.map(segment => segment.id))
          : undefined,
        pair: {
          sourceLanguage: languageProfile.targetLanguage,
          targetLanguage: languageProfile.explanationLanguage,
        },
        signal: controller.signal,
        canPublish,
        save: async input => {
          const saved = await translation.save(input);
          if (saved.kind === 'left' && canPublish())
            showToast(translationErrorKey(saved.error), { tone: 'error' });
          return saved;
        },
        onSaved,
        onProgress: (done, total) => {
          if (canPublish() && !selectedSegmentId) setProgress({ done, total });
        },
      });
      if (!canPublish()) return;
      if (outcome.error && outcome.error.code !== 'cancelled') {
        showToast(offlineTranslationErrorKeys[outcome.error.code], {
          tone: 'error',
        });
        if (outcome.error.code === 'modelMissing') {
          if (selectedSegmentId) {
            modelSheet.current = showBottomSheet(
              () => createElement(TranslationModelCard, { compact: true }),
              {
                titleKey: 'offlineTranslation.download',
                scroll: true,
              },
            );
          } else navigation.navigate('OfflineTranslation');
        }
      } else if (
        !selectedSegmentId &&
        !outcome.error &&
        !outcome.persistFailed
      ) {
        showToast(
          catalog && !replaceConfirmed
            ? 'offlineTranslation.catalogAvailable'
            : 'reader.translateAllDone',
          { tone: 'success' },
        );
      }
    } catch {
      if (canPublish())
        showToast('offlineTranslation.modelError', { tone: 'error' });
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        if (active.current) {
          setProgress(null);
          setSentenceId(null);
        }
      }
    }
  }

  return {
    available: local.available,
    progress,
    sentenceId,
    cancel: () => pending.current?.abort(),
    translateSentence(segmentId: string) {
      if (
        pending.current ||
        locked ||
        !document?.segments.some(segment => segment.id === segmentId)
      )
        return;
      // A saved result is durable, and revealing it must not require the SDK/model.
      if (translations?.has(segmentId)) return;
      void start(false, segmentId);
    },
    translateAll(replace = false) {
      if (pending.current || locked) return;
      if (replace) {
        Alert.alert(
          translate('offlineTranslation.replaceTitle'),
          translate('offlineTranslation.replaceArticle'),
          [
            { text: translate('common.cancel'), style: 'cancel' },
            {
              text: translate('offlineTranslation.replace'),
              onPress: () => {
                void start(true);
              },
            },
          ],
        );
      } else void start(false);
    },
  };
}
