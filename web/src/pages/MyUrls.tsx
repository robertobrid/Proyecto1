import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, ApiError, normalizeUrl, shortUrl } from "../api/client";
import { UrlsTable } from "../components/UrlsTable";
import type { Url, UrlRow } from "../types";

export function MyUrls() {
  const [urls, setUrls] = useState<Url[]>([]);
  const [cargando, setCargando] = useState(true);
  const [nuevaUrl, setNuevaUrl] = useState("");
  const [alias, setAlias] = useState("");
  const [dias, setDias] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const [copiado, setCopiado] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const data = await api<{ urls: UrlRow[] }>("/urls/mine", { auth: true });
      setUrls(data.urls.map(normalizeUrl));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudieron cargar las URLs.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function onCrear(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setCreando(true);
    try {
      const body: { url: string; alias?: string; expiresInDays?: number } = {
        url: nuevaUrl,
      };
      if (alias.trim() !== "") body.alias = alias.trim();
      if (dias.trim() !== "") body.expiresInDays = Number(dias);
      await api("/urls", { method: "POST", body, auth: true });
      setNuevaUrl("");
      setAlias("");
      setDias("");
      await cargar();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo crear la URL.");
    } finally {
      setCreando(false);
    }
  }

  async function onBorrar(code: string) {
    if (!confirm("¿Borrar esta URL?")) return;
    try {
      await api(`/urls/${code}`, { method: "DELETE", auth: true });
      setUrls((prev) => prev.filter((u) => u.shortCode !== code));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo borrar la URL.");
    }
  }

  async function copiar(code: string) {
    await navigator.clipboard.writeText(shortUrl(code));
    setCopiado(code);
    setTimeout(() => setCopiado((c) => (c === code ? null : c)), 1500);
  }

  return (
    <section>
      <h1>Mis URLs</h1>

      <form className="card create-form" onSubmit={onCrear}>
        <input
          type="url"
          placeholder="https://ejemplo.com/una-ruta-muy-larga"
          value={nuevaUrl}
          onChange={(e) => setNuevaUrl(e.target.value)}
          required
        />
        <input
          type="text"
          placeholder="alias (opcional)"
          value={alias}
          onChange={(e) => setAlias(e.target.value)}
          pattern="[A-Za-z0-9_-]{3,32}"
          title="3-32 caracteres: letras, números, guion o guion bajo"
          className="alias-input"
        />
        <input
          type="number"
          min={1}
          max={3650}
          placeholder="caduca (días)"
          value={dias}
          onChange={(e) => setDias(e.target.value)}
          title="Días hasta la caducidad (opcional)"
          className="alias-input"
        />
        <button className="btn btn-primary" disabled={creando} type="submit">
          {creando ? "Acortando…" : "Acortar"}
        </button>
      </form>

      {error && <p className="error">{error}</p>}

      {cargando ? (
        <p className="muted">Cargando…</p>
      ) : urls.length === 0 ? (
        <p className="muted">Aún no has creado ninguna URL.</p>
      ) : (
        <UrlsTable urls={urls} copiado={copiado} onCopy={copiar} onDelete={onBorrar} />
      )}
    </section>
  );
}
