-- Migration 003: Normalize to 2NF (idempotent)
-- org_id is already part of PRIMARY KEY, so NOT NULL is guaranteed
-- Just add domain constraints for order_items quantities and prices

ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_quantity_positive;
ALTER TABLE public.order_items ADD CONSTRAINT order_items_quantity_positive CHECK (quantity > 0);

ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_price_positive;
ALTER TABLE public.order_items ADD CONSTRAINT order_items_price_positive CHECK (unit_price > 0);


