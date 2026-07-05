import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, ApiError, normalizeUrl, shortUrl } from "../api/client";
import { UrlsTable } from "../components/UrlsTable";
import type { Dashboard as DashboardData } from "../types";

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="card stat">
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

export function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Estado del formulario de creación.
  const [nuevaUrl, setNuevaUrl] = useState("");
  const [alias, setAlias] = useState("");
  const [dias, setDias] = useState("");
  const [creando, setCreando] = useState(false);
  const [errorCrear, setErrorCrear] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setData(await api<DashboardData>("/dashboard", { auth: true }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo cargar el dashboard.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function onCrear(e: FormEvent) {
    e.preventDefault();
    setErrorCrear(null);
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
      setErrorCrear(err instanceof ApiError ? err.message : "No se pudo crear la URL.");
    } finally {
      setCreando(false);
    }
  }

  async function onBorrar(code: string) {
    if (!confirm("¿Borrar esta URL?")) return;
    try {
      await api(`/urls/${code}`, { method: "DELETE", auth: true });
      await cargar();
    } catch (err) {
      setErrorCrear(err instanceof ApiError ? err.message : "No se pudo borrar la URL.");
    }
  }

  async function copiar(code: string) {
    await navigator.clipboard.writeText(shortUrl(code));
    setCopiado(code);
    setTimeout(() => setCopiado((c) => (c === code ? null : c)), 1500);
  }

  if (cargando) return <p className="muted">Cargando dashboard…</p>;
  if (error) return <p className="error">{error}</p>;
  if (!data) return null;

  const { totales, tendencias, urls } = data;
  const sinTendencias =
    tendencias.clicks_por_dia.length === 0 &&
    tendencias.urls_creadas_por_dia.length === 0;

  return (
    <section>
      <h1>Dashboard</h1>

      {/* Crear nueva URL (con alias opcional) */}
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
      {errorCrear && <p className="error">{errorCrear}</p>}

      {/* Totales */}
      <div className="stats-grid">
        <StatCard label="URLs totales" value={totales.total_urls} />
        <StatCard label="Clics totales" value={totales.total_clicks} />
        <StatCard label="Media por URL" value={totales.media_clicks_por_url} />
        <StatCard label="Máximo en una URL" value={totales.max_clicks} />
      </div>

      {/* Tendencias */}
      {sinTendencias ? (
        <p className="muted">
          Aún no hay actividad en los últimos 30 días. Comparte tus enlaces para
          empezar a ver tendencias.
        </p>
      ) : (
        <div className="charts-grid">
          <div className="card chart">
            <h2>Clics por día</h2>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={tendencias.clicks_por_dia}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                <XAxis dataKey="dia" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="clicks"
                  stroke="#4f46e5"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="card chart">
            <h2>URLs creadas por día</h2>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={tendencias.urls_creadas_por_dia}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                <XAxis dataKey="dia" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Bar dataKey="nuevas" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Listado de URLs con estadísticas */}
      <h2 className="section-title">Mis URLs</h2>
      {urls.length === 0 ? (
        <p className="muted">Aún no has creado ninguna URL.</p>
      ) : (
        <UrlsTable
          urls={urls.map(normalizeUrl)}
          copiado={copiado}
          onCopy={copiar}
          onDelete={onBorrar}
        />
      )}
    </section>
  );
}
