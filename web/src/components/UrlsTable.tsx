import { shortUrl } from "../api/client";
import type { Url } from "../types";

interface Props {
  urls: Url[];
  copiado: string | null;
  onCopy: (code: string) => void;
  onDelete: (code: string) => void;
}

/** Etiqueta de caducidad: "Caducada", la fecha, o "Nunca". */
function expiryLabel(u: Url): string {
  if (u.expired) return "Caducada";
  if (u.expiresAt) return u.expiresAt;
  return "Nunca";
}

/**
 * Tabla de URLs con estadísticas. Las filas caducadas se muestran atenuadas y
 * con una etiqueta "Caducada" para distinguirlas visualmente.
 */
export function UrlsTable({ urls, copiado, onCopy, onDelete }: Props) {
  return (
    <div className="card table-wrap">
      <table>
        <thead>
          <tr>
            <th>Código</th>
            <th>Destino</th>
            <th className="num">Visitas</th>
            <th>Creada</th>
            <th>Caduca</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {urls.map((u) => (
            <tr key={u.shortCode} className={u.expired ? "expired" : undefined}>
              <td>
                <a href={shortUrl(u.shortCode)} target="_blank" rel="noreferrer">
                  {u.shortCode}
                </a>
              </td>
              <td className="truncate" title={u.longUrl}>
                {u.longUrl}
              </td>
              <td className="num">{u.visits}</td>
              <td className="muted">{u.createdAt}</td>
              <td>
                {u.expired ? (
                  <span className="badge badge-expired">Caducada</span>
                ) : (
                  <span className="muted">{expiryLabel(u)}</span>
                )}
              </td>
              <td className="actions">
                <button className="btn btn-ghost" onClick={() => onCopy(u.shortCode)}>
                  {copiado === u.shortCode ? "¡Copiado!" : "Copiar"}
                </button>
                <button className="btn btn-danger" onClick={() => onDelete(u.shortCode)}>
                  Borrar
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
