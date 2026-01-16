import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    react({
      // prevents react-refresh runtime from being injected
      fastRefresh: false,
    }),
  ],

  server: {
    // prevents HMR client injection (common CSP trigger)
    hmr: false,
    host: true,
    port: 5173,
    strictPort: true,
  },

  // keep it simple for CSP environments
  esbuild: {
    sourcemap: false,
  },
});
