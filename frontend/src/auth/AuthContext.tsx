import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type AuthUser = {
  id: number;
  username: string;
  employeeName: string;
  roleName: string;
  isAdmin: boolean;
  canApprove: boolean;
};

type AuthState = {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
};

const TOKEN_KEY = "shoeberry.token";
const Ctx = createContext<AuthState>({} as AuthState);
export const useAuth = () => useContext(Ctx);

// Authenticated fetch helper: attaches the stored Bearer token.
export function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = new Headers(init.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(input, { ...init, headers });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [loading, setLoading] = useState(true);

  // On mount (or token change), validate the token against the backend.
  useEffect(() => {
    let live = true;
    if (!token) { setUser(null); setLoading(false); return; }
    setLoading(true);
    authFetch("/api/auth/me")
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => { if (live) setUser(d.user); })
      .catch(() => { if (live) { localStorage.removeItem(TOKEN_KEY); setToken(null); setUser(null); } })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [token]);

  const login = useCallback(async (username: string, password: string) => {
    const r = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Login failed.");
    localStorage.setItem(TOKEN_KEY, d.token);
    setToken(d.token);
    setUser(d.user);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, token, loading, login, logout }), [user, token, loading, login, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
