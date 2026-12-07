export type PronunciationGuidance = {
  ipa: string;
  locale: 'en-US';
  version: string;
  source: string;
  license: string;
  review: 'draft' | 'approved';
  steps: readonly string[];
  examples: readonly string[];
};

/** Guides are authored assets, never generated from user audio or low scores.
 * A draft is deliberately not returned to product UI before expert review.
 */
export function approvedPronunciationGuidance(
  entries: readonly PronunciationGuidance[],
  ipa: string,
) {
  return (
    entries.find(
      entry =>
        entry.review === 'approved' &&
        entry.locale === 'en-US' &&
        entry.ipa === ipa &&
        entry.ipa.length <= 64 &&
        !/[<>\u0000-\u001f]|\p{Cs}/u.test(entry.ipa) &&
        entry.version.length > 0 &&
        entry.source.length > 0 &&
        entry.license.length > 0 &&
        entry.steps.length > 0 &&
        entry.steps.length <= 6 &&
        entry.examples.length <= 8 &&
        [...entry.steps, ...entry.examples].every(
          text =>
            text.length > 0 &&
            text.length <= 400 &&
            !/[<>\u0000-\u001f]|https?:\/\/|\p{Cs}/u.test(text),
        ),
    ) ?? null
  );
}
