-- V120: riders hand the cash they collected over to the admin (DECISIONS D84).
-- A rider "holds" every COLLECTED payment that has no handover yet. When the rider brings the
-- cash, the admin receives all of it at once: one cash_handovers row, linked to each payment it
-- covers. Part payments are not allowed, so every handover matches whole orders exactly.

CREATE TABLE cash_handovers (
  handover_id  INT AUTO_INCREMENT PRIMARY KEY,
  rider_id     INT NOT NULL,
  received_by  INT NOT NULL,                         -- the admin who counted the cash
  amount       DECIMAL(10,2) NOT NULL,               -- = SUM of its payments
  orders_count INT NOT NULL,
  received_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_handovers_rider FOREIGN KEY (rider_id)    REFERENCES riders(rider_id),
  CONSTRAINT fk_handovers_admin FOREIGN KEY (received_by) REFERENCES users(user_id),
  CONSTRAINT ck_handovers_amount CHECK (amount > 0 AND orders_count > 0),
  INDEX ix_handovers_rider_time (rider_id, received_at)
) ENGINE=InnoDB;

-- handover_id NULL = the rider still holds this cash (or it is not collected yet).
ALTER TABLE payments
  ADD COLUMN handover_id INT NULL,
  ADD CONSTRAINT fk_payments_handover FOREIGN KEY (handover_id) REFERENCES cash_handovers(handover_id),
  ADD CONSTRAINT ck_payments_handover CHECK (handover_id IS NULL OR status = 'COLLECTED');

-- ------------------------------------------------------------------------------------
-- Per rider: everything collected, handed over and still held, and since when.
-- ------------------------------------------------------------------------------------
CREATE VIEW v_rider_cash AS
SELECT r.rider_id, u.full_name AS rider_name, u.phone, u.status AS account_status,
       COUNT(p.payment_id)                                         AS collected_orders,
       COALESCE(SUM(p.amount), 0)                                  AS collected_total,
       COALESCE(SUM(IF(p.handover_id IS NOT NULL, p.amount, 0)), 0) AS handed_over_total,
       COUNT(IF(p.handover_id IS NULL, p.payment_id, NULL))        AS holding_orders,
       COALESCE(SUM(IF(p.handover_id IS NULL, p.amount, 0)), 0)    AS holding_amount,
       MIN(IF(p.handover_id IS NULL, p.collected_at, NULL))        AS holding_since
FROM riders r
JOIN users u ON u.user_id = r.rider_id
LEFT JOIN payments p ON p.collected_by = r.rider_id AND p.status = 'COLLECTED'
GROUP BY r.rider_id, u.full_name, u.phone, u.status;

DELIMITER $$

-- ====================================================================================
-- Once cash is handed over, its payment can no longer change: not its amount, rider, time or
-- status, and it cannot move to another handover.
-- ====================================================================================
CREATE TRIGGER trg_payments_bu BEFORE UPDATE ON payments FOR EACH ROW
BEGIN
  IF OLD.handover_id IS NOT NULL AND (
       NOT (NEW.handover_id <=> OLD.handover_id) OR NEW.status <> OLD.status OR
       NEW.amount <> OLD.amount OR NOT (NEW.collected_by <=> OLD.collected_by) OR
       NOT (NEW.collected_at <=> OLD.collected_at)) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|This cash was already handed over and cannot change';
  END IF;
END$$

-- ====================================================================================
-- receive_rider_cash (D84): the admin receives all the cash a rider holds.
-- p_expected is the amount the admin saw and counted. If the rider delivered another order in
-- the meantime the totals differ, and nothing is saved (ERR_CASH_CHANGED), so the admin never
-- confirms an amount they did not count. Two admins at once: the rider row is locked first, so
-- the second one finds nothing left to receive.
-- ====================================================================================
CREATE PROCEDURE receive_rider_cash(
  IN p_rider_id INT, IN p_expected DECIMAL(10,2), IN p_admin_id INT, OUT p_handover_id INT)
BEGIN
  DECLARE v_amount DECIMAL(10,2); DECLARE v_count INT; DECLARE v_rider INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
  START TRANSACTION;

  IF NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_admin_id AND role = 'ADMIN' AND status = 'ACTIVE') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_FORBIDDEN|Only an active admin can do this';
  END IF;
  SELECT rider_id INTO v_rider FROM riders WHERE rider_id = p_rider_id FOR UPDATE;
  IF v_rider IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_NOT_FOUND|Rider not found';
  END IF;

  SELECT COUNT(*), COALESCE(SUM(amount), 0) INTO v_count, v_amount FROM payments
  WHERE collected_by = p_rider_id AND status = 'COLLECTED' AND handover_id IS NULL FOR UPDATE;
  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_NOTHING_TO_RECEIVE|This rider holds no cash';
  END IF;
  IF p_expected IS NULL OR v_amount <> p_expected THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_CASH_CHANGED|The amount changed while you were counting. Check the new amount.';
  END IF;

  INSERT INTO cash_handovers (rider_id, received_by, amount, orders_count)
  VALUES (p_rider_id, p_admin_id, v_amount, v_count);
  SET p_handover_id = LAST_INSERT_ID();
  UPDATE payments SET handover_id = p_handover_id
  WHERE collected_by = p_rider_id AND status = 'COLLECTED' AND handover_id IS NULL;

  COMMIT;
END$$

DELIMITER ;
