import { useCallback, useEffect, useRef, useState } from 'react';
import { useApiClient } from '../auth/AuthContext';

/**
 * Loads `path` from the API and keeps it in sync when `path` changes.
 *
 * Returns { status: 'loading' | 'ready' | 'error', data, error, reload, refresh, setData }:
 * - reload(): show the loading state and fetch again (e.g. "Try again")
 * - refresh(): fetch again quietly, keeping the current data on screen
 * - setData(update): apply a local change after a successful mutation
 *
 * Only the newest request may update the state, so a slow response for an old
 * path can never overwrite a newer one.
 */
export function useApiQuery(path) {
  const client = useApiClient();
  const [state, setState] = useState({ path: null, status: 'loading', data: null, error: '' });
  const latestRequest = useRef(0);

  const refresh = useCallback(() => {
    const requestId = ++latestRequest.current;
    return client
      .get(path)
      .then(
        (data) => ({ status: 'ready', data, error: '' }),
        (error) => ({ status: 'error', data: null, error: error.message }),
      )
      .then((next) => {
        if (requestId === latestRequest.current) setState({ path, ...next });
      });
  }, [client, path]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const reload = useCallback(() => {
    setState((current) => ({ ...current, status: 'loading' }));
    refresh();
  }, [refresh]);

  const setData = useCallback((update) => setState((current) => ({ ...current, data: update(current.data) })), []);

  // Data loaded for a previous path is not shown as if it answered the new one.
  const status = state.path === path ? state.status : 'loading';
  return { status, data: state.data, error: state.error, reload, refresh, setData };
}
