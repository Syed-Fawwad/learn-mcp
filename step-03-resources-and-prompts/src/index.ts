import { McpServer, UriTemplate } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";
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
    name: "learn-mcp-step-03",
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

  // Note resource URIs (for clients to discover and attach notes as resources)
  // This tool returns URIs that can be used with resources/read in the MCP protocol
  server.registerTool(
    "note_resource_uris",
    {
      description:
        "Get all note URIs that can be attached as resources. Each note is available at note://{id}. Use this to find resource URIs to pass to your MCP client.",
      inputSchema: z.object({}),
      annotations: {
        readOnlyHint: true,
      },
    },
    async () => {
      const result = await listNotes(env.NOTES);
      const resourceUris = result.notes.map((note) => `note://${note.id}`);
      return {
        content: [
          {
            type: "text" as const,
            text: `Available note resources:\n${resourceUris.map((uri) => `- ${uri}`).join("\n")}`,
          },
        ],
        structuredContent: { uris: resourceUris, count: resourceUris.length },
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
      // Notify clients that the resource list changed (new note available as a resource)
      server.sendResourceListChanged();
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
      // Notify clients that the resource list changed (note no longer available)
      server.sendResourceListChanged();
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

  // Register the summarize_notes prompt
  const summarizeArgsSchema = z.object({
    tag: z.string().optional().describe("Optional: filter notes by this tag (searches in title and content)"),
  });

  server.registerPrompt(
    "summarize_notes",
    {
      description: "Summarize all notes or notes with a specific tag. Use this to get a brief overview of your notes.",
      argsSchema: summarizeArgsSchema,
    },
    async (args: unknown) => {
      const parsed = summarizeArgsSchema.parse(args || {});
      const tag = parsed.tag || undefined;
      const result = await listNotes(env.NOTES);

      let filteredNotes = result.notes;
      if (tag) {
        filteredNotes = result.notes.filter(
          (note) => note.title.includes(tag) || note.content.includes(tag),
        );
      }

      const notesSummary = filteredNotes
        .map((note) => `**${note.title}** (${note.id}):\n${note.content.substring(0, 150)}...`)
        .join("\n\n");

      return {
        messages: [
          {
            role: "user" as const,
            content: {
              type: "text" as const,
              text: `Here are my notes${tag ? ` matching "${tag}"` : ""}. Please summarize them:\n\n${notesSummary || "(no notes)"}`,
            },
          },
        ],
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
