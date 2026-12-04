import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import {
  listNotesSchema,
  getNoteSchema,
  createNoteSchema,
  deleteNoteSchema,
  listNotes,
  getNote,
  createNote,
  deleteNote,
} from "./tools";

function createServer(env: { NOTES: KVNamespace }) {
  const server = new McpServer({
    name: "learn-mcp-step-02",
    version: "1.0.0",
  });

  // list_notes: Get all notes
  server.registerTool(
    "list_notes",
    {
      description:
        "List all notes. Call this when you need to see what notes exist, find a note by title, or count how many notes are stored.",
      inputSchema: listNotesSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    async () => {
      const result = await listNotes(env.NOTES);
      const noteLines = result.notes.map((note) => `- ${note.id} | ${note.title}`).join("\n");
      return {
        content: [
          {
            type: "text" as const,
            text: `Found ${result.count} note(s):\n${noteLines}`,
          },
        ],
        structuredContent: result,
      };
    },
  );

  // get_note: Get a single note by ID
  server.registerTool(
    "get_note",
    {
      description:
        "Get the full details of a single note by its ID. Call this when you need to read the complete content of a specific note. The ID comes from list_notes.",
      inputSchema: getNoteSchema,
      annotations: {
        readOnlyHint: true,
      },
    },
    async (args) => {
      const { id } = args as { id: string };
      const result = await getNote(env.NOTES, id);
      return {
        content: [
          {
            type: "text" as const,
            text: `Title: ${result.note.title}\nID: ${result.note.id}\nContent:\n${result.note.content}`,
          },
        ],
        structuredContent: result.note,
      };
    },
  );

  // create_note: Add a new note
  server.registerTool(
    "create_note",
    {
      description:
        "Create a new note with a title and content. Call this when you want to add or save a new note. Returns the note with its assigned ID.",
      inputSchema: createNoteSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
      },
    },
    async (args) => {
      const { title, content } = args as { title: string; content: string };
      const result = await createNote(env.NOTES, title, content);
      return {
        content: [
          {
            type: "text" as const,
            text: `Created: "${result.note.title}"\nID: ${result.note.id}\nUse get_note with this id to read it back.`,
          },
        ],
        structuredContent: result.note,
      };
    },
  );

  // delete_note: Remove a note by ID
  server.registerTool(
    "delete_note",
    {
      description:
        "Delete a note by its ID. This action cannot be undone. Call this only when you are sure you want to remove a note permanently.",
      inputSchema: deleteNoteSchema,
      annotations: {
        destructiveHint: true,
      },
    },
    async (args) => {
      const { id } = args as { id: string };
      const result = await deleteNote(env.NOTES, id);
      return {
        content: [
          {
            type: "text" as const,
            text: `Deleted note ID: ${result.id}`,
          },
        ],
        structuredContent: { id: result.id, deleted: true },
      };
    },
  );

  return server;
}

export default {
  fetch(request: Request, env: { NOTES: KVNamespace }, ctx: ExecutionContext) {
    return createMcpHandler(() => createServer(env))(request, env, ctx);
  },
};
