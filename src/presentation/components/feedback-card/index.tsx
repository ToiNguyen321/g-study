import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';

/** C12 feedback item row with separate original/correction lines and idempotent save action. */
export function FeedbackCard({
  errorTypeKey,
  originalLabelKey,
  original,
  correctionLabelKey,
  correction,
  explanation,
  saved,
  saving,
  disabled,
  onSave,
  saveTestID,
}: {
  errorTypeKey: TranslationKey;
  originalLabelKey?: TranslationKey;
  original?: string;
  correctionLabelKey?: TranslationKey;
  correction?: string;
  explanation?: string;
  saved: boolean;
  saving?: boolean;
  disabled?: boolean;
  onSave: () => void;
  saveTestID?: string;
}) {
  return (
    <Block gap="xs">
      <Text t18n={errorTypeKey} variant="label" />
      {original ? (
        <Block gap="xs">
          {originalLabelKey && <Text t18n={originalLabelKey} variant="label" />}
          <Text>{original}</Text>
        </Block>
      ) : null}
      {correction ? (
        <Block gap="xs">
          {correctionLabelKey && (
            <Text t18n={correctionLabelKey} variant="label" />
          )}
          <Text>{correction}</Text>
        </Block>
      ) : null}
      {explanation ? <Text>{explanation}</Text> : null}
      <Button
        t18n={saved ? 'mistakes.saved' : 'mistakes.save'}
        variant={saved ? 'secondary' : 'outline'}
        selected={saved}
        disabled={saved || disabled}
        loading={saving}
        onPress={onSave}
        testID={saveTestID}
      />
    </Block>
  );
}
