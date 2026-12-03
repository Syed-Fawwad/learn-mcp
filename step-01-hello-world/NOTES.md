# Step 01: Hello World

## What This Server Does

This is a minimal remote MCP server running on Cloudflare Workers. It exposes two tools:
- **`greet`**: Takes a name and returns a greeting message
- **`get_time`**: Takes an optional IANA timezone (e.g. "Asia/Karachi", "Europe/London"), defaults to Asia/Karachi if empty or whitespace, and returns the current date and time formatted as a readable string. If the timezone is invalid, returns a friendly error message instead of crashing.

The server listens on the `/mcp` endpoint and communicates using the Model Context Protocol over HTTP.

## Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the local development server:
   ```bash
   npx wrangler dev
   ```

   The server will be available at `http://127.0.0.1:8787/mcp`

## Testing with MCP Inspector

1. Open the MCP Inspector:
   ```bash
   npx @modelcontextprotocol/inspector
   ```

2. Connect to the local server at `http://127.0.0.1:8787/mcp`, or to the live URL `https://learn-mcp-step-01.estateflow-fawwad.workers.dev/mcp`

3. Test the tools:
   - Call `greet` with a name parameter (e.g. "Syed")
   - Call `get_time` with no timezone (should use Asia/Karachi by default)
   - Call `get_time` with a timezone like "Europe/London"
   - Try an invalid timezone to see the error message

## Deployment

Deploy to Cloudflare Workers:
```bash
npx wrangler deploy
```

**Live URL:** https://learn-mcp-step-01.estateflow-fawwad.workers.dev/mcp

## Testing in Claude

Tested in Claude (free plan):
- Added server as custom connector using live URL
- Called `greet` tool - worked
- Called `get_time` tool with timezone "Mumbai" - tool returned formatted time
- Both tools called correctly by the model

Screenshot: <filename to be added by Syed>

## Testing in ChatGPT

ChatGPT test: NOT done yet (developer mode needs a paid plan).

## Why `createServer()` Runs on Every Request

**DRAFT: Syed will rewrite in his own words.**

The code uses the stateless pattern: `export default { fetch(request, env, ctx) { return createMcpHandler(createServer)(request, env, ctx); } }`. The `createServer` function is called inside each request's handler, building a fresh `McpServer` and registering its tools every time. This means we never rely on memory between requests - each call gets a new server with no shared state or sessions. If we stored the server in module-level memory instead, different requests might share state or see stale data, breaking isolation and causing bugs.
