import {
  buildStudyWidgetSnapshot,
  truncateGraphemes,
  type WidgetActiveCardInput,
} from '@/domain/use-cases/widget/study-widget';
import { createNativeStudyWidgetBridge } from '@/infrastructure/media/native-study-widget';
import { parseStudyDeepLink } from '@/presentation/navigation/deep-link';

const materialUuid = '11111111-1111-4111-8111-111111111111';
const profileUuid = '22222222-2222-4222-8222-222222222222';
const vocabUuid = '33333333-3333-4333-8333-333333333333';

describe('parseStudyDeepLink', () => {
  it('parses allowlisted gstudy deep links cleanly', () => {
    expect(
      parseStudyDeepLink(
        `gstudy://reader?materialId=${materialUuid}&contentVersion=2&profileId=${profileUuid}`,
      ),
    ).toEqual({
      kind: 'reader',
      materialId: materialUuid,
      contentVersion: 2,
      profileId: profileUuid,
    });
    expect(parseStudyDeepLink('gstudy://review')).toEqual({ kind: 'review' });
    expect(
      parseStudyDeepLink(
        `gstudy://vocabulary?vocabularyId=${vocabUuid}&profileId=${profileUuid}`,
      ),
    ).toEqual({
      kind: 'vocabulary',
      vocabularyId: vocabUuid,
      profileId: profileUuid,
    });
    expect(parseStudyDeepLink('gstudy://library')).toEqual({ kind: 'library' });
    expect(parseStudyDeepLink('gstudy://today')).toEqual({ kind: 'today' });
  });

  it('rejects malformed schemes, unknown hosts, duplicate/unknown params, and bad IDs', () => {
    expect(parseStudyDeepLink('https://reader')).toBeNull();
    expect(parseStudyDeepLink('gstudy://settings')).toBeNull();
    expect(parseStudyDeepLink('gstudy://reader')).toBeNull();
    expect(
      parseStudyDeepLink('gstudy://reader?materialId=not-a-uuid'),
    ).toBeNull();
    expect(
      parseStudyDeepLink(
        `gstudy://reader?materialId=${materialUuid}&contentVersion=0`,
      ),
    ).toBeNull();
    expect(
      parseStudyDeepLink(
        `gstudy://reader?materialId=${materialUuid}&contentVersion=abc`,
      ),
    ).toBeNull();
    expect(
      parseStudyDeepLink(
        `gstudy://reader?materialId=${materialUuid}&materialId=${materialUuid}`,
      ),
    ).toBeNull();
    expect(
      parseStudyDeepLink(
        `gstudy://reader?materialId=${materialUuid}&autoplay=1`,
      ),
    ).toBeNull();
    expect(parseStudyDeepLink('gstudy://review?foo=bar')).toBeNull();
  });
});

