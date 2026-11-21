import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Next.js 밖에서 실행되는 drizzle-kit CLI는 .env.local을 자동으로 읽지 않는다.
config({ path: ".env.local" });

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
