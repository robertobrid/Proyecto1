import { Router } from "express";

export const healthRouter = Router();

/**
 * GET /health
 * Comprueba que el servicio está operativo.
 */
healthRouter.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "snap",
    uptime: process.uptime(),
  });
});
