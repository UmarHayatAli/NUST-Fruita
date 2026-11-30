-- V085: the 10 stored procedures (spec 8.3). Every change to an order's status, a delivery
-- or a payment goes through exactly one of these, so the three status columns can never
-- disagree (spec 5).
--
-- Every procedure follows the same pattern:
--   1. EXIT HANDLER: on any error, clear @app_user_id, ROLLBACK everything, re-raise the error.
--   2. START TRANSACTION.
--   3. Lock the rows it will change with SELECT ... FOR UPDATE, then check the rules.
--      (The lock makes a second, simultaneous caller wait until this one has finished.)
--      Checks that depend on rows another user may have just changed use a locking read
--      (FOR UPDATE or FOR SHARE). Why: under InnoDB's default REPEATABLE READ, a plain SELECT
--      reads a snapshot taken at the first plain SELECT of the transaction, possibly BEFORE
--      the wait for the lock. A locking read always sees the latest committed rows.
--      (Found by test T16; DECISIONS D18.)
--   4. Set @app_user_id to the acting user, so trigger trg_orders_au records who did it.
--   5. Clear @app_user_id and COMMIT.
-- Errors use SIGNAL SQLSTATE '45000' with 'ERR_CODE|Human message' (spec 8.1).

DELIMITER $$

-- ====================================================================================
-- place_order (BR3, BR5, BR6, BR22): turns the customer's cart into an order, in one
-- transaction. Written in full in the spec. Returns the new order id in p_order_id.
-- ====================================================================================
CREATE PROCEDURE place_order(
  IN p_user_id INT, IN p_slot_id INT, IN p_whatsapp VARCHAR(20), IN p_delivery_type VARCHAR(10),
  IN p_hostel_id INT, IN p_block VARCHAR(30), IN p_room VARCHAR(20), IN p_house VARCHAR(30),
  IN p_street VARCHAR(150), IN p_city VARCHAR(60), IN p_landmark VARCHAR(150), IN p_note VARCHAR(255),
  OUT p_order_id INT)
