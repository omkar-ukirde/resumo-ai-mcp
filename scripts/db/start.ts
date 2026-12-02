/**
 * Starts a project-local Postgres 17 (binaries shipped by the `embedded-postgres` npm package).
 * No Docker, no system install. Data lives in ./.pgdata (git-ignored).
 *
 *   npm run db:start    # idempotent: initialises the cluster on first run, creates the database
 *   npm run db:stop
 *
 * Point DATABASE_URL somewhere else (e.g. a Docker/Neon Postgres) and this script is simply not used.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import EmbeddedPostgres from "embedded-postgres";

try {
  process.loadEnvFile(".env");
} catch {
  // no .env yet — fall back to the defaults below
}

const FALLBACK_URL = "postgresql://postgres:postgres@127.0.0.1:5433/resumo";
const url = new URL(process.env.DATABASE_URL ?? FALLBACK_URL);

const database = url.pathname.replace(/^\//, "") || "resumo";
const user = decodeURIComponent(url.username) || "postgres";
const password = decodeURIComponent(url.password) || "postgres";
const port = Number(url.port) || 5432;
const databaseDir = resolve(".pgdata");
const adminConnectionString = `postgresql://${user}:${password}@127.0.0.1:${port}/postgres`;

const instance = new EmbeddedPostgres({
  databaseDir,
  port,
  user,
  password,
  persistent: true,
  authMethod: "scram-sha-256",
  initdbFlags: ["--locale=C", "--encoding=UTF8"],
  autoRehydrateSymlinks: true,
  onLog: () => {},
  onError: () => {},
});

async function isUp(): Promise<boolean> {
  const client = new pg.Client({ connectionString: adminConnectionString, connectionTimeoutMillis: 1500 });
  try {
    await client.connect();
    return true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => {});
  }
}

async function main() {
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    console.error(
      `db:start only manages the project-local database, but DATABASE_URL points at ${url.hostname}.`,
    );
    process.exit(1);
  }

  if (await isUp()) {
    console.log(`Postgres already running on 127.0.0.1:${port}`);
  } else {
    if (!existsSync(resolve(databaseDir, "PG_VERSION"))) {
      console.log("Initialising Postgres cluster in .pgdata …");
      await instance.initialise();
    }
    console.log(`Starting Postgres on 127.0.0.1:${port} …`);
    await instance.start();
  }

  const admin = new pg.Client({ connectionString: adminConnectionString });
  await admin.connect();
  const { rows } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
  const exists = rows.length > 0;
  if (!exists) {
    await admin.query(`CREATE DATABASE "${database.replaceAll('"', '""')}"`);
  }
  await admin.end();

  console.log(exists ? `Database "${database}" is ready.` : `Created database "${database}".`);
  console.log(`DATABASE_URL=${url.href.replace(/:\/\/([^:]+):[^@]+@/, "://$1:***@")}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
