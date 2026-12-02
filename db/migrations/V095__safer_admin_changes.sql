-- V095: safer admin changes (DECISIONS D72-D74). Found when the website was tried by hand:
-- an admin page left open could silently take an order away from the rider who claimed it,
-- and the admin could move any order to another slot without a trace.

-- Who moved an order to another slot, from where and when. Written only by
-- admin_reschedule_order. (Status changes are in order_status_history; this is not one.)
CREATE TABLE order_slot_changes (
  change_id   INT AUTO_INCREMENT PRIMARY KEY,
  order_id    INT NOT NULL,
  old_slot_id INT NOT NULL,
  new_slot_id INT NOT NULL,
  changed_by  INT NOT NULL,
  changed_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_slot_changes_order FOREIGN KEY (order_id)    REFERENCES orders(order_id),
  CONSTRAINT fk_slot_changes_old   FOREIGN KEY (old_slot_id) REFERENCES delivery_slots(slot_id),
  CONSTRAINT fk_slot_changes_new   FOREIGN KEY (new_slot_id) REFERENCES delivery_slots(slot_id),
  CONSTRAINT fk_slot_changes_user  FOREIGN KEY (changed_by)  REFERENCES users(user_id),
  CONSTRAINT ck_slot_changes_moved CHECK (old_slot_id <> new_slot_id),
  INDEX ix_slot_changes_order_time (order_id, changed_at)
) ENGINE=InnoDB;

-- The two procedures below replace those of V085. A migration that already ran is never
-- edited, so they are dropped and created again here.
DROP PROCEDURE admin_assign_delivery;
DROP PROCEDURE admin_reschedule_order;

DELIMITER $$

-- ====================================================================================
-- admin_assign_delivery: the admin gives a PACKED order to a rider. A rider who holds it as
-- ASSIGNED is replaced, but only if the admin knows about that rider: p_expected_delivery_id
-- is the delivery the admin's page showed (NULL = "nobody has it"). If it is not the current
-- one (a rider claimed meanwhile), nothing changes and the admin gets ERR_ALREADY_CLAIMED.
-- The order row is locked first, like in claim_order, so the two cannot overlap.
-- ====================================================================================
CREATE PROCEDURE admin_assign_delivery(
  IN p_order_id INT, IN p_rider_id INT, IN p_expected_delivery_id INT, IN p_admin_id INT,
  OUT p_delivery_id INT)
BEGIN
  DECLARE v_status VARCHAR(20); DECLARE v_current_id INT; DECLARE v_current_status VARCHAR(20);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN SET @app_user_id = NULL; ROLLBACK; RESIGNAL; END;
  DECLARE EXIT HANDLER FOR 1062 BEGIN
    SET @app_user_id = NULL; ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_ALREADY_CLAIMED|Another rider already holds this order';
  END;
  START TRANSACTION;

  IF NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_admin_id AND role = 'ADMIN' AND status = 'ACTIVE') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_FORBIDDEN|Only an active admin can do this';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM users u JOIN riders r ON r.rider_id = u.user_id
                 WHERE u.user_id = p_rider_id AND u.role = 'RIDER' AND u.status = 'ACTIVE' AND r.is_available = TRUE) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_RIDER_UNAVAILABLE|This rider is blocked or not available';
  END IF;

  SELECT order_status INTO v_status FROM orders WHERE order_id = p_order_id FOR UPDATE;
  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_NOT_FOUND|Order not found';
  END IF;
  IF v_status <> 'PACKED' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Only packed orders can be assigned';
  END IF;

  SELECT delivery_id, delivery_status INTO v_current_id, v_current_status
  FROM deliveries WHERE order_id = p_order_id AND delivery_status IN ('ASSIGNED','PICKED_UP') FOR UPDATE;
  IF v_current_status = 'PICKED_UP' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|The rider has already picked up this order';
  END IF;
  -- <=> also compares NULL with NULL: "I saw no rider, and there is none".
  IF NOT (v_current_id <=> p_expected_delivery_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_ALREADY_CLAIMED|The rider of this order has just changed. Check who has it now.';
  END IF;
  IF v_current_status = 'ASSIGNED' THEN
    DELETE FROM deliveries WHERE delivery_id = v_current_id;
  END IF;

  INSERT INTO deliveries (order_id, rider_id) VALUES (p_order_id, p_rider_id);
  SET p_delivery_id = LAST_INSERT_ID();

  COMMIT;
END$$

-- ====================================================================================
-- admin_reschedule_order (spec 5.5, D73): moves an order that no rider holds to another slot
-- with free capacity, only when its last delivery failed, or its slot has started or was
-- switched off. The change is recorded in order_slot_changes; the status does not change.
-- ====================================================================================
CREATE PROCEDURE admin_reschedule_order(IN p_order_id INT, IN p_slot_id INT, IN p_admin_id INT)
BEGIN
  DECLARE v_status VARCHAR(20); DECLARE v_slot INT; DECLARE v_cap INT; DECLARE v_used INT;
  DECLARE v_last VARCHAR(20); DECLARE v_open BOOLEAN;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN SET @app_user_id = NULL; ROLLBACK; RESIGNAL; END;
  START TRANSACTION;

  IF NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_admin_id AND role = 'ADMIN' AND status = 'ACTIVE') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_FORBIDDEN|Only an active admin can do this';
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
    INSERT INTO order_slot_changes (order_id, old_slot_id, new_slot_id, changed_by)
    VALUES (p_order_id, v_slot, p_slot_id, p_admin_id);
  END IF;

  COMMIT;
END$$

DELIMITER ;
