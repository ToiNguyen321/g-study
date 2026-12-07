import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import type { ReaderError } from '@/domain/repositories/reader-repository';

import { readerErrorKey } from '../../error-key';

type Confirmation = {
  kind: 'delete' | 'discard' | 'vocabulary';
  onConfirm: () => void;
  onCancel: () => void;
};

/** The primary action or its confirmation stays outside the scrolling note form. */
export function AnnotationActions({
  confirmation,
  error,
  saving,
  disabled,
  canSaveNote,
  onSaveNote,
  highlight,
}: {
  confirmation: Confirmation | null;
  error: ReaderError | null;
  saving: boolean;
  disabled: boolean;
  canSaveNote: boolean;
  onSaveNote: () => void;
  highlight?: { alsoSaveVocabulary: boolean; onPress: () => void };
}) {
  if (confirmation) {
    const { kind, onConfirm, onCancel } = confirmation;
    return (
      <Block gap="sm">
        <Text
          t18n={
            kind === 'delete'
              ? 'reader.annotation.confirmDelete'
              : 'reader.annotation.confirmDiscard'
          }
          accessibilityRole="alert"
        />
        <Button
          t18n={
            kind === 'delete'
              ? 'reader.annotation.delete'
              : kind === 'vocabulary'
              ? 'reader.annotation.discardAndOpenVocabulary'
              : 'library.editor.discard'
          }
          variant="destructive"
          loading={saving}
          onPress={onConfirm}
          testID="reader.annotation.confirm"
        />
        <Button
          t18n="common.continueEditing"
          variant="outline"
          disabled={saving}
          onPress={onCancel}
          testID="reader.annotation.continue"
        />
      </Block>
    );
  }

  return (
    <Block gap="sm">
      {error && (
        <Text
          t18n={readerErrorKey(error)}
          tone="error"
          accessibilityRole="alert"
        />
      )}
      {highlight && (
        <Button
          t18n={
            highlight.alsoSaveVocabulary
              ? 'reader.annotation.highlightAndSave'
              : 'reader.annotation.highlight'
          }
          variant="outline"
          disabled={disabled}
          onPress={highlight.onPress}
          testID="reader.annotation.highlight"
        />
      )}
      <Button
        t18n="reader.annotation.save"
        disabled={disabled || !canSaveNote}
        loading={saving}
        onPress={onSaveNote}
        testID="reader.annotation.save"
      />
    </Block>
  );
}
