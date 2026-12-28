import { spawn } from "node:child_process";
import { homedir } from "node:os";

// Local review only. The CLI owns its session and refreshes it. Never copy the
// developer's OAuth token into the API, shell arguments, a Vite build or logs.
export function wranglerObject(
  account: string,
  path: string,
  upload?: { bytes: Buffer; mime: string },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      "wrangler",
      [
        "r2",
        "object",
        upload ? "put" : "get",
        path,
        "--remote",
        "--pipe",
        ...(upload ? ["--content-type", upload.mime] : []),
      ],
      {
        cwd: homedir(),
        env: {
          PATH: process.env.PATH,
          HOME: homedir(),
          CLOUDFLARE_ACCOUNT_ID: account,
          WRANGLER_SEND_METRICS: "false",
          CI: "true",
        },
        stdio: ["pipe", "pipe", "ignore"],
        timeout: 90000,
      },
    );
    const chunks: Buffer[] = [];
    let size = 0;
    proc.on("error", reject);
    proc.stdin.on("error", reject);
    proc.stdout.on("data", (chunk: Buffer) => {
      if (upload) return;
      size += chunk.length;
      if (size > 50 * 1024 * 1024) {
        proc.kill();
        return;
      }
      chunks.push(chunk);
    });
    proc.on("close", (code) => {
      if (code !== 0 || size > 50 * 1024 * 1024)
        reject(new Error("Wrangler R2 request failed"));
      else resolve(Buffer.concat(chunks));
    });
    proc.stdin.end(upload?.bytes);
  });
}
