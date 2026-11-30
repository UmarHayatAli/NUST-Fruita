-- S030: 8 categories (spec 9.3). Mangoes is a child of Tropical, to show the hierarchy.

INSERT INTO categories (category_name) VALUES
  ('Citrus'),
  ('Tropical'),
  ('Apples & Pears'),
  ('Stone Fruits'),
  ('Berries & Grapes'),
  ('Melons'),
  ('Seasonal Specials');

INSERT INTO categories (category_name, parent_category_id)
SELECT 'Mangoes', category_id FROM categories WHERE category_name = 'Tropical';
