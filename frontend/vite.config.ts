import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In dev, /api is proxied to Django so there is no CORS to configure.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:8000" },
  },
  build: {
    rollupOptions: {
      output: {
        // Vendor code changes rarely: separate chunks stay cached across deploys.
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          query: [
            "@tanstack/react-query",
            "@tanstack/react-query-persist-client",
            "@tanstack/query-sync-storage-persister",
          ],
        },
      },
    },
  },
});
