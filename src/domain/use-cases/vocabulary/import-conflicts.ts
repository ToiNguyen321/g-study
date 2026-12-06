import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { importItemType } from './import-parser';
import type { ImportItem } from './import-parser';

export type ImportMatch = {
  id: string;
  revision: number;
  normalized: string;
  type: string;
  archived: boolean;
  meanings: string[];
  senseRevisions: string[];
};
export type ImportApproval = {
  /** Snapshot of all imported identities, revalidated inside the transaction. */
  matches: readonly ImportMatch[];
  allowNewMeanings: boolean;
  allowMissingMeanings: boolean;
};

/** Stable snapshot detects added/removed words and edited senses, regardless of SQL order. */
export function importSnapshot(matches: readonly ImportMatch[]): string {
  return JSON.stringify(
    matches
      .map(match => ({
        ...match,
        meanings: [...match.meanings].sort(),
        senseRevisions: [...match.senseRevisions].sort(),
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  );
}

/** Consent is needed for extra senses and words that cannot produce cards. */
export function importConflicts(
  items: readonly ImportItem[],
  matches: readonly ImportMatch[],
) {
  const meanings = new Map(
    matches.map(match => [
      JSON.stringify([match.normalized, match.type]),
      new Set(match.meanings),
    ]),
  );
  let newMeanings = false;
  let missingMeanings = false;
  for (const item of items) {
    const identity = JSON.stringify([
      englishLanguageProcessor.normalize(item.term),
      importItemType(item),
    ]);
    const meaning = englishLanguageProcessor.normalize(item.meaning);
    if (!meaning) {
      missingMeanings = true;
      continue;
    }
    const known = meanings.get(identity);
    if (known?.size && !known.has(meaning)) newMeanings = true;
    if (known) known.add(meaning);
    else meanings.set(identity, new Set([meaning]));
  }
  return { newMeanings, missingMeanings };
}
