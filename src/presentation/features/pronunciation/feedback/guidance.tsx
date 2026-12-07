import { pronunciationGuidanceFor } from '@/di/pronunciation';
import { Block } from '@/presentation/components/block';
import { Text } from '@/presentation/components/text';

/** Only reviewed assets may reach the learner; missing/draft IPA is explicit. */
export function PronunciationGuidance({ ipa }: { ipa: string }) {
  const guidance = pronunciationGuidanceFor(ipa);
  if (!guidance)
    return <Text t18n="pronunciation.guidanceUnavailable" tone="secondary" />;
  return (
    <Block gap="xs">
      <Text t18n="pronunciation.guidanceTitle" variant="label" />
      {guidance.steps.map((step, index) => (
        <Text key={index}>{step}</Text>
      ))}
      <Text>{guidance.examples.join(' · ')}</Text>
      <Text
        variant="caption"
        tone="secondary"
      >{`${guidance.source} · ${guidance.version}`}</Text>
    </Block>
  );
}
