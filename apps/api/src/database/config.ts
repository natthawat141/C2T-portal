import { config } from "dotenv";
import { resolve } from "node:path";

config({ quiet: true });

export function databaseUrl() {
  const url = process.env.DATABASE_URL ?? "file:./.local/c2t.db";
  if (!url.startsWith("file:") || !url.slice(5).trim()) {
    throw new Error("Expected a SQLite DATABASE_URL starting with file:");
  }
  return "file:" + resolve(url.slice(5));
}
