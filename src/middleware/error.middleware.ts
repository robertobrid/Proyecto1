import type { Request, Response, NextFunction } from "express";

/**
 * Handler para rutas no encontradas.
 * Debe montarse DESPUÉS de todas las rutas: si ninguna ha respondido,
 * la petición cae aquí y se responde con 404.
 */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: "Not Found",
    message: `La ruta ${req.method} ${req.originalUrl} no existe`,
  });
}

/**
 * Handler global de errores.
 * Captura cualquier excepción no manejada en la cadena de middlewares/rutas
 * y responde con 500 sin exponer detalles internos.
 *
 * En desarrollo (NODE_ENV !== "production") se incluye el mensaje del error
 * para facilitar la depuración; en producción se devuelve un mensaje genérico.
 *
 * Los cuatro parámetros (incluido `next`) son obligatorios para que Express
 * lo reconozca como middleware de error, aunque `next` no se utilice.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Registro interno del error real para diagnóstico del servidor.
  console.error(err);

  // Si las cabeceras ya se enviaron, delegamos en el handler por defecto de Express.
  if (res.headersSent) {
    _next(err);
    return;
  }

  const isDevelopment = process.env.NODE_ENV !== "production";
  const message =
    isDevelopment && err instanceof Error
      ? err.message
      : "Ha ocurrido un error inesperado";

  res.status(500).json({
    error: "Internal Server Error",
    message,
  });
}
