-- NUST FRUITA: commented queries for the report (spec 10.10 and 18.1).
-- Run them in MySQL Workbench on the `fruita` database, after `npm run db:reset`.
-- The test server/test/api/stats.test.js runs every statement here, so none can go stale.

-- The date range used by the statistics below: the last 30 days, both days included.
SET @from_day = CURDATE() - INTERVAL 29 DAY;
SET @to_day = CURDATE();

-- ------------------------------------------------------------------------------------
-- Sales statistics (GET /api/admin/stats/...). Only DELIVERED orders count, on the date
-- they were delivered (BR19): v_delivered_orders does that filtering.
-- ------------------------------------------------------------------------------------

-- Q1. Daily sales: number of orders and revenue per day.
SELECT DATE_FORMAT(delivered_at, '%Y-%m-%d') AS day, COUNT(*) AS orders_count,
       SUM(total_amount) AS revenue
FROM v_delivered_orders
WHERE delivered_at >= @from_day AND delivered_at < DATE_ADD(@to_day, INTERVAL 1 DAY)
GROUP BY day
ORDER BY day;

-- Q2. Weekly sales: ISO weeks (mode 1 = Monday first), with the Monday of each week.
SELECT YEARWEEK(delivered_at, 1) AS year_week,
       DATE_FORMAT(MIN(DATE(delivered_at) - INTERVAL WEEKDAY(delivered_at) DAY), '%Y-%m-%d') AS first_day,
       COUNT(*) AS orders_count, SUM(total_amount) AS revenue
FROM v_delivered_orders
WHERE delivered_at >= @from_day AND delivered_at < DATE_ADD(@to_day, INTERVAL 1 DAY)
GROUP BY year_week
ORDER BY year_week;

-- Q3. Monthly sales.
SELECT DATE_FORMAT(delivered_at, '%Y-%m') AS month, COUNT(*) AS orders_count,
       SUM(total_amount) AS revenue
FROM v_delivered_orders
WHERE delivered_at >= @from_day AND delivered_at < DATE_ADD(@to_day, INTERVAL 1 DAY)
GROUP BY month
ORDER BY month;

-- Q4. Top 10 fruits by revenue (quantities mix kg, dozens and pieces, so revenue ranks them).
SELECT p.product_id, p.product_name, p.unit, SUM(oi.quantity) AS total_qty,
       SUM(oi.line_total) AS revenue
FROM v_delivered_orders v
JOIN order_items oi ON oi.order_id = v.order_id
JOIN products p ON p.product_id = oi.product_id
WHERE v.delivered_at >= @from_day AND v.delivered_at < DATE_ADD(@to_day, INTERVAL 1 DAY)
GROUP BY p.product_id, p.product_name, p.unit
ORDER BY revenue DESC, p.product_name
LIMIT 10;

-- Q5. Orders per hostel (HOME deliveries have no hostel and are left out by the join).
SELECT h.hostel_name, COUNT(*) AS orders_count, SUM(v.total_amount) AS revenue
FROM v_delivered_orders v
JOIN hostels h ON h.hostel_id = v.hostel_id
WHERE v.delivered_at >= @from_day AND v.delivered_at < DATE_ADD(@to_day, INTERVAL 1 DAY)
GROUP BY h.hostel_id, h.hostel_name
ORDER BY orders_count DESC, h.hostel_name;

-- Q6. Rider statistics: delivered, failed, cash and average minutes from pickup to delivery.
-- Each number counts on its own day (D84): a delivery on its delivery day, a failure on its
-- pickup day, cash on the day it was collected. Riders with nothing are listed with zeros.
SELECT u.user_id AS rider_id, u.full_name AS rider_name,
       (SELECT COUNT(*) FROM v_rider_deliveries v WHERE v.rider_id = r.rider_id
        AND v.delivery_status = 'DELIVERED'
        AND v.delivered_at >= @from_day AND v.delivered_at < DATE_ADD(@to_day, INTERVAL 1 DAY)) AS delivered,
       (SELECT COUNT(*) FROM v_rider_deliveries v WHERE v.rider_id = r.rider_id
        AND v.delivery_status = 'FAILED'
        AND v.picked_up_at >= @from_day AND v.picked_up_at < DATE_ADD(@to_day, INTERVAL 1 DAY)) AS failed,
       (SELECT COALESCE(SUM(p.amount), 0) FROM payments p WHERE p.collected_by = r.rider_id
        AND p.status = 'COLLECTED'
        AND p.collected_at >= @from_day AND p.collected_at < DATE_ADD(@to_day, INTERVAL 1 DAY)) AS cash_collected,
       (SELECT ROUND(AVG(v.minutes_to_deliver), 1) FROM v_rider_deliveries v
        WHERE v.rider_id = r.rider_id AND v.delivery_status = 'DELIVERED'
        AND v.delivered_at >= @from_day AND v.delivered_at < DATE_ADD(@to_day, INTERVAL 1 DAY)) AS avg_minutes
