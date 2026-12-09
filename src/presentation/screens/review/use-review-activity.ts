import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import type { StudyState } from '@/domain/entities/review/study';
import { reviewActivity } from '@/infrastructure/media/review-activity';

/** Projects committed session counts only. Backgrounding keeps the card; leaving this screen ends it.
 * Never publishes terms, meanings or deck titles, and never changes the study session itself.
 */
export function useReviewActivity(
  state: StudyState | null,
  focused: boolean,
  locale: string,
  scopeKey: string,
) {
  const sessionId = state?.session.id;
  // A mounted screen can outlive a workspace replacement. Never relabel an old session as the new owner.
  const ownership = useRef<{ sessionId: string; scopeKey: string } | null>(
    null,
  );
  if (sessionId && ownership.current?.sessionId !== sessionId)
    ownership.current = { sessionId, scopeKey };
  const visible = focused && ownership.current?.scopeKey === scopeKey;
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    if (!sessionId || !visible || !state) return;
    const publish = () => {
      reviewActivity.update({
        sessionId,
        reviewed: state.reviewed,
        total: state.totals,
        vietnamese: locale === 'vi',
        active:
          state.session.status === 'active' &&
          !!(state.current || state.waitingUntil),
      });
    };
    publish();
    // Refresh stale progress and re-check OS authorization after returning from Settings/background.
    const subscription = AppState.addEventListener('change', phase => {
      if (phase === 'active') publish();
    });
    return () => subscription.remove();
  }, [sessionId, visible, state, locale]);
  useEffect(() => {
    if (!sessionId || !visible) return;
    return () => {
      const snapshot = latest.current;
      reviewActivity.update({
        sessionId,
        reviewed: snapshot?.reviewed ?? 0,
        total: Math.max(snapshot?.totals ?? 0, snapshot?.reviewed ?? 0),
        vietnamese: false,
        active: false,
      });
    };
  }, [sessionId, visible]);
}
