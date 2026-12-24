import { Buffer } from "buffer/";
import { portalMockApiPlugin } from "../server/mock-api.mjs";

// One synthetic store per page. Never use document cookies, remote fetch or
// persistent storage for the fixture data, even on unrecognised requests.
const middleware = [];
const cookies = new Map();
portalMockApiPlugin().configureServer({
  middlewares: { use: (handler) => middleware.push(handler) },
});

export const browserFixtures = true;
export async function send(path, init) {
  if (!path.startsWith("/api/v1/") || /^\/api\/v1\/(admin|office)\b/.test(path))
    throw new Error("Unknown preview route");
  const input = new Request(new URL(path, location.origin), init);
  const data = Buffer.from(await input.arrayBuffer());
  input.signal.throwIfAborted();
  const request = {
    method: input.method,
    url: path,
    headers: {
      ...Object.fromEntries(input.headers),
      cookie: Array.from(cookies, ([key, value]) => key + "=" + value).join(
        "; ",
      ),
    },
    async *[Symbol.asyncIterator]() {
      yield data;
    },
    on(event, listener) {
      if (event === "data") listener(data);
      if (event === "end") listener();
    },
  };
  return new Promise((resolve, reject) => {
    const headers = new Headers();
    let status = 200;
    const response = {
      headersSent: false,
      setHeader(name, value) {
        if (name.toLowerCase() !== "set-cookie")
          return headers.set(name, value);
        const [key, id] = value.split(";", 1)[0].split("=");
        if (id) cookies.set(key, id);
        else cookies.delete(key);
      },
      writeHead(code, fields = {}) {
        status = code;
        for (const [key, value] of Object.entries(fields))
          this.setHeader(key, value);
        this.headersSent = true;
        return this;
      },
      end(body) {
        if (input.signal.aborted) return reject(input.signal.reason);
        resolve(new Response(body, { status, headers }));
      },
    };
    let index = 0;
    function next() {
      const handler = middleware[index++];
      if (!handler) return response.writeHead(404).end();
      return handler(request, response, next);
    }
    Promise.resolve(next()).catch(reject);
  });
}
