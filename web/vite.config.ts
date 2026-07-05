import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev-server en el puerto 5173 (coincide con el CORS por defecto del backend).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
});
