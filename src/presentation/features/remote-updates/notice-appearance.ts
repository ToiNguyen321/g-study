import type { UpdateNotice } from '@/domain/remote-updates/notices';
import type { IconName } from '@/presentation/components/icon';

/** Stable category cues shared by the transient banner and durable inbox. */
export const noticeIcons: Record<UpdateNotice['kind'], IconName> = {
  'learning-content': 'bookOpen',
  app: 'download',
  news: 'bell',
};
