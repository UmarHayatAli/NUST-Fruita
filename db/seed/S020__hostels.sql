-- S020: the real NUST hostels, 7 boys (MALE) and 2 girls (FEMALE). This replaces the spec's
-- 12 placeholder names (spec 9.2, DECISIONS D17).
-- Liaquat is inactive in the demo data, to show the "deliveries paused" state; the admin can
-- switch it back on.

INSERT INTO hostels (hostel_name, gender_type, is_active) VALUES
  ('Ghazali',  'MALE',   TRUE),
  ('Beruni',   'MALE',   TRUE),
  ('Rehmat',   'MALE',   TRUE),
  ('Razi',     'MALE',   TRUE),
  ('Zakriya',  'MALE',   TRUE),
  ('Hajveri',  'MALE',   TRUE),
  ('Liaquat',  'MALE',   FALSE),
  ('Amna',     'FEMALE', TRUE),
  ('Fatima',   'FEMALE', TRUE);
