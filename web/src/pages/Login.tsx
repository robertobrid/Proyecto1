import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ApiError } from "../api/client";

type Modo = "login" | "register";

export function Login() {
  const { isAuthenticated, login, register } = useAuth();
  const navigate = useNavigate();

  const [modo, setModo] = useState<Modo>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (isAuthenticated) return <Navigate to="/dashboard" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      if (modo === "login") {
        await login(email, password);
      } else {
        await register(email, password, name);
      }
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo conectar con el servidor.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="card auth-card">
        <h1 className="brand brand-lg">🔗 Snap</h1>
        <p className="muted">Acorta y mide tus enlaces.</p>

        <div className="tabs">
          <button
            className={modo === "login" ? "tab active" : "tab"}
            onClick={() => setModo("login")}
            type="button"
          >
            Entrar
          </button>
          <button
            className={modo === "register" ? "tab active" : "tab"}
            onClick={() => setModo("register")}
            type="button"
          >
            Crear cuenta
          </button>
        </div>

        <form onSubmit={onSubmit} className="form">
          {modo === "register" && (
            <label>
              Nombre
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoComplete="name"
              />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </label>
          <label>
            Contraseña
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete={modo === "login" ? "current-password" : "new-password"}
            />
          </label>

          {error && <p className="error">{error}</p>}

          <button className="btn btn-primary" disabled={enviando} type="submit">
            {enviando ? "Enviando…" : modo === "login" ? "Entrar" : "Crear cuenta"}
          </button>
        </form>
      </div>
    </div>
  );
}
