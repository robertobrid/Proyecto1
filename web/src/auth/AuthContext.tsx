import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, clearToken, getToken, setToken } from "../api/client";
import type { AuthResult, User } from "../types";

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => void;
}

const USER_KEY = "snap.user";

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredUser(): User | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Se considera sesión activa solo si hay token Y usuario guardados.
  const [user, setUser] = useState<User | null>(() =>
    getToken() ? readStoredUser() : null,
  );

  function persist(result: AuthResult) {
    setToken(result.token);
    localStorage.setItem(USER_KEY, JSON.stringify(result.user));
    setUser(result.user);
  }

  function logout() {
    clearToken();
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }

  async function login(email: string, password: string) {
    persist(await api<AuthResult>("/auth/login", { method: "POST", body: { email, password } }));
  }

  async function register(email: string, password: string, name: string) {
    persist(
      await api<AuthResult>("/auth/register", {
        method: "POST",
        body: { email, password, name },
      }),
    );
  }

  // Un 401 en cualquier petición cierra la sesión (token caducado o inválido).
  useEffect(() => {
    const onUnauthorized = () => {
      localStorage.removeItem(USER_KEY);
      setUser(null);
    };
    window.addEventListener("snap:unauthorized", onUnauthorized);
    return () => window.removeEventListener("snap:unauthorized", onUnauthorized);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, isAuthenticated: user !== null, login, register, logout }),
    [user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
