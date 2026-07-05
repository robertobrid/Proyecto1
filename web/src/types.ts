export interface User {
  id: number;
  email: string;
  name: string;
}

export interface AuthResult {
  user: User;
  token: string;
}

/** URL normalizada (unifica el `shortCode`/`short_code` de la API). */
export interface Url {
  shortCode: string;
  longUrl: string;
  visits: number;
  createdAt: string;
  expiresAt: string | null;
  expired: boolean;
  userId?: number;
}

/** Forma cruda de una URL tal como la devuelven GET /urls y GET /urls/mine. */
export interface UrlRow {
  short_code: string;
  long_url: string;
  user_id: number;
  visits: number;
  created_at: string;
  expires_at: string | null;
  expired: number; // 0 | 1
}

export interface DashboardTotales {
  total_urls: number;
  total_clicks: number;
  media_clicks_por_url: number;
  max_clicks: number;
}

export interface Dashboard {
  totales: DashboardTotales;
  tendencias: {
    clicks_por_dia: { dia: string; clicks: number }[];
    urls_creadas_por_dia: { dia: string; nuevas: number }[];
  };
  urls: {
    short_code: string;
    long_url: string;
    visits: number;
    created_at: string;
    expires_at: string | null;
    expired: number; // 0 | 1
  }[];
}
