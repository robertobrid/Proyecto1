import type { Url } from "../types";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";
const TOKEN_KEY = "snap.token";

/** URL pública de un código corto (para copiar/compartir). */
export function shortUrl(code: string): string {
  return `${API_URL}/${code}`;
}

/** Fila cruda de la API (GET /urls, /urls/mine, /dashboard). */
interface RawUrl {
  short_code: string;
  long_url: string;
  visits: number;
  created_at: string;
  expires_at: string | null;
  expired: number;
  user_id?: number;
}

/** Normaliza una fila cruda de la API al tipo interno `Url`. */
export function normalizeUrl(row: RawUrl): Url {
  return {
    shortCode: row.short_code,
    longUrl: row.long_url,
    visits: row.visits,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    expired: row.expired === 1,
    userId: row.user_id,
  };
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

/** Error de API con el status HTTP y el mensaje del backend. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  auth?: boolean;
}

/**
 * Wrapper de fetch: prefija la baseURL, añade el header Bearer cuando `auth` es
 * true y normaliza los errores. Un 401 limpia el token y dispara un evento
 * global para que la app redirija a login.
 */
export async function api<T>(
  path: string,
  { method = "GET", body, auth = false }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401) {
    clearToken();
    window.dispatchEvent(new Event("snap:unauthorized"));
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);

  if (!res.ok) {
    const message =
      (data as { message?: string } | null)?.message ??
      `Error ${res.status}`;
    throw new ApiError(res.status, message);
  }

  return data as T;
}
