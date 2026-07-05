import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/server.js";
import { db } from "../src/db/index.js";

const app = createApp();

let token: string;

beforeEach(async () => {
  db.exec("DELETE FROM urls"); // CASCADE limpia clicks
  db.exec("DELETE FROM users");

  const reg = await request(app)
    .post("/auth/register")
    .send({ email: "owner@example.com", password: "secreta123", name: "Owner" });
  token = reg.body.token;
});

function crearUrl(url: string, auth: string = token) {
  return request(app)
    .post("/urls")
    .set("Authorization", `Bearer ${auth}`)
    .send({ url });
}

describe("GET /dashboard (protegida)", () => {
  it("responde 401 si no se envía token", async () => {
    const res = await request(app).get("/dashboard");
    expect(res.status).toBe(401);
  });

  it("no lo captura el comodín /:code (devuelve el panel, no un 404/redirección)", async () => {
    const res = await request(app)
      .get("/dashboard")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("totales");
    expect(res.body).toHaveProperty("tendencias");
    expect(res.body).toHaveProperty("urls");
  });

  it("devuelve totales a cero cuando el usuario no tiene URLs", async () => {
    const res = await request(app)
      .get("/dashboard")
      .set("Authorization", `Bearer ${token}`);

    expect(res.body.totales).toEqual({
      total_urls: 0,
      total_clicks: 0,
      media_clicks_por_url: 0,
      max_clicks: 0,
    });
    expect(res.body.tendencias.clicks_por_dia).toEqual([]);
    expect(res.body.tendencias.urls_creadas_por_dia).toEqual([]);
    expect(res.body.urls).toEqual([]);
  });

  it("refleja los clics registrados en totales y tendencias", async () => {
    const creada = await crearUrl("https://example.com/panel");
    const { shortCode } = creada.body;

    await request(app).get(`/${shortCode}`);
    await request(app).get(`/${shortCode}`);
    await request(app).get(`/${shortCode}`);

    const res = await request(app)
      .get("/dashboard")
      .set("Authorization", `Bearer ${token}`);

    expect(res.body.totales.total_urls).toBe(1);
    expect(res.body.totales.total_clicks).toBe(3);
    expect(res.body.totales.max_clicks).toBe(3);

    const clicks = res.body.tendencias.clicks_por_dia;
    expect(clicks).toHaveLength(1);
    expect(clicks[0].clicks).toBe(3);

    const nuevas = res.body.tendencias.urls_creadas_por_dia;
    expect(nuevas).toHaveLength(1);
    expect(nuevas[0].nuevas).toBe(1);
  });

  it("solo agrega datos del usuario autenticado", async () => {
    await crearUrl("https://mia.com");

    const otro = await request(app)
      .post("/auth/register")
      .send({ email: "otro@example.com", password: "secreta123", name: "Otro" });
    const ajena = await crearUrl("https://ajena.com", otro.body.token);
    await request(app).get(`/${ajena.body.shortCode}`);

    const res = await request(app)
      .get("/dashboard")
      .set("Authorization", `Bearer ${token}`);

    expect(res.body.totales.total_urls).toBe(1);
    expect(res.body.totales.total_clicks).toBe(0); // la visita fue a la URL ajena
  });
});
