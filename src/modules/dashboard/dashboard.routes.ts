import { Router } from "express";
import { db } from "../../db/index.js";
import { requireAuth } from "../../middleware/auth.middleware.js";

export const dashboardRouter = Router();

// Ventana temporal de las tendencias (últimos N días, en UTC).
const VENTANA_DIAS = 30;

/**
 * Totales agregados de las URLs del usuario. Se derivan del contador `visits`
 * (acumulado y autoritativo, incluye visitas previas a la tabla de eventos).
 * COALESCE evita nulls cuando el usuario aún no tiene URLs.
 */
const totalesPorUsuario = db.prepare(`
  SELECT
    COUNT(*)                                    AS total_urls,
    COALESCE(SUM(visits), 0)                    AS total_clicks,
    COALESCE(CAST(ROUND(AVG(visits)) AS INTEGER), 0) AS media_clicks_por_url,
    COALESCE(MAX(visits), 0)                    AS max_clicks
  FROM urls
  WHERE user_id = ?
`);

/**
 * Clics por día (solo días con actividad) de los últimos VENTANA_DIAS días,
 * calculados sobre eventos de la tabla `clicks`.
 */
const clicksPorDia = db.prepare(`
  SELECT date(c.clicked_at) AS dia, COUNT(*) AS clicks
  FROM clicks c
  JOIN urls u ON u.id = c.url_id
  WHERE u.user_id = ?
    AND c.clicked_at >= datetime('now', ?)
  GROUP BY dia
  ORDER BY dia ASC
`);

/** URLs nuevas por día (solo días con actividad) en la misma ventana. */
const urlsCreadasPorDia = db.prepare(`
  SELECT date(created_at) AS dia, COUNT(*) AS nuevas
  FROM urls
  WHERE user_id = ?
    AND created_at >= datetime('now', ?)
  GROUP BY dia
  ORDER BY dia ASC
`);

/** URLs del usuario para el detalle del panel (con bandera de caducidad). */
const urlsPorUsuario = db.prepare(`
  SELECT short_code, long_url, visits, created_at, expires_at,
    (expires_at IS NOT NULL AND expires_at <= datetime('now')) AS expired
  FROM urls
  WHERE user_id = ?
  ORDER BY created_at DESC, id DESC
`);

interface Totales {
  total_urls: number;
  total_clicks: number;
  media_clicks_por_url: number;
  max_clicks: number;
}

/**
 * GET /dashboard  (protegida)
 * Vista general del rendimiento de las URLs del usuario: totales agregados y
 * tendencias temporales (clics y URLs creadas por día) de los últimos 30 días.
 */
dashboardRouter.get("/dashboard", requireAuth, (req, res) => {
  const userId = req.user!.sub;
  const desde = `-${VENTANA_DIAS} days`;

  const totales = totalesPorUsuario.get(userId) as Totales;

  res.status(200).json({
    totales,
    tendencias: {
      clicks_por_dia: clicksPorDia.all(userId, desde),
      urls_creadas_por_dia: urlsCreadasPorDia.all(userId, desde),
    },
    urls: urlsPorUsuario.all(userId),
  });
});
