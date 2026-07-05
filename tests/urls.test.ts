import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/server.js";
import { db } from "../src/db/index.js";

const app = createApp();

let token: string;
let userId: number;

beforeEach(async () => {
  // Orden importante: urls referencia users (FK), se borra primero.
  db.exec("DELETE FROM urls");
  db.exec("DELETE FROM users");

  const reg = await request(app)
    .post("/auth/register")
    .send({ email: "owner@example.com", password: "secreta123", name: "Owner" });
  token = reg.body.token;
  userId = reg.body.user.id;
});

/** Crea una URL autenticada (por defecto, como el usuario dueño). */
function crearUrl(url: string, auth: string = token) {
  return request(app)
    .post("/urls")
    .set("Authorization", `Bearer ${auth}`)
    .send({ url });
}

describe("POST /urls (protegida)", () => {
  it("acorta una URL autenticado y la asocia al usuario (201)", async () => {
    const res = await crearUrl("https://example.com/una/ruta/larga");

    expect(res.status).toBe(201);
    expect(res.body.shortCode).toHaveLength(7);

    // La URL quedó asociada al usuario autenticado.
    const fila = db
      .prepare("SELECT user_id FROM urls WHERE short_code = ?")
      .get(res.body.shortCode) as { user_id: number };
    expect(fila.user_id).toBe(userId);
  });

  it("responde 401 si no se envía token", async () => {
    const res = await request(app)
      .post("/urls")
      .send({ url: "https://example.com" });

    expect(res.status).toBe(401);
  });

  it("genera códigos distintos para URLs distintas", async () => {
    const a = await crearUrl("https://a.com");
    const b = await crearUrl("https://b.com");
    expect(a.body.shortCode).not.toBe(b.body.shortCode);
  });

  it("rechaza con 400 si falta la URL", async () => {
    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(res.status).toBe(400);
  });

  it("rechaza con 400 si la URL no tiene formato válido", async () => {
    const res = await crearUrl("no-es-una-url");
    expect(res.status).toBe(400);
  });

  it("usa el alias indicado como código corto", async () => {
    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com/con-alias", alias: "mi-enlace" });

    expect(res.status).toBe(201);
    expect(res.body.shortCode).toBe("mi-enlace");

    // El alias resuelve en la redirección.
    const redir = await request(app).get("/mi-enlace");
    expect(redir.status).toBe(302);
  });

  it("rechaza con 400 un alias con formato inválido", async () => {
    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com", alias: "a b!" });
    expect(res.status).toBe(400);
  });

  it("rechaza con 409 un alias ya en uso", async () => {
    await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com/1", alias: "repetido" });

    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com/2", alias: "repetido" });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe("Conflict");
  });

  it("guarda la caducidad cuando se envía expiresInDays", async () => {
    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com/caduca", expiresInDays: 7 });

    expect(res.status).toBe(201);
    expect(res.body.expiresAt).toBeTypeOf("string");

    const fila = db
      .prepare("SELECT expires_at FROM urls WHERE short_code = ?")
      .get(res.body.shortCode) as { expires_at: string | null };
    expect(fila.expires_at).not.toBeNull();
  });

  it("rechaza con 400 un expiresInDays inválido", async () => {
    const res = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com", expiresInDays: -3 });
    expect(res.status).toBe(400);
  });
});

describe("GET /:code caducidad", () => {
  it("devuelve 410 cuando la URL ha caducado", async () => {
    const creada = await crearUrl("https://example.com/vieja");
    const { shortCode } = creada.body;

    // Forzamos una fecha de caducidad en el pasado.
    db.prepare("UPDATE urls SET expires_at = datetime('now', '-1 day') WHERE short_code = ?").run(
      shortCode,
    );

    const res = await request(app).get(`/${shortCode}`);
    expect(res.status).toBe(410);
    expect(res.body.error).toBe("Gone");
  });

  it("no cuenta visitas de un enlace caducado", async () => {
    const creada = await crearUrl("https://example.com/vieja2");
    const { shortCode } = creada.body;
    db.prepare("UPDATE urls SET expires_at = datetime('now', '-1 day') WHERE short_code = ?").run(
      shortCode,
    );

    await request(app).get(`/${shortCode}`);

    const fila = db
      .prepare("SELECT visits FROM urls WHERE short_code = ?")
      .get(shortCode) as { visits: number };
    expect(fila.visits).toBe(0);
  });

  it("sigue redirigiendo si la caducidad es futura", async () => {
    const creada = await request(app)
      .post("/urls")
      .set("Authorization", `Bearer ${token}`)
      .send({ url: "https://example.com/vigente", expiresInDays: 30 });

    const res = await request(app).get(`/${creada.body.shortCode}`);
    expect(res.status).toBe(302);
  });
});

