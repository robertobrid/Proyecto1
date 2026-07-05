import Database, { type Database as DatabaseInstance } from "better-sqlite3";

/**
 * Conexión única (singleton) a SQLite.
 *
 * La ruta del fichero se puede configurar con DATABASE_PATH. En los tests
 * (NODE_ENV === "test") se usa una base de datos en memoria para no tocar
 * el disco y garantizar aislamiento entre ejecuciones.
 */
const isTest = process.env.NODE_ENV === "test";
const dbPath = process.env.DATABASE_PATH ?? (isTest ? ":memory:" : "snap.db");

export const db: DatabaseInstance = new Database(dbPath);

// WAL mejora la concurrencia en ficheros reales; no aplica a bases en memoria.
if (!isTest) {
  db.pragma("journal_mode = WAL");
}

// Activa la integridad referencial (las FK de SQLite están off por defecto).
db.pragma("foreign_keys = ON");

/**
 * Esquema de la aplicación. Se crea al arrancar si aún no existe.
 * `users` se define antes que `urls` porque esta última la referencia.
 */
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    email          TEXT    NOT NULL UNIQUE,
    password_hash  TEXT    NOT NULL,
    name           TEXT    NOT NULL,
    created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS urls (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    short_code  TEXT    NOT NULL UNIQUE,
    long_url    TEXT    NOT NULL,
    user_id     INTEGER NOT NULL REFERENCES users(id),
    visits      INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
    expires_at  TEXT
  );

  -- Eventos de clic: una fila por visita a un código corto. Alimenta las
  -- tendencias temporales del dashboard. ON DELETE CASCADE limpia los eventos
  -- al borrar la URL (requiere foreign_keys = ON, activado arriba).
  CREATE TABLE IF NOT EXISTS clicks (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    url_id      INTEGER NOT NULL REFERENCES urls(id) ON DELETE CASCADE,
    clicked_at  TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_urls_user_id      ON urls(user_id);
  CREATE INDEX IF NOT EXISTS idx_clicks_url_clicked ON clicks(url_id, clicked_at);
`);

/**
 * Migración: añade `expires_at` a bases de datos creadas antes de existir la
 * columna (CREATE TABLE IF NOT EXISTS no modifica tablas ya existentes).
 */
const columnasUrls = db.prepare("PRAGMA table_info(urls)").all() as {
  name: string;
}[];
if (!columnasUrls.some((c) => c.name === "expires_at")) {
  db.exec("ALTER TABLE urls ADD COLUMN expires_at TEXT");
}