BEGIN
  DECLARE v_cart INT; DECLARE v_items INT DEFAULT 0; DECLARE v_lock TEXT;
  DECLARE v_msg VARCHAR(200); DECLARE v_cap INT; DECLARE v_used INT; DECLARE v_total DECIMAL(10,2);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN SET @app_user_id = NULL; ROLLBACK; RESIGNAL; END;
  START TRANSACTION;
  SET @app_user_id = p_user_id;

  IF NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_user_id AND role = 'CUSTOMER' AND status = 'ACTIVE') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_FORBIDDEN|Only active customers can place orders';
  END IF;

  SELECT cart_id INTO v_cart FROM carts WHERE user_id = p_user_id FOR UPDATE;
  SELECT COUNT(*) INTO v_items FROM cart_items WHERE cart_id = v_cart FOR SHARE;
  IF v_cart IS NULL OR v_items = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_CART_EMPTY|Your cart is empty';
  END IF;

  -- Lock the products in a fixed order to avoid deadlocks between two checkouts.
  SELECT GROUP_CONCAT(p.product_id ORDER BY p.product_id) INTO v_lock
  FROM products p JOIN cart_items ci ON ci.product_id = p.product_id
  WHERE ci.cart_id = v_cart FOR UPDATE;

  -- Every message starts with its error code, e.g. 'ERR_INACTIVE|...'.
  SELECT CONCAT('ERR_INACTIVE|', p.product_name, ' is no longer available') INTO v_msg
  FROM products p JOIN cart_items ci ON ci.product_id = p.product_id
  WHERE ci.cart_id = v_cart AND p.is_active = FALSE LIMIT 1 FOR SHARE;
  IF v_msg IS NOT NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg; END IF;

  -- Stock is re-checked here because it may have changed since the item was added (BR22).
  -- FOR SHARE: read the stock as it is NOW, after any checkout we waited for (test T16).
  SELECT CONCAT('ERR_STOCK|Only ', p.stock_qty, ' ', LOWER(p.unit), ' of ', p.product_name, ' left') INTO v_msg
  FROM products p JOIN cart_items ci ON ci.product_id = p.product_id
  WHERE ci.cart_id = v_cart AND ci.quantity > p.stock_qty LIMIT 1 FOR SHARE;
  IF v_msg IS NOT NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_msg; END IF;

  -- Locking the slot row makes simultaneous checkouts for the same slot count one at a time (BR6).
  SELECT max_orders INTO v_cap FROM delivery_slots
  WHERE slot_id = p_slot_id AND is_active = TRUE AND TIMESTAMP(slot_date, start_time) > NOW() FOR UPDATE;
  IF v_cap IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_SLOT_UNAVAILABLE|This delivery slot is no longer available';
  END IF;
  SELECT COUNT(*) INTO v_used FROM orders WHERE slot_id = p_slot_id AND order_status <> 'CANCELLED' FOR SHARE;
  IF v_used >= v_cap THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_SLOT_FULL|This delivery slot is full, please choose another';
  END IF;

  IF p_delivery_type = 'HOSTEL' AND NOT EXISTS (SELECT 1 FROM hostels WHERE hostel_id = p_hostel_id AND is_active = TRUE) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_INACTIVE|Deliveries to this hostel are paused';
  END IF;

  -- BR5: the total is the sum of the line totals; no fee, no discount.
  SELECT SUM(ROUND(ci.quantity * p.price, 2)) INTO v_total
  FROM cart_items ci JOIN products p ON p.product_id = ci.product_id WHERE ci.cart_id = v_cart FOR SHARE;

  -- The CHECK constraints on orders validate the address (BR1) and the WhatsApp number (BR7).
  INSERT INTO orders (user_id, slot_id, whatsapp_number, delivery_type, hostel_id, block_or_wing, room_no,
                      house_no, street_area, city, landmark, customer_note, total_amount)
  VALUES (p_user_id, p_slot_id, p_whatsapp, p_delivery_type,
          IF(p_delivery_type = 'HOSTEL', p_hostel_id, NULL), p_block, p_room, p_house, p_street,
          COALESCE(NULLIF(p_city, ''), 'Islamabad'), p_landmark, p_note, v_total);
  SET p_order_id = LAST_INSERT_ID();
  -- Trigger trg_orders_ai writes the PLACED history row.

  -- Prices are copied, so later price changes never alter this order (A5).
  INSERT INTO order_items (order_id, product_id, quantity, unit_price)
  SELECT p_order_id, ci.product_id, ci.quantity, p.price
  FROM cart_items ci JOIN products p ON p.product_id = ci.product_id WHERE ci.cart_id = v_cart;

  UPDATE products p JOIN cart_items ci ON ci.product_id = p.product_id
  SET p.stock_qty = p.stock_qty - ci.quantity WHERE ci.cart_id = v_cart;

  INSERT INTO payments (order_id, amount) VALUES (p_order_id, v_total);
  DELETE FROM cart_items WHERE cart_id = v_cart;

  SET @app_user_id = NULL;
  COMMIT;
END$$

-- ====================================================================================
-- cancel_order (BR4): customer cancels own order while PLACED or CONFIRMED; admin also
-- while PACKED, as long as no rider holds it. Restores stock and cancels the payment.
-- ====================================================================================
CREATE PROCEDURE cancel_order(IN p_order_id INT, IN p_actor_id INT, IN p_is_admin BOOLEAN)
BEGIN
  DECLARE v_owner INT; DECLARE v_status VARCHAR(20);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN SET @app_user_id = NULL; ROLLBACK; RESIGNAL; END;
  START TRANSACTION;

  SELECT user_id, order_status INTO v_owner, v_status FROM orders WHERE order_id = p_order_id FOR UPDATE;
  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_NOT_FOUND|Order not found';
  END IF;

  IF p_is_admin THEN
    IF NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_actor_id AND role = 'ADMIN' AND status = 'ACTIVE') THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_FORBIDDEN|Only an active admin can do this';
    END IF;
    IF v_status NOT IN ('PLACED','CONFIRMED','PACKED') THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|This order can no longer be cancelled';
    END IF;
    IF EXISTS (SELECT 1 FROM deliveries WHERE order_id = p_order_id AND delivery_status IN ('ASSIGNED','PICKED_UP') FOR SHARE) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|A rider holds this order; reassign or fail the delivery first';
    END IF;
  ELSE
    -- Another customer's order is reported as "not found", so order ids cannot be probed (spec 11).
    IF v_owner <> p_actor_id THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_NOT_FOUND|Order not found';
    END IF;
    IF v_status NOT IN ('PLACED','CONFIRMED') THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Orders can be cancelled only before they are packed';
    END IF;
  END IF;

  -- Put the stock back.
  UPDATE products p JOIN order_items oi ON oi.product_id = p.product_id
  SET p.stock_qty = p.stock_qty + oi.quantity WHERE oi.order_id = p_order_id;

  UPDATE payments SET status = 'CANCELLED' WHERE order_id = p_order_id AND status = 'PENDING';
  IF ROW_COUNT() <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Payment is not pending';
  END IF;

  SET @app_user_id = p_actor_id;
  UPDATE orders SET order_status = 'CANCELLED' WHERE order_id = p_order_id;

  SET @app_user_id = NULL;
  COMMIT;
