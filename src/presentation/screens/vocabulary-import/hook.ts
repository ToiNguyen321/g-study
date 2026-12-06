import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { importConflicts } from '@/domain/use-cases/vocabulary/import-conflicts';
import {
  isValidImportItem,
  importItemType,
  detectImportDelimiter,
  parseVocabularyImport,
} from '@/domain/use-cases/vocabulary/import-parser';
import type {
  ImportDelimiter,
  ImportItem,
} from '@/domain/use-cases/vocabulary/import-parser';
import { translate } from '@/locales/i18n';
import NativeGStudyMedia from '@/specs/NativeGStudyMedia';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { useImportDictionary } from './hooks/use-import-dictionary';

/** Owns the in-session draft, preflight snapshot, consent and idempotent commit. No draft is persisted. */
export function useVocabularyImportViewModel(route: {
  params?: { deckId?: string; catalogDeckId?: string };
}) {
  const navigation = useNavigation();
  const { profile, languageProfile } = useLocalWorkspace();
  const [input, updateInput] = useState('');
  const setInput = (text: string) => {
    updateInput(text);
    const detected = detectImportDelimiter(text);
    if (detected) setDelimiter(detected);
  };
  const [delimiter, setDelimiter] = useState<ImportDelimiter>('pipe');
  const [showMapping, setShowMapping] = useState(false);
  const [termColumn, setTermColumn] = useState('1');
  const [meaningColumn, setMeaningColumn] = useState('2');
  const [items, setItems] = useState<ImportItem[] | null>(null);
  const [selected, setSelected] = useState<boolean[]>([]);
  const [error, setError] = useState(false);
  const [inspectionAttempt, setInspectionAttempt] = useState(0);
  const refreshInspection = () => setInspectionAttempt(value => value + 1);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<number | null>(null);
  const [deckName, setDeckName] = useState(() =>
    translate('import.defaultDeckName'),
  );
  const [createDeck, setCreateDeck] = useState(true);
  const [existingDeckId, setExistingDeckId] = useState<string | undefined>();
  const [availableDecks, setAvailableDecks] = useState<
    { id: string; name: string }[]
  >([]);
  const [savedDeckId, setSavedDeckId] = useState<string | undefined>();
  const [savedDetails, setSavedDetails] = useState<{
    words: number;
    senses: number;
    cards: number;
    memberships: number;
    skipped: number;
    missing: number;
  } | null>(null);
  const [inspectedItems, setInspectedItems] = useState<ImportItem[] | null>(
    null,
  );
  const [scope] = useState(() => ({
    ownerId: profile.id,
    languageProfileId: languageProfile.id,
  }));
  const scopeChanged =
    scope.ownerId !== profile.id ||
    scope.languageProfileId !== languageProfile.id;
  const [filter, setFilter] = useState<'all' | 'missing' | 'duplicate'>('all');
  const [existing, setExisting] = useState<
    Awaited<ReturnType<typeof localApp.inspectVocabularyImport>>
  >([]);
  const inFlight = useRef(false);
  const { dictionaryReady, ambiguous, clearSuggestions, suggestMissing } =
    useImportDictionary(items, setItems, setBusy, setError, inFlight);
  const action = useRef<{ id: string; payload: string } | null>(null);
  useEffect(() => {
    if (!route.params?.catalogDeckId) return;
    let active = true;
    localApp
      .learningCatalog()
      .then(catalog => {
        const deck = catalog.decks.find(
          d => d.id === route.params?.catalogDeckId,
        );
        if (!deck) throw new Error('unavailable');
        if (active) {
          updateInput(JSON.stringify({ version: 1, items: deck.entries }));
          // Preview edits belong to the user's pending copy, never the bundled source object.
          setItems(deck.entries.map(item => ({ ...item })));
          setSelected(deck.entries.map(() => true));
          setDeckName(deck.title);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [route.params?.catalogDeckId]);
  const dirty = saved === null && input.trim().length > 0;
  useEffect(() => {
    let active = true;
    localApp
      .decks({ ownerId: profile.id, languageProfileId: languageProfile.id })
      .list(false)
      .then(result => {
        if (active && result.kind === 'right') setAvailableDecks(result.value);
      });
    return () => {
      active = false;
    };
  }, [profile.id, languageProfile.id]);
  useEffect(() => {
    if (!items) {
      setExisting([]);
      return;
    }
    setExisting([]);
    setInspectedItems(null);
    let active = true;
    const timer = setTimeout(() => {
      localApp
        .inspectVocabularyImport(
          { ownerId: profile.id, languageProfileId: languageProfile.id },
          languageProfile.explanationLanguage,
          items,
        )
        .then(value => {
          if (active) {
            setExisting(value);
            setInspectedItems(items);
          }
        })
        .catch(() => {
          if (active) setError(true);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    items,
    profile.id,
    languageProfile.id,
    languageProfile.explanationLanguage,
    inspectionAttempt,
  ]);
  const previewRows = useMemo(() => {
    const seen = new Set<string>();
    const byIdentity = new Map(
      existing.map(value => [
        JSON.stringify([value.normalized, value.type]),
        value,
      ]),
    );
    return (items ?? [])
      .map((item, index) => {
        const key = JSON.stringify([
          englishLanguageProcessor.normalize(item.term),
          importItemType(item),
          englishLanguageProcessor.normalize(item.meaning),
        ]);
        const duplicate = seen.has(key);
        const type = importItemType(item);
        const match = byIdentity.get(
          JSON.stringify([englishLanguageProcessor.normalize(item.term), type]),
        );
        seen.add(key);
        return { item, index, duplicate, match };
      })
      .filter(
        row =>
          filter === 'all' ||
          (filter === 'missing'
            ? !row.item.meaning.trim()
            : row.duplicate || !!row.match),
      );
  }, [items, filter, existing]);
  usePreventRemove(dirty || busy, ({ data }) => {
    if (busy || inFlight.current) return;
    Alert.alert(
      translate('import.discardTitle'),
      translate('import.discardMessage'),
      [
        { text: translate('common.cancel'), style: 'cancel' },
        {
          text: translate('import.discard'),
          style: 'destructive',
          onPress: () => navigation.dispatch(data.action),
        },
      ],
    );
  });
  const preview = useCallback(() => {
    if (busy) return;
    try {
      const parsed = parseVocabularyImport(
        input,
        delimiter,
        showMapping && delimiter !== 'line'
          ? {
              termColumn: Number(termColumn) - 1,
              meaningColumn: Number(meaningColumn) - 1,
            }
          : undefined,
      );
      if (!parsed.length) throw new Error('empty');
      clearSuggestions();
      setItems(parsed);
      setSelected(parsed.map(isValidImportItem));
      setError(false);
    } catch {
      setError(true);
    }
  }, [
    input,
    delimiter,
    showMapping,
    termColumn,
    meaningColumn,
    busy,
    clearSuggestions,
  ]);
  const pickFile = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      if (!NativeGStudyMedia) throw new Error('File picker unavailable.');
      const text = await NativeGStudyMedia.pickVocabularyFile();
      if (text !== null) {
        setInput(text);
        setError(false);
      }
    } catch {
      setError(true);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const requestFile = () => {
    if (!input.trim()) {
      void pickFile();
      return;
    }
    Alert.alert(
      translate('import.replaceTitle'),
      translate('import.replaceMessage'),
      [
        { text: translate('common.cancel'), style: 'cancel' },
        {
          text: translate('import.replace'),
          onPress: () => {
            void pickFile();
          },
        },
      ],
    );
  };
  const chosen = (items ?? []).filter((_, index) => selected[index]);
  const chosenKeys = new Set(
    chosen.map(item =>
      JSON.stringify([
        englishLanguageProcessor.normalize(item.term),
        importItemType(item),
      ]),
    ),
  );
  const chosenMatches = existing.filter(match =>
    chosenKeys.has(JSON.stringify([match.normalized, match.type])),
  );
  const conflicts = importConflicts(chosen, chosenMatches);
  const canSave =
    !!items &&
    inspectedItems === items &&
    !scopeChanged &&
    chosen.length > 0 &&
    chosen.every(isValidImportItem);
  const commit = async () => {
    const restoreArchived = chosenMatches.some(match => match.archived);
    if (inFlight.current || busy || !canSave) return;
    inFlight.current = true;
    setBusy(true);
    // Keep one action ID for retries of the same reviewed payload, including a lost acknowledgement.
    const approval = {
      matches: chosenMatches,
      allowNewMeanings: conflicts.newMeanings,
      allowMissingMeanings: conflicts.missingMeanings,
    };
    const targetName =
      createDeck && !route.params?.deckId && !existingDeckId
        ? deckName
        : undefined;
    const targetDeck = route.params?.deckId ?? existingDeckId;
    const payload = JSON.stringify([
      scope,
      chosen,
      targetName,
      targetDeck,
      approval,
    ]);
    if (action.current?.payload !== payload)
      action.current = {
        payload,
        id: route.params?.catalogDeckId
          ? `catalog-${route.params.catalogDeckId}-${sha256Hex(
              encodeUtf8(
                JSON.stringify([scope, chosen, targetName, targetDeck]),
              ),
            )}`
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      };
    try {
      const result = await localApp.importVocabulary(
        scope,
        languageProfile.explanationLanguage,
        chosen,
        targetName,
        targetDeck,
        action.current.id,
        restoreArchived,
        approval,
        route.params?.catalogDeckId,
      );
      if (result.kind === 'left') {
        setError(true);
        if (result.error.code === 'conflict') setInspectedItems(null);
      } else {
        setSaved(result.value.count);
        setSavedDeckId(result.value.deckId);
        setSavedDetails(result.value.details);
        setError(false);
      }
    } catch {
      setError(true);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const save = () => {
    if (busy || inFlight.current || !canSave) return;
    const messages = [
      conflicts.newMeanings ? translate('import.allowNewMeanings') : '',
      conflicts.missingMeanings ? translate('import.allowMissingMeanings') : '',
      chosenMatches.some(match => match.archived)
        ? translate('import.restoreArchived')
        : '',
    ].filter(Boolean);
    if (!messages.length) {
      void commit();
      return;
    }
    Alert.alert(translate('import.confirmTitle'), messages.join('\n\n'), [
      { text: translate('common.cancel'), style: 'cancel' },
      {
        text: translate('import.save'),
        onPress: () => {
          void commit();
        },
      },
    ]);
  };

  return {
    navigation,
    input,
    setInput,
    delimiter,
    setDelimiter,
    showMapping,
    setShowMapping,
    termColumn,
    setTermColumn,
    meaningColumn,
    setMeaningColumn,
    items,
    setItems,
    selected,
    setSelected,
    error,
    busy,
    saved,
    deckName,
    setDeckName,
    createDeck,
    setCreateDeck,
    existingDeckId,
    setExistingDeckId,
    availableDecks,
    savedDeckId,
    savedDetails,
    filter,
    setFilter,
    dictionaryReady,
    suggestMissing,
    ambiguous,
    previewRows,
    preview,
    requestFile,
    save,
    canSave,
    conflicts,
    inspectedItems,
    refreshInspection,
    scopeChanged,
  };
}
