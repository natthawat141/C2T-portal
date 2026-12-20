import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer, loadEnv } from "vite";

// Browser tests create members, send messages and change settings. Only ever
// point them at a new, local process with the in-memory demo plugin enabled.
const root = resolve("apps/member");
const env = loadEnv("development", root, "VITE_");
if (env.VITE_API_BASE_URL?.trim() || env.VITE_ENABLE_MOCK_API === "false") {
  throw new Error(
    "Mobile review requires the local mock API. Check the development environment.",
  );
}
const screenshots = process.env.SHOT_DIR
  ? resolve(process.env.SHOT_DIR)
  : await mkdtemp(join(tmpdir(), "c2t-mobile-"));
await mkdir(screenshots, { recursive: true });
const cacheDir = await mkdtemp(join(tmpdir(), "c2t-vite-"));
let server;
try {
  server = await createServer({
    root,
    cacheDir,
    mode: "development",
    logLevel: "error",
    server: {
      host: "127.0.0.1",
      port: 0,
      open: false,
      watch: null,
      hmr: false,
    },
  });
  if (!server.config.plugins.some((p) => p.name === "cuw-portal-mock-api")) {
    throw new Error("Local mock API was not loaded.");
  }
  await server.listen();
  const url = "http://127.0.0.1:" + server.httpServer.address().port + "/";
  console.log("Temporary preview", url, "\nScreenshots", screenshots);
  for (const file of ["tests/check-flow.cjs", "tests/check-expanded.cjs"]) {
    await new Promise((done, fail) => {
      const test = spawn(process.execPath, [file], {
        env: { ...process.env, PREVIEW_URL: url, SHOT_DIR: screenshots },
        stdio: "inherit",
      });
      test.once("error", fail);
      test.once("exit", (code, signal) => {
        if (code === 0) done();
        else fail(new Error(file + " failed (" + (signal ?? code) + ")"));
      });
    });
  }
} finally {
  await server?.close();
  await rm(cacheDir, { recursive: true, force: true });
}
