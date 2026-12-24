// Only the standalone member preview substitutes an in-memory transport.
export const browserFixtures = false;
export function send(path: string, init: RequestInit) {
  return fetch(path, init);
}
