import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { portalMockApiPlugin } from "./server/mock-api.mjs";
import {
  previewAliases,
  workerPreviewPlugin,
} from "./worker-preview/build.mjs";

const portalRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ mode, command, isPreview }) => {
  const env = loadEnv(mode, portalRoot, "VITE_");
  const connected = mode === "sqlite";
  const workerPreview = mode === "worker-preview";
  if (
    workerPreview &&
    (env.VITE_API_BASE_URL?.trim() || env.VITE_ENABLE_MOCK_API === "false")
  )
    throw new Error("The standalone preview cannot use a live API.");
  const useMockApi =
    command === "serve" &&
    !isPreview &&
    !connected &&
    !workerPreview &&
    !env.VITE_API_BASE_URL?.trim() &&
    env.VITE_ENABLE_MOCK_API !== "false";

  return {
    envPrefix: workerPreview ? "C2T_BROWSER_PREVIEW_PUBLIC_" : "VITE_",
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
      ...(workerPreview ? [workerPreviewPlugin()] : []),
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
        ...(workerPreview ? previewAliases : {}),
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
  };
});
