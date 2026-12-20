import { createApp } from "./application.js";

async function main() {
  const port = Number(process.env.PORT ?? "3781");
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("Invalid PORT");
  const app = await createApp();
  app.enableShutdownHooks();
  await app.listen(port, "127.0.0.1");
  console.log("C2T API ready at http://127.0.0.1:" + port + "/api/v1/health");
}
void main();
