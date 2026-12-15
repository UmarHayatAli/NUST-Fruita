-- V130: a reset request whose phone number does not match the account is saved too, with a
-- warning for the admin (DECISIONS D86). Before, it was silently dropped, so a customer who
-- mistyped the number waited with no answer and the admin never knew anyone had asked.
-- The admin approves only after the request code arrives on WhatsApp from the number on the
-- account, so a wrong number typed here never gives anyone access.

-- typed_phone:   the number typed on the forgot-password page (NULL for requests before V130).
-- phone_matches: whether it was the account's number (the last 10 digits are compared).
ALTER TABLE password_reset_requests
  ADD COLUMN typed_phone   VARCHAR(20) NULL,
  ADD COLUMN phone_matches BOOLEAN NOT NULL DEFAULT TRUE;
