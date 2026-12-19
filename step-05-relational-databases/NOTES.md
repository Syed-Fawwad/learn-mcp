# Step 05: Relational Databases and Normal Forms — Notes

## Understanding the Flat Table's Problems

The flat spreadsheet in `staging.flat_sales` stores every order line as one row, repeating the customer's details (name, email, city) and the product information (name, category, price) on every line:

| order_id | customer_name | customer_email | customer_city | product_name | product_category | unit_price |
|----------|---------------|----------------|---------------|--------------|------------------|-----------|
| 1 | Ali | ali@... | Karachi | Apartment A | residential | 5000000 |
| 1 | Ali | ali@... | Karachi | Apartment B | residential | 4500000 |

This design causes three problems:

**Update Anomaly**: If Ali moves to Lahore, we must update his city on *every* order line or his records contradict. If we miss one line, the same customer has two cities in our data.

**Insert Anomaly**: We cannot insert a new customer without an order. If we want to record a prospect who hasn't ordered yet, there's nowhere to store their details.

**Delete Anomaly**: If Ali's only order is deleted, his customer record vanishes too. We lose his contact details even though he may return.

A normalized schema fixes these by separating concerns: customers stay in one place, products stay in one place, and orders link them without repetition.

## First Normal Form (1NF): One Value Per Cell

**Rule**: Each cell holds exactly one value. No repeating groups like "product1, product2" in a single cell.

**What broke it**: The flat table sometimes packed multiple products into one `product_name` cell: `"Apartment A, Apartment B"`. This violates 1NF because a cell should hold one atomic value, not a list.

**Migration 002**: Split the flat table into separate rows, one per product, with proper order and customer IDs. Now every cell holds a single value.

## Second Normal Form (2NF): Non-Key Facts Depend on the Whole Key

**Rule**: In a table with a composite key (like `(org_id, order_id, product_id)`), every non-key column must depend on *all* parts of the key, not just part of it.

**What broke it**: In the flat table, columns like `customer_city` depend only on the customer (the first part of the key), not on the product or order date. Including customer data in `order_items` violates 2NF because that fact repeats for every product in the same order.

**Migration 003**: Create separate tables:
- `customers(org_id, customer_id, name, email, city)` — customer facts depend on `(org_id, customer_id)`
- `order_items(org_id, order_id, product_id, quantity, unit_price)` — sale facts depend on `(org_id, order_id, product_id)`

Now `customer_city` appears only in the `customers` table, keyed by customer.

## Third Normal Form (3NF): No Non-Key Column Depends on Another Non-Key Column

**Rule**: Every non-key column depends directly on the primary key, not on another non-key column.

**What broke it**: In the normalized tables, `product_category` and `product_name` both describe the product and repeat on every order line. If a product's category changes, the same product has two categories in different rows, causing inconsistency.

**Migration 004**: Create a `products` table:
- `products(org_id, product_id, name, category)` — keyed by `(org_id, product_id)`
- `order_items(org_id, order_id, product_id, quantity, unit_price)` — now references the product without repeating its category or name

Now `product_category` appears only once per product, in the `products` table.

**But we keep `unit_price` in `order_items` deliberately.** Breaking 3NF on purpose here: the sale price must never change when the catalog price does. If a product was $5000 when Ali ordered and later costs $6000, Ali's invoice must still show $5000. So we store the price at the time of sale, in `order_items`, even though it technically repeats the product's current price.

## Final Schema

```
customers(org_id, customer_id, name, email, city)
categories(org_id, category_id, name)
products(org_id, product_id, name, category_id)
orders(org_id, order_id, customer_id, order_date)
order_items(org_id, order_id, product_id, quantity, unit_price)
```

Every row carries `org_id` to enforce multi-tenancy at the database level. Foreign keys include `org_id` so a row can never point at another company's data:
- `products.category_id` → `categories(org_id, category_id)`
- `order_items.product_id` → `products(org_id, product_id)`
- `orders.customer_id` → `customers(org_id, customer_id)`

## Why org_id on Every Row

**[THIS PARAGRAPH IS FOR THE DEFENCE VIDEO]**

