# Step 02: Designing Good Tools

## What This Server Does

This server demonstrates tool design principles by implementing a **notes toolset** stored in Cloudflare Workers KV:

- **`list_notes`**: View all stored notes (read-only)
- **`get_note`**: Fetch a single note by ID (read-only)
- **`create_note`**: Add a new note with title and content
- **`delete_note`**: Remove a note by ID (destructive)

Each tool has a clear name, a description that tells the model WHEN to use it, tight input schemas with validation, structured JSON output plus human-readable text, and annotations (readOnlyHint, destructiveHint) so hosts like Claude know which tools are safe or risky.

## Why KV Instead of Memory

Cloudflare Workers may run many copies of your code. If notes were stored in a Worker's memory, they would vanish after each request and never be shared between copies. Workers KV is a shared key-value store every copy can read, so notes survive and are accessible to all users.

## Running Locally

1. Set up the KV namespace (see "Creating the KV Namespace" below first):

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the local dev server:
   ```bash
   npx wrangler dev
   ```

   Server will be at `http://127.0.0.1:8787/mcp`

## Testing with MCP Inspector

1. With the server running, open the MCP Inspector:
   ```bash
   npx @modelcontextprotocol/inspector
   ```

2. Connect to `http://127.0.0.1:8787/mcp`

3. Test each tool:
   - **list_notes** (no input) - should return empty list
   - **create_note** with `title: "My First Note"` and `content: "Some content"` - should return the note with an ID
   - **list_notes** again - should show the note you just created
   - **get_note** with the ID from above - should return full note details
   - **delete_note** with that ID - should remove it
   - **list_notes** again - should be empty

## Important Notes on Design and KV Behavior

**KV Consistency:** Workers KV is eventually consistent. A note created by `create_note` will appear in `list_notes` within a few seconds, but `get_note` by id works immediately (since you have the exact key). If `list_notes` doesn't show a newly created note, wait a few seconds and retry.

**Text Block Contains Data:** Models read the TEXT part of tool results, not structuredContent. The text block carries the actual information (title, content, id, error messages) so the model can understand what happened without parsing JSON.

**Annotations and Confirmations:** Hosts like Claude use `readOnlyHint: true` on read tools to show they are safe, and `destructiveHint: true` on delete to ask for user confirmation before calling the tool. The model sees these hints and respects them.

## Creating the KV Namespace

Before deploying or running locally, create a KV namespace:

```bash
npx wrangler kv namespace create NOTES
```

This outputs a namespace ID. Copy that ID and paste it into `wrangler.jsonc` in the `kv_namespaces` array:

```json
"kv_namespaces": [
  {
    "binding": "NOTES",
    "id": "PASTE_ID_HERE"
  }
]
```

Replace `PASTE_ID_HERE` with the actual ID from the wrangler command output.

## Deployment

Deploy to Cloudflare:
```bash
npx wrangler deploy
```

**Live URL:** https://learn-mcp-step-02.estateflow-fawwad.workers.dev/mcp

(Replace with your actual deployed URL after running deploy)

## Tool Design Principles (Draft - Syed will rewrite)

### Good Design vs Bad Design

Each tool in this server follows these principles:

1. **Clear name**: `list_notes`, `get_note`, `create_note`, `delete_note` - the model knows exactly what each does
2. **Rich description**: Each description says WHEN to call it, not just what it does
3. **Tight schema**: 
   - Only required fields (no optional unless sensible)
   - `z.string().min(1).max(100)` limits prevent garbage input
   - No `z.any()` - everything is validated
4. **Structured output**: Returns both readable text AND machine-readable JSON
5. **Friendly errors**: Returns helpful messages instead of crashing
6. **Annotations**: `readOnlyHint` on reads, `destructiveHint` on delete so hosts ask for confirmation
7. **Right granularity**: Four separate tools, each with one job

A badly designed tool (see `src/bad-design.ts`) has a vague name, loose schema (everything optional, `z.any()`), no description, no error handling, and no output structure. Models call it wrong, waste tokens, and get garbage back.

**Result**: Good design → model calls tools correctly. Bad design → model is confused and wastes context.

## Testing in Claude

NOT TESTED YET. After deploy, connect the server in Claude Desktop and try these prompts to see if the model calls the right tool.

## Testing in ChatGPT

NOT DONE YET (requires paid developer mode).

## Files in This Step

- `src/index.ts` - Main server with 4 notes tools and annotations
- `src/tools.ts` - Tool implementations (listNotes, getNote, createNote, deleteNote)
- `src/bad-design.ts` - Deliberately bad tool for comparison
- `src/comparison.md` - Side-by-side comparison: why good design works
- `wrangler.jsonc` - Worker config with KV binding (placeholder IDs to be filled in)
- `package.json`, `tsconfig.json` - Standard TypeScript setup
