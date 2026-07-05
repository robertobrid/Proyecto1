import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { requireAuth } from "../src/middleware/auth.middleware.js";
import { register } from "../src/modules/auth/auth.service.js";
import { db } from "../src/db/index.js";

// App auxiliar con una ruta protegida que devuelve el usuario adjuntado.
const app = express();
app.get("/protegida", requireAuth, (req, res) => {
  res.status(200).json({ user: req.user });
});

beforeEach(() => {
  db.exec("DELETE FROM users");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("requireAuth", () => {
  it("deja pasar con un token válido y adjunta el usuario a la request", async () => {
    const { token, user } = register("valido@example.com", "secreta123", "Val");

    const res = await request(app)
      .get("/protegida")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("valido@example.com");
    expect(res.body.user.sub).toBe(user.id);
  });

  it("responde 401 si no hay header Authorization", async () => {
    const res = await request(app).get("/protegida");

    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Unauthorized");
  });

  it("responde 401 con un esquema que no es Bearer", async () => {
    const res = await request(app)
      .get("/protegida")
      .set("Authorization", "Basic dXNlcjpwYXNz");

    expect(res.status).toBe(401);
  });

  it("responde 401 con un token malformado", async () => {
    const res = await request(app)
      .get("/protegida")
      .set("Authorization", "Bearer esto.no.es-un-jwt");

    expect(res.status).toBe(401);
  });

  it("responde 401 con un token expirado", async () => {
    // Firmamos el token en el pasado; con el reloj real ya habrá caducado (exp 24h).
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2020-01-01T00:00:00Z"));
    const { token } = register("expirado@example.com", "secreta123", "Exp");
    vi.useRealTimers();

    const res = await request(app)
      .get("/protegida")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/inválido o expirado/i);
  });
});
