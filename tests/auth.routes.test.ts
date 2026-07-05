import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/server.js";
import { db } from "../src/db/index.js";

const app = createApp();

beforeEach(() => {
  db.exec("DELETE FROM users");
});

describe("POST /auth/register", () => {
  it("registra un usuario y devuelve user + token (201)", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "nuevo@example.com", password: "secreta123", name: "Ana" });

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toEqual({
      id: expect.any(Number),
      email: "nuevo@example.com",
      name: "Ana",
    });
    // Nunca debe filtrarse el hash del password.
    expect(res.body.user).not.toHaveProperty("password_hash");
  });

  it("rechaza un email inválido (400)", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "no-es-email", password: "secreta123", name: "Ana" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Bad Request");
  });

  it("rechaza un password demasiado corto (400)", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "corto@example.com", password: "123", name: "Ana" });

    expect(res.status).toBe(400);
  });

  it("rechaza si falta el nombre (400)", async () => {
    const res = await request(app)
      .post("/auth/register")
      .send({ email: "sinnombre@example.com", password: "secreta123" });

    expect(res.status).toBe(400);
  });

  it("rechaza un email duplicado, incluso con otra capitalización (409)", async () => {
    await request(app)
      .post("/auth/register")
      .send({ email: "dup@example.com", password: "secreta123", name: "Uno" });

    const res = await request(app)
      .post("/auth/register")
      .send({ email: "DUP@example.com", password: "otra45678", name: "Dos" });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe("Conflict");
  });
});

describe("POST /auth/login", () => {
  beforeEach(async () => {
    await request(app)
      .post("/auth/register")
      .send({ email: "user@example.com", password: "correcta123", name: "Carla" });
  });

  it("inicia sesión con credenciales correctas y devuelve user + token (200)", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "user@example.com", password: "correcta123" });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user.email).toBe("user@example.com");
  });

  it("funciona con el email en mayúsculas (200)", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "USER@EXAMPLE.COM", password: "correcta123" });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("user@example.com");
  });

  it("rechaza un password incorrecto (401)", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "user@example.com", password: "incorrecta" });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Unauthorized");
  });

  it("rechaza un email inexistente (401)", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ email: "noexiste@example.com", password: "correcta123" });

    expect(res.status).toBe(401);
  });

  it("rechaza si faltan datos (400)", async () => {
    const res = await request(app).post("/auth/login").send({ email: "user@example.com" });

    expect(res.status).toBe(400);
  });
});
