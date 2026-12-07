import {
  pronunciationBand,
  pronunciationCoverage,
  pronunciationMistake,
  pronunciationEvidence,
} from '../feedback';
import { approvedPronunciationGuidance } from '@/domain/entities/pronunciation/guidance';
import { pronunciationGuidance } from '@/data/repositories/speaking/pronunciation-guidance';
import { pronunciationDetails } from '../../../../../test-utils/pronunciation';

test('display bands retain null/unknown; low probabilities do not fabricate an error', () => {
  const thresholds = { clear: 80, practice: 60 };
  expect(
    [null, 59, 60, 79, 80].map(score => pronunciationBand(score, thresholds)),
  ).toEqual(['unknown', 'attention', 'practice', 'practice', 'clear']);
  expect(pronunciationBand(90, null)).toBe('unknown');
  const details = pronunciationDetails();
  details.words[0].phones[0].score = 10;
  details.words[0].phones[0].rawProbability = 0.1;
  expect(pronunciationMistake(details, 0)).toBeNull();
  details.words[0].phones[0].kind = 'substitution';
  expect(pronunciationMistake(details, 0)).toBeNull();
  details.words[0].phones[0].observed = 's';
  expect(pronunciationMistake(details, 0)).toMatchObject({
    type: 'pronunciation',
    original: 'Hello',
    correction: '/h/',
  });
});
test('repeated words keep phone identity and nullable coverage', () => {
  const details = pronunciationDetails();
  details.words.push({
    ...details.words[0],
    startUtf16: 6,
    endUtf16: 11,
    score: null,
    rawProbability: null,
    phones: [
      { ...details.words[0].phones[0], score: null, rawProbability: null },
    ],
  });
  expect(pronunciationEvidence(details, 1)?.word.startUtf16).toBe(6);
  expect(pronunciationCoverage(details)).toEqual({
    words: 1,
    totalWords: 2,
    phones: 1,
    totalPhones: 2,
  });
  expect(pronunciationEvidence(details, 2)).toBeNull();
});
test('draft guidance never reaches product UI before expert approval', () => {
  expect(pronunciationGuidance.length).toBeGreaterThan(0);
  for (const entry of pronunciationGuidance)
    expect(
      approvedPronunciationGuidance(pronunciationGuidance, entry.ipa),
    ).toBeNull();
  const reviewed = { ...pronunciationGuidance[0], review: 'approved' as const };
  expect(approvedPronunciationGuidance([reviewed], reviewed.ipa)).toEqual(
    reviewed,
  );
  expect(
    approvedPronunciationGuidance(
      [{ ...reviewed, steps: ['<script>bad</script>'] }],
      reviewed.ipa,
    ),
  ).toBeNull();
});
