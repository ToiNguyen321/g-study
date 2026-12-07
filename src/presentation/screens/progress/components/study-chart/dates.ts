/** Interpret analytics day keys as local dates so midnight never shifts into another day. */
export function localDate(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export const shortDay = new Intl.DateTimeFormat('vi-VN', {
  day: 'numeric',
  month: 'numeric',
});
export const monthAndYear = new Intl.DateTimeFormat('vi-VN', {
  month: 'long',
  year: 'numeric',
});
export const fullDay = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long' });
