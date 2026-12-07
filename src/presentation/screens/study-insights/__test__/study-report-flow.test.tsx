import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { findNative, press, render } from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();
const mockRequest = jest.fn();
const mockCancel = jest.fn();
const mockConfigurationId = jest.fn();

jest.mock('@/app/feature-flags', () => ({ isGeminiAvailable: () => true }));

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/specs/NativeGStudyGemini', () => ({
  configurationId: () => mockConfigurationId(),
  request: (...args: unknown[]) => mockRequest(...args),
  cancel: (id: string) => mockCancel(id),
}));

afterAll(() => mockConnection.close());

function reply(status: number, content: unknown) {
  return JSON.stringify({
    status,
    body: JSON.stringify({
      candidates: [
        {
          finishReason: 'STOP',
          content: { parts: [{ text: JSON.stringify(content) }] },
        },
      ],
    }),
  });
}

const example = {
  summary: 'Bạn có thể duy trì một phiên học ngắn.',
  observations: [
    {
      kind: 'opportunity',
      text: 'Duy trì thói quen học mỗi ngày.',
      metricRefs: ['activity.activeDays'],
    },
  ],
  actions: [
    {
      activityType: 'reading',
      minutes: 5,
      reason: 'Bắt đầu bằng một bài ngắn.',
      metricRefs: ['activity.activeDays'],
    },
  ],
  limitations: ['Mẫu dữ liệu còn ít.'],
};

test('only sends the reviewed aggregate when confirmed and preserves local navigation on provider errors', async () => {
  mockConfigurationId.mockResolvedValue('test-config');
  mockRequest
    .mockResolvedValueOnce(reply(429, {}))
    .mockResolvedValueOnce(
      reply(200, {
        ...example,
        actions: [{ ...example.actions[0], metricRefs: ['rawTranscript'] }],
      }),
    )
    .mockResolvedValueOnce(reply(200, example));
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await press(findNative(root, 'analytics.home.progress')[0]);
  await press(findNative(root, 'studyReport.open')[0]);
  expect(findNative(root, 'studyReport.preview')).toHaveLength(1);
  expect(mockRequest).not.toHaveBeenCalled();

  await mockConnection.database.execute(
    'UPDATE study_preferences SET daily_minutes = 25',
  );
  await press(findNative(root, 'studyReport.send')[0]);
  expect(mockRequest).not.toHaveBeenCalled();

  await press(findNative(root, 'studyReport.send')[0]);
  expect(findNative(root, 'studyReport.error')).toHaveLength(1);
  expect(findNative(root, 'studyReport.preview')).toHaveLength(1);
  expect(mockRequest).toHaveBeenCalledTimes(1);
  const [, , body, configurationId, candidateKey] = mockRequest.mock.calls[0];
  const payload = JSON.parse(JSON.parse(body).contents[0].parts[0].text);
  expect(payload).toEqual({
    schemaVersion: 1,
    periodDays: 7,
    targetLanguage: 'en',
    responseLocale: 'vi',
    dataQuality: {
      fullTrackingDays: expect.any(Number),
      comparablePreviousPeriod: false,
    },
    goal: { dailyMinutes: 25, dailyReviewCards: expect.any(Number) },
    activity: {
      totalMinutes: null,
      activeDays: 0,
      goalDays: null,
      minutesByType: null,
    },
    vocabulary: {
      newWords: 0,
      dueNow: 0,
      scheduledRatings: 0,
      freeRatings: 0,
      uniqueScheduledCards: 0,
      ratingCounts: { again: 0, hard: 0, good: 0, easy: 0 },
    },
    skills: [],
    errorGroups: [],
    comparison: null,
  });
  expect(configurationId).toBe('test-config');
  expect(candidateKey).toBe('');
  expect(body).not.toContain('test-config');
  await press(findNative(root, 'studyReport.send')[0]);
  expect(findNative(root, 'studyReport.result')).toHaveLength(0);
  expect(findNative(root, 'studyReport.error')).toHaveLength(1);

  await press(findNative(root, 'studyReport.send')[0]);
  expect(findNative(root, 'studyReport.result')).toHaveLength(1);
  await press(findNative(root, 'studyReport.header.back')[0]);
  expect(findNative(root, 'progress.overview.screen')).toHaveLength(1);
  expect(mockRequest).toHaveBeenCalledTimes(3);

  await press(findNative(root, 'studyReport.open')[0]);
  let completeRequest: (wire: string) => void = () => {};
  mockRequest.mockImplementationOnce(
    () =>
      new Promise<string>(resolve => {
        completeRequest = resolve;
      }),
  );
  await press(findNative(root, 'studyReport.send')[0]);
  const [requestId] = mockRequest.mock.calls[3];
  await press(findNative(root, 'studyReport.cancel')[0]);
  expect(mockCancel).toHaveBeenCalledWith(requestId);
  await act(async () => completeRequest(reply(200, example)));
  expect(findNative(root, 'studyReport.result')).toHaveLength(0);

  mockConfigurationId.mockResolvedValue(null);
  await press(findNative(root, 'studyReport.send')[0]);
  expect(mockRequest).toHaveBeenCalledTimes(4);
  await press(findNative(root, 'studyReport.settings')[0]);
  expect(findNative(root, 'settings.gemini.screen')).toHaveLength(1);
});
