import { Router } from "express";
import { randomInt } from "node:crypto";
import { db } from "../../db/index.js";
import { requireAuth } from "../../middleware/auth.middleware.js";

export const urlsRouter = Router();

const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const CODE_LENGTH = 7;
const MAX_INTENTOS = 5;

/** Genera un código corto aleatorio en base62. */
function generarCodigo(): string {
  let codigo = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    codigo += ALPHABET[randomInt(ALPHABET.length)];
  }
  return codigo;
}

// Columnas comunes de los listados, incluida una bandera `expired` calculada.
const COLUMNAS_LISTADO = `short_code, long_url, user_id, visits, created_at, expires_at,
  (expires_at IS NOT NULL AND expires_at <= datetime('now')) AS expired`;

// Sentencias preparadas (la tabla ya existe al importar el módulo `db`).
const insertar = db.prepare(
  "INSERT INTO urls (short_code, long_url, user_id, expires_at) VALUES (?, ?, ?, ?)",
);
const buscarDestino = db.prepare(
  `SELECT id, long_url,
    (expires_at IS NOT NULL AND expires_at <= datetime('now')) AS expirada
   FROM urls WHERE short_code = ?`,
);
const buscarDueno = db.prepare(
  "SELECT user_id FROM urls WHERE short_code = ?",
);
const incrementarVisitas = db.prepare(
  "UPDATE urls SET visits = visits + 1 WHERE short_code = ?",
);
const registrarClick = db.prepare("INSERT INTO clicks (url_id) VALUES (?)");
const eliminar = db.prepare("DELETE FROM urls WHERE short_code = ?");
const listarTodas = db.prepare(
  `SELECT ${COLUMNAS_LISTADO} FROM urls ORDER BY created_at DESC, id DESC`,
);
const listarPorUsuario = db.prepare(
  `SELECT ${COLUMNAS_LISTADO} FROM urls WHERE user_id = ? ORDER BY created_at DESC, id DESC`,
);
// Calcula un instante futuro en UTC (formato SQLite) a N días vista.
const calcularExpiracion = db.prepare("SELECT datetime('now', ?) AS d");

/**
 * Registra una visita de forma atómica: incrementa el contador legacy `visits`
 * e inserta un evento en `clicks` (base de las tendencias del dashboard).
 */
const registrarVisita = db.transaction((code: string, urlId: number) => {
  incrementarVisitas.run(code);
  registrarClick.run(urlId);
});

interface FilaDestino {
  id: number;
  long_url: string;
  expirada: number; // 0 | 1 (SQLite no tiene booleanos)
}
interface FilaDueno {
  user_id: number;
}
interface FilaExpiracion {
  d: string;
}
const MAX_DIAS_EXPIRACION = 3650; // ~10 años

// Alias personalizado: 3-32 caracteres, letras, números, guion o guion bajo.
const ALIAS_RE = /^[A-Za-z0-9_-]{3,32}$/;

/**
 * POST /urls  (protegida)
 * Recibe una URL larga, la asocia al usuario autenticado y devuelve un código.
 * Acepta un `alias` opcional para usar un código personalizado en vez de uno
 * aleatorio.
 */
