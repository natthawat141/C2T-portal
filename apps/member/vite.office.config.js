import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const qa = process.env.C2T_OFFICE_TEST === "disposable";
export default defineConfig(({ mode }) => ({
  cacheDir: "node_modules/.vite-office" + (qa ? "-qa" : ""),
  define: {
    "import.meta.env.C2T_LOCAL_PICKER": "false",
    "import.meta.env.VITE_ENABLE_MOCK_API": JSON.stringify("false"),
  },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  optimizeDeps: {
    rolldownOptions: { transform: { define: { "process.env": "{}" } } },
  },
  build: {
    manifest: true,
    outDir: ".local/office-member-dist",
    rolldownOptions: {
      input: {
        member: fileURLToPath(new URL("./index.html", import.meta.url)),
        ...(mode === "portal"
          ? {}
          : {
              chat: fileURLToPath(
                new URL("./office-member.html", import.meta.url),
              ),
            }),
      },
    },
  },
  server: {
    host: "127.0.0.1",
    port: qa ? 8920 : 8919,
    strictPort: true,
    proxy: {
      "/api/v1/office": {
        target: "http://127.0.0.1:" + (qa ? 3918 : 3917),
        changeOrigin: false,
      },
    },
  },
}));
