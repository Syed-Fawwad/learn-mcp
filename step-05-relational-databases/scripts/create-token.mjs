#!/usr/bin/env node

import { randomBytes, createHash } from "crypto";
import { execSync } from "child_process";

// Parse args: orgId, userId, role (member|admin), days (optional, default 30)
const [orgId, userId, role, daysArg] = process.argv.slice(2);
const days = daysArg ? parseInt(daysArg, 10) : 30;

// Validate
if (!orgId || !userId || !role) {
  console.error("Usage: node create-token.mjs <orgId> <userId> <member|admin> [days]");
  console.error("Example: node create-token.mjs karachi-homes agent-001 member");
  process.exit(1);
}

if (!/^[a-z0-9-]+$/.test(orgId) || orgId.length > 40) {
  console.error("Error: orgId must be a-z0-9-, max 40 chars");
  process.exit(1);
}

if (!/^[a-z0-9-]+$/.test(userId) || userId.length > 40) {
  console.error("Error: userId must be a-z0-9-, max 40 chars");
  process.exit(1);
}

if (role !== "member" && role !== "admin") {
  console.error("Error: role must be 'member' or 'admin'");
  process.exit(1);
}

if (days <= 0 || days > 365) {
  console.error("Error: days must be 1-365");
  process.exit(1);
}

// Generate token: ef_<base64url(32 random bytes)>
const randomBytes32 = randomBytes(32);
const base64url = randomBytes32
  .toString("base64")
  .replace(/\+/g, "-")
  .replace(/\//g, "_")
  .replace(/=/g, "");
const token = `ef_${base64url}`;

// Compute SHA-256 hash
const hash = createHash("sha256").update(token).digest("hex");

// Expiry: now + days
const expiresAt = Math.floor(Date.now() / 1000) + days * 86400;

// Store token: KV key token:<hash> = {orgId, userId, role, expiresAt}
const tokenRecord = JSON.stringify({ orgId, userId, role, expiresAt });

try {
  // Write to temp file for wrangler
  const fs = await import("fs");
  const path = await import("path");
  const tmpfile = path.join("/tmp", `token-${Date.now()}.json`);
  fs.writeFileSync(tmpfile, tokenRecord);

  execSync(
    `wrangler kv key put "token:${hash}" --namespace-id 2985e64982c24d7eb2ae43aa83c078dc --remote --path ${tmpfile}`,
    { stdio: "inherit" }
  );

  // Also store member record
  const memberKey = `member:${orgId}:${userId}`;
  const memberRecord = JSON.stringify({ role });
  const memberFile = path.join("/tmp", `member-${Date.now()}.json`);
  fs.writeFileSync(memberFile, memberRecord);

  execSync(
    `wrangler kv key put "${memberKey}" --namespace-id 2985e64982c24d7eb2ae43aa83c078dc --remote --path ${memberFile}`,
    { stdio: "inherit" }
  );

  // Clean up
  fs.unlinkSync(tmpfile);
  fs.unlinkSync(memberFile);

  // Print token URL ONCE
  console.log(
    `\n✓ Token created for ${role} ${userId}@${orgId}, valid ${days} days\n` +
    `Use this URL in Claude/ChatGPT MCP connector:\n` +
    `https://learn-mcp-step-04.estateflow-fawwad.workers.dev/t/${token}/mcp\n`
  );
} catch (err) {
  console.error(`Error storing token: ${err.message}`);
  process.exit(1);
}
