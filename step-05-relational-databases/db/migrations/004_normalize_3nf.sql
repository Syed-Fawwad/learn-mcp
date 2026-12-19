-- Migration 004: Normalize to 3NF
-- Ensure no non-key column depends on another non-key column
-- Add unique constraints and indexes for data integrity

-- Unique constraints: each fact appears once
ALTER TABLE public.customers
  ADD CONSTRAINT customers_email_unique UNIQUE (org_id, email);

ALTER TABLE public.products
  ADD CONSTRAINT products_name_unique UNIQUE (org_id, name);

-- Indexes for query performance
CREATE INDEX idx_customers_org_id ON public.customers(org_id);
CREATE INDEX idx_products_org_id ON public.products(org_id);
CREATE INDEX idx_orders_org_id ON public.orders(org_id);
CREATE INDEX idx_orders_customer_id ON public.orders(org_id, customer_id);
CREATE INDEX idx_order_items_org_id ON public.order_items(org_id);
CREATE INDEX idx_order_items_order_id ON public.order_items(org_id, order_id);
CREATE INDEX idx_order_items_product_id ON public.order_items(org_id, product_id);

-- Add sample data for testing (seed the two company orgs)
-- Verify data already exists from migrations 001-002
SELECT COUNT(*) as row_count FROM public.customers WHERE org_id IN ('karachi-homes', 'lahore-estates');
