import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  base: "/admin/",
  cacheDir: "node_modules/.vite-" + mode,
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  optimizeDeps: {
    include: ["@mantine/hooks", "@mantine/spotlight", "@tanstack/react-query"],
  },
  ...(mode === "sqlite" && {
    define: {
      "import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api/v1"),
      "import.meta.env.VITE_ENABLE_MOCK_API": JSON.stringify("false"),
    },
    server: {
      proxy: {
        "/api/v1": { target: "http://127.0.0.1:3781", changeOrigin: false },
      },
    },
  }),
}));
