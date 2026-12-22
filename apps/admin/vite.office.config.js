import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
const path = (file) => fileURLToPath(new URL(file, import.meta.url));
export default defineConfig({
  base: "/admin/",
  cacheDir: "node_modules/.vite-office",
  resolve: { alias: { "@": path("./src") } },
  plugins: [
    react(),
    {
      name: "office-landing",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          if (["/", "/admin", "/admin/"].includes(req.url?.split("?")[0])) {
            res.writeHead(302, {
              Location:
                "/admin/office.html" +
                (req.url.includes("?") ? "?" + req.url.split("?")[1] : ""),
            });
            res.end();
            return;
          }
          next();
        });
      },
    },
  ],
  build: {
    outDir: ".local/office-dist",
    rolldownOptions: {
      input: path("./office.html"),
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react-runtime",
              test: /node_modules\/(?:react|react-dom|scheduler)\//,
            },
          ],
        },
      },
    },
  },
  server: {
    host: "127.0.0.1",
    port: 8797,
    strictPort: true,
    proxy: {
      "/api/v1/office": {
        target: "http://127.0.0.1:3796",
        changeOrigin: false,
      },
    },
  },
});