FROM riders r
JOIN users u ON u.user_id = r.rider_id
ORDER BY delivered DESC, u.full_name;

-- Q7. The delivered orders of one rider (here: the first rider).
SELECT order_id, delivered_at, total_amount, minutes_to_deliver
FROM v_rider_deliveries
WHERE rider_id = (SELECT MIN(rider_id) FROM riders) AND delivery_status = 'DELIVERED'
  AND delivered_at >= @from_day AND delivered_at < DATE_ADD(@to_day, INTERVAL 1 DAY)
ORDER BY delivered_at DESC;

-- ------------------------------------------------------------------------------------
-- Daily work of the store
-- ------------------------------------------------------------------------------------

-- Q8. Low-stock products, lowest first (BR20).
SELECT product_name, unit, stock_qty, low_stock_threshold, low_stock_since
FROM v_low_stock;

-- Q9. Delivery slots a customer can still choose.
SELECT slot_date, start_time, end_time, max_orders, used_count, remaining
FROM v_available_slots;

-- Q10. Open deliveries per rider, riders with none included.
SELECT u.full_name, COUNT(d.delivery_id) AS open_deliveries
FROM riders r
JOIN users u ON u.user_id = r.rider_id
LEFT JOIN deliveries d ON d.rider_id = r.rider_id AND d.delivery_status IN ('ASSIGNED', 'PICKED_UP')
GROUP BY u.user_id, u.full_name
ORDER BY open_deliveries DESC, u.full_name;

-- Q11. Orders in every status, and what they are worth.
SELECT order_status, COUNT(*) AS orders_count, SUM(total_amount) AS total
FROM orders
GROUP BY order_status
ORDER BY order_status;

-- Q12. Packed orders whose last delivery failed and that nobody holds now (F36).
SELECT order_id, rider_name, failure_reason, picked_up_at
FROM v_failed_needing_action;

-- Q13. Average rating per product, best first.
SELECT p.product_name, r.avg_rating, r.review_count
FROM v_product_ratings r
JOIN products p ON p.product_id = r.product_id
ORDER BY r.avg_rating DESC, r.review_count DESC, p.product_name;

-- ------------------------------------------------------------------------------------
-- Questions about customers and products
-- ------------------------------------------------------------------------------------

-- Q14. Customers by money spent on delivered orders, ranked with a window function.
SELECT RANK() OVER (ORDER BY SUM(o.total_amount) DESC) AS place, u.full_name,
       COUNT(*) AS delivered_orders, SUM(o.total_amount) AS spent
FROM orders o
JOIN users u ON u.user_id = o.user_id
WHERE o.order_status = 'DELIVERED'
GROUP BY u.user_id, u.full_name
ORDER BY place, u.full_name;

-- Q15. Products that were never ordered (anti-join).
SELECT p.product_name
FROM products p
WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.product_id)
ORDER BY p.product_name;

-- Q16. The category tree with its level and full path (recursive query).
WITH RECURSIVE tree AS (
  SELECT category_id, category_name, 0 AS level, CAST(category_name AS CHAR(500)) AS path
  FROM categories
  WHERE parent_category_id IS NULL
  UNION ALL
  SELECT c.category_id, c.category_name, t.level + 1, CONCAT(t.path, ' > ', c.category_name)
  FROM categories c
  JOIN tree t ON t.category_id = c.parent_category_id)
SELECT level, path
FROM tree
ORDER BY path;

-- Q17. The full history of one order: who changed the status, and when (F50).
SELECT h.order_id, h.status, u.full_name AS changed_by, u.role, h.changed_at
FROM order_status_history h
JOIN users u ON u.user_id = h.changed_by
WHERE h.order_id = (SELECT MAX(order_id) FROM orders WHERE order_status = 'DELIVERED')
ORDER BY h.history_id;

-- Q18. Integrity check: an order total always equals the sum of its lines, and its payment.
-- The correct result is no rows at all.
SELECT o.order_id, o.total_amount, SUM(oi.line_total) AS lines_total, p.amount
FROM orders o
JOIN order_items oi ON oi.order_id = o.order_id
JOIN payments p ON p.order_id = o.order_id
GROUP BY o.order_id, o.total_amount, p.amount
HAVING o.total_amount <> lines_total OR o.total_amount <> p.amount;

-- ------------------------------------------------------------------------------------
-- Cash with riders (D84)
-- ------------------------------------------------------------------------------------

-- Q19. What each rider collected, handed over and still holds, most held first.
SELECT rider_name, collected_total, handed_over_total, holding_amount, holding_orders, holding_since
FROM v_rider_cash
ORDER BY holding_amount DESC, rider_name;

-- Q20. Handovers of the last 30 days, with the admin who received each one.
SELECT h.received_at, r.full_name AS rider_name, h.amount, h.orders_count, a.full_name AS received_by
FROM cash_handovers h
JOIN users r ON r.user_id = h.rider_id
JOIN users a ON a.user_id = h.received_by
WHERE h.received_at >= CURDATE() - INTERVAL 30 DAY
ORDER BY h.received_at DESC;
