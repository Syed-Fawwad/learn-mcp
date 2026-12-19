-- Migration 002: Normalize to 1NF
-- Break out customer and product information into separate tables
-- Keep org_id on every row for tenant isolation

CREATE TABLE public.customers (
  org_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  city TEXT NOT NULL,
  PRIMARY KEY (org_id, customer_id)
);

CREATE TABLE public.products (
  org_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (org_id, product_id)
);

-- Orders with single row per order (not per line)
CREATE TABLE public.orders (
  org_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  order_date DATE NOT NULL,
  PRIMARY KEY (org_id, order_id),
  FOREIGN KEY (org_id, customer_id) REFERENCES public.customers(org_id, customer_id)
);

-- Order items (one row per line, now separate)
CREATE TABLE public.order_items (
  org_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  quantity INT NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (org_id, order_id, product_id),
  FOREIGN KEY (org_id, order_id) REFERENCES public.orders(org_id, order_id),
  FOREIGN KEY (org_id, product_id) REFERENCES public.products(org_id, product_id)
);

-- Migrate data from staging
INSERT INTO public.customers (org_id, customer_id, name, email, city)
SELECT DISTINCT org_id, MD5(customer_name || customer_email), customer_name, customer_email, customer_city
FROM staging.flat_sales;

INSERT INTO public.products (org_id, product_id, name, category, price)
SELECT DISTINCT org_id, MD5(product_name || category), product_name, category, unit_price
FROM staging.flat_sales;

INSERT INTO public.orders (org_id, order_id, customer_id, order_date)
SELECT DISTINCT org_id, order_id, MD5(customer_name || customer_email), order_date
FROM staging.flat_sales;

INSERT INTO public.order_items (org_id, order_id, product_id, quantity, unit_price)
SELECT org_id, order_id, MD5(product_name || category), quantity, unit_price
FROM staging.flat_sales;
