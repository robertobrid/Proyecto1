import { Outlet } from "react-router-dom";
import { NavBar } from "./NavBar";

/** Marco común de las páginas autenticadas: barra de navegación + contenido. */
export function AppLayout() {
  return (
    <>
      <NavBar />
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
