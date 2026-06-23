import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
    // Proxy for FastAPI Research endpoint to avoid CORS issues in development
    proxy: {
      '/research': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path,  // Keep the path as-is, don't rewrite it
        ws: false,
      },
    },
  },
  plugins: [react()],
  esbuild: {
    // Strip all console.* calls in production builds
    drop: mode === 'production' ? ['console', 'debugger'] : [],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "integrations": path.resolve(__dirname, "./integrations"),
    },
  },
}));
