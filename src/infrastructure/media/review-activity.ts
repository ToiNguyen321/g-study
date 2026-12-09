import { Platform } from 'react-native';
import nativeMedia from '@/specs/NativeGStudyMedia';

export type ReviewActivityProgress = {
  sessionId: string;
  reviewed: number;
  total: number;
  vietnamese: boolean;
  active: boolean;
};
export type ReviewActivityStatus =
  | 'started'
  | 'updated'
  | 'ended'
  | 'unavailable'
  | 'unsupported'
  | 'dismissed'
  | 'background'
  | 'invalid';

/** Serializes ActivityKit mutations, including cleanup, so a late start cannot outlive an exit.
 * Optional presentation only: unsupported binaries/errors never roll back committed review work.
 */
export function createReviewActivity(
  sync = Platform.OS === 'ios' ? nativeMedia?.reviewActivitySync : undefined,
) {
  let tail: Promise<ReviewActivityStatus> = Promise.resolve('unsupported');
  return {
    update(progress: ReviewActivityProgress): Promise<ReviewActivityStatus> {
      tail = tail.then(async () => {
        if (!sync) return 'unsupported';
        try {
          const status = await sync(JSON.stringify(progress));
          switch (status) {
            case 'started':
            case 'updated':
            case 'ended':
            case 'dismissed':
            case 'background':
            case 'invalid':
            case 'unsupported':
              return status;
            default:
              return 'unavailable';
          }
        } catch {
          return 'unavailable';
        }
      });
      return tail;
    },
  };
}
export const reviewActivity = createReviewActivity();
