/**
 * Thin wrapper around fetch for the Evently API.
 *
 * - The access token lives in memory only (never localStorage), as the backend expects.
 * - The refresh token is an httpOnly cookie the browser sends to /api/auth itself.
 * - On a 401 the client refreshes the session once (shared by concurrent requests)
 *   and retries; if that fails the session is over and onSessionExpired is called.
 */

const BASE_URL = '/api';

/** An error response from the API, in the backend's { error: { message, details } } shape. */
export class ApiError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function createApiClient({ fetchImpl = (...args) => fetch(...args), onSessionExpired } = {}) {
  let accessToken = null;
  let refreshInFlight = null;
  let sessionExpiredHandler = onSessionExpired;

  async function send(method, path, body) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    const options = { method, headers, credentials: 'include' };
    if (body !== undefined) options.body = JSON.stringify(body);

    let response;
    try {
      response = await fetchImpl(`${BASE_URL}${path}`, options);
    } catch {
      throw new ApiError(0, 'Unable to reach the server. Check your connection and try again.');
    }

    if (response.status === 204) return null;
    const data = await readJson(response);
    if (response.ok) return data;

    const error = data?.error;
    throw new ApiError(response.status, error?.message || 'Something went wrong', error?.details ?? null);
  }

  /** Gets a new access token from the refresh cookie. Concurrent callers share one request. */
  function refreshSession() {
    if (!refreshInFlight) {
      refreshInFlight = send('POST', '/auth/refresh')
        .then((data) => {
          accessToken = data.accessToken;
          return data;
        })
        .finally(() => {
          refreshInFlight = null;
        });
    }
    return refreshInFlight;
  }

  async function request(method, path, body) {
    try {
      return await send(method, path, body);
    } catch (error) {
      // Auth endpoints report their own 401s (wrong password, bad refresh token).
      const canRefresh = error instanceof ApiError && error.status === 401 && !path.startsWith('/auth/');
      if (!canRefresh) throw error;

      try {
        await refreshSession();
      } catch {
        accessToken = null;
        sessionExpiredHandler?.();
        throw error;
      }
      return send(method, path, body);
    }
  }

  return {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    put: (path, body) => request('PUT', path, body),
    patch: (path, body) => request('PATCH', path, body),
    delete: (path) => request('DELETE', path),
    refreshSession,
    getAccessToken: () => accessToken,
    setAccessToken: (token) => {
      accessToken = token;
    },
    setSessionExpiredHandler: (handler) => {
      sessionExpiredHandler = handler;
    },
  };
}

/** The app-wide client instance. */
export const api = createApiClient();
