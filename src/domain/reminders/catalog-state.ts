import bundled from '@/assets/study-reminders/reminder-content.vi.json';
export type ReminderCatalog = typeof bundled;
let active = bundled;
const listeners = new Set<() => void>();
/** Single presentation catalog owner; notification business metadata always remains pinned to the bundled contract. */
export const reminderCatalogChanges = {
  current: () => active,
  activate(catalog: ReminderCatalog) {
    if (active === catalog) return;
    active = catalog;
    listeners.forEach(listener => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
