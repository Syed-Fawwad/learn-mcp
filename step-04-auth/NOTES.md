# Step 04: Simplified Token Authentication (Security Hardened)

## ⚠️ PARTIAL: Token Auth, NOT OAuth

**Better Auth 1.7.30 blocked on Cloudflare Workers with:**
```
TypeError: ZodLazy is not a constructor at index.js:18656
```

**Evidence of ZodLazy Issue:**
- Bundle analysis: ZodLazy defined ~line 4674, lazy() called ~18656 before initialization
- Root cause: Barrel export "better-auth/plugins" triggers esbuild circular lazy dependency
- Subpath imports (better-auth/plugins/jwt) work in isolation
- Combining McpServer + better-auth in same bundle = failure at module init
- Occurs during bundling (before any handler runs), not at runtime
- Wrangler 4.172.1, dist cleared, standard fixes tried – incompatibility confirmed

---

## Security Fixes Applied

**Removed:**
- POST /create-token HTTP endpoint (was open to anyone)
- GET /.well-known/oauth-authorization-server fake metadata

**Added:**
- Token expiry validation (expiresAt Unix seconds check)
- Real list_company_members (reads member:<orgId>:* KV prefix, admin only, 403 for members)
- Scripts for local token generation (scripts/create-token.mjs, scripts/revoke-token.mjs)

---

## How Token Auth Works Now

**Token Format:** `ef_` + base64url(32 random bytes), generated locally only

**KV Storage:**
- `token:<SHA256_hash>` → `{orgId, userId, role, expiresAt}`
- `member:<orgId>:<userId>` → `{role}`

**Auth Flow:**
1. Client sends token from `/t/<token>/mcp` URL path OR `Authorization: Bearer ef_...` header
2. Worker extracts token, computes SHA-256 hash
3. Looks up `token:<hash>` in KV
4. If found, not expired, and format valid: auth succeeds
5. If missing, expired, or malformed: 401 with `WWW-Authenticate: Bearer`
6. Never logs or echoes token in responses

**Per-User Isolation:**
- Notes keyed: `org:<orgId>:user:<userId>:note:<noteId>`
- orgId/userId from verified token only, never from tool arguments
- list_company_members reads `member:<orgId>:*` prefix, admin-only, 403 for non-admins

---

## Honest Limitations (NOT Production-Ready)

- **NOT OAuth**: Tokens in URLs risk exposure via logs, proxies, referrer headers
- **NO client consent UI**: Unlike OAuth, no user-visible authorization screen
- **NO SSO/OIDC/SAML**: No enterprise identity provider integration
- **NO password reset**: No user sign-up flow or password recovery
- **NO revocation audit**: Revoke-token deletes KV key but no audit trail
- **NO scaled expiry**: Expired tokens deleted from KV but no guarantee client won't retry
- **Script-only generation**: Tokens created by node scripts, never by API (requires terminal access)
- **Production-unready**: Needs HTTPS-only transport, secure random guarantee, monitoring

---

## What Production Would Need

1. **Token expiry enforcement**: Add exp claim, validate on every request
2. **Secure generation**: Cryptographic randomness, guarantee no transmission before first use
3. **Revocation audit log**: Who created, who revoked, when, why
4. **HTTPS-only**: Never transmit tokens over HTTP
5. **Admin-protected creation**: Not an open endpoint, not a local script
6. **Rotation policy**: Force tokens to refresh periodically
7. **Monitoring and alerts**: Log token creation, revocation, failed auth attempts

---

## Why Auth Matters and How Tenant Isolation Works

**[PARAGRAPH FOR USER TO REWRITE FOR DEFENCE VIDEO]**

Authentication is the foundation of multi-tenant systems. In this server:
- **Who is calling**: The token's {orgId, userId, role} answers this once per request
- **Isolation**: Notes are keyed by org + user, so queries naturally filter to that company and user only
- **Role checks**: list_company_members reads the role from the token (never trusts the client)
- **Never from tool arguments**: orgId and userId come from the verified token, not from JSON-RPC parameters, so the model cannot fake being another user

---

## Routing Fix: Token-in-URL Path

**Bug:** POST /t/<token>/mcp returned plain-text 404, so Claude's custom connector (which cannot send Authorization header) could not reach the MCP server.

**Root Cause:** `createMcpHandler(() => server)` did not know the handler was mounted at `/mcp`. After rewriting the request pathname to `/mcp` (line 319-320), the handler still expected the original path.

**Fix:** Added `route: "/mcp"` to createMcpHandler options:
```typescript
const handler = createMcpHandler(() => server, { route: "/mcp" });
```

**Result:** Both auth paths now work:
- `/t/<token>/mcp` → 200 tools/list (token extracted from URL)
- `/mcp` with `Authorization: Bearer ef_...` → 200 tools/list (token from header)
- Bad or expired token → 401 JSON with WWW-Authenticate header
- Other paths → 404

**Tested:** Dev and live worker, cross-org isolation, role-based access, all pass ✓

---

## Why Text Block Carries the Data

The model reads only the `text` field in tool responses, not `structuredContent`. Every tool now puts its key data in the text block: list_notes shows note titles and IDs, get_note shows full content, list_company_members shows member names and roles. This is why Step 2 and later steps always do this—the model cannot access structuredContent.

---

## Version**: Step 04 simplified token auth (security hardened, /create-token removed)
**Status**: Functional for testing; production auth unproven
**Last tested**: Dec 11, 2024 (local dev)

