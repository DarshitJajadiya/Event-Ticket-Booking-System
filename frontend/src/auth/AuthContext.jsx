/**
 * Who is signed in, and the actions that change it.
 *
 * On load the session is restored from the refresh cookie (status "loading" until
 * that settles). The access token itself stays inside the API client.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

const SIGNED_OUT = { status: 'anonymous', user: null };

export function AuthProvider({ client = api, children }) {
  const [session, setSession] = useState({ status: 'loading', user: null });

  useEffect(() => {
    let active = true;
    client.setSessionExpiredHandler(() => setSession(SIGNED_OUT));
    // The client shares one in-flight refresh, so StrictMode's double effect is harmless.
    client
      .refreshSession()
      .then(({ user }) => active && setSession({ status: 'authenticated', user }))
      .catch(() => active && setSession(SIGNED_OUT));
    return () => {
      active = false;
      client.setSessionExpiredHandler(undefined);
    };
  }, [client]);

  const login = useCallback(
    async ({ email, password }) => {
      const { accessToken, user } = await client.post('/auth/login', { email, password });
      client.setAccessToken(accessToken);
      setSession({ status: 'authenticated', user });
      return user;
    },
    [client],
  );

  // Registration returns no token, so sign the new user in straight away.
  const register = useCallback(
    async ({ name, email, password }) => {
      await client.post('/auth/register', { name, email, password });
      return login({ email, password });
    },
    [client, login],
  );

  // Signing out locally must always work, even if the server cannot be reached.
  const logout = useCallback(async () => {
    try {
      await client.post('/auth/logout');
    } catch {
      // The refresh cookie expires on its own; nothing else to do.
    } finally {
      client.setAccessToken(null);
      setSession(SIGNED_OUT);
    }
  }, [client]);

  /** Changes the signed-in user's name. The email cannot be changed. */
  const updateProfile = useCallback(
    async ({ name }) => {
      const { user } = await client.patch('/users/me', { name });
      setSession({ status: 'authenticated', user });
      return user;
    },
    [client],
  );

  /**
   * Changes the password. The server signs out every other session and starts a
   * new one here, so the new access token replaces the old one.
   */
  const changePassword = useCallback(
    async ({ currentPassword, newPassword }) => {
      const { accessToken, user } = await client.put('/users/me/password', { currentPassword, newPassword });
      client.setAccessToken(accessToken);
      setSession({ status: 'authenticated', user });
      return user;
    },
    [client],
  );

  const value = useMemo(
    () => ({ ...session, client, login, register, logout, updateProfile, changePassword }),
    [session, client, login, register, logout, updateProfile, changePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}

/** The API client the signed-in session uses (a fake one in tests). */
export function useApiClient() {
  return useAuth().client;
}