END$$

-- ====================================================================================
-- admin_set_order_status: the admin's two forward steps, PLACED -> CONFIRMED and
-- CONFIRMED -> PACKED. Every other transition has its own procedure.
-- ====================================================================================
CREATE PROCEDURE admin_set_order_status(IN p_order_id INT, IN p_new_status VARCHAR(20), IN p_admin_id INT)
BEGIN
  DECLARE v_status VARCHAR(20);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN SET @app_user_id = NULL; ROLLBACK; RESIGNAL; END;
  START TRANSACTION;

  IF NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_admin_id AND role = 'ADMIN' AND status = 'ACTIVE') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_FORBIDDEN|Only an active admin can do this';
  END IF;

  SELECT order_status INTO v_status FROM orders WHERE order_id = p_order_id FOR UPDATE;
  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_NOT_FOUND|Order not found';
  END IF;

  IF NOT ((v_status = 'PLACED' AND p_new_status = 'CONFIRMED') OR
          (v_status = 'CONFIRMED' AND p_new_status = 'PACKED')) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|This status change is not allowed';
  END IF;

  SET @app_user_id = p_admin_id;
  UPDATE orders SET order_status = p_new_status WHERE order_id = p_order_id;

  SET @app_user_id = NULL;
  COMMIT;
END$$

-- ====================================================================================
-- claim_order (BR15): a rider takes a PACKED order. If two riders claim at the same moment,
-- the UNIQUE key on deliveries.active_order_id lets only one insert succeed; the other
-- gets duplicate-key error 1062, which is turned into ERR_ALREADY_CLAIMED.
-- The order status stays PACKED until pickup.
-- ====================================================================================
CREATE PROCEDURE claim_order(IN p_order_id INT, IN p_rider_id INT, OUT p_delivery_id INT)
BEGIN
  DECLARE v_status VARCHAR(20);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN SET @app_user_id = NULL; ROLLBACK; RESIGNAL; END;
  -- The more specific handler (error 1062) wins over the general one above.
  DECLARE EXIT HANDLER FOR 1062 BEGIN
    SET @app_user_id = NULL; ROLLBACK;
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_ALREADY_CLAIMED|Another rider already claimed this order';
  END;
  START TRANSACTION;

  IF NOT EXISTS (SELECT 1 FROM users u JOIN riders r ON r.rider_id = u.user_id
                 WHERE u.user_id = p_rider_id AND u.role = 'RIDER' AND u.status = 'ACTIVE' AND r.is_available = TRUE) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_RIDER_UNAVAILABLE|Only available riders can claim orders';
  END IF;

  SELECT order_status INTO v_status FROM orders WHERE order_id = p_order_id FOR UPDATE;
  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_NOT_FOUND|Order not found';
  END IF;
  IF v_status <> 'PACKED' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Only packed orders can be claimed';
  END IF;

  INSERT INTO deliveries (order_id, rider_id) VALUES (p_order_id, p_rider_id);
  SET p_delivery_id = LAST_INSERT_ID();

  COMMIT;
END$$

-- ====================================================================================
-- admin_assign_delivery: the admin gives a PACKED order to a rider. If another rider holds
-- it but has not picked it up yet (ASSIGNED), that row is deleted first (reassign).
-- After pickup it can no longer be reassigned.
-- ====================================================================================
CREATE PROCEDURE admin_assign_delivery(IN p_order_id INT, IN p_rider_id INT, IN p_admin_id INT, OUT p_delivery_id INT)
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
  IF v_current_status = 'ASSIGNED' THEN
    DELETE FROM deliveries WHERE delivery_id = v_current_id;
  END IF;

  INSERT INTO deliveries (order_id, rider_id) VALUES (p_order_id, p_rider_id);
  SET p_delivery_id = LAST_INSERT_ID();

  COMMIT;
