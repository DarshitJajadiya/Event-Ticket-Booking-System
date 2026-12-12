import { act, renderHook, waitFor } from '@testing-library/react';
import { AuthProvider } from '../auth/AuthContext';
import { signedInClient } from '../test/utils';
import { useApiQuery } from './useApiQuery';

function renderQuery(client, initialPath) {
  const wrapper = ({ children }) => <AuthProvider client={client}>{children}</AuthProvider>;
  return renderHook(({ path }) => useApiQuery(path), { wrapper, initialProps: { path: initialPath } });
}

function deferred() {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
}

describe('useApiQuery', () => {
  it('loads the path and exposes the data', async () => {
    const client = signedInClient();
    client.get.mockResolvedValue({ events: ['rock'] });
    const { result } = renderQuery(client, '/events');

    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.data).toEqual({ events: ['rock'] });
  });

  it('ignores a slow response for a path that has since changed', async () => {
    const client = signedInClient();
    const slow = deferred();
    client.get.mockImplementation((path) => (path === '/events' ? slow.promise : Promise.resolve({ events: ['jazz'] })));
    const { result, rerender } = renderQuery(client, '/events');

    rerender({ path: '/events/search?name=jazz' });
    await waitFor(() => expect(result.current.data).toEqual({ events: ['jazz'] }));
    await act(async () => slow.resolve({ events: ['rock'] }));

    expect(result.current.data).toEqual({ events: ['jazz'] });
  });

  it('shows the loading state while a new path loads', async () => {
    const client = signedInClient();
    const next = deferred();
    client.get.mockResolvedValueOnce({ events: [] }).mockReturnValueOnce(next.promise);
    const { result, rerender } = renderQuery(client, '/events');
    await waitFor(() => expect(result.current.status).toBe('ready'));

    rerender({ path: '/events/search?name=x' });

    expect(result.current.status).toBe('loading');
  });

  it('reports errors and can reload', async () => {
    const client = signedInClient();
    client.get.mockRejectedValueOnce(new Error('Server down')).mockResolvedValueOnce({ events: [] });
    const { result } = renderQuery(client, '/events');
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBe('Server down');

    act(() => result.current.reload());

    await waitFor(() => expect(result.current.status).toBe('ready'));
  });

  it('applies local updates with setData', async () => {
    const client = signedInClient();
    client.get.mockResolvedValue({ events: [1, 2] });
    const { result } = renderQuery(client, '/events');
    await waitFor(() => expect(result.current.status).toBe('ready'));

    act(() => result.current.setData((data) => ({ events: data.events.filter((n) => n !== 1) })));

    expect(result.current.data).toEqual({ events: [2] });
  });
});
