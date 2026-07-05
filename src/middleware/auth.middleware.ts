import type { Request, Response, NextFunction } from "express";
import { verifyToken, type TokenPayload } from "../modules/auth/auth.service.js";

// Añade `req.user` al tipo Request de Express para las rutas protegidas.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

/**
 * Protege una ruta exigiendo un JWT válido en el header
 * `Authorization: Bearer <token>`.
 *
 * Si el token existe y es válido, adjunta su payload a `req.user` y continúa.
 * Si falta el header, el esquema no es Bearer, o el token es inválido/expirado,
 * responde 401 sin llegar al handler de la ruta.
 */
export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({
      error: "Unauthorized",
      message: "Falta el token de autenticación.",
    });
    return;
  }

  const token = header.slice("Bearer ".length).trim();

  try {
    req.user = verifyToken(token);
    next();
  } catch {
    res.status(401).json({
      error: "Unauthorized",
      message: "Token inválido o expirado.",
    });
  }
}
