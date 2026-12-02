import { useMemo } from 'react';
import type { ReactNode } from 'react';

import type { TranslationKey } from '@/locales/i18n';
import { OverlayProvider } from '@/presentation/components/overlay-host';
import { useOverlays } from '@/presentation/components/overlay-host/hook';

type Message = {
  messageKey: TranslationKey;
  tone?: 'info' | 'success' | 'error';
};

/** Compatibility adapter for callers of the earlier translated feedback API. */
export function useFeedback() {
  const { showToast, dismissToast } = useOverlays();

  return useMemo(
    () => ({
      show: ({ messageKey, tone }: Message) => {
        showToast(messageKey, { tone });
      },
      dismiss: dismissToast,
    }),
    [showToast, dismissToast],
  );
}

/** Hosts translated feedback for isolated trees. The app uses OverlayProvider directly. */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  return <OverlayProvider>{children}</OverlayProvider>;
}
