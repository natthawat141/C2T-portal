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
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
  };
});
