import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import type { AiResponse } from '@/domain/entities/ai/ai';
import type { ReaderLocation } from '@/domain/entities/reader/reader';
import type {
  SegmentTranslation,
  TranslationProvenance,
} from '@/domain/entities/translation/translation';
import type { TranslationError } from '@/domain/repositories/translation-repository';
import { useOfflineTranslation } from '@/presentation/hooks/use-offline-translation';
import { translate } from '@/locales/i18n';
import { useTranslation } from '@/presentation/hooks/use-translation';
import { useCatalogTranslationReference } from '@/presentation/features/learning/use-catalog-translation-reference';

export type TranslationEditorInput = {
  location: ReaderLocation;
  source: string;
  original: SegmentTranslation | null;
  onSaved: (translation: SegmentTranslation) => void;
  requestSuggestion?: boolean;
};

/** Owns the editable draft and explicit machine-preview application. requestSuggestion
 * is set only by a Reader action; generation never saves or replaces the draft itself.
 * The F04 repository arbitrates source/revision conflicts at the eventual save.
 */
export function useTranslationEditor(
  {
    location,
    source,
    original,
    onSaved,
    requestSuggestion,
  }: TranslationEditorInput,
  dismiss: () => void,
  registerClose: (close: () => void) => void,
) {
  const translation = useTranslation();
  const catalogReference = useCatalogTranslationReference(location, source);
  const { languageProfile } = useLocalWorkspace();
  const ai = useOfflineTranslation();
  const requested = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [initialText] = useState(() => original?.text ?? '');
  const [text, setText] = useState(initialText);
  const [provenance, setProvenance] = useState<TranslationProvenance>(
    original?.origin === 'ai'
      ? { origin: 'ai', provider: original.provider, model: original.model }
      : { origin: 'manual' },
  );
  const [suggestion, setSuggestion] = useState<AiResponse<'translate'> | null>(
    null,
  );
  const dirty = text !== initialText;
  const [discard, setDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<TranslationError | null>(null);
  const pending = useRef(false);

  useEffect(() => {
    registerClose(() => {
      if (pending.current) return;
      ai.cancel();
      if (dirty) setDiscard(true);
      else dismiss();
    });
  }, [dirty, dismiss, registerClose, ai]);

  async function saveText(
    nextText: string,
    nextProvenance: TranslationProvenance,
  ) {
    if (pending.current || discard || ai.loading) return;
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      const result = await translation.save({
        ...location,
        ...nextProvenance,
        text: nextText,
        original,
      });
      if (!mounted.current) return;
      if (result.kind === 'left') {
        setError(result.error);
      } else {
        onSaved(result.value);
        dismiss();
      }
    } finally {
      if (mounted.current) setSaving(false);
      pending.current = false;
    }
  }

  function save() {
    return saveText(text, provenance);
  }

  function suggest() {
    setSuggestion(null);
    return ai.generate(
      {
        text: source,
        sourceLanguage: languageProfile.targetLanguage,
        targetLanguage: languageProfile.explanationLanguage,
      },
      setSuggestion,
    );
  }

  useEffect(() => {
    if (requestSuggestion && ai.available && !requested.current) {
      requested.current = true;
      void suggest();
    }
  });

  async function apply(saveImmediately: boolean) {
    if (!suggestion || !mounted.current) return;
    const nextText = suggestion.output.translatedText;
    const nextProvenance: TranslationProvenance = {
      origin: 'ai',
      provider: suggestion.metadata.provider,
      model: suggestion.metadata.model,
    };
    const accept = async () => {
      if (!mounted.current) return;
      setText(nextText);
      setProvenance(nextProvenance);
      setError(null);
      setSuggestion(null);
      if (saveImmediately) await saveText(nextText, nextProvenance);
    };
    if ((text.trim() && text !== nextText) || catalogReference) {
      Alert.alert(
        translate('offlineTranslation.replaceTitle'),
        translate('offlineTranslation.replaceDescription'),
        [
          { text: translate('common.cancel'), style: 'cancel' },
          {
            text: translate('offlineTranslation.replace'),
            onPress: () => {
              void accept();
            },
          },
        ],
      );
    } else await accept();
  }

  return {
    text,
    discard,
    setDiscard,
    saving,
    error,
    ai,
    suggestion,
    catalogReference,
    machineText:
      provenance.origin === 'ai' && provenance.provider === 'google-mlkit',
    save,
    suggest,
    dismissSuggestion: () => setSuggestion(null),
    change(value: string) {
      if (value === text) return;
      setText(value);
      setError(null);
      setProvenance({ origin: 'manual' });
    },
    apply: () => apply(false),
    applyAndSave: () => apply(true),
  };
}
