import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

import {
  listNotesSchema,
  getNoteSchema,
  createNoteSchema,
  deleteNoteSchema,
} from "./tools";

export interface Env {
  NOTES: KVNamespace;
  AUTH_DB: D1Database;
  BETTER_AUTH_SECRET: string;
}

// Token context type
interface AuthContext {
  token: string;
  orgId: string;
  userId: string;
  role: "admin" | "member";
}

// Extract token from Bearer header or URL path /t/<token>/mcp
function extractToken(request: Request): string | null {
  const url = new URL(request.url);

  // Check URL path: /t/<token>/mcp
  const pathMatch = url.pathname.match(/^\/t\/([^/]+)\/mcp/);
  if (pathMatch) {
    return pathMatch[1];
  }

  // Check Authorization header
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.substring(7);
  }

  return null;
}

// Hash token using SubtleCrypto (Web Crypto API)
async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Look up token in KV (key: sha256(token))
// Validates: format, existence, and expiry
async function getTokenAuth(kv: KVNamespace, token: string): Promise<AuthContext | null> {
  // Validate format: must start with ef_
  if (!token.startsWith("ef_")) {
    return null;
  }

  const hash = await hashToken(token);
  const record = (await kv.get(`token:${hash}`, "json")) as any;

  if (!record) {
    return null;
  }

  // Check expiry (expiresAt is Unix timestamp in seconds)
  if (record.expiresAt && record.expiresAt < Math.floor(Date.now() / 1000)) {
    return null; // token expired
  }

  return { token, ...record };
}

// Create a note key with org and user ID
function noteKey(orgId: string, userId: string, noteId: string): string {
  return `org:${orgId}:user:${userId}:note:${noteId}`;
}

// List note keys for a user (prefix search)
function notePrefix(orgId: string, userId: string): string {
  return `org:${orgId}:user:${userId}:note:`;
}

