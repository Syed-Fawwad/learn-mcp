#!/usr/bin/env node

import { Client } from "@neondatabase/serverless";
import dotenv from "dotenv";

dotenv.config({ path: ".dev.vars" });

async function checkData() {
  let databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("Error: DATABASE_URL not set");
    process.exit(1);
  }
  databaseUrl = databaseUrl.replace(/[?&]channel_binding=[^&]*/g, "");

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  const orgs = ["karachi-homes", "lahore-estates"];
  for (const org of orgs) {
    const customers = await client.query(
      "SELECT COUNT(*) FROM public.customers WHERE org_id = $1",
      [org]
    );
    const products = await client.query(
      "SELECT COUNT(*) FROM public.products WHERE org_id = $1",
      [org]
    );
    const orders = await client.query(
      "SELECT COUNT(*) FROM public.orders WHERE org_id = $1",
      [org]
    );
    const items = await client.query(
      "SELECT COUNT(*) FROM public.order_items WHERE org_id = $1",
      [org]
    );
    console.log(
      `${org}: ${customers.rows[0].count} customers, ${products.rows[0].count} products, ${orders.rows[0].count} orders, ${items.rows[0].count} items`
    );
  }

  await client.end();
}

checkData();
