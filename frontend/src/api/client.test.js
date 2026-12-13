import { ApiError, createApiClient } from './client';

/** Builds a fetch Response-like object the client can read. */
function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function noContent() {
  return { ok: true, status: 204, json: async () => { throw new Error('no body'); } };
}

function setup(...responses) {
  const fetchImpl = vi.fn();
  responses.forEach((response) => fetchImpl.mockResolvedValueOnce(response));
  const onSessionExpired = vi.fn();
  const client = createApiClient({ fetchImpl, onSessionExpired });
  return { client, fetchImpl, onSessionExpired };
}

describe('api client', () => {
  it('sends JSON to /api with cookies included and returns the parsed body', async () => {
    const { client, fetchImpl } = setup(jsonResponse(201, { user: { id: 1 } }));

    const data = await client.post('/auth/register', { name: 'Asha' });

    expect(data).toEqual({ user: { id: 1 } });
    expect(fetchImpl).toHaveBeenCalledWith('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Asha' }),
      credentials: 'include',
    });
  });

  it('attaches the access token as a Bearer header once one is set', async () => {
    const { client, fetchImpl } = setup(jsonResponse(200, { events: [] }));
    client.setAccessToken('token-123');

    await client.get('/events');

    expect(fetchImpl.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer token-123' });
  });

  it('sends PATCH requests with a JSON body', async () => {
    const { client, fetchImpl } = setup(jsonResponse(200, { user: { id: 1, name: 'Asha' } }));

    await client.patch('/users/me', { name: 'Asha' });

    expect(fetchImpl).toHaveBeenCalledWith('/api/users/me', expect.objectContaining({ method: 'PATCH', body: '{"name":"Asha"}' }));
  });

  it('returns null for 204 No Content', async () => {
    const { client } = setup(noContent());

    await expect(client.delete('/events/4')).resolves.toBeNull();
  });

  it('throws an ApiError carrying the server message, field details and status', async () => {
    const { client } = setup(
      jsonResponse(400, { error: { message: 'Invalid input', details: { email: 'Email is required' } } }),
    );

    const error = await client.post('/auth/register', {}).catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.message).toBe('Invalid input');
    expect(error.details).toEqual({ email: 'Email is required' });
  });

  it('turns a network failure into a friendly ApiError with status 0', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const client = createApiClient({ fetchImpl });

    const error = await client.get('/events').catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(error.message).toMatch(/unable to reach the server/i);
  });

  describe('when the access token has expired', () => {
    it('refreshes the session once and retries the request with the new token', async () => {
      const { client, fetchImpl } = setup(
        jsonResponse(401, { error: { message: 'Token expired' } }),
        jsonResponse(200, { accessToken: 'fresh', user: { id: 1 } }),
        jsonResponse(200, { events: ['rock'] }),
      );
      client.setAccessToken('stale');

      const data = await client.get('/events');

      expect(data).toEqual({ events: ['rock'] });
      expect(fetchImpl.mock.calls[1][0]).toBe('/api/auth/refresh');
      expect(fetchImpl.mock.calls[2][1].headers).toEqual({ Authorization: 'Bearer fresh' });
      expect(client.getAccessToken()).toBe('fresh');
    });

    it('shares one refresh between requests that fail at the same time', async () => {
      const fetchImpl = vi.fn(async (url, options) => {
        if (url === '/api/auth/refresh') return jsonResponse(200, { accessToken: 'fresh', user: {} });
        return options.headers.Authorization === 'Bearer fresh'
          ? jsonResponse(200, { ok: true })
          : jsonResponse(401, { error: { message: 'Token expired' } });
      });
      const client = createApiClient({ fetchImpl });
      client.setAccessToken('stale');

      await Promise.all([client.get('/events'), client.get('/bookings/me')]);

      const refreshCalls = fetchImpl.mock.calls.filter(([url]) => url === '/api/auth/refresh');
      expect(refreshCalls).toHaveLength(1);
    });

    it('clears the token, reports the expired session and rethrows the 401 if refresh fails', async () => {
      const { client, onSessionExpired } = setup(
        jsonResponse(401, { error: { message: 'Token expired' } }),
        jsonResponse(401, { error: { message: 'Refresh token revoked' } }),
      );
      client.setAccessToken('stale');

      const error = await client.get('/events').catch((e) => e);

      expect(error.status).toBe(401);
      expect(client.getAccessToken()).toBeNull();
      expect(onSessionExpired).toHaveBeenCalledTimes(1);
    });
  });

  it('never tries to refresh when an /auth call itself returns 401', async () => {
    const { client, fetchImpl } = setup(
      jsonResponse(401, { error: { message: 'Invalid email or password' } }),
    );

    const error = await client.post('/auth/login', { email: 'a@b.c', password: 'x' }).catch((e) => e);

    expect(error.message).toBe('Invalid email or password');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
