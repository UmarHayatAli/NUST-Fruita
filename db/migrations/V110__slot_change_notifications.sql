-- V110: the customer is told when the store moves an order to another slot, and why
-- (DECISIONS D83). Each row of order_slot_changes is one notification.

-- reason:  what the admin wrote for the customer. NULL only for moves made before V110.
-- seen_at: when the customer opened the notification. NULL = not seen yet.
ALTER TABLE order_slot_changes
  ADD COLUMN reason  VARCHAR(200) NULL,
  ADD COLUMN seen_at TIMESTAMP NULL,
  ADD CONSTRAINT ck_slot_changes_reason CHECK (reason IS NULL OR CHAR_LENGTH(TRIM(reason)) >= 5);

-- Moves made before today are old news: they do not count as new notifications.
UPDATE order_slot_changes SET seen_at = changed_at;

-- ------------------------------------------------------------------------------------
-- The customer's notifications: one row per move, with the order's customer, the old and the
-- new slot, and the reason. Who moved it is left out: staff names are not shown to customers.
-- ------------------------------------------------------------------------------------
CREATE VIEW v_customer_notifications AS
SELECT c.change_id, o.user_id, c.order_id, c.reason, c.changed_at, c.seen_at,
       a.slot_date AS old_date, a.start_time AS old_start, a.end_time AS old_end,
       b.slot_date AS new_date, b.start_time AS new_start, b.end_time AS new_end
FROM order_slot_changes c
JOIN orders o         ON o.order_id = c.order_id
JOIN delivery_slots a ON a.slot_id = c.old_slot_id
JOIN delivery_slots b ON b.slot_id = c.new_slot_id;

-- Replaces the procedure of V095 (a migration that already ran is never edited).
DROP PROCEDURE admin_reschedule_order;

DELIMITER $$

-- ====================================================================================
-- admin_reschedule_order (spec 5.5, D73, D83): as in V095, and the admin must give a reason,
-- which is saved with the move and shown to the customer.
-- ====================================================================================
CREATE PROCEDURE admin_reschedule_order(
  IN p_order_id INT, IN p_slot_id INT, IN p_reason VARCHAR(200), IN p_admin_id INT)
BEGIN
  DECLARE v_status VARCHAR(20); DECLARE v_slot INT; DECLARE v_cap INT; DECLARE v_used INT;
  DECLARE v_last VARCHAR(20); DECLARE v_open BOOLEAN;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN SET @app_user_id = NULL; ROLLBACK; RESIGNAL; END;
  START TRANSACTION;

  IF NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_admin_id AND role = 'ADMIN' AND status = 'ACTIVE') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_FORBIDDEN|Only an active admin can do this';
  END IF;

  IF p_reason IS NULL OR CHAR_LENGTH(TRIM(p_reason)) < 5 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_VALIDATION|Give the customer a reason of at least 5 characters';
  END IF;

  SELECT order_status, slot_id INTO v_status, v_slot FROM orders WHERE order_id = p_order_id FOR UPDATE;
  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_NOT_FOUND|Order not found';
  END IF;
  IF v_status NOT IN ('PLACED','CONFIRMED','PACKED') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|This order can no longer be rescheduled';
  END IF;
  IF EXISTS (SELECT 1 FROM deliveries WHERE order_id = p_order_id AND delivery_status IN ('ASSIGNED','PICKED_UP') FOR SHARE) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|A rider holds this order; reassign or fail the delivery first';
  END IF;

  -- Moving to the slot it is already in changes nothing.
  IF v_slot <> p_slot_id THEN
    -- The customer chose this slot, so it stays unless the delivery could not happen in it.
    SELECT delivery_status INTO v_last FROM deliveries
    WHERE order_id = p_order_id ORDER BY delivery_id DESC LIMIT 1 FOR SHARE;
    SELECT is_active AND TIMESTAMP(slot_date, start_time) > NOW() INTO v_open
    FROM delivery_slots WHERE slot_id = v_slot FOR SHARE;
    IF v_open AND NOT (v_last <=> 'FAILED') THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|The customer chose this slot. It can change only after a failed delivery or a missed slot.';
    END IF;

    -- Same slot checks as place_order.
    SELECT max_orders INTO v_cap FROM delivery_slots
    WHERE slot_id = p_slot_id AND is_active = TRUE AND TIMESTAMP(slot_date, start_time) > NOW() FOR UPDATE;
    IF v_cap IS NULL THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_SLOT_UNAVAILABLE|This delivery slot is not available';
    END IF;
    SELECT COUNT(*) INTO v_used FROM orders WHERE slot_id = p_slot_id AND order_status <> 'CANCELLED' FOR SHARE;
    IF v_used >= v_cap THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_SLOT_FULL|This delivery slot is full, please choose another';
    END IF;

    UPDATE orders SET slot_id = p_slot_id WHERE order_id = p_order_id;
    INSERT INTO order_slot_changes (order_id, old_slot_id, new_slot_id, changed_by, reason)
    VALUES (p_order_id, v_slot, p_slot_id, p_admin_id, TRIM(p_reason));
  END IF;

  COMMIT;
END$$

DELIMITER ;
