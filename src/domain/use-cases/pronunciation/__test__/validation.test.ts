import { parsePronunciationDetails } from '../validation';
import { normalizePronunciationBackup } from '../backup';
import { pronunciationDetails } from '../../../../../test-utils/pronunciation';

test('preserves raw scale, rejects fabricated score, surrogate boundary and out-of-word audio', () => {
  const details = pronunciationDetails();
  expect(parsePronunciationDetails(details, 'Hello there.', 1400)).toEqual(
    details,
  );
  details.words[0].score = 90;
  expect(parsePronunciationDetails(details, 'Hello there.', 1400)).toBeNull();
  const outside = pronunciationDetails();
  outside.words[0].phones[0].endMs = 1100;
  expect(parsePronunciationDetails(outside, 'Hello there.', 1400)).toBeNull();
  const surrogate = pronunciationDetails();
  surrogate.words[0] = { ...surrogate.words[0], text: '\ud83d', endUtf16: 1 };
  expect(parsePronunciationDetails(surrogate, '😀 Hello', 1400)).toBeNull();
});

test('legacy backup gains nullable evidence; future details and injected acoustic rows are refused', () => {
  const legacy = {
    assessments: [{ id: 'old' }],
    practiceAttempts: [],
    audioAssets: [],
  };
  expect(normalizePronunciationBackup(legacy, 21, 'owner')).toEqual({
    kind: 'right',
    assessments: [
      { id: 'old', pronunciation_job_id: null, pronunciation_details: null },
    ],
  });
  const acoustic = {
    assessments: [
      {
        owner_id: 'owner',
        attempt_id: 'attempt',
        provider: 'pronunciada',
        pronunciation_job_id: '00000000-0000-4000-8000-000000000001',
        pronunciation_details: '{"version":2}',
      },
    ],
    practiceAttempts: [],
    audioAssets: [],
  };
  expect(normalizePronunciationBackup(acoustic, 21, 'owner')).toEqual({
    kind: 'left',
    code: 'invalidData',
  });
  expect(normalizePronunciationBackup(acoustic, 22, 'owner')).toEqual({
    kind: 'left',
    code: 'unsupportedVersion',
  });
});
