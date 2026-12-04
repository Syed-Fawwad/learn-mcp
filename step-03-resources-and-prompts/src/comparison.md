# Tool Design Comparison: Good vs Bad

## The Bad Tool: `tool_action`

```typescript
export const badToolSchema = z.object({
  data: z.any().optional(),
  action: z.string().optional(),
  id: z.any().optional(),
  extra: z.any().optional(),
});

export async function badTool(input: unknown): Promise<string> {
  return `Something happened: ${JSON.stringify(input)}`;
}
```

### Problems:

1. **Vague name**: `tool_action` doesn't tell the model what it does. Is it creating, reading, deleting?
2. **No description**: The model has no context for when to call this tool.
3. **Loose schema**: All fields are optional. `z.any()` allows anything, so the model might send garbage or miss required fields.
4. **No required fields**: The model can call this with no input at all.
5. **Poor error handling**: If something goes wrong, it throws and crashes instead of returning a helpful message.
6. **Bad output**: Just a string with the input echoed back. The model can't parse it or act on it.
7. **No annotations**: The host doesn't know if this tool is safe or destructive.

**Result**: The model is confused about what this tool does and when to call it. It makes wrong calls, wastes tokens, and gets useless responses.

---

## The Good Tools: Notes toolset

### `list_notes`

```typescript
server.registerTool(
  "list_notes",
  {
    description: "List all notes. Call this when you need to see what notes exist, find a note by title, or count how many notes are stored.",
    inputSchema: listNotesSchema,
  },
  async () => { /* ... */ },
  { readOnlyHint: true },
);
```

### `get_note`

```typescript
server.registerTool(
  "get_note",
  {
    description: "Get the full details of a single note by its ID. Call this when you need to read the complete content of a specific note. The ID comes from list_notes.",
    inputSchema: getNoteSchema,
  },
  async ({ id }) => { /* ... */ },
  { readOnlyHint: true },
);
```

### `create_note`

```typescript
server.registerTool(
  "create_note",
  {
    description: "Create a new note with a title and content. Call this when you want to add or save a new note. Returns the note with its assigned ID.",
    inputSchema: createNoteSchema,
  },
  async ({ title, content }) => { /* ... */ },
);
```

### `delete_note`

```typescript
server.registerTool(
  "delete_note",
  {
    description: "Delete a note by its ID. This action cannot be undone. Call this only when you are sure you want to remove a note permanently.",
    inputSchema: deleteNoteSchema,
  },
  async ({ id }) => { /* ... */ },
  { destructiveHint: true },
);
```

### Why This Design Works:

1. **Clear names**: `list_notes`, `get_note`, `create_note`, `delete_note` tell the model exactly what each tool does.
2. **Rich descriptions**: Each description explains WHEN to call the tool. For example, `list_notes` says "Call this when you need to see what notes exist".
3. **Tight schemas**: 
   - Required fields only (no optional fields unless sensible)
   - `z.string().min(1).max(200)` constrains input
   - `z.string().min(1).max(100)` for IDs prevents garbage
   - No `z.any()` - everything is validated
4. **Structured output**: Returns both human-readable text AND machine-readable JSON, so the model can parse and act on results.
5. **Friendly error handling**: Catches errors and returns helpful messages like "Note with ID 'xyz' not found. Use list_notes to see available notes."
6. **Annotations**: 
   - `readOnlyHint: true` on read tools tells the host these are safe
   - `destructiveHint: true` on delete tells the host to ask for confirmation
7. **Granularity**: Four separate tools for four distinct jobs, not one confused tool that tries to do everything.

**Result**: The model understands what each tool does, calls them correctly, and gets usable results.

---

## Impact: Better Design, Better Results

| Aspect | Bad Tool | Good Tools |
|--------|----------|-----------|
| Tool selection | Model is confused; calls wrong or guesses | Model understands exactly what each tool does |
| Tokens wasted | High on wrong calls and retries | Low; model calls correctly on first try |
| Model confidence | Unclear when and how to use the tool | Clear description tells model when to use it |
| Error recovery | No; crash instead of helpful message | Easy; model gets clear error and can retry |
| Security signals | None; host doesn't know if safe | Host sees annotations and can confirm dangerous operations |
| Output parsing | No structure; just echoed text | Structured JSON plus human-readable text |

**Lesson**: Tool design directly affects how well the model understands your server. Clear names, rich descriptions, tight schemas, structured output, and annotations make the difference between a tool the model uses correctly and one it avoids or misuses.
