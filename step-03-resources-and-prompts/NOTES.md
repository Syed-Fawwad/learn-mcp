# Step 03: Resources and Prompts

## What This Server Does

This server extends step-02's notes toolset by demonstrating the three MCP primitives:

**Tools** (the model decides when to call them):
- `list_notes`, `get_note`, `create_note`, `delete_note` — manage notes in KV
- `note_resource_uris` — returns note URIs (workaround for resource discovery)

**Resources** (the app or user chooses to attach them):
- Each note is meant to be available as `note://{id}` for the user to attach
- Currently implemented via the `note_resource_uris` tool (see limitation below)

**Prompts** (the user picks them from a menu):
- `summarize_notes` — summarizes all notes or filters by optional `tag`

## The Three MCP Primitives: Who Controls What

| Primitive | Who Decides | When | Use Case |
|-----------|------------|------|----------|
| **Tool** | The model | At runtime based on the description and user intent | Actions, queries, decisions |
| **Resource** | The app or user | Manually, by choosing "attach this" | Reference data, context the user wants to add |
| **Prompt** | The user | From a menu or slash command | Reusable templates or workflows |

## Why We Use Each One Here

- `list_notes` is a **tool** because the model decides when to list notes
- `create_note` is a **tool** because the model creates notes based on user intent
- `note://{id}` is a **resource** because the user picks which notes to attach after the model suggests them
- `summarize_notes` is a **prompt** because the user picks "summarize" from a menu (not the model)

## What Works and What Is a Limitation

**What Works:**
- All 5 tools registered and functional on the live server
- Input validation with Zod (required fields, length limits)
- Friendly error messages (e.g., "note not found" with recovery instructions)
- Structured content (text + JSON) in all tool responses
- `sendResourceListChanged()` notifications sent when notes are created or deleted

**What Does NOT Work (Stateless Handler Limitation):**
- `resources/list` endpoint — not exposed by `createMcpHandler`
- `resources/read` endpoint — not exposed by `createMcpHandler`
- `prompts/list` endpoint — not exposed by `createMcpHandler`
- `prompts/get` endpoint — not exposed by `createMcpHandler`

**Proof:** When we tested against the local server:
```
curl ... -d '{"jsonrpc":"2.0","id":1,"method":"resources/list",...}'
Response: {"code":-32601,"message":"Method not found"}
```

Even though `registerResource()` and `registerPrompt()` compile and register successfully, the stateless `createMcpHandler` from the agents package does not route these protocol methods to the handlers.

## Why Stateless Servers Cannot Push Notifications

The `sendResourceListChanged()` call works at the protocol level, but it only reaches clients that have an open `subscriptions/listen` stream. In a stateless server:
- Each request creates a new McpServer instance
- No persistent connection between requests
- Notifications are fire-and-forget; there's no subscriber to listen on

For this bootcamp step, that is fine: clients discover resources through the `note_resource_uris` tool instead of relying on notifications.

## Workaround: The `note_resource_uris` Tool

Since `resources/list` doesn't work, we provide a tool that returns resource URIs:

```json
{
  "name": "note_resource_uris",
  "description": "Get all note URIs that can be attached as resources. Each note is available at note://{id}.",
  "uris": ["note://1796627581710-7u4a2midt", "note://1796381569605-di5l9bmzy"]
}
```

The user can then:
1. Call `note_resource_uris` to see available notes
2. Manually construct or copy a `note://{id}` URI
3. Attach it as a resource in their MCP client (if the client supports resource UI)

This is not ideal, but it works within the constraints of the stateless handler.

## How to Test

### Local (wrangler dev)
```bash
npx wrangler dev
```

Test with curl:
```bash
# Create a note
curl -X POST http://localhost:8787/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"create_note","arguments":{"title":"My Note","content":"Test"}}}'

# Get resource URIs
curl ... -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"note_resource_uris","arguments":{}}}'
```

### Live
```bash
npx wrangler deploy
# Server at: https://learn-mcp-step-03.estateflow-fawwad.workers.dev/mcp

# Connect in Claude Desktop Code tab, or test with curl as above (replace localhost with live URL)
```

## Testing Limitations

- **Resources and Prompts:** Cannot verify `resources/list`, `resources/read`, `prompts/list`, or `prompts/get` with curl because the handler doesn't expose them. Test these in Claude Desktop or ChatGPT if they support resource/prompt UI.
- **Tools:** Fully testable and working (all 5 verified on live server)

## Design Decisions

1. **Kept `sendResourceListChanged()` even though it doesn't reach subscribers**: It's correct protocol-level code and may be useful if the handler is upgraded in the future.

2. **Added `note_resource_uris` as a workaround**: This lets clients discover resources programmatically instead of relying on protocol endpoints that don't work in a stateless context.

3. **Prompt uses optional tag filter**: The `summarize_notes` prompt accepts an optional `tag` to demonstrate how prompts can take arguments. The model can choose to filter or summarize everything.

4. **Why not use Skills (from step 10) instead of Prompts?**: Skills are the modern pattern for reusable procedures. Prompts are still in the MCP spec but rarely used. We include both to show the difference: prompts are static templates the user picks; skills are tools the model calls when it needs them.

## Running Locally and Deployment

```bash
cd step-03-resources-and-prompts

# Install (exact deps, no --force or --legacy-peer-deps)
npm install

# Local dev
npx wrangler dev

# Type check
npx tsc --noEmit

# Deploy
npx wrangler deploy
```

**Live URL:** https://learn-mcp-step-03.estateflow-fawwad.workers.dev/mcp