END$$

-- ====================================================================================
-- start_delivery: the rider picks the order up. Creates the random 4-digit code
-- (0000-9999, leading zeros kept) that only the customer sees (BR16).
-- ====================================================================================
CREATE PROCEDURE start_delivery(IN p_delivery_id INT, IN p_rider_id INT)
BEGIN
  DECLARE v_status VARCHAR(20); DECLARE v_order INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN SET @app_user_id = NULL; ROLLBACK; RESIGNAL; END;
  START TRANSACTION;

  -- "AND rider_id = p_rider_id": a rider can only touch their own deliveries.
  SELECT delivery_status, order_id INTO v_status, v_order
  FROM deliveries WHERE delivery_id = p_delivery_id AND rider_id = p_rider_id FOR UPDATE;
  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_NOT_FOUND|Delivery not found';
  END IF;
  IF v_status <> 'ASSIGNED' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|This delivery has already been picked up';
  END IF;

  UPDATE deliveries
  SET delivery_status = 'PICKED_UP', picked_up_at = NOW(),
      delivery_code = LPAD(FLOOR(RAND() * 10000), 4, '0'), code_attempts = 0
  WHERE delivery_id = p_delivery_id;

  SET @app_user_id = p_rider_id;
  UPDATE orders SET order_status = 'OUT_FOR_DELIVERY' WHERE order_id = v_order AND order_status = 'PACKED';
  IF ROW_COUNT() <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Order is not packed';
  END IF;

  SET @app_user_id = NULL;
  COMMIT;
END$$

-- ====================================================================================
-- complete_delivery (BR14, BR16, BR24): the rider enters the customer's code. Written in
-- full in the spec. Wrong codes must be SAVED, so this procedure reports the result
-- through OUT parameters instead of SIGNAL (a SIGNAL would roll back the attempt counter).
-- p_result: OK | WRONG_CODE | LOCKED (after 5 wrong attempts only the admin can complete).
-- ====================================================================================
CREATE PROCEDURE complete_delivery(
  IN p_delivery_id INT, IN p_rider_id INT, IN p_code CHAR(4),
  OUT p_result VARCHAR(12), OUT p_attempts_left INT)
BEGIN
  DECLARE v_status VARCHAR(12); DECLARE v_code CHAR(4); DECLARE v_attempts INT; DECLARE v_order INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN SET @app_user_id = NULL; ROLLBACK; RESIGNAL; END;
  START TRANSACTION;
  SELECT delivery_status, delivery_code, code_attempts, order_id INTO v_status, v_code, v_attempts, v_order
  FROM deliveries WHERE delivery_id = p_delivery_id AND rider_id = p_rider_id FOR UPDATE;
  IF v_status IS NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_NOT_FOUND|Delivery not found'; END IF;
  IF v_status <> 'PICKED_UP' THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Mark the order picked up first'; END IF;

  IF v_attempts >= 5 THEN
    SET p_result = 'LOCKED', p_attempts_left = 0;
  ELSEIF p_code IS NULL OR p_code <> v_code THEN
    UPDATE deliveries SET code_attempts = code_attempts + 1 WHERE delivery_id = p_delivery_id;
    SET p_attempts_left = 5 - (v_attempts + 1);
    SET p_result = IF(p_attempts_left = 0, 'LOCKED', 'WRONG_CODE');
  ELSE
    SET @app_user_id = p_rider_id;
    UPDATE deliveries SET delivery_status = 'DELIVERED', delivered_at = NOW() WHERE delivery_id = p_delivery_id;
    UPDATE orders SET order_status = 'DELIVERED' WHERE order_id = v_order AND order_status = 'OUT_FOR_DELIVERY';
    IF ROW_COUNT() <> 1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Order is not out for delivery'; END IF;
    -- Cash is collected in the same transaction as the delivery (BR14), by this rider (BR24).
    UPDATE payments SET status = 'COLLECTED', collected_by = p_rider_id, collected_at = NOW()
    WHERE order_id = v_order AND status = 'PENDING';
    IF ROW_COUNT() <> 1 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Payment is not pending'; END IF;
    SET p_result = 'OK', p_attempts_left = 5 - v_attempts;
  END IF;
  SET @app_user_id = NULL;
  COMMIT;
END$$

