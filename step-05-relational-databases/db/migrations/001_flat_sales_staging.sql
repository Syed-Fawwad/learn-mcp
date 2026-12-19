-- Migration 001: Create staging flat_sales table with realistic sales data
-- One row per order line, repeating customer and product details

CREATE SCHEMA IF NOT EXISTS staging;

CREATE TABLE staging.flat_sales (
  id SERIAL PRIMARY KEY,
  org_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_city TEXT NOT NULL,
  product_name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  quantity INT NOT NULL,
  order_date DATE NOT NULL
);

-- Insert sample data for karachi-homes
INSERT INTO staging.flat_sales (org_id, order_id, customer_name, customer_email, customer_city, product_name, category, unit_price, quantity, order_date)
VALUES
  ('karachi-homes', 'ord-001', 'Ahmed Khan', 'ahmed@example.com', 'Karachi', 'Paint Brush', 'Supplies', 5.00, 10, '2024-01-15'),
  ('karachi-homes', 'ord-001', 'Ahmed Khan', 'ahmed@example.com', 'Karachi', 'Wood Stain', 'Supplies', 25.00, 5, '2024-01-15'),
  ('karachi-homes', 'ord-002', 'Fatima Ali', 'fatima@example.com', 'Karachi', 'Door Hinge', 'Hardware', 3.50, 20, '2024-02-20'),
  ('karachi-homes', 'ord-003', 'Hassan Raza', 'hassan@example.com', 'Karachi', 'Paint Brush', 'Supplies', 5.00, 8, '2024-03-10');

-- Insert sample data for lahore-estates
INSERT INTO staging.flat_sales (org_id, order_id, customer_name, customer_email, customer_city, product_name, category, unit_price, quantity, order_date)
VALUES
  ('lahore-estates', 'ord-001', 'Sara Malik', 'sara@example.com', 'Lahore', 'Cement Bag', 'Materials', 15.00, 100, '2024-01-20'),
  ('lahore-estates', 'ord-001', 'Sara Malik', 'sara@example.com', 'Lahore', 'Steel Rod', 'Materials', 2.50, 500, '2024-01-20'),
  ('lahore-estates', 'ord-002', 'Ali Hassan', 'ali@example.com', 'Lahore', 'Brick', 'Materials', 0.50, 1000, '2024-02-15');
