import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';

/** Reaktive Dexie-Abfrage (ohne Zusatzpaket) */
export function useLive<T>(fn: () => Promise<T> | T, deps: unknown[], initial: T): T {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    const sub = liveQuery(fn).subscribe({ next: (x) => setV(x as T), error: (e) => console.error(e) });
    return () => sub.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return v;
}
