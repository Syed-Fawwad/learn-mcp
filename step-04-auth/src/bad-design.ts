import { z } from "zod";

// DELIBERATELY BAD DESIGN - For comparison only. Do NOT register this tool.
// This shows what NOT to do when designing MCP tools.

export const badToolSchema = z.object({
  data: z.any().optional(),
  action: z.string().optional(),
  id: z.any().optional(),
  extra: z.any().optional(),
});

export async function badTool(input: unknown): Promise<string> {
  // Vague name: "tool_action"
  // No clear description of when to use it
  // Loose schema: everything optional, any() allows anything
  // Poor error handling: would throw and crash instead of returning a friendly error
  // No structured output: just returns a string with no machine-readable data

  return `Something happened: ${JSON.stringify(input)}`;
}
