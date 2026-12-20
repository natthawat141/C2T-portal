import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { portalMockApiPlugin } from "./server/mock-api.mjs";

const portalRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ mode, command, isPreview }) => {
  const env = loadEnv(mode, portalRoot, "VITE_");
  const connected = mode === "sqlite";
  const useMockApi =
    command === "serve" &&
    !isPreview &&
    !connected &&
    !env.VITE_API_BASE_URL?.trim() &&
    env.VITE_ENABLE_MOCK_API !== "false";

  return {
    cacheDir: "node_modules/.vite-" + mode,
    ...(connected
      ? {
          define: {
            "import.meta.env.VITE_API_BASE_URL": JSON.stringify("/api/v1"),
            "import.meta.env.VITE_ENABLE_MOCK_API": JSON.stringify("false"),
          },
          server: {
            proxy: {
              "/api/v1": {
                target: "http://127.0.0.1:3781",
                changeOrigin: false,
              },
            },
          },
        }
      : {}),
    plugins: [
      react(),
      tailwindcss(),
      ...(useMockApi ? [portalMockApiPlugin()] : []),
    ],
    // Match production's empty process.env for optional Tamagui feature flags.
    // Keep Vite's explicit NODE_ENV replacement. Never expose the host environment.
    optimizeDeps: {
      rolldownOptions: {
        transform: { define: { "process.env": "{}" } },
      },
    },
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
  };
});