describe("GET /:code (pública)", () => {
  it("redirige del código corto a la URL original sin necesidad de token", async () => {
    const creada = await crearUrl("https://example.com/destino");

    const res = await request(app).get(`/${creada.body.shortCode}`);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("https://example.com/destino");
  });

  it("cuenta las visitas de cada código", async () => {
    const creada = await crearUrl("https://example.com/contador");
    const { shortCode } = creada.body;

    await request(app).get(`/${shortCode}`);
    await request(app).get(`/${shortCode}`);

    const lista = await request(app).get("/urls");
    const registro = lista.body.urls.find(
      (u: { short_code: string }) => u.short_code === shortCode,
    );
    expect(registro.visits).toBe(2);
  });

  it("devuelve 404 para un código inexistente", async () => {
    const res = await request(app).get("/codigoInexistente");
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("Not Found");
  });

  it("registra un evento en la tabla clicks por cada visita", async () => {
    const creada = await crearUrl("https://example.com/eventos");
    const { shortCode } = creada.body;

    await request(app).get(`/${shortCode}`);
    await request(app).get(`/${shortCode}`);

    const fila = db
      .prepare(
        "SELECT COUNT(*) AS c FROM clicks WHERE url_id = (SELECT id FROM urls WHERE short_code = ?)",
      )
      .get(shortCode) as { c: number };
    expect(fila.c).toBe(2);
  });
});

describe("GET /urls/mine (protegida)", () => {
  it("solo devuelve las URLs del usuario autenticado", async () => {
    await crearUrl("https://mia.com/1");
    await crearUrl("https://mia.com/2");

    // Otro usuario con su propia URL.
    const otro = await request(app)
      .post("/auth/register")
      .send({ email: "otro@example.com", password: "secreta123", name: "Otro" });
    await crearUrl("https://ajena.com", otro.body.token);

    const res = await request(app)
      .get("/urls/mine")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.urls).toHaveLength(2);
    expect(
      res.body.urls.every((u: { user_id: number }) => u.user_id === userId),
    ).toBe(true);
  });

  it("responde 401 si no se envía token", async () => {
    const res = await request(app).get("/urls/mine");
    expect(res.status).toBe(401);
  });
});

describe("GET /urls (pública)", () => {
  it("lista todas las URLs creadas sin necesidad de token", async () => {
    await crearUrl("https://a.com");
    await crearUrl("https://b.com");

    const res = await request(app).get("/urls");

    expect(res.status).toBe(200);
    expect(res.body.urls).toHaveLength(2);
    expect(res.body.urls[0]).toHaveProperty("short_code");
    expect(res.body.urls[0]).toHaveProperty("user_id");
  });

  it("devuelve una lista vacía cuando no hay URLs", async () => {
    const res = await request(app).get("/urls");
    expect(res.status).toBe(200);
    expect(res.body.urls).toEqual([]);
  });
});

describe("DELETE /urls/:code (protegida)", () => {
  it("el dueño puede borrar su URL (200)", async () => {
    const creada = await crearUrl("https://example.com/borrar");
    const { shortCode } = creada.body;

    const res = await request(app)
      .delete(`/urls/${shortCode}`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);

    // Ya no existe.
    const check = await request(app).get(`/${shortCode}`);
    expect(check.status).toBe(404);
  });

  it("responde 403 si otro usuario intenta borrarla", async () => {
    const creada = await crearUrl("https://example.com/ajena");

    const otro = await request(app)
      .post("/auth/register")
      .send({ email: "otro@example.com", password: "secreta123", name: "Otro" });

    const res = await request(app)
      .delete(`/urls/${creada.body.shortCode}`)
      .set("Authorization", `Bearer ${otro.body.token}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("Forbidden");
  });

  it("responde 404 si el código no existe", async () => {
    const res = await request(app)
      .delete("/urls/noexiste")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(404);
  });

  it("responde 401 si no se envía token", async () => {
    const creada = await crearUrl("https://example.com/sinauth");
    const res = await request(app).delete(`/urls/${creada.body.shortCode}`);
    expect(res.status).toBe(401);
  });
});
