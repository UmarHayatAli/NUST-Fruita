-- V090: the 8 views (spec 8.4). A view is a saved SELECT that can be queried like a table.
-- Alerts and statistics are computed live from the tables through these views, so there is
-- no separate notifications table that could go out of date (A11).

-- ------------------------------------------------------------------------------------
-- Checkout (F17, BR6): slots a customer may choose. Active, starting in the future, and
-- with fewer non-cancelled orders than max_orders. place_order re-checks all of this.
-- ------------------------------------------------------------------------------------
CREATE VIEW v_available_slots AS
SELECT s.slot_id, s.slot_date, s.start_time, s.end_time, s.max_orders,
       COUNT(o.order_id)                AS used_count,
       s.max_orders - COUNT(o.order_id) AS remaining
FROM delivery_slots s
LEFT JOIN orders o ON o.slot_id = s.slot_id AND o.order_status <> 'CANCELLED'
WHERE s.is_active = TRUE AND TIMESTAMP(s.slot_date, s.start_time) > NOW()
GROUP BY s.slot_id
HAVING remaining > 0
ORDER BY s.slot_date, s.start_time;

-- ------------------------------------------------------------------------------------
-- Product cards and pages (F38): average rating (1 decimal) and number of reviews.
-- ------------------------------------------------------------------------------------
CREATE VIEW v_product_ratings AS
SELECT product_id, ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS review_count
FROM reviews
GROUP BY product_id;

-- ------------------------------------------------------------------------------------
-- "Sort by popularity" (F10): units sold in DELIVERED orders delivered in the last 30 days.
-- An order has at most one DELIVERED delivery, so nothing is counted twice.
-- ------------------------------------------------------------------------------------
CREATE VIEW v_product_sales_30d AS
SELECT oi.product_id, SUM(oi.quantity) AS units_sold
FROM order_items oi
JOIN orders o     ON o.order_id = oi.order_id AND o.order_status = 'DELIVERED'
JOIN deliveries d ON d.order_id = o.order_id AND d.delivery_status = 'DELIVERED'
WHERE d.delivered_at >= NOW() - INTERVAL 30 DAY
GROUP BY oi.product_id;

-- ------------------------------------------------------------------------------------
-- Notification panel (F43, BR20): active products at or below their low-stock threshold.
-- ------------------------------------------------------------------------------------
CREATE VIEW v_low_stock AS
SELECT product_id, product_name, unit, stock_qty, low_stock_threshold, low_stock_since
FROM products
WHERE is_active = TRUE AND stock_qty <= low_stock_threshold
ORDER BY stock_qty;

-- ------------------------------------------------------------------------------------
-- Admin order list (F47): one row per order with the customer, hostel, slot, payment and
-- the current (non-FAILED) delivery. There is at most one such delivery per order (BR15).
-- ------------------------------------------------------------------------------------
CREATE VIEW v_order_summary AS
SELECT o.order_id, o.user_id, u.full_name AS customer_name, u.email AS customer_email,
       o.placed_at, o.order_status, o.total_amount,
       (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.order_id) AS item_count,
       o.delivery_type, o.hostel_id, h.hostel_name, o.block_or_wing, o.room_no,
       o.house_no, o.street_area, o.city, o.whatsapp_number,
       o.slot_id, s.slot_date, s.start_time, s.end_time,
       p.status AS payment_status,
       d.delivery_id, d.delivery_status, d.rider_id, ru.full_name AS rider_name
FROM orders o
JOIN users u           ON u.user_id = o.user_id
JOIN delivery_slots s  ON s.slot_id = o.slot_id
JOIN payments p        ON p.order_id = o.order_id
LEFT JOIN hostels h    ON h.hostel_id = o.hostel_id
LEFT JOIN deliveries d ON d.order_id = o.order_id AND d.delivery_status <> 'FAILED'
LEFT JOIN users ru     ON ru.user_id = d.rider_id;

-- ------------------------------------------------------------------------------------
-- All sales statistics (F49, BR19): only DELIVERED orders, dated by the delivered_at of
-- their DELIVERED delivery. An order that failed once and was then delivered appears once.
-- ------------------------------------------------------------------------------------
CREATE VIEW v_delivered_orders AS
SELECT o.order_id, o.total_amount, o.hostel_id, d.delivered_at, d.rider_id
FROM orders o
JOIN deliveries d ON d.order_id = o.order_id AND d.delivery_status = 'DELIVERED'
WHERE o.order_status = 'DELIVERED';

-- ------------------------------------------------------------------------------------
-- Notification panel (F36, F43): PACKED orders whose latest delivery attempt FAILED and
-- that no rider holds now, so the admin can reassign or reschedule them.
-- ------------------------------------------------------------------------------------
CREATE VIEW v_failed_needing_action AS
SELECT o.order_id, o.slot_id, d.delivery_id AS failed_delivery_id, d.rider_id,
       ru.full_name AS rider_name, d.failure_reason, d.picked_up_at
FROM orders o
JOIN deliveries d ON d.order_id = o.order_id AND d.delivery_status = 'FAILED'
JOIN users ru     ON ru.user_id = d.rider_id
WHERE o.order_status = 'PACKED'
  AND d.delivery_id = (SELECT MAX(d2.delivery_id) FROM deliveries d2 WHERE d2.order_id = o.order_id)
  AND NOT EXISTS (SELECT 1 FROM deliveries d3
                  WHERE d3.order_id = o.order_id AND d3.delivery_status <> 'FAILED');

-- ------------------------------------------------------------------------------------
-- Rider statistics (F52): every delivery attempt with the rider's name, the order total
-- (the cash to collect) and the minutes from pickup to delivery.
-- ------------------------------------------------------------------------------------
CREATE VIEW v_rider_deliveries AS
SELECT d.delivery_id, d.order_id, d.rider_id, u.full_name AS rider_name, d.delivery_status,
       d.assigned_at, d.picked_up_at, d.delivered_at, o.total_amount,
       TIMESTAMPDIFF(MINUTE, d.picked_up_at, d.delivered_at) AS minutes_to_deliver
FROM deliveries d
JOIN users u  ON u.user_id = d.rider_id
JOIN orders o ON o.order_id = d.order_id;
