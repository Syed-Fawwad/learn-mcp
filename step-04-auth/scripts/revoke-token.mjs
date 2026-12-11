#!/usr/bin/env node

import { createHash } from "crypto";
import { execSync } from "child_process";

// Parse args: token
const [token] = process.argv.slice(2);

if (!token || !token.startsWith("ef_")) {
  console.error("Usage: node revoke-token.mjs <token>");
  console.error("Example: node revoke-token.mjs ef_...");
  process.exit(1);
}

// Compute SHA-256 hash
const hash = createHash("sha256").update(token).digest("hex");

try {
  // Delete token:<hash> key
  execSync(`npx wrangler kv:key delete --namespace-id 2985e64982c24d7eb2ae43aa83c078dc --remote "token:${hash}"`, {
    stdio: "inherit",
  });

  console.log(`\n✓ Token revoked\n`);
} catch (err) {
  console.error(`Error revoking token: ${err.message}`);
  process.exit(1);
}
