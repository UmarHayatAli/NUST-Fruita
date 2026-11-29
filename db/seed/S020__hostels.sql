-- S020: 12 hostels, 8 MALE and 4 FEMALE (spec 9.2). Boys Hostel 8 is inactive, to show that state.
-- TODO before the demo: replace these placeholder names with the real NUST hostel list.

INSERT INTO hostels (hostel_name, gender_type, is_active) VALUES
  ('Boys Hostel 1', 'MALE', TRUE),
  ('Boys Hostel 2', 'MALE', TRUE),
  ('Boys Hostel 3', 'MALE', TRUE),
  ('Boys Hostel 4', 'MALE', TRUE),
  ('Boys Hostel 5', 'MALE', TRUE),
  ('Boys Hostel 6', 'MALE', TRUE),
  ('Boys Hostel 7', 'MALE', TRUE),
  ('Boys Hostel 8', 'MALE', FALSE),
  ('Girls Hostel 1', 'FEMALE', TRUE),
  ('Girls Hostel 2', 'FEMALE', TRUE),
  ('Girls Hostel 3', 'FEMALE', TRUE),
  ('Girls Hostel 4', 'FEMALE', TRUE);
