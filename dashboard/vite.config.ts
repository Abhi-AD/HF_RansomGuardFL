import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 900 },
  // `npm run dev` serves the dashboard with live reload and passes API calls on.
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
});
