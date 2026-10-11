-- ============================================================
-- Seed data — the real Laura's Waakye menu
-- Run AFTER schema.sql, once:
--   psql "your-connection-string" -f src/db/seed_menu.sql
-- ============================================================
-- This assumes branches were already inserted by schema.sql:
--   1 = Adenta, 2 = East Legon

-- ---------- FOOD (prices differ by branch) ----------
INSERT INTO menu_items (branch_id, name, description, price, category) VALUES
  (1, 'Loaded Waakye', 'Meat, Fish, Egg, Wele, Spaghetti, Gari & Salad', 90.00, 'food'),
  (1, 'Fully Loaded Waakye', 'Meat, Fish, Egg, Wele, Sausage, Plantain, Gari, Spaghetti & Salad', 100.00, 'food'),
  (1, 'Zongo Rice', 'Chicken or Meat, Sausage, Egg, Salad, Spaghetti', 80.00, 'food'),
  (2, 'Loaded Waakye', 'Meat, Fish, Egg, Wele, Salad, Spaghetti, Gari', 100.00, 'food'),
  (2, 'Fully Loaded Waakye', 'Meat, Fish, Wele, Egg, Sausage, Plantain, Salad, Spaghetti, Gari', 110.00, 'food'),
  (2, 'Zongo Rice', 'Chicken/Meat, Sausage, Egg, Beans, Salad, Spaghetti', 90.00, 'food');

-- ---------- EXTRAS / SIDES (same price both branches) ----------
INSERT INTO menu_items (branch_id, name, description, price, category) VALUES
  (1, 'Extra Waakye', NULL, 30.00, 'extra'),
  (1, 'Extra Fish', NULL, 30.00, 'extra'),
  (1, 'Extra Meat', NULL, 30.00, 'extra'),
  (1, 'Extra Plantain', NULL, 15.00, 'extra'),
  (1, 'Extra Egg', NULL, 5.00, 'extra'),
  (1, 'Extra Spaghetti', NULL, 5.00, 'extra'),
  (1, 'Extra Gari', NULL, 5.00, 'extra'),
  (1, 'Extra Salad', NULL, 5.00, 'extra'),
  (1, 'Extra Sausage', NULL, 5.00, 'extra'),
  (1, 'Extra Shito', NULL, 10.00, 'extra'),
  (1, 'Extra Stew', NULL, 10.00, 'extra'),
  (1, 'Extra Chicken', NULL, 20.00, 'extra'),
  (1, 'Extra Wele', NULL, 8.00, 'extra'),
  (2, 'Extra Waakye', NULL, 30.00, 'extra'),
  (2, 'Extra Fish', NULL, 30.00, 'extra'),
  (2, 'Extra Meat', NULL, 30.00, 'extra'),
  (2, 'Extra Plantain', NULL, 15.00, 'extra'),
  (2, 'Extra Egg', NULL, 5.00, 'extra'),
  (2, 'Extra Spaghetti', NULL, 5.00, 'extra'),
  (2, 'Extra Gari', NULL, 5.00, 'extra'),
  (2, 'Extra Salad', NULL, 5.00, 'extra'),
  (2, 'Extra Sausage', NULL, 5.00, 'extra'),
  (2, 'Extra Shito', NULL, 10.00, 'extra'),
  (2, 'Extra Stew', NULL, 10.00, 'extra'),
  (2, 'Extra Chicken', NULL, 20.00, 'extra'),
  (2, 'Extra Wele', NULL, 8.00, 'extra');

-- ---------- DRINKS (differ by branch) ----------
INSERT INTO menu_items (branch_id, name, description, price, category) VALUES
  (1, 'Pineapple Juice', NULL, 30.00, 'drink'),
  (1, 'BB Cocktail', NULL, 20.00, 'drink'),
  (1, 'Can Fanta', NULL, 20.00, 'drink'),
  (1, 'Can Coke', NULL, 20.00, 'drink'),
  (1, 'Can Malt', NULL, 20.00, 'drink'),
  (1, 'Don Simon', NULL, 30.00, 'drink'),
  (1, 'Water', NULL, 5.00, 'drink'),
  (2, 'Pineapple Juice', NULL, 50.00, 'drink'),
  (2, 'Can Malt', NULL, 25.00, 'drink'),
  (2, 'Can Fanta', NULL, 25.00, 'drink'),
  (2, 'BB Cocktail', NULL, 25.00, 'drink'),
  (2, 'Can Coke', NULL, 25.00, 'drink'),
  (2, 'Water', NULL, 10.00, 'drink');
