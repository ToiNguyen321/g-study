import { useEffect, useState } from 'react';

/** Keep typing immediate; settle searches after 300 ms of inactivity. Clear restores results immediately, and replaced/unmounted queries cancel their timer. */
export function useDebouncedSearch(query: string) {
  const [settled, setSettled] = useState(query);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(query), 300);
    return () => clearTimeout(timer);
  }, [query]);
  return query === '' ? '' : settled;
}