In a multi-tenant system, row-level security must be enforced at every level of the schema. By including `org_id` in every table and making it part of the primary and foreign keys, we ensure that the database itself prevents cross-tenant data leakage. A query that forgets the `WHERE org_id = $1` filter still cannot accidentally return another company's data, because a foreign key `products.category_id REFERENCES categories(org_id, category_id)` requires both columns to match. The database enforces the tenant boundary structurally, not just through application code. This design means that even if a tool is written carelessly, the schema guards the data. When every foreign key includes `org_id`, there is no path through the schema to reach another company's rows without an explicit match.

## Tools: Fixed SQL, Never Model-Written

Three read-only tools sit above the schema:

**`describe_schema`**: Lists all tables, columns, and their data types. The model uses this to understand the design and explain why normalization helps.

**`answer_business_question`**: An enum of fixed questions like `monthly_revenue`, `top_products`, `best_customers`. Each question is a parameterized SQL query written and reviewed before deployment. The model can never write SQL; it can only ask one of the named questions. Each query filters by `org_id = $1`, scoped to the signed-in company.

**`compare_designs`**: Runs the same question (e.g., monthly revenue) against both the flat table and the normalized tables, showing the anomalies. This teaches why normalization matters by showing the difference in results and the redundancy the flat design causes.

## Auth: Simplified Token, Not OAuth

This step uses the simplified token auth from Step 4:
- Tokens are `ef_<base64url(32 random bytes)>`
- Stored as a SHA-256 hash in KV (namespace 2985e64982c24d7eb2ae43aa83c078dc)
- KV record: `token:<hash>` → `{orgId, userId, role, expiresAt}`
- Member record: `member:<org>:<user>` → `{role}`
- Used in URLs (`/t/<token>/mcp`) or Authorization headers
- Rewritten to `/mcp` before hitting the MCP handler

**Limits**: This is not production-ready OAuth. It's a teaching token to test multi-tenant data isolation. In a real client server, use Better Auth with organization plugin (Step 4 attempted this but ZodLazy broke it on Workers; production should fix that).

## EstateFlow Mapping

The sales schema is a demo for teaching normalization. In a real estate context (EstateFlow's domain):
- `customers` → `clients` (buyers, sellers, renters)
- `products` → `properties` (apartment, house, office)
- `categories` → `property_types` (residential, commercial, industrial)
- `orders` → `deals` (property transactions)
- `order_items` → `deal_items` (line items in a deal, e.g., furnishings, escrow)

The same normalization rules apply: keep client details in one place, property types separate, and store the price-at-time-of-sale in the deal.

## Migrations and Idempotence

The migrations in `db/migrations/` run in order and record their names in the `migrations` table. Running migrations twice on the same database is safe: each migration is recorded once, and later runs skip it.

```bash
node scripts/migrate.mjs  # Apply all pending migrations
node scripts/migrate.mjs  # Second run changes nothing
```

## Testing

Three Neon branches:
- **main** (production): latest stable schema
- **step-05** (this step): working branch for step 5
- **step-05-dev** (throwaway): experimenting with schema changes

Each earlier step keeps its branch, so grading doesn't break them.

## ER Diagram

```
┌──────────────────┐
│  customers       │
│  ├─ org_id (PK)  │
│  ├─ customer_id  │
│  ├─ name         │
│  ├─ email        │
│  └─ city         │
└──────────────────┘
         │
         │ (org_id, customer_id)
         ↓
┌──────────────────┐
│  orders          │
│  ├─ org_id (PK)  │
│  ├─ order_id     │
│  ├─ customer_id  │
│  └─ order_date   │
└──────────────────┘
         │
         │ (org_id, order_id)
         ↓
┌──────────────────────┐
│  order_items         │
│  ├─ org_id (PK)      │
│  ├─ order_id         │
│  ├─ product_id       │
│  ├─ quantity         │
│  └─ unit_price (3NF) │
└──────────────────────┘
         │
         │ (org_id, product_id)
         ↓
┌──────────────────────┐
│  products            │
│  ├─ org_id (PK)      │
│  ├─ product_id       │
│  ├─ name             │
│  └─ category_id      │
└──────────────────────┘
         │
         │ (org_id, category_id)
         ↓
┌──────────────────┐
│  categories      │
│  ├─ org_id (PK)  │
│  ├─ category_id  │
│  └─ name         │
└──────────────────┘
```

Each arrow shows a foreign key that includes `org_id`, so rows cannot cross tenant boundaries.
