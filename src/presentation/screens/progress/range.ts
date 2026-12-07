import { createContext, useContext } from 'react';
import type { AnalyticsRange } from '@/domain/analytics/analytics';

export const ProgressRangeContext = createContext<{
  range: AnalyticsRange;
  setRange: (range: AnalyticsRange) => void;
} | null>(null);

/** The period is shared by all four routes under Progress. */
export function useProgressRange() {
  const context = useContext(ProgressRangeContext);
  if (!context) throw new Error('Progress range is unavailable.');
  return context;
}
