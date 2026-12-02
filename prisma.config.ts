import "dotenv/config";
import { defineConfig } from "prisma/config";

// Same defaults as scripts/db/start.ts, so `prisma generate` works before .env exists.
const FALLBACK_URL = "postgresql://postgres:postgres@127.0.0.1:5433/resumo";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.DATABASE_URL ?? FALLBACK_URL,
  },
});
