# Snap — API

Acortador de URLs. Servicio HTTP en Express + SQLite.

Todas las respuestas son JSON. Los errores siguen la forma:

```json
{ "error": "Bad Request", "message": "Descripción del problema." }
```

La autenticación usa JWT. En los endpoints protegidos hay que enviar el token en la cabecera:

```
Authorization: Bearer <token>
```

---

## Health

### `GET /health`

Comprueba que el servicio está operativo. Público.

**200 OK**

```json
{ "status": "ok", "service": "snap", "uptime": 123.45 }
```

---

## Autenticación

### `POST /auth/register`

Crea un usuario y devuelve el usuario público y un token. Público.

**Body**

```json
{ "email": "ana@example.com", "password": "min8chars", "name": "Ana" }
```

**201 Created**

```json
{
  "user": { "id": 1, "email": "ana@example.com", "name": "Ana" },
  "token": "<jwt>"
}
```

| Código | Motivo |
|--------|--------|
| 400 | Email inválido, password de menos de 8 caracteres, o nombre vacío |
| 409 | El email ya está registrado |

### `POST /auth/login`

Verifica credenciales y devuelve usuario + token. Público.

**Body**

```json
{ "email": "ana@example.com", "password": "min8chars" }
```

**200 OK** — misma forma que `register`.

| Código | Motivo |
|--------|--------|
| 400 | Falta el email o el password |
| 401 | Credenciales incorrectas |

---

## URLs

### `POST /urls` 🔒

Crea una URL corta asociada al usuario autenticado. Admite un `alias` opcional
para elegir el código y un `expiresInDays` opcional para que caduque.

**Body**

```json
{
  "url": "https://ejemplo.com/pagina-muy-larga",
  "alias": "mi-enlace",
  "expiresInDays": 7
}
```

- `alias` (opcional): 3-32 caracteres, letras, números, guion (`-`) o guion bajo (`_`).
- `expiresInDays` (opcional): entero positivo (máx. 3650). Si se omite, el enlace no caduca.

**201 Created**

```json
{
  "shortCode": "mi-enlace",
  "url": "https://ejemplo.com/pagina-muy-larga",
  "expiresAt": "2026-07-12 21:45:09"
}
```

`expiresAt` es `null` cuando el enlace no caduca.

| Código | Motivo |
|--------|--------|
| 400 | Falta el campo `url`, no es válida, o el `alias`/`expiresInDays` tiene un formato inválido |
| 401 | Falta el token o es inválido |
| 409 | El `alias` solicitado ya está en uso |

### `GET /urls`

Lista todas las URLs creadas. Público.

**200 OK**

```json
{
  "urls": [
    {
      "short_code": "6AvUrop",
      "long_url": "https://ejemplo.com/...",
      "user_id": 1,
      "visits": 2,
      "created_at": "2026-07-05 18:32:12",
      "expires_at": "2026-07-12 18:32:12",
      "expired": 0
    }
  ]
}
```

`expires_at` es `null` si el enlace no caduca. `expired` es `1` si ya caducó, `0` si no.

### `GET /urls/mine` 🔒

Como `GET /urls`, pero devuelve solo las URLs del usuario autenticado. Misma
forma de respuesta.

| Código | Motivo |
|--------|--------|
| 401 | Falta el token o es inválido |

### `DELETE /urls/:code` 🔒

Borra una URL, solo si pertenece al usuario autenticado.

| Código | Motivo |
|--------|--------|
| 200 | URL eliminada |
| 401 | Falta el token o es inválido |
| 403 | La URL pertenece a otro usuario |
| 404 | La URL no existe |

### `GET /:code`

Redirige (302) del código corto a la URL original e incrementa su contador de visitas. Público.
Si el enlace ha caducado, no redirige ni cuenta la visita.

| Código | Motivo |
|--------|--------|
| 302 | Redirección a la URL original |
| 404 | El código no existe |
| 410 | El enlace ha caducado |

---

## Dashboard

> ✅ **Estado: implementado.** Respaldado por la tabla de eventos `clicks` y los
> índices `idx_urls_user_id` e `idx_clicks_url_clicked`. Cada visita a un código
> corto (`GET /:code`) registra un evento; los totales se derivan del contador
> acumulado `visits`, y las tendencias, de los eventos `clicks`.

### `GET /dashboard` 🔒

Devuelve una vista general del rendimiento de las URLs del usuario autenticado:
totales agregados y tendencias temporales de los últimos 30 días (agrupadas por
día en UTC).

**200 OK**

```json
{
  "totales": {
    "total_urls": 3,
    "total_clicks": 42,
    "media_clicks_por_url": 14,
    "max_clicks": 30
  },
  "tendencias": {
    "clicks_por_dia": [
      { "dia": "2026-07-03", "clicks": 12 },
      { "dia": "2026-07-04", "clicks": 30 }
    ],
    "urls_creadas_por_dia": [
      { "dia": "2026-07-01", "nuevas": 2 },
      { "dia": "2026-07-05", "nuevas": 1 }
    ]
  },
  "urls": [
    {
      "short_code": "6AvUrop",
      "long_url": "https://ejemplo.com/...",
      "visits": 30,
      "created_at": "2026-07-05 18:32:12",
      "expires_at": null,
      "expired": 0
    }
  ]
}
```

**Notas de contrato**

- Los arrays de tendencias solo incluyen días con actividad (no rellenan huecos).
- Las tendencias se calculan sobre eventos de la tabla `clicks`; las métricas
  empiezan a contar desde la migración a eventos (los datos previos, basados solo
  en el contador `visits`, no aparecen en las tendencias).
- El array `urls` debería paginarse o limitarse a un top-N para usuarios con
  muchas URLs (pendiente de decidir en implementación).

| Código | Motivo |
|--------|--------|
| 401 | Falta el token o es inválido |

---

🔒 = requiere `Authorization: Bearer <token>`.