function createServer(authInfo: AuthContext, kv: KVNamespace) {
  const server = new McpServer({
    name: "learn-mcp-step-04",
    version: "1.0.0",
  });

  // list_notes: list only this user's notes
  server.registerTool(
    "list_notes",
    {
      description: "List all your notes.",
      inputSchema: listNotesSchema,
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const prefix = notePrefix(authInfo.orgId, authInfo.userId);
        const list = await kv.list({ prefix });
        const notes: any[] = [];

        for (const item of list.keys) {
          const note = await kv.get(item.name, "json");
          if (note) notes.push(note);
        }

        const textLines = [`Found ${notes.length} note(s):`];
        const displayed = Math.min(notes.length, 50);
        for (let i = 0; i < displayed; i++) {
          textLines.push(`- ${notes[i].id} | ${notes[i].title}`);
        }
        if (notes.length > 50) {
          textLines.push(`and ${notes.length - 50} more`);
        }
        return {
          content: [{ type: "text", text: textLines.join("\n") }],
          structuredContent: { notes, count: notes.length },
        };
      } catch (err) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // get_note: get a specific note (must be user's own)
  server.registerTool(
    "get_note",
    {
      description: "Get one of your notes by ID.",
      inputSchema: getNoteSchema,
      annotations: { readOnlyHint: true },
    },
    async (input: any) => {
      try {
        const key = noteKey(authInfo.orgId, authInfo.userId, input.id);
        const note = (await kv.get(key, "json")) as any; // Note shape controlled by create_note
        if (!note) {
          return {
            content: [{ type: "text", text: `Note ${input.id} not found` }],
            isError: true,
          };
        }

        return {
          content: [
            {
              type: "text",
              text: `Title: ${note.title}\nID: ${note.id}\nContent:\n${note.content}`,
            },
          ],
          structuredContent: { note },
        };
      } catch (err) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // create_note: create a note for this user
  server.registerTool(
    "create_note",
    {
      description: "Create a new note.",
      inputSchema: createNoteSchema,
      annotations: { readOnlyHint: false },
    },
    async (input: any) => {
      try {
        const id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const note = {
          id,
          title: input.title,
          content: input.content,
          createdAt: new Date().toISOString(),
        };

        const key = noteKey(authInfo.orgId, authInfo.userId, id);
        await kv.put(key, JSON.stringify(note));

        return {
          content: [
            {
              type: "text",
              text: `Created: ${note.title}\nID: ${id}\nUse get_note with this id to read it back.`,
            },
          ],
          structuredContent: { note },
        };
      } catch (err) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // delete_note: delete a note (must be user's own)
  server.registerTool(
    "delete_note",
    {
      description: "Delete one of your notes by ID.",
      inputSchema: deleteNoteSchema,
      annotations: { destructiveHint: true },
    },
    async (input: any) => {
      try {
        const key = noteKey(authInfo.orgId, authInfo.userId, input.id);
        const note = await kv.get(key, "json");
        if (!note) {
          return {
            content: [{ type: "text", text: `Note ${input.id} not found` }],
            isError: true,
          };
        }

        await kv.delete(key);

        return {
          content: [{ type: "text", text: `Deleted: ${input.id}` }],
          structuredContent: { id: input.id },
        };
      } catch (err) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  // list_company_members: admin only, real list from KV
  server.registerTool(
    "list_company_members",
    {
      description: "List members in your company (admin only).",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      if (authInfo.role !== "admin") {
        return {
          content: [
            {
              type: "text",
              text: `Forbidden: only admins can list members (you are ${authInfo.role})`,
            },
          ],
          isError: true,
        };
      }

      try {
        // List all members in this org: member:<orgId>:*
        const prefix = `member:${authInfo.orgId}:`;
        const list = await kv.list({ prefix });
        const members: any[] = [];

        for (const item of list.keys) {
          const memberRecord = await kv.get(item.name, "json");
          if (memberRecord) {
            // Extract userId from key member:<orgId>:<userId>
            const userId = item.name.substring(prefix.length);
            members.push({ userId, ...memberRecord });
          }
        }

        const textLines = [`Company: ${authInfo.orgId}, ${members.length} member(s):`];
        for (const member of members) {
          textLines.push(`- ${member.userId} | ${member.role}`);
        }
        return {
          content: [{ type: "text", text: textLines.join("\n") }],
          structuredContent: { members, count: members.length },
        };
      } catch (err) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
          isError: true,
        };
      }
    }
  );

  return server;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    // POST /mcp: MCP endpoint (token-protected)
    // Match /t/<token>/mcp or /mcp directly
    const tokenMatch = url.pathname.match(/^\/t\/([A-Za-z0-9_-]{20,100})\/mcp\/?$/);
    const isMcpPath = url.pathname === "/mcp" || url.pathname === "/mcp/";

    if (tokenMatch || isMcpPath) {
      let token: string | null = null;

      if (tokenMatch) {
        // Token from URL path: /t/<token>/mcp
        token = tokenMatch[1];
        // Rewrite request to /mcp
        const newUrl = new URL(request.url);
        newUrl.pathname = "/mcp";
        request = new Request(newUrl, request);
      } else {
        // Token from Authorization: Bearer header on /mcp
        token = extractToken(request);
      }

      let authInfo: AuthContext | null = null;

      if (token) {
        authInfo = await getTokenAuth(env.NOTES, token);
      }

      if (!authInfo) {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            error: { code: -32600, message: "Unauthorized" },
          }),
          {
            status: 401,
            headers: {
              "Content-Type": "application/json",
              "WWW-Authenticate":
                'Bearer realm="https://learn-mcp-step-04.estateflow-fawwad.workers.dev"',
            },
          }
        );
      }

      const server = createServer(authInfo, env.NOTES);
      const handler = createMcpHandler(() => server, { route: "/mcp" });

      return handler(request, env, ctx);
    }

    return new Response("Not Found", { status: 404 });
  },
};