-- ====================================================================================
-- admin_complete_delivery (BR16, BR24): the admin completes a picked-up delivery without
-- the code (e.g. after 5 wrong attempts), with a written reason of at least 10 characters.
-- The cash is still recorded as collected by the delivery's rider, not the admin.
-- ====================================================================================
CREATE PROCEDURE admin_complete_delivery(IN p_delivery_id INT, IN p_admin_id INT, IN p_reason VARCHAR(200))
BEGIN
  DECLARE v_status VARCHAR(20); DECLARE v_order INT; DECLARE v_rider INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN SET @app_user_id = NULL; ROLLBACK; RESIGNAL; END;
  START TRANSACTION;

  IF NOT EXISTS (SELECT 1 FROM users WHERE user_id = p_admin_id AND role = 'ADMIN' AND status = 'ACTIVE') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_FORBIDDEN|Only an active admin can do this';
  END IF;
  IF p_reason IS NULL OR CHAR_LENGTH(TRIM(p_reason)) < 10 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_VALIDATION|Give a reason of at least 10 characters';
  END IF;

  SELECT delivery_status, order_id, rider_id INTO v_status, v_order, v_rider
  FROM deliveries WHERE delivery_id = p_delivery_id FOR UPDATE;
  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_NOT_FOUND|Delivery not found';
  END IF;
  IF v_status <> 'PICKED_UP' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Only a picked-up delivery can be completed';
  END IF;

  UPDATE deliveries SET delivery_status = 'DELIVERED', delivered_at = NOW(), override_reason = TRIM(p_reason)
  WHERE delivery_id = p_delivery_id;

  SET @app_user_id = p_admin_id;
  UPDATE orders SET order_status = 'DELIVERED' WHERE order_id = v_order AND order_status = 'OUT_FOR_DELIVERY';
  IF ROW_COUNT() <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Order is not out for delivery';
  END IF;

  UPDATE payments SET status = 'COLLECTED', collected_by = v_rider, collected_at = NOW()
  WHERE order_id = v_order AND status = 'PENDING';
  IF ROW_COUNT() <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Payment is not pending';
  END IF;

  SET @app_user_id = NULL;
  COMMIT;
END$$

-- ====================================================================================
-- fail_delivery (F36): the rider could not deliver. The FAILED row is kept for statistics,
-- and the order goes back to PACKED so another rider can claim it (change C1).
-- The payment stays PENDING.
-- ====================================================================================
CREATE PROCEDURE fail_delivery(IN p_delivery_id INT, IN p_rider_id INT, IN p_reason VARCHAR(200))
BEGIN
  DECLARE v_status VARCHAR(20); DECLARE v_order INT;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN SET @app_user_id = NULL; ROLLBACK; RESIGNAL; END;
  START TRANSACTION;

  IF p_reason IS NULL OR CHAR_LENGTH(TRIM(p_reason)) < 5 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_VALIDATION|Give a reason of at least 5 characters';
  END IF;

  SELECT delivery_status, order_id INTO v_status, v_order
  FROM deliveries WHERE delivery_id = p_delivery_id AND rider_id = p_rider_id FOR UPDATE;
  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_NOT_FOUND|Delivery not found';
  END IF;
  IF v_status <> 'PICKED_UP' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Only a picked-up delivery can fail';
  END IF;

  UPDATE deliveries SET delivery_status = 'FAILED', failure_reason = TRIM(p_reason)
  WHERE delivery_id = p_delivery_id;

  SET @app_user_id = p_rider_id;
  UPDATE orders SET order_status = 'PACKED' WHERE order_id = v_order AND order_status = 'OUT_FOR_DELIVERY';
  IF ROW_COUNT() <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ERR_BAD_TRANSITION|Order is not out for delivery';
  END IF;

  SET @app_user_id = NULL;
  COMMIT;
END$$

-- ====================================================================================
-- admin_reschedule_order (spec 5.5): moves an order that no rider holds to another slot
-- with free capacity. The status does not change, so no history row is written.
-- ====================================================================================
CREATE PROCEDURE admin_reschedule_order(IN p_order_id INT, IN p_slot_id INT, IN p_admin_id INT)
BEGIN
  DECLARE v_status VARCHAR(20); DECLARE v_slot INT; DECLARE v_cap INT; DECLARE v_used INT;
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
  END IF;

  COMMIT;
END$$

DELIMITER ;
