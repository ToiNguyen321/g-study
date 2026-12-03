import { useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import type { Material } from '@/domain/entities/material/material';
import type {
  LibraryError,
  LibraryService,
} from '@/domain/use-cases/material/library';

type Confirmation = 'source' | 'discard' | null;

export type MaterialEditorProps = {
  library: LibraryService;
  original: Material | null;
  dismiss: () => void;
  onSaved: () => void;
  onRead?: (materialId: string) => void;
  onStudy?: (materialId: string) => void;
  closeRequest: RefObject<(() => void) | null>;
};

export function useMaterialEditor({
  library,
  original,
  dismiss,
  onSaved,
  closeRequest,
}: MaterialEditorProps) {
  const initialTitle = original?.title ?? '';
  const initialSource = original?.sourceText ?? '';
  const initialTags = original?.tags.join(', ') ?? '';
  const [title, setTitle] = useState(initialTitle);
  const [sourceText, setSourceText] = useState(initialSource);
  const [tags, setTags] = useState(initialTags);
  const [error, setError] = useState<LibraryError | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const [preview, setPreview] = useState<Material | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const dirty =
    title !== initialTitle ||
    sourceText !== initialSource ||
    tags !== initialTags;

  useLayoutEffect(() => {
    closeRequest.current = () => {
      if (pending.current) {
        return;
      }
      if (preview === null && dirty) {
        setConfirmation('discard');
      } else {
        dismiss();
      }
    };
    return () => {
      closeRequest.current = null;
    };
  }, [closeRequest, dirty, dismiss, preview]);

  async function save(confirmSource = false) {
    if (pending.current) {
      return;
    }
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      const result = await library.save(
        { title, sourceText, tags: tags.split(',') },
        original,
        confirmSource,
      );
      if (result.kind === 'right') {
        setConfirmation(null);
        setPreview(result.value);
        onSaved();
      } else if (result.error.code === 'sourceConfirmationRequired') {
        setConfirmation('source');
      } else {
        setConfirmation(null);
        setError(result.error);
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  return {
    title,
    setTitle,
    sourceText,
    setSourceText,
    tags,
    setTags,
    error,
    setError,
    confirmation,
    setConfirmation,
    preview,
    saving,
    save,
  };
}
