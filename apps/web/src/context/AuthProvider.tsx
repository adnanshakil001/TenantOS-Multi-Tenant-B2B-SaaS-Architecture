import { hasPermission, type AuthMeResponse, type LoginInput, type LoginResponse } from '@tenantos/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ApiError,
  apiGet,
  apiPost,
  clearAccessToken,
  refreshAccessToken,
  setAccessToken,
  setAuthLostHandler,
} from '../lib/apiClient';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error';

export interface AuthContextValue {
  status: AuthStatus;
  session: AuthMeResponse | null;
  error: string | null;
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
  retry: () => Promise<void>;
  can: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function sessionErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0 || error.code === 'NETWORK_ERROR') {
      return 'Could not reach the TenantOS API. Check your connection and try again.';
    }
    if (error.status >= 500) {
      return 'The TenantOS API is temporarily unavailable. Try again in a moment.';
    }
    return error.message;
  }
  return 'Could not verify your session. Try again.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [session, setSession] = useState<AuthMeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attemptRef = useRef(0);

  const bootstrap = useCallback(async () => {
    const attempt = ++attemptRef.current;
    setStatus('loading');
    setError(null);

    try {
      const token = await refreshAccessToken();
      if (attempt !== attemptRef.current) return;

      if (!token) {
        setSession(null);
        setStatus('unauthenticated');
        return;
      }

      const me = await apiGet<AuthMeResponse>('/auth/me');
      if (attempt !== attemptRef.current) return;

      setSession(me);
      setStatus('authenticated');
    } catch (err) {
      if (attempt !== attemptRef.current) return;

      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        clearAccessToken();
        setSession(null);
        setStatus('unauthenticated');
        return;
      }

      setError(sessionErrorMessage(err));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void bootstrap();
    return () => {
      attemptRef.current += 1;
    };
  }, [bootstrap]);

  useEffect(() => {
    setAuthLostHandler(() => {
      setSession(null);
      setError(null);
      setStatus('unauthenticated');
    });
    return () => setAuthLostHandler(null);
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const result = await apiPost<LoginResponse>('/auth/login', input);
    attemptRef.current += 1;
    setAccessToken(result.accessToken);
    setError(null);

    try {
      const me = await apiGet<AuthMeResponse>('/auth/me');
      setSession(me);
      setStatus('authenticated');
    } catch (err) {
      clearAccessToken();
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiPost<void>('/auth/logout');
    } catch {
      // The local session must still end if the API is unreachable.
    } finally {
      clearAccessToken();
      setSession(null);
      setError(null);
      setStatus('unauthenticated');
    }
  }, []);

  const can = useCallback(
    (permission: string) => (session ? hasPermission(session.permissions, permission) : false),
    [session],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      error,
      login,
      logout,
      retry: bootstrap,
      can,
    }),
    [status, session, error, login, logout, bootstrap, can],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
