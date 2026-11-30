-- S010: landing page text and shop switches (spec 9.7). Also runs in production.
-- INSERT IGNORE keeps any value the admin has already changed.

INSERT IGNORE INTO site_settings (setting_key, setting_value) VALUES
  ('hero_title',              'Fresh fruit, delivered to your hostel door'),
  ('hero_subtitle',           'Order before noon for same-day evening delivery across NUST H-12 and Islamabad'),
  ('banner_text',             'Cash on delivery · No delivery fee'),
  ('support_whatsapp',        '923001234567'),
  ('default_slot_capacity',   '30'),
  ('store_open',              'true'),
  ('badge_fresh_product_ids', '5,6,23');
