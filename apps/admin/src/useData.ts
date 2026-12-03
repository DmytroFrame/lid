import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

/** Loads `path` and exposes a reload function; errors other than 401 are shown by the page. */
export function useData<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(() => {
    setLoading(true);
    api<T>(path).then(
      (d) => {
        setData(d);
        setError(null);
        setLoading(false);
      },
      (e: Error) => {
        setError(e.message);
        setLoading(false);
      },
    );
  }, [path]);
  useEffect(reload, [reload]);
  return { data, error, loading, reload };
}

