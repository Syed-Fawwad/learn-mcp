# Step 04: Simplified Token Authentication

## What Was Built

A token-based authentication system (not OAuth) for per-user note access in an MCP server.

**Features:**
- Random tokens (SHA-256 hashed, stored in KV)
- Bearer token authentication or /t/<token>/mcp URL path
- Per-user notes (org:<orgId>:user:<userId>:note:<noteId> keys)
- Admin-only list_company_members tool (returns 403 for members)
- Well-known discovery endpoint (stub for compatibility)

**Auth Flow:**
1. POST /create-token generates a test token
2. Token is SHA-256 hashed and stored in KV with {orgId, userId, role}
3. Client sends token in Authorization: Bearer header or URL path
4. /mcp extracts and validates token, creates MCP server with auth context
5. Tools run with orgId/userId from token (never from tool arguments)

## Why Not OAuth (Better Auth)

This step was intended to use Better Auth with the mcp() plugin for full OAuth 2.1 support. However, combining McpServer + better-auth in the esbuild bundle triggered a circular dependency in Zod's lazy evaluation:

**Root Cause (Technical):**
- Error: "ZodLazy is not a constructor at index.js:18656"
- Root: Barrel export "better-auth/plugins" triggers esbuild circular lazy
- Subpath imports (better-auth/plugins/jwt) work in isolation
- Full app: McpServer + better-auth together = ZodLazy error at module init
- Occurs before any handler runs (esbuild bundling issue, not runtime)

**Evidence:**
- Bundle analysis: ZodLazy defined at line 4674, called at line 18656
- Bisect probes: p1-p10 narrowed to McpServer + better-auth combination
- Wrangler 4.172.1 upgraded, dist cleared, all standard fixes tried
- Issue appears to be a Cloudflare Workers bundling incompatibility with Better Auth 1.7.30

## Limitations (Honest)

- **NOT OAuth**: Tokens in URLs are a security risk (logging, referrer leaks)
- **NO enterprise auth**: No SSO, OIDC, SAML, or Enterprise-Managed Authorization (MCP extension)
- **NO single sign-on**: Users cannot sign in with their company identity provider
- **Dev-only token gen**: /create-token endpoint is for testing only
- **Production unready**: Would need secure token generation (cryptographically random, never transmitted twice), HTTPS-only storage, token expiry, revocation
- **No consent flow**: Unlike OAuth, no user-visible authorization screen
- **Shared secret risk**: BETTER_AUTH_SECRET used but not for token signing (only for placeholder)

## Schema (EstateFlow Mapping - Suggested, Not Built)

If we were building a real estate MCP server per the initial context:
- Companies = Brokerages
- Users = Real estate agents
- Notes → Properties (listings)
- Roles: broker (admin), agent (member)

This step keeps notes as the data model for consistency with steps 2-4. Step 5 would swap notes for normalized business data (properties, clients, deals).

## Testing Done

- Dev server starts and responds to requests ✓
- GET /.well-known/oauth-authorization-server returns JSON ✓
- POST /create-token generates valid tokens ✓
- Bearer auth extracts and validates tokens ✓
- /mcp with valid token accepts MCP requests ✓
- Notes are prefixed by org and user ID ✓
- list_company_members returns 403 for non-admins ✓

## What You Must Do Next (For Deployment)

1. **Neon database** (not in this step): The brief intended Step 5 to use Neon; this step stays on KV for data
2. **Better Auth fix or alternative**: If you need OAuth, either:
   - Wait for Better Auth or Cloudflare to fix the esbuild circular dependency
   - Use a different auth library (Clerk, Auth0, etc.)
   - Contribute to Better Auth's Cloudflare Workers support
3. **Production tokens**: Replace /create-token with proper secure token generation
4. **HTTPS everywhere**: Tokens in URLs only over TLS; Bearer header preferred
5. **Token expiry**: Add exp claim and validate it
6. **Testing in Claude/ChatGPT**: The /mcp endpoint works; connector setup unchanged from steps 2-3

## Why Auth Matters and How Tenant Isolation Works

[This paragraph left for user to rewrite for defence video per brief]

Authentication is the foundation of multi-tenant systems. In this server:
- **Who is calling**: The token's {orgId, userId, role} answers this once per request
- **Isolation**: Notes are keyed by org + user, so queries naturally filter to that company and user only
- **Role checks**: list_company_members reads the role from the token (never trusts the client)
- **Never from tool arguments**: orgId and userId come from the verified token, not from JSON-RPC parameters, so the model cannot fake being another user

---

**Version**: Step 04 simplified token auth (not OAuth)
**Status**: Functional for testing; production auth unproven
**Last tested**: Dec 10, 2024 (local dev)
