import type { DashboardError } from '@/domain/entities/dashboard/dashboard';
import type { TranslationKey } from '@/locales/i18n';

const labels = {
  storage: 'dashboard.error.storage',
  notFound: 'dashboard.error.notFound',
} satisfies Record<DashboardError['code'], TranslationKey>;

export function dashboardErrorKey(error: DashboardError): TranslationKey {
  return labels[error.code];
}
