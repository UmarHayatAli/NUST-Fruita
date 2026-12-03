-- V100: a customer who forgot the password asks the shop for a reset (DECISIONS D81).
-- The asking browser keeps a random secret token; only its SHA-256 hash is stored here. When the
-- admin approves, the server sets a temporary password on the account and keeps a copy that
-- only the server can unlock (AES-256-GCM), handed out to the browser holding the token, before
-- login. The admin never sees it (BR13). request_code is a short code shown to the customer and
-- the admin, so the admin can check on WhatsApp that the right person asked.
CREATE TABLE password_reset_requests (
  request_id        INT AUTO_INCREMENT PRIMARY KEY,
  user_id           INT NOT NULL,
  token_hash        CHAR(64) NOT NULL,                -- SHA-256 of the browser's token, hex
  request_code      CHAR(4) NOT NULL,
  status            ENUM('PENDING','APPROVED','REJECTED','CLOSED') NOT NULL DEFAULT 'PENDING',
  temp_password_enc VARCHAR(100) NULL,                -- only while APPROVED
  requested_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at        TIMESTAMP NOT NULL,               -- waiting: 2 days; approved: shown for 1 day
  handled_by        INT NULL,                         -- the admin who approved or rejected
  handled_at        TIMESTAMP NULL,
  -- At most one waiting request per customer: the column is NULL for every other status, and a
  -- UNIQUE key allows many NULLs.
  open_user_id      INT GENERATED ALWAYS AS (IF(status = 'PENDING', user_id, NULL)) STORED,
  CONSTRAINT uq_reset_token    UNIQUE (token_hash),
  CONSTRAINT uq_reset_one_open UNIQUE (open_user_id),
  CONSTRAINT fk_reset_user  FOREIGN KEY (user_id)    REFERENCES users(user_id),
  CONSTRAINT fk_reset_admin FOREIGN KEY (handled_by) REFERENCES users(user_id),
  CONSTRAINT ck_reset_handled CHECK (
    (status = 'PENDING' AND handled_by IS NULL AND handled_at IS NULL) OR
    (status IN ('APPROVED','REJECTED') AND handled_by IS NOT NULL AND handled_at IS NOT NULL) OR
    status = 'CLOSED'),
  CONSTRAINT ck_reset_password CHECK ((status = 'APPROVED') = (temp_password_enc IS NOT NULL)),
  INDEX ix_reset_status_time (status, requested_at)
) ENGINE=InnoDB;
