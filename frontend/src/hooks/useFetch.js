import { useCallback, useEffect, useRef, useState } from 'react';
import api, { getErrorMessage } from '../services/api';

/** GET a URL (or run a loader fn) and track loading / error state. */
export default function useFetch(urlOrFn, deps = [], { skip = false } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(!skip);
  const [error, setError] = useState(null);
  const reqId = useRef(0);

  const run = useCallback(async (silent = false) => {
    if (skip) return;
    const id = ++reqId.current;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = typeof urlOrFn === 'function' ? await urlOrFn() : (await api.get(urlOrFn)).data;
      if (id === reqId.current) setData(res);
    } catch (err) {
      if (id === reqId.current) setError(getErrorMessage(err));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, skip]);

  useEffect(() => {
    run();
  }, [run]);

  // refetch/refresh always load the CURRENT url. Callers often keep them in timers or socket handlers; a stale
  // copy would fetch the previous url (e.g. the tab the user just left) and, being the newest request, win.
  const runRef = useRef(run);
  runRef.current = run;
  const refetch = useCallback((silent) => runRef.current(silent), []);
  const refresh = useCallback(() => runRef.current(true), []);

  return { data, setData, loading, error, refetch, refresh };
}
