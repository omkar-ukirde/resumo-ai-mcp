/**
 * Stops the project-local Postgres started by scripts/db/start.ts. Safe to run when it is not running.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import EmbeddedPostgres from "embedded-postgres";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env — fall back to the defaults below
}

const FALLBACK_URL = "postgresql://postgres:postgres@127.0.0.1:5433/resumo";
const url = new URL(process.env.DATABASE_URL ?? FALLBACK_URL);
const databaseDir = resolve(".pgdata");

async function main() {
  if (!existsSync(resolve(databaseDir, "PG_VERSION"))) {
    console.log("No project-local Postgres cluster found — nothing to stop.");
    return;
  }

  const instance = new EmbeddedPostgres({
    databaseDir,
    port: Number(url.port) || 5432,
    user: decodeURIComponent(url.username) || "postgres",
    password: decodeURIComponent(url.password) || "postgres",
    persistent: true,
    onLog: () => {},
    onError: () => {},
  });

  try {
    await instance.stop();
    console.log("Postgres stopped.");
  } catch {
    console.log("Postgres was not running.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
