#!/usr/bin/env node

import { Client } from "@neondatabase/serverless";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

// Load .dev.vars
dotenv.config({ path: ".dev.vars" });

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(__dirname, "../db/migrations");

async function runMigrations() {
  let databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("Error: DATABASE_URL not set in .dev.vars");
    process.exit(1);
  }

  // Strip channel_binding parameter if present (Neon serverless doesn't support it)
  databaseUrl = databaseUrl.replace(/[?&]channel_binding=[^&]*/g, "");

  const client = new Client({ connectionString: databaseUrl });

  try {
    await client.connect();
    console.log("✓ Connected to Neon");

    // Create migrations tracking table if it doesn't exist
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.migrations (
        id SERIAL PRIMARY KEY,
        name TEXT UNIQUE NOT NULL,
        applied_at TIMESTAMP DEFAULT NOW()
      );
    `);
    console.log("✓ Migrations table ready");

    // Read migration files in order
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of files) {
      const name = path.basename(file, ".sql");

      // Check if already applied
      const result = await client.query(
        "SELECT id FROM public.migrations WHERE name = $1",
        [name]
      );

      if (result.rows.length > 0) {
        console.log(`⏭️  ${name} (already applied)`);
        continue;
      }

      // Read and apply migration
      const sql = fs.readFileSync(path.join(migrationsDir, file), "utf-8");
      await client.query(sql);

      // Record migration
      await client.query(
        "INSERT INTO public.migrations (name) VALUES ($1)",
        [name]
      );
      console.log(`✓ ${name}`);
    }

    console.log("✓ All migrations applied");
  } catch (err) {
    console.error("Error:", err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

runMigrations();