describe('buildStudyWidgetSnapshot', () => {
  function makeCard(
    overrides: Partial<WidgetActiveCardInput>,
  ): WidgetActiveCardInput {
    return {
      id: 'card-1',
      vocabularyId: vocabUuid,
      senseId: 'sense-1',
      direction: 'targetToExplanation',
      dueAt: '2026-12-04T02:00:00.000Z',
      term: 'resilient',
      phonetic: '/rɪˈzɪljənt/',
      partOfSpeech: 'adj',
      meaning: 'able to recover quickly',
      example: 'She is remarkably resilient.',
      ...overrides,
    };
  }

  it('coalesces future due cards into 5-minute slots and resets reviewedTodayCount at local midnight', () => {
    const now = new Date('2026-12-04T22:30:00.000Z');
    const toLocalDayKey = (iso: string) => iso.slice(0, 10); // deterministic UTC day boundary
    const cards: WidgetActiveCardInput[] = [
      makeCard({ id: 'card-due-now', dueAt: '2026-12-04T21:00:00.000Z' }),
      makeCard({ id: 'card-due-1', dueAt: '2026-12-04T22:31:10.000Z' }),
      makeCard({ id: 'card-due-2', dueAt: '2026-12-04T22:34:50.000Z' }),
      makeCard({
        id: 'card-after-midnight',
        dueAt: '2026-12-05T01:02:00.000Z',
      }),
    ];

    const snapshot = buildStudyWidgetSnapshot({
      now,
      generationId: 'gen-1',
      revision: 1,
      privacyEpoch: 3,
      profileId: profileUuid,
      timeZone: 'UTC',
      uiLocale: 'vi',
      lockContentAllowed: false,
      dailyReviewGoal: 2,
      cards,
      reviewLogs: [
        { cardId: 'reviewed-1', reviewedAt: '2026-12-04T10:00:00.000Z' },
      ],
      reading: null,
      toLocalDayKey,
    });

    expect(snapshot.schemaVersion).toBe(1);
    expect(snapshot.reviewTimeline[0]).toMatchObject({
      effectiveAt: '2026-12-04T22:30:00.000Z',
      dueCount: 1,
      availableToStudyCount: 1, // dailyReviewGoal (2) - reviewedTodayCount (1) = 1
      reviewedTodayCount: 1,
      nextDueAt: '2026-12-04T22:31:10.000Z',
    });

    // card-due-1 & card-due-2 coalesce into 22:35:00 slot
    const slot2235 = snapshot.reviewTimeline.find(
      entry => entry.effectiveAt === '2026-12-04T22:35:00.000Z',
    );
    expect(slot2235).toMatchObject({
      dueCount: 3,
      availableToStudyCount: 1,
      reviewedTodayCount: 1,
    });

    // At 2026-12-05T00:00:00Z local midnight reset frees up daily goal capacity
    const midnightEntry = snapshot.reviewTimeline.find(
      entry => entry.effectiveAt === '2026-12-05T00:00:00.000Z',
    );
    expect(midnightEntry).toMatchObject({
      dueCount: 3,
      reviewedTodayCount: 0,
      availableToStudyCount: 2,
    });
  });

  it('picks deterministic vocabulary candidate prioritizing targetToExplanation and non-empty meaning', () => {
    const now = new Date('2026-12-04T10:00:00.000Z');
    const snapshot = buildStudyWidgetSnapshot({
      now,
      generationId: 'gen-2',
      revision: 1,
      privacyEpoch: 1,
      profileId: profileUuid,
      timeZone: 'UTC',
      uiLocale: 'en',
      lockContentAllowed: true,
      dailyReviewGoal: 10,
      cards: [
        makeCard({
          id: 'c-empty',
          vocabularyId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          dueAt: '2026-12-04T08:00:00.000Z',
          meaning: '   ',
        }),
        makeCard({
          id: 'c-reverse',
          vocabularyId: vocabUuid,
          senseId: 'sense-rev',
          direction: 'explanationToTarget',
          dueAt: '2026-12-04T09:00:00.000Z',
        }),
        makeCard({
          id: 'c-recog',
          vocabularyId: vocabUuid,
          senseId: 'sense-recog',
          direction: 'targetToExplanation',
          dueAt: '2026-12-04T09:00:00.000Z',
        }),
      ],
      reviewLogs: [],
      reading: null,
    });

    expect(snapshot.vocabularyTimeline[0].candidate?.senseId).toBe(
      'sense-recog',
    );
  });

  it('truncates Unicode codepoints without splitting surrogate pairs and enforces 512 KiB size cap', () => {
    const emojis = '🎓'.repeat(20);
    const truncated = truncateGraphemes(emojis, 6);
    expect(Array.from(truncated).length).toBe(6);
    expect(truncated.endsWith('…')).toBe(true);
    expect(truncated).toBe('🎓🎓🎓🎓🎓…');

    // Construct an oversized timeline that trips the 512 KiB limit
    const now = new Date('2026-12-04T00:00:00.000Z');
    const hugeCards: WidgetActiveCardInput[] = [];
    for (let i = 0; i < 550; i++) {
      hugeCards.push(
        makeCard({
          id: `card-${i}`,
          vocabularyId: `00000000-0000-4000-8000-${String(i).padStart(
            12,
            '0',
          )}`,
          dueAt: new Date(now.getTime() + (i + 1) * 5 * 60_000).toISOString(),
          meaning: 'M'.repeat(200),
          example: 'E'.repeat(2000),
        }),
      );
    }

    const snapshot = buildStudyWidgetSnapshot({
      now,
      generationId: 'gen-big',
      revision: 1,
      privacyEpoch: 1,
      profileId: profileUuid,
      timeZone: 'UTC',
      uiLocale: 'vi',
      lockContentAllowed: true,
      dailyReviewGoal: 100,
      cards: hugeCards,
      reviewLogs: [],
      reading: {
        materialId: materialUuid,
        contentVersion: 1,
        segmentId: 'seg-1',
        title: 'Title',
        segmentIndex: 0,
        totalSegments: 10,
        textPreview: 'T'.repeat(200),
      },
    });

    const bytes = Buffer.byteLength(JSON.stringify(snapshot), 'utf8');
    expect(bytes).toBeLessThanOrEqual(512 * 1024);
  });
});

describe('createNativeStudyWidgetBridge', () => {
  it('returns safe unsupported defaults when native bridge lacks widget methods', async () => {
    const bridge = createNativeStudyWidgetBridge(null);
    const privacy = await bridge.readPrivacy();
    expect(privacy).toEqual({
      supported: false,
      liveActivitySupported: false,
      liveActivityEnabled: false,
      liveActivityAuthorized: false,
      lockContentPersisted: false,
      runtimeGrantActive: false,
      lockContentAllowed: false,
      needsReconfirm: false,
      privacyEpoch: 0,
      appGroupAvailable: false,
    });
    expect(
      await bridge.publishSnapshot({
        schemaVersion: 1,
        generationId: 'g',
        revision: 1,
        privacyEpoch: 0,
        generatedAt: new Date().toISOString(),
        validUntil: new Date().toISOString(),
        profileId: profileUuid,
        timeZone: 'UTC',
        uiLocale: 'vi',
        lockContentAllowed: false,
        reviewTimeline: [],
        reading: null,
        vocabularyTimeline: [],
      }),
    ).toEqual({ published: false, appGroupAvailable: false });
  });
});
