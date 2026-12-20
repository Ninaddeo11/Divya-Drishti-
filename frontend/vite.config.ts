import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig(({ mode }) => ({
  plugins: [tailwindcss()],
  // Vercel routes browser API requests before Vite. Only standalone dev needs a proxy.
  server: mode === "standalone"
    ? { proxy: { "/api": "http://127.0.0.1:8000" } }
    : {},
}));
