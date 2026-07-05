import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { createApp } from "../src/server.js";
import { errorHandler } from "../src/middleware/error.middleware.js";

describe("Snap - handler de rutas no encontradas (404)", () => {
  it("responde 404 con JSON para una ruta inexistente", async () => {
    const res = await request(createApp()).get("/ruta-que-no-existe");

    expect(res.status).toBe(404);
    expect(res.type).toMatch(/json/);
    expect(res.body).toMatchObject({ error: "Not Found" });
    expect(res.body.message).toContain("/ruta-que-no-existe");
  });

  it("no afecta al endpoint /health existente", async () => {
    const res = await request(createApp()).get("/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.service).toBe("snap");
  });
});

describe("Snap - handler global de errores (500)", () => {
  // App auxiliar con una ruta que lanza una excepción no controlada,
  // para ejercitar el error handler sin tocar los módulos reales.
  function appConError() {
    const app = express();
    app.get("/boom", () => {
      throw new Error("fallo interno secreto");
    });
    // Ruta sana montada antes del error handler: sirve para comprobar
    // que la app sigue viva después de un error.
    app.get("/ok", (_req, res) => {
      res.json({ ok: true });
    });
    app.use(errorHandler);
    return app;
  }

  // Silenciamos el console.error del handler para no ensuciar la salida.
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("captura una excepción no manejada y responde 500", async () => {
    const res = await request(appConError()).get("/boom");

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ error: "Internal Server Error" });
  });

  it("el servidor no se cae: sigue respondiendo tras un error", async () => {
    const app = appConError();

    // Primero provocamos el error...
    const conError = await request(app).get("/boom");
    expect(conError.status).toBe(500);

    // ...y la misma instancia sigue atendiendo peticiones correctamente.
    const sano = await request(app).get("/ok");
    expect(sano.status).toBe(200);
    expect(sano.body).toEqual({ ok: true });
  });

  it("en producción no expone detalles internos del error", async () => {
    const anterior = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const res = await request(appConError()).get("/boom");

      expect(res.status).toBe(500);
      expect(res.body.message).toBe("Ha ocurrido un error inesperado");
      expect(res.body.message).not.toContain("secreto");
    } finally {
      process.env.NODE_ENV = anterior;
    }
  });

  it("en desarrollo incluye el mensaje del error para depurar", async () => {
    const anterior = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
    try {
      const res = await request(appConError()).get("/boom");

      expect(res.status).toBe(500);
      expect(res.body.message).toBe("fallo interno secreto");
    } finally {
      process.env.NODE_ENV = anterior;
    }
  });
});
