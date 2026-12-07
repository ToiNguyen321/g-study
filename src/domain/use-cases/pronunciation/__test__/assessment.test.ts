import { createPronunciationAssessment } from '../assessment';
import type {
  PronunciationRepository,
  PronunciationRuntime,
} from '@/domain/services/pronunciation';
import type { SpeakingAttempt } from '@/domain/entities/speaking/speaking';
import { pronunciationDetails } from '../../../../../test-utils/pronunciation';

const attempt: SpeakingAttempt = {
  id: 'attempt',
  materialId: 'material',
  segmentId: 'segment',
  contentVersion: 1,
  referenceText: 'Hello there.',
  mode: 'readAloud',
  locale: 'en-US',
  createdAt: '2026-12-07T00:00:00Z',
  asset: {
    fileId: 'file',
    checksum: 'a'.repeat(64),
    durationMs: 1400,
    byteLength: 4,
  },
};
function setup() {
  const repository: PronunciationRepository = {
    readSubmitted: jest.fn(async () => ({
      kind: 'right' as const,
      value: attempt,
    })),
    list: jest.fn(async () => ({ kind: 'right' as const, value: [] })),
    append: jest.fn(async () => ({
      kind: 'left' as const,
      error: { code: 'storage' as const },
    })),
  };
  const runtime: PronunciationRuntime = {
    available: true,
    status: async () => ({
      kind: 'right' as const,
      value: {
        supported: true,
        resource: 'ready',
        engineVersion: 'test-engine',
        artifactVersion: 'test-en',
        scoringVersion: 'test-scoring',
      },
    }),
    assess: jest.fn(async () => ({
      kind: 'right' as const,
      value: pronunciationDetails(),
    })),
  };
  let current = true;
  return {
    repository,
    runtime,
    invalidate: () => {
      current = false;
    },
    service: createPronunciationAssessment(
      { ownerId: 'owner', languageProfileId: 'profile' },
      repository,
      runtime,
      () => () => current,
    ),
  };
}
const options = () => ({
  jobId: '00000000-0000-4000-8000-000000000001',
  summary: 'Acoustic estimate',
  signal: new AbortController().signal,
});

test('a source/profile fence after native completion prevents publication', async () => {
  const context = setup();
  context.runtime.assess = jest.fn(async () => {
    context.invalidate();
    return { kind: 'right' as const, value: pronunciationDetails() };
  });
  expect(await context.service.assess(attempt.id, options())).toEqual({
    kind: 'left',
    error: { code: 'cancelled' },
  });
  expect(context.repository.append).not.toHaveBeenCalled();
});

test('invalid evidence and version mismatch never reach the append transaction', async () => {
  const context = setup();
  context.runtime.assess = jest.fn(async () => ({
    kind: 'right' as const,
    value: { ...pronunciationDetails(), engineVersion: 'other-engine' },
  }));
  expect(await context.service.assess(attempt.id, options())).toEqual({
    kind: 'left',
    error: { code: 'invalidResult' },
  });
  expect(context.repository.append).not.toHaveBeenCalled();
});
