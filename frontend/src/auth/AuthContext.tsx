import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { api, clearTokens, hasTokens, isNetworkError, setAuthFailureHandler, setTokens } from "../api/client";
import type { Me, SignupPayload } from "../api/types";
import { clearPersistedCache } from "../lib/queryClient";

const ME_KEY = "eventgate.me";

function readCachedMe(): Me | null {
  try {
    const raw = localStorage.getItem(ME_KEY);
    return raw ? (JSON.parse(raw) as Me) : null;
  } catch {
    return null;
  }
}

interface AuthState {
  user: Me | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<Me>;
  signup: (payload: SignupPayload) => Promise<Me>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // The cached profile lets a staff member reopen the app with no signal and keep scanning.
  const [user, setUser] = useState<Me | null>(() => (hasTokens() ? readCachedMe() : null));
  const [loading, setLoading] = useState<boolean>(() => hasTokens() && readCachedMe() === null);

  const storeUser = useCallback((me: Me | null) => {
    setUser(me);
    if (me) localStorage.setItem(ME_KEY, JSON.stringify(me));
    else localStorage.removeItem(ME_KEY);
  }, []);

  const logout = useCallback(() => {
    clearTokens();
    storeUser(null);
    clearPersistedCache();
  }, [storeUser]);

  useEffect(() => {
    setAuthFailureHandler(logout);
  }, [logout]);

  // Revalidate the session in the background.
  useEffect(() => {
    if (!hasTokens()) return;
    let cancelled = false;
    api
      .me()
      .then((me) => {
        if (!cancelled) storeUser(me);
      })
      .catch((e: unknown) => {
        if (!cancelled && !isNetworkError(e)) logout();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [logout, storeUser]);

  const login = useCallback(
    async (username: string, password: string) => {
      const pair = await api.login(username, password);
      setTokens(pair.access, pair.refresh);
      try {
        const me = await api.me();
        storeUser(me);
        return me;
      } catch (e) {
        clearTokens();
        throw e;
      }
    },
    [storeUser],
  );

  const signup = useCallback(
    async (payload: SignupPayload) => {
      await api.signup(payload);
      return login(payload.username, payload.password);
    },
    [login],
  );

  const value = useMemo(() => ({ user, loading, login, signup, logout }), [user, loading, login, signup, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
