import { useEffect, useRef, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import type { AiResponse } from '@/domain/entities/ai/ai';
import type { ReaderLocation } from '@/domain/entities/reader/reader';
import type {
  SegmentTranslation,
  TranslationProvenance,
} from '@/domain/entities/translation/translation';
import type { TranslationError } from '@/domain/repositories/translation-repository';
import { useLearningSuggestion } from '@/presentation/hooks/use-learning-suggestion';
import { useTranslation } from '@/presentation/hooks/use-translation';

export type TranslationEditorInput = {
  location: ReaderLocation;
  source: string;
  original: SegmentTranslation | null;
  onSaved: (translation: SegmentTranslation) => void;
};

export function useTranslationEditor(
  { location, source, original, onSaved }: TranslationEditorInput,
  dismiss: () => void,
  registerClose: (close: () => void) => void,
) {
  const translation = useTranslation();
  const { languageProfile } = useLocalWorkspace();
  const ai = useLearningSuggestion();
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
      if (dirty) setDiscard(true);
      else dismiss();
    });
  }, [dirty, dismiss, registerClose]);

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
      if (result.kind === 'left') {
        setError(result.error);
      } else {
        onSaved(result.value);
        dismiss();
      }
    } finally {
      setSaving(false);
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
        task: 'translate',
        input: {
          text: source,
          sourceLanguage: languageProfile.targetLanguage,
          targetLanguage: languageProfile.explanationLanguage,
        },
      },
      setSuggestion,
    );
  }

  return {
    text,
    discard,
    setDiscard,
    saving,
    error,
    ai,
    suggestion,
    save,
    suggest,
    dismissSuggestion: () => setSuggestion(null),
    change(value: string) {
      if (value === text) return;
      setText(value);
      setError(null);
      setProvenance({ origin: 'manual' });
    },
    apply() {
      if (!suggestion) return;
      setText(suggestion.output.translatedText);
      setProvenance({
        origin: 'ai',
        provider: suggestion.metadata.provider,
        model: suggestion.metadata.model,
      });
      setError(null);
      setSuggestion(null);
    },
    async applyAndSave() {
      if (!suggestion) return;
      const nextText = suggestion.output.translatedText;
      const nextProvenance: TranslationProvenance = {
        origin: 'ai',
        provider: suggestion.metadata.provider,
        model: suggestion.metadata.model,
      };
      setText(nextText);
      setProvenance(nextProvenance);
      setSuggestion(null);
      await saveText(nextText, nextProvenance);
    },
  };
}
