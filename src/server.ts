import express, { type Express } from "express";
import cors from "cors";
import { healthRouter } from "./modules/health/health.routes.js";
import { urlsRouter } from "./modules/urls/urls.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";

/**
 * Construye y configura la aplicación Express.
 * Se exporta la factoría (sin escuchar en un puerto) para poder
 * instanciar la app en los tests sin abrir sockets.
 */
export function createApp(): Express {
  const app = express();

  // CORS: permite que la SPA (otro origen) consuma la API. Configurable con
  // CORS_ORIGIN (coma-separado); por defecto abierto para desarrollo.
  const origin = process.env.CORS_ORIGIN?.split(",").map((o) => o.trim());
  app.use(cors(origin ? { origin } : undefined));

  app.use(express.json());

  // Módulos.
  // ⚠️ dashboardRouter DEBE ir antes que urlsRouter: este último registra el
  // comodín `GET /:code`, que capturaría `/dashboard` como si fuera un código.
  app.use(healthRouter);
  app.use(authRouter);
  app.use(dashboardRouter);
  app.use(urlsRouter);

  // Rutas no encontradas (debe ir tras todas las rutas).
  app.use(notFoundHandler);

  // Handler global de errores (debe ir el último de toda la cadena).
  app.use(errorHandler);

  return app;
}
