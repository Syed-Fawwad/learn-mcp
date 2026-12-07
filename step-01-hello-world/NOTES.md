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

Screenshots: submitted in the hackathon form.

## Testing in ChatGPT

ChatGPT test: NOT done yet (developer mode needs a paid plan).

## Why `createServer()` Runs on Every Request

Every request calls `createServer()` to build a fresh McpServer from scratch. Cloudflare may run many copies of this Worker in different places, and none of them share memory. If I stored the server in module memory, different copies would not see each other's state, and old data would rot in memory between requests. The stateless pattern means: no memory, no sessions, no bugs. Each request gets a clean server with no baggage.

## Why Tool Descriptions Matter

The model reads the tool description to decide when to call it, not your code. I described `get_time` as "takes a timezone like Asia/Karachi or Europe/London" and when the user said "Mumbai", the model mapped that city name to the timezone Asia/Kolkata and called the tool. Good descriptions = model calls the right tool. Bad descriptions = model guesses wrong.
