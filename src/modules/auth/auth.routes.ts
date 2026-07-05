import { Router } from "express";
import { AuthError, login, register } from "./auth.service.js";

export const authRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

/**
 * POST /auth/register
 * Crea un usuario y devuelve { user, token }.
 * 400 si los datos son inválidos; 409 si el email ya está registrado.
 */
authRouter.post("/auth/register", (req, res) => {
  const { email, password, name } = (req.body ?? {}) as {
    email?: unknown;
    password?: unknown;
    name?: unknown;
  };

  if (typeof email !== "string" || !EMAIL_RE.test(email.trim())) {
    res.status(400).json({ error: "Bad Request", message: "El email no es válido." });
    return;
  }
  if (typeof password !== "string" || password.length < MIN_PASSWORD) {
    res.status(400).json({
      error: "Bad Request",
      message: `El password debe tener al menos ${MIN_PASSWORD} caracteres.`,
    });
    return;
  }
  if (typeof name !== "string" || name.trim() === "") {
    res.status(400).json({ error: "Bad Request", message: "El nombre es obligatorio." });
    return;
  }

  try {
    const result = register(email, password, name.trim());
    res.status(201).json(result);
  } catch (err) {
    if (err instanceof AuthError) {
      res.status(409).json({ error: "Conflict", message: err.message });
      return;
    }
    throw err; // otros errores → errorHandler global (500).
  }
});

/**
 * POST /auth/login
 * Verifica credenciales y devuelve { user, token }.
 * 400 si faltan datos; 401 si las credenciales son incorrectas.
 */
authRouter.post("/auth/login", (req, res) => {
  const { email, password } = (req.body ?? {}) as {
    email?: unknown;
    password?: unknown;
  };

  if (typeof email !== "string" || email.trim() === "" || typeof password !== "string" || password === "") {
    res.status(400).json({
      error: "Bad Request",
      message: "El email y el password son obligatorios.",
    });
    return;
  }

  try {
    const result = login(email, password);
    res.status(200).json(result);
  } catch (err) {
    if (err instanceof AuthError) {
      res.status(401).json({ error: "Unauthorized", message: err.message });
      return;
    }
    throw err; // otros errores → errorHandler global (500).
  }
});
