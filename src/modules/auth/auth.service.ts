import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { db } from "../../db/index.js";

/**
 * Secreto para firmar los JWT. Configurable con JWT_SECRET; el valor por
 * defecto solo es apto para desarrollo/tests, NUNCA para producción.
 */
const JWT_SECRET = process.env.JWT_SECRET ?? "dev-secret-cambia-esto-en-produccion";
const JWT_EXPIRES_IN = "24h";
const SALT_ROUNDS = 10;

/** Error de dominio de autenticación (credenciales, duplicados, etc.). */
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

interface UserRow {
  id: number;
  email: string;
  password_hash: string;
  name: string;
}

/** Representación pública de un usuario (sin el hash del password). */
export interface PublicUser {
  id: number;
  email: string;
  name: string;
}

/** Resultado de un registro o login: usuario público + token. */
export interface AuthResult {
  user: PublicUser;
  token: string;
}

/** Contenido verificado de un JWT emitido por este servicio. */
export interface TokenPayload {
  sub: number;
  email: string;
}

const insertarUsuario = db.prepare(
  "INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)",
);
const buscarPorEmail = db.prepare(
  "SELECT id, email, password_hash, name FROM users WHERE email = ?",
);

/** Normaliza el email (recorta espacios y pasa a minúsculas). */
function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Firma un JWT con caducidad de 24 horas. */
function firmarToken(user: { id: number; email: string }): string {
  return jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
}

/**
 * Registra un usuario: hashea el password, lo guarda y devuelve el usuario
 * público junto con un JWT. Lanza AuthError si el email ya existe.
 */
export function register(email: string, password: string, name: string): AuthResult {
  const emailNormalizado = normalizarEmail(email);
  const passwordHash = bcrypt.hashSync(password, SALT_ROUNDS);

  try {
    const info = insertarUsuario.run(emailNormalizado, passwordHash, name);
    const user: PublicUser = {
      id: Number(info.lastInsertRowid),
      email: emailNormalizado,
      name,
    };
    return { user, token: firmarToken(user) };
  } catch (err) {
    if (err instanceof Error && err.message.includes("UNIQUE")) {
      throw new AuthError("Ya existe un usuario con ese email.");
    }
    throw err;
  }
}

/**
 * Verifica las credenciales y devuelve el usuario público junto con un JWT.
 * Lanza AuthError si el email no existe o el password no coincide.
 * El mensaje es genérico a propósito para no revelar cuál de los dos falló.
 */
export function login(email: string, password: string): AuthResult {
  const emailNormalizado = normalizarEmail(email);
  const fila = buscarPorEmail.get(emailNormalizado) as UserRow | undefined;

  if (!fila || !bcrypt.compareSync(password, fila.password_hash)) {
    throw new AuthError("Credenciales inválidas.");
  }

  const user: PublicUser = { id: fila.id, email: fila.email, name: fila.name };
  return { user, token: firmarToken(user) };
}

/**
 * Verifica un JWT y devuelve su payload.
 * Lanza (JsonWebTokenError / TokenExpiredError) si el token es inválido,
 * está expirado o su firma no coincide.
 */
export function verifyToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload;
  return { sub: Number(decoded.sub), email: decoded.email as string };
}