urlsRouter.post("/urls", requireAuth, (req, res) => {
  const { url, alias, expiresInDays } = (req.body ?? {}) as {
    url?: unknown;
    alias?: unknown;
    expiresInDays?: unknown;
  };

  if (typeof url !== "string" || url.trim() === "") {
    res.status(400).json({
      error: "Bad Request",
      message: "Debes enviar una URL en el campo 'url'.",
    });
    return;
  }

  // Validación básica del formato.
  try {
    new URL(url);
  } catch {
    res.status(400).json({
      error: "Bad Request",
      message: "La URL proporcionada no es válida.",
    });
    return;
  }

  // Caducidad (opcional): número entero de días a partir de ahora.
  let expiresAt: string | null = null;
  if (expiresInDays !== undefined && expiresInDays !== null) {
    if (
      typeof expiresInDays !== "number" ||
      !Number.isInteger(expiresInDays) ||
      expiresInDays <= 0 ||
      expiresInDays > MAX_DIAS_EXPIRACION
    ) {
      res.status(400).json({
        error: "Bad Request",
        message: `'expiresInDays' debe ser un entero positivo (máx ${MAX_DIAS_EXPIRACION}).`,
      });
      return;
    }
    expiresAt = (
      calcularExpiracion.get(`+${expiresInDays} days`) as FilaExpiracion
    ).d;
  }

  const userId = req.user!.sub;

  // Alias personalizado (opcional): si viene, se usa como código tal cual.
  const aliasLimpio = typeof alias === "string" ? alias.trim() : "";
  if (aliasLimpio !== "") {
    if (!ALIAS_RE.test(aliasLimpio)) {
      res.status(400).json({
        error: "Bad Request",
        message:
          "El alias debe tener entre 3 y 32 caracteres: letras, números, guion o guion bajo.",
      });
      return;
    }
    try {
      insertar.run(aliasLimpio, url, userId, expiresAt);
      res.status(201).json({ shortCode: aliasLimpio, url, expiresAt });
      return;
    } catch (err) {
      if (err instanceof Error && err.message.includes("UNIQUE")) {
        res.status(409).json({
          error: "Conflict",
          message: "Ese alias ya está en uso, prueba con otro.",
        });
        return;
      }
      throw err;
    }
  }

  // Sin alias: genera un código único; reintenta si colisiona con el índice UNIQUE.
  for (let intento = 0; intento < MAX_INTENTOS; intento++) {
    const shortCode = generarCodigo();
    try {
      insertar.run(shortCode, url, userId, expiresAt);
      res.status(201).json({ shortCode, url, expiresAt });
      return;
    } catch (err) {
      const esColision =
        err instanceof Error && err.message.includes("UNIQUE");
      if (esColision && intento < MAX_INTENTOS - 1) continue;
      throw err; // otro error, o demasiadas colisiones: lo gestiona el errorHandler.
    }
  }
});

/**
 * DELETE /urls/:code  (protegida)
 * Borra una URL solo si pertenece al usuario autenticado.
 * 404 si no existe; 403 si es de otro usuario.
 */
urlsRouter.delete("/urls/:code", requireAuth, (req, res) => {
  const fila = buscarDueno.get(req.params.code) as FilaDueno | undefined;

  if (!fila) {
    res.status(404).json({ error: "Not Found", message: "La URL no existe." });
    return;
  }

  if (fila.user_id !== req.user!.sub) {
    res.status(403).json({
      error: "Forbidden",
      message: "No puedes borrar una URL que no es tuya.",
    });
    return;
  }

  eliminar.run(req.params.code);
  res.status(200).json({ message: "URL eliminada." });
});

/**
 * GET /urls  (pública)
 * Lista todas las URLs creadas.
 */
urlsRouter.get("/urls", (_req, res) => {
  res.status(200).json({ urls: listarTodas.all() });
});

/**
 * GET /urls/mine  (protegida)
 * Lista solo las URLs del usuario autenticado.
 */
urlsRouter.get("/urls/mine", requireAuth, (req, res) => {
  res.status(200).json({ urls: listarPorUsuario.all(req.user!.sub) });
});

/**
 * GET /:code  (pública)
 * Redirige del código corto a la URL original.
 * Si el código no existe, delega en el handler 404 global.
 */
urlsRouter.get("/:code", (req, res, next) => {
  const fila = buscarDestino.get(req.params.code) as FilaDestino | undefined;

  if (!fila) {
    next();
    return;
  }

  // Enlace caducado: no redirige ni cuenta visita.
  if (fila.expirada) {
    res.status(410).json({
      error: "Gone",
      message: "Este enlace ha caducado.",
    });
    return;
  }

  registrarVisita(req.params.code, fila.id);
  res.redirect(fila.long_url);
});
