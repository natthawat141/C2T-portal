import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { portalMockApiPlugin } from "./server/mock-api.mjs";

const portalRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, portalRoot, "VITE_");
  const useMockApi =
    !env.VITE_API_BASE_URL?.trim() && env.VITE_ENABLE_MOCK_API !== "false";

  return {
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
