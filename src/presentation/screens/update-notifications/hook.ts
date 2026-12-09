import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { UpdateNotice } from '@/domain/remote-updates/notices';
import { useUpdateNotices } from '@/presentation/features/remote-updates/use-notices';
import { openUpdateDestination } from '@/presentation/features/remote-updates/destination';

export function useNotifications() {
  const model = useUpdateNotices(),
    navigation = useNavigation();
  const [filter, setFilter] = useState<UpdateNotice['kind'] | null>(null);
  return {
    ...model,
    filter,
    setFilter,
    items: model.notices.filter(n => !filter || n.kind === filter),
    async open(notice: UpdateNotice) {
      if (!(await model.read(notice.id))) return;
      openUpdateDestination(navigation, notice.kind);
    },
  };
}
