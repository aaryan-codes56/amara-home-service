import { useCallback, useEffect, useState } from 'react';
import { request } from './api';
import { useSession } from './session-context';

/**
 * Loads a path and reloads when it changes. A slow earlier response can never
 * replace a newer one, because the earlier request is cancelled first.
 * Pass null to wait. The last data stays visible while the next is loading.
 */
export function useApi(path, { signedIn = false, refreshEvery = 0 } = {}) {
  const { getToken } = useSession();
  const [state, setState] = useState({ path: null, data: null, error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    (async () => {
      try {
        const token = signedIn ? await getToken() : undefined;
        const data = await request(path, { token, signal: controller.signal });
        if (!controller.signal.aborted) setState({ path, data, error: null });
      } catch (error) {
        // A failed refresh keeps what is already on screen.
        if (!controller.signal.aborted) setState((old) => ({ path, data: old.path === path && refreshEvery ? old.data : null, error }));
      }
    })();
    return () => controller.abort();
  }, [path, signedIn, getToken, version, refreshEvery]);

  // Checks for news while the tab is in view, and straight away on returning to it.
  useEffect(() => {
    if (!path || !refreshEvery) return undefined;
    const check = () => document.visibilityState === 'visible' && setVersion((v) => v + 1);
    const timer = setInterval(check, refreshEvery);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [path, refreshEvery]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data: state.data, error: state.error, loading: Boolean(path) && state.path !== path, reload };
}
