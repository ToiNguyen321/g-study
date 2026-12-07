import { localApp } from './local-app';
import { createStudyTracker } from '@/domain/analytics/tracker';

/** App-owned foreground tracker; native background intervals are intentionally unavailable in this version. */
export const studyActivity = createStudyTracker(
  segment =>
    localApp
      .analytics({
        ownerId: segment.ownerId,
        languageProfileId: segment.languageProfileId,
      })
      .saveSegment(segment),
  {
    monotonic: () => performance.now(),
    wall: () => new Date(),
    // Random UUIDs identify checkpoints, independently of identity or entitlement verification.
    id: () =>
      'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, marker => {
        const value = Math.floor(Math.random() * 16);
        return (marker === 'x' ? value : (value & 3) | 8).toString(16);
      }),
  },
);
