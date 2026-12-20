import { fileURLToPath } from "node:url";
import { createServer } from "vite";

// Keep bookmarked /admin links on the member dev origin without importing the
// staff app in the member build. Each Vite server owns its assets and HMR.
export async function startWorkspace({
  mode = "development",
  api,
  testDir,
} = {}) {
  const test = !!testDir;
  const sqlite = mode === "sqlite";
  const servers = [];
  async function close() {
    await Promise.all(
      servers.map((server) => {
        server.httpServer?.closeAllConnections();
        return server.close();
      }),
    );
  }
  async function start(app, port, proxy = {}) {
    const server = await createServer({
      root: fileURLToPath(new URL("../apps/" + app + "/", import.meta.url)),
      mode,
      ...(test && { cacheDir: testDir + "/vite-" + app }),
      logLevel: test ? "error" : "info",
      server: {
        host: "127.0.0.1",
        port: test ? 0 : port,
        strictPort: true,
        ...(test
          ? { watch: null, hmr: false }
          : app === "admin"
            ? { ws: { clientPort: port } }
            : {}),
        proxy: {
          ...proxy,
          ...(api && { "/api/v1": { target: api, changeOrigin: false } }),
        },
      },
    });
    servers.push(server);
    await server.listen();
    return "http://127.0.0.1:" + server.httpServer.address().port;
  }
  try {
    const staff = await start("admin", sqlite ? 8789 : 8777);
    const member = await start("member", sqlite ? 8788 : 8775, {
      "^/admin(?:[/?]|$)": {
        target: staff,
        rewrite: (path) => path.replace(/^\/admin(?=\?|$)/, "/admin/"),
      },
    });
    return { memberUrl: member + "/", adminUrl: staff + "/admin/", close };
  } catch (error) {
    await close();
    throw error;
  }
}
