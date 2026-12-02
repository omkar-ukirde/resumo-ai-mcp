import "dotenv/config";
import pg from "pg";

/**
 * Removes the throwaway accounts created by the e2e helpers (cascades to their resumes).
 * Plain SQL through `pg`: Playwright's TypeScript loader cannot import the generated
 * Prisma client (it is ESM with `import.meta`), and a DELETE needs nothing more than this.
 */
export default async function globalTeardown() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const result = await client.query(`DELETE FROM "User" WHERE email LIKE 'e2e-%'`);
    console.log(`\n[e2e teardown] removed ${result.rowCount} throwaway account(s)`);
  } finally {
    await client.end();
  }
}
