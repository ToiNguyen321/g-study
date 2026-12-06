import { Text } from '@/presentation/components/text';

/** Displays source credit without raw URLs. Stored provenance is preserved for backup and export. */
export function DictionaryAttribution({ source }: { source?: string | null }) {
  const label = source
    ?.replace(/https?:\/\/\S+/giu, '')
    .replace(/(?:\s*·\s*){2,}/gu, ' · ')
    .replace(/^[\s·]+|[\s·]+$/gu, '');
  if (!label) return null;
  return (
    <Text tone="secondary" variant="caption">
      {label}
    </Text>
  );
}
