import { beforeEach, describe, expect, it } from "vitest";
import jwt from "jsonwebtoken";
import { AuthError, login, register } from "../src/modules/auth/auth.service.js";
import { db } from "../src/db/index.js";

// BD en memoria compartida: limpiamos los usuarios antes de cada test.
beforeEach(() => {
  db.exec("DELETE FROM users");
});

describe("auth.service - register", () => {
  it("registra un usuario y devuelve un JWT válido que expira en 24h", () => {
    const { user, token } = register("nuevo@example.com", "secreta123", "Ana");

    expect(typeof token).toBe("string");
    expect(user).toEqual({ id: expect.any(Number), email: "nuevo@example.com", name: "Ana" });

    const payload = jwt.decode(token) as jwt.JwtPayload;
    expect(payload.email).toBe("nuevo@example.com");
    expect(payload.sub).toBeDefined();
    // exp - iat debe ser exactamente 24h (86400 segundos).
    expect(payload.exp! - payload.iat!).toBe(24 * 60 * 60);

    // El usuario quedó persistido y el password NO se guarda en claro.
    const fila = db
      .prepare("SELECT email, password_hash FROM users WHERE email = ?")
      .get("nuevo@example.com") as { email: string; password_hash: string };
    expect(fila.email).toBe("nuevo@example.com");
    expect(fila.password_hash).not.toBe("secreta123");
  });

  it("normaliza el email a minúsculas al registrar", () => {
    register("Mixto@Example.com", "secreta123", "Beto");

    const fila = db
      .prepare("SELECT email FROM users")
      .get() as { email: string };
    expect(fila.email).toBe("mixto@example.com");
  });

  it("falla si el email ya existe (incluso con distinta capitalización)", () => {
    register("dup@example.com", "secreta123", "Uno");

    expect(() => register("DUP@example.com", "otra456", "Dos")).toThrow(AuthError);
    // No debe haberse creado un segundo registro.
    const total = db.prepare("SELECT COUNT(*) AS n FROM users").get() as {
      n: number;
    };
    expect(total.n).toBe(1);
  });
});

describe("auth.service - login", () => {
  beforeEach(() => {
    register("user@example.com", "correcta123", "Carla");
  });

  it("inicia sesión con credenciales correctas y devuelve un JWT", () => {
    const { user, token } = login("user@example.com", "correcta123");

    expect(user.email).toBe("user@example.com");
    const payload = jwt.decode(token) as jwt.JwtPayload;
    expect(payload.email).toBe("user@example.com");
    expect(payload.exp! - payload.iat!).toBe(24 * 60 * 60);
  });

  it("falla con password incorrecto", () => {
    expect(() => login("user@example.com", "incorrecta")).toThrow(AuthError);
  });

  it("falla con un email inexistente", () => {
    expect(() => login("noexiste@example.com", "correcta123")).toThrow(AuthError);
  });

  it("funciona con el email en mayúsculas (se normaliza)", () => {
    const { token } = login("USER@EXAMPLE.COM", "correcta123");

    const payload = jwt.decode(token) as jwt.JwtPayload;
    expect(payload.email).toBe("user@example.com");
  });
});
