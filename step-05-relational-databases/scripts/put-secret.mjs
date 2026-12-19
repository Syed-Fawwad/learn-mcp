#!/usr/bin/env node

import { execSync } from "child_process";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const devVarsPath = path.join(__dirname, "../.dev.vars");

// Load .dev.vars silently
const config = dotenv.config({ path: devVarsPath });

if (config.error) {
  console.error("Error: Could not read .dev.vars");
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("Error: DATABASE_URL not found in .dev.vars");
  process.exit(1);
}

// Pipe the secret to wrangler without printing it
try {
  console.log("Setting DATABASE_URL secret...");
  execSync(`wrangler secret put DATABASE_URL`, {
    input: databaseUrl,
    stdio: ["pipe", "inherit", "inherit"],
  });
  console.log("✓ DATABASE_URL secret set");
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
