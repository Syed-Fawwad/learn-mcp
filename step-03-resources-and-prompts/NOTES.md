# Step 03: Resources and Prompts - Implementation Notes

## What It Does

This server extends the step-02 notes toolset by adding:

1. **Resources**: Each note is exposed as a resource with URI `note://{id}`, containing the note's text content. Clients can discover resource URIs through the `note_resource_uris` tool and attach them to conversations.

2. **Prompts**: One prompt, `summarize_notes`, accepts an optional `tag` argument to filter and summarize notes matching that tag.

3. **Notifications**: The server sends `sendResourceListChanged()` notifications when notes are created or deleted, allowing subscribing clients to refresh their resource lists.

## How to Run, Test, and Deploy

### Local development
```bash
cd step-03-resources-and-prompts
npm install
npx wrangler dev
```

Test locally with curl:
```bash
# Create a note
curl -X POST http://localhost:8787/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"create_note","arguments":{"title":"My Note","content":"Test content"}}}'

# List notes
curl -X POST http://localhost:8787/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'

# Get resource URIs (to discover notes as resources)
curl -X POST http://localhost:8787/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"note_resource_uris","arguments":{}}}'
```

### Deployment
```bash
npx wrangler deploy
```

The server deploys to Cloudflare Workers and is live at the URL shown in the deploy output.

## Design Decisions

### Why note_resource_uris as a tool, not through resources/list

The `createMcpHandler` from the agents package does not expose `resources/list` and `resources/read` endpoints directly in this stateless pattern. Instead, we provide a tool (`note_resource_uris`) that returns note URIs as structured data. This allows the model to discover which notes can be attached as resources, and clients can then use those URIs with their native resource attachment UI.

This is a workaround for the step-03 architecture. Future steps (or clients with deeper MCP support) could implement proper resource discovery.

### Why sendResourceListChanged() is called but clients may not see it

The `sendResourceListChanged()` call works at the protocol level, but it only reaches clients that have an open `subscriptions/listen` stream. In Claude Desktop and claude.ai, resource notifications may not be fully visible yet. The step README notes this is fine for now - clients can discover resources through the tool or by manual MCP Inspector inspection.

### Why prompts are still included despite being less common

MCP prompts are still part of the spec and are tested by some clients. Including the `summarize_notes` prompt demonstrates the concept, even though step 10 (Skills over MCP) will show the more modern pattern for reusable procedures. Prompts are kept minimal here - just one, to avoid bloating the example.

### Schemas and validation

- All tool inputs are validated with Zod schemas, keeping them tight:
  - `create_note` requires non-empty title and content
  - `get_note` and `delete_note` require an ID
  - `note_resource_uris` takes no arguments
  - `summarize_notes` prompt accepts an optional tag string

- Each resource URI follows the pattern `note://{id}`, making it predictable for clients to construct and parse.

### Tool, Resource, or Prompt? (Analysis)

| Feature | Type | Why |
|---------|------|-----|
| list_notes | Tool | The model decides when to list notes to find one, so this is a tool. |
| get_note | Tool | The model fetches a specific note by ID; this is a tool. |
| create_note | Tool | The model creates a new note; this is a tool. |
| delete_note | Tool | The model deletes a note; this is a tool. |
| note_resource_uris | Tool | The model needs to discover which notes are available as resources; this is a tool. |
| note://{id} | Resource | A note's text is static data the user wants to attach to the conversation; this is a resource. |
| summarize_notes | Prompt | The user picks "summarize my notes" from a menu; this is a prompt. |

**Suggestion for future steps**: Once true resource endpoints are exposed, `note_resource_uris` could be replaced with proper `resources/list` and `resources/read` handlers, and clients would discover notes automatically without calling a tool.

## DRAFT: Why This Step Matters

DRAFT: (Please rewrite this section explaining the design tradeoffs in this step and what the learner should understand about when to use each primitive.)
