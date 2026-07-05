import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function NavBar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function onLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <nav className="navbar">
      <span className="brand">🔗 Snap</span>
      <div className="nav-links">
        <NavLink to="/" end>
          Mis URLs
        </NavLink>
        <NavLink to="/dashboard">Dashboard</NavLink>
      </div>
      <div className="nav-user">
        <span className="user-name">{user?.name}</span>
        <button className="btn btn-ghost" onClick={onLogout}>
          Salir
        </button>
      </div>
    </nav>
  );
}
