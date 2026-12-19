import { McpServer } from "@modelcontextprotocol/server";
import { createMcpHandler } from "agents/mcp/server";
import { z } from "zod";
import { Client } from "@neondatabase/serverless";

export interface Env {
  NOTES: KVNamespace;
}

interface AuthContext {
  token: string;
  orgId: string;
  userId: string;
  role: "admin" | "member";
}

function extractToken(request: Request): string | null {
  const url = new URL(request.url);
  const pathMatch = url.pathname.match(/^\/t\/([A-Za-z0-9_-]{20,100})\/mcp/);
  if (pathMatch) {
    return pathMatch[1];
  }
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.substring(7);
  }
  return null;
}

async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(token);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function getTokenAuth(kv: KVNamespace, token: string): Promise<AuthContext | null> {
  if (!token.startsWith("ef_")) {
    return null;
  }
  const hash = await hashToken(token);
  const record = (await kv.get(`token:${hash}`, "json")) as any;
  if (!record) {
    return null;
  }
  if (record.expiresAt && record.expiresAt < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return { token, ...record };
}

function createServer(authInfo: AuthContext, dbUrl: string) {
  const server = new McpServer({
    name: "learn-mcp-step-05",
    version: "1.0.0",
  });

  console.log(`[createServer] orgId=${authInfo.orgId}, registering 3 tools`);

  // describe_schema: list tables, columns, keys (read-only)
  server.registerTool(
    "describe_schema",
    {
      description: "Describe the database schema: tables, columns, primary and foreign keys.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      let url = dbUrl;
      url = url.replace(/[?&]channel_binding=[^&]*/g, "");
      const client = new Client({ connectionString: url });

      try {
        await client.connect();
        const result = await client.query(`
          SELECT
            table_name,
            column_name,
            data_type,
            is_nullable
          FROM information_schema.columns
          WHERE table_schema = 'public'
          ORDER BY table_name, ordinal_position
        `);

        const schema = result.rows
          .map(
            (r: any) =>
              `${r.table_name}.${r.column_name}: ${r.data_type}${r.is_nullable === "NO" ? " NOT NULL" : ""}`
          )
          .join("\n");

        return {
          content: [
            {
              type: "text",
              text: `Schema (org_id=${authInfo.orgId}):\n${schema}`,
            },
          ],
          structuredContent: { tables: result.rows },
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
          isError: true,
        };
      } finally {
        await client.end();
      }
    }
  );

  // answer_business_question: fixed parameterized queries
  server.registerTool(
    "answer_business_question",
    {
      description: "Answer a business question with a fixed query scoped to your company.",
      inputSchema: z.object({
        question: z.enum([
          "monthly_revenue",
          "top_products",
          "best_customers",
          "total_orders",
        ]),
      }),
      annotations: { readOnlyHint: true },
    },
    async (input: any) => {
      let url = dbUrl;
      url = url.replace(/[?&]channel_binding=[^&]*/g, "");
      const client = new Client({ connectionString: url });

      try {
        await client.connect();
        let result: any;
        let text = "";

        if (input.question === "monthly_revenue") {
          result = await client.query(
            `SELECT DATE_TRUNC('month', o.order_date) AS month,
                    SUM(oi.unit_price * oi.quantity) AS total
             FROM public.orders o
             JOIN public.order_items oi ON o.org_id = oi.org_id AND o.order_id = oi.order_id
             WHERE o.org_id = $1
             GROUP BY DATE_TRUNC('month', o.order_date)
             ORDER BY month DESC`,
            [authInfo.orgId]
          );
          text = `Monthly Revenue (${authInfo.orgId}):\n${result.rows
            .map((r: any) => `  ${r.month}: ${r.total}`)
            .join("\n")}`;
        } else if (input.question === "top_products") {
          result = await client.query(
            `SELECT p.name, SUM(oi.quantity) AS total_sold
             FROM public.products p
             JOIN public.order_items oi ON p.org_id = oi.org_id AND p.product_id = oi.product_id
             WHERE p.org_id = $1
             GROUP BY p.product_id, p.name
             ORDER BY total_sold DESC
             LIMIT 5`,
            [authInfo.orgId]
          );
          text = `Top Products (${authInfo.orgId}):\n${result.rows
            .map((r: any) => `  ${r.name}: ${r.total_sold} units`)
            .join("\n")}`;
        } else if (input.question === "best_customers") {
          result = await client.query(
            `SELECT c.name, COUNT(o.order_id) AS order_count, SUM(oi.unit_price * oi.quantity) AS total_spent
             FROM public.customers c
             JOIN public.orders o ON c.org_id = o.org_id AND c.customer_id = o.customer_id
             JOIN public.order_items oi ON o.org_id = oi.org_id AND o.order_id = oi.order_id
             WHERE c.org_id = $1
             GROUP BY c.customer_id, c.name
             ORDER BY total_spent DESC
             LIMIT 5`,
            [authInfo.orgId]
          );
          text = `Best Customers (${authInfo.orgId}):\n${result.rows
            .map((r: any) => `  ${r.name}: ${r.order_count} orders, $${r.total_spent}`)
            .join("\n")}`;
        } else if (input.question === "total_orders") {
          result = await client.query(
            `SELECT COUNT(*) as count FROM public.orders WHERE org_id = $1`,
            [authInfo.orgId]
          );
          text = `Total Orders (${authInfo.orgId}): ${result.rows[0].count}`;
        }

        return {
          content: [{ type: "text", text }],
          structuredContent: { question: input.question, results: result.rows },
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
          isError: true,
        };
      } finally {
        await client.end();
      }
    }
  );

  // compare_designs: flat vs normalized
  server.registerTool(
    "compare_designs",
    {
      description:
        "Compare the flat staging table vs normalized tables to show normalization benefits.",
      inputSchema: z.object({
        question: z.enum(["monthly_revenue"]),
      }),
      annotations: { readOnlyHint: true },
    },
    async (input: any) => {
      let url = dbUrl;
      url = url.replace(/[?&]channel_binding=[^&]*/g, "");
      const client = new Client({ connectionString: url });

      try {
        await client.connect();
        const flatResult = await client.query(
          `SELECT DATE_TRUNC('month', order_date) AS month,
                  SUM(unit_price * quantity) AS total
           FROM staging.flat_sales
           WHERE org_id = $1
           GROUP BY DATE_TRUNC('month', order_date)
           ORDER BY month DESC`,
          [authInfo.orgId]
        );

        const normalizedResult = await client.query(
          `SELECT DATE_TRUNC('month', o.order_date) AS month,
                  SUM(oi.unit_price * oi.quantity) AS total
           FROM public.orders o
           JOIN public.order_items oi ON o.org_id = oi.org_id AND o.order_id = oi.order_id
           WHERE o.org_id = $1
           GROUP BY DATE_TRUNC('month', o.order_date)
           ORDER BY month DESC`,
          [authInfo.orgId]
        );

        const text = `Flat vs Normalized (${authInfo.orgId}):\nFlat: ${flatResult.rows.length} rows\nNormalized: ${normalizedResult.rows.length} rows`;

        return {
          content: [{ type: "text", text }],
          structuredContent: {
            flat: flatResult.rows,
            normalized: normalizedResult.rows,
          },
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Error: ${err instanceof Error ? err.message : String(err)}` }],
          isError: true,
        };
      } finally {
        await client.end();
      }
    }
  );

  return server;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    const tokenMatch = url.pathname.match(/^\/t\/([A-Za-z0-9_-]{20,100})\/mcp\/?$/);
    const isMcpPath = url.pathname === "/mcp" || url.pathname === "/mcp/";

    if (tokenMatch || isMcpPath) {
      let token: string | null = null;

      if (tokenMatch) {
        token = tokenMatch[1];
        const newUrl = new URL(request.url);
        newUrl.pathname = "/mcp";
        request = new Request(newUrl, request);
      } else {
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
              "WWW-Authenticate": 'Bearer realm="https://learn-mcp-step-05.estateflow-fawwad.workers.dev"',
            },
          }
        );
      }

      let dbUrl = process.env.DATABASE_URL || "";
      dbUrl = dbUrl.replace(/[?&]channel_binding=[^&]*/g, "");

      const server = createServer(authInfo, dbUrl);
      const handler = createMcpHandler(() => server, { route: "/mcp" });

      return handler(request, env, ctx);
    }

    return new Response("Not Found", { status: 404 });
  },
};
