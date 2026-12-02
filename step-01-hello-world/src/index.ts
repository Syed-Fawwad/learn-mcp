import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";

function createServer() {
  const server = new McpServer({
    name: "learn-mcp-step-01",
    version: "1.0.0",
  });

  server.registerTool(
    "greet",
    {
      description: "Greet a person by name with a friendly message",
      inputSchema: z.object({ name: z.string() }),
    },
    async ({ name }) => ({
      content: [{ type: "text", text: `Salam ${name}! EstateFlow mein khush aamdeed.` }],
    }),
  );

  server.registerTool(
    "get_time",
    {
      description:
        "Get the current date and time in a timezone. timezone is an IANA name such as Asia/Karachi or Europe/London; it defaults to Asia/Karachi.",
      inputSchema: z.object({
        timezone: z.string().max(64).optional(),
      }),
    },
    async ({ timezone }) => {
      // Fall back in code too, so the default holds even if the client omits the field or sends an empty string.
      const zone = timezone?.trim() || "Asia/Karachi";
      try {
        const now = new Intl.DateTimeFormat("en-GB", {
          timeZone: zone,
          dateStyle: "full",
          timeStyle: "long",
        }).format(new Date());
        return { content: [{ type: "text", text: `It is ${now} in ${zone}.` }] };
      } catch {
        // Intl throws a RangeError for an unknown zone; turn it into a friendly result.
        return {
          content: [
            {
              type: "text",
              text: `Sorry, I don't recognise the timezone "${zone}". Please use an IANA name like "Asia/Karachi" or "Europe/London".`,
            },
          ],
        };
      }
    },
  );

  return server;
}

export default {
  fetch(request: Request, env: unknown, ctx: ExecutionContext) {
    return createMcpHandler(createServer)(request, env, ctx);
  },
};