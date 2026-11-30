// Creates the 30 demo orders (spec 9.6) by calling the real stored procedures, so every
// order went through the same rules as a real one:
//   12 DELIVERED (2 by admin override, 1 after a failed attempt), 3 OUT_FOR_DELIVERY,
//   4 PACKED (1 claimed, 1 with a FAILED attempt), 4 CONFIRMED, 5 PLACED, 2 CANCELLED.
//
// Past orders: place_order refuses slots in the past, so the 14 historical orders are placed
// on temporary future slots and those slots are moved back to their real past dates at the
// end. After every step the script also sets realistic timestamps (placed, picked up,
// delivered, ...) with plain UPDATEs. No status column changes in those UPDATEs, so the
// status-history trigger is not affected. (DECISIONS D14)

const DAY_MS = 24 * 60 * 60 * 1000;

// Each historical slot: days before today and the window. Spread over the past 2 weeks.
const HISTORICAL_SLOTS = [
  [-13, 'AM'],
  [-11, 'AM'],
  [-9, 'AM'],
  [-7, 'AM'],
  [-5, 'AM'],
  [-3, 'AM'],
  [-3, 'PM'],
  [-2, 'AM'],
  [-2, 'PM'],
  [-1, 'AM'],
  [-1, 'PM'],
];

// What happens to each order. Historical orders use the slots above; future ones use the
// 14 upcoming slots ("1PM" = tomorrow 17:00).
const HISTORICAL_ORDERS = [
  { slot: '-13AM', flow: 'delivered' },
  { slot: '-11AM', flow: 'delivered' },
  { slot: '-9AM', flow: 'delivered' },
  { slot: '-9AM', flow: 'cancelledByCustomer' },
  { slot: '-7AM', flow: 'delivered' },
  { slot: '-7AM', flow: 'overrideAfterLock' },
  { slot: '-5AM', flow: 'delivered' },
  { slot: '-5AM', flow: 'failedThenDelivered' },
  { slot: '-3AM', flow: 'delivered' },
  { slot: '-3PM', flow: 'cancelledByAdmin' },
  { slot: '-2AM', flow: 'delivered' },
  { slot: '-2PM', flow: 'override' },
  { slot: '-1AM', flow: 'delivered' },
  { slot: '-1PM', flow: 'delivered' },
];
const FUTURE_ORDERS = [
  { slot: '1AM', flow: 'outForDelivery' },
  { slot: '1AM', flow: 'outForDelivery' },
  { slot: '1AM', flow: 'outForDelivery' },
  { slot: '1AM', flow: 'packed' },
  { slot: '1AM', flow: 'packedAfterFailure' },
  { slot: '2AM', flow: 'packed' },
  { slot: '2PM', flow: 'claimed' },
  { slot: '2AM', flow: 'confirmed' },
  { slot: '3AM', flow: 'confirmed' },
  { slot: '3PM', flow: 'confirmed' },
  { slot: '4AM', flow: 'confirmed' },
  { slot: '1PM', flow: 'placed' }, // tomorrow evening has capacity 2:
  { slot: '1PM', flow: 'placed' }, // these two orders fill it ("slot full" demo)
  { slot: '4PM', flow: 'placed' },
  { slot: '5AM', flow: 'placed' },
  { slot: '6AM', flow: 'placed' },
];

const REVIEW_TEXTS = [
  [5, 'Very fresh and sweet, delivered right on time.'],
  [4, 'Good quality, a couple of pieces were a bit soft.'],
  [5, 'Best I have had this season.'],
  [4, 'Tasty and well packed.'],
  [3, 'Okay, but smaller than I expected.'],
  [5, 'The rider was polite and quick.'],
  [4, 'Fresh, will order again.'],
  [5, 'Perfectly ripe.'],
];

// Small fixed-seed random generator, so every db:reset produces exactly the same orders.
function makeRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Times are handled as Pakistan wall-clock strings ('YYYY-MM-DD HH:MM:SS'), the same format
// MySQL uses with session time_zone '+05:00'. Inside JavaScript they are stored as UTC Dates
// only so that adding minutes is easy; no time zone conversion happens.
const parseTime = (text) => new Date(`${text.replace(' ', 'T')}Z`);
const formatTime = (date) => date.toISOString().slice(0, 19).replace('T', ' ');
const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * 60000);

export async function seedOrders(conn, { adminId, riderIds, customers, futureSlots }) {
  const random = makeRandom(20261124);
  const pick = (list) => list[Math.floor(random() * list.length)];

  const [[{ today, now }]] = await conn.query(
    "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today, DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s') AS now"
  );
  const todayMidnight = parseTime(`${today} 00:00:00`);
  const nowTime = parseTime(now);

  // Make stock plentiful while orders are created; the spec's stock levels are restored at
  // the end, so the low-stock alerts on first run match spec 9.4.
  const [originalStock] = await conn.query('SELECT product_id, stock_qty FROM products');
  await conn.query('UPDATE products SET stock_qty = 1000');
  const [orderable] = await conn.query(
    'SELECT product_id, unit FROM products WHERE is_active = TRUE AND product_id <> 12'
  );

  // --- Historical slots: created on temporary future dates (day 100+), moved back at the end.
  const slots = { ...futureSlots };
  const historical = [];
  for (const [index, [day, window]] of HISTORICAL_SLOTS.entries()) {
    const [start, end] = window === 'AM' ? ['10:00', '12:00'] : ['17:00', '19:00'];
    const [result] = await conn.query(
      `INSERT INTO delivery_slots (slot_date, start_time, end_time, max_orders)
       VALUES (CURDATE() + INTERVAL ? DAY, ?, ?, 30)`,
      [100 + index, start, end]
    );
    slots[`${day}${window}`] = { slotId: result.insertId, day, start };
    historical.push({ slotId: result.insertId, day });
  }

  // --- Small helpers, one per stored procedure. Each moves the order's clock forward and
  // writes the realistic time onto the rows that the procedure just created or changed.
  async function stampHistory(order) {
    const [[row]] = await conn.query(
      'SELECT MAX(history_id) AS id FROM order_status_history WHERE order_id = ?',
      [order.orderId]
    );
    await conn.query('UPDATE order_status_history SET changed_at = ? WHERE history_id = ?', [
      formatTime(order.clock),
      row.id,
    ]);
  }

  async function placeOrder(customer, slotKey, placedAt) {
    // Fill the customer's cart with 1-3 different fruits, then call place_order.
    await conn.query(
      'INSERT INTO carts (user_id) VALUES (?) ON DUPLICATE KEY UPDATE cart_id = LAST_INSERT_ID(cart_id)',
      [customer.userId]
    );
    const [[{ cartId }]] = await conn.query('SELECT LAST_INSERT_ID() AS cartId');
    const chosen = new Set();
    const lineCount = 1 + Math.floor(random() * 3);
    while (chosen.size < lineCount) chosen.add(pick(orderable));
    for (const product of chosen) {
      const quantity = product.unit === 'KG' ? pick([0.5, 1, 1.5, 2]) : pick([1, 2, 3]);
      await conn.query('INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?)', [
        cartId,
        product.product_id,
        quantity,
      ]);
    }

    const a = customer.address;
    await conn.query('CALL place_order(?,?,?,?,?,?,?,?,?,?,?,?,@order_id)', [
      customer.userId,
      slots[slotKey].slotId,
      customer.phone,
      a.address_type,
      a.hostel_id,
      a.block_or_wing,
      a.room_no,
      a.house_no,
      a.street_area,
      null,
      a.landmark,
      null,
    ]);
    const [[{ orderId }]] = await conn.query('SELECT @order_id AS orderId');
    const order = { orderId, customer, clock: placedAt };
    await conn.query('UPDATE orders SET placed_at = ? WHERE order_id = ?', [
      formatTime(placedAt),
      orderId,
    ]);
    await stampHistory(order);
    return order;
  }

  async function setStatus(order, status, minutes) {
    order.clock = addMinutes(order.clock, minutes);
    await conn.query('CALL admin_set_order_status(?, ?, ?)', [order.orderId, status, adminId]);
    await stampHistory(order);
  }

  async function claim(order, riderId, minutes) {
    order.clock = addMinutes(order.clock, minutes);
    await conn.query('CALL claim_order(?, ?, @delivery_id)', [order.orderId, riderId]);
    const [[{ deliveryId }]] = await conn.query('SELECT @delivery_id AS deliveryId');
    await conn.query('UPDATE deliveries SET assigned_at = ? WHERE delivery_id = ?', [
      formatTime(order.clock),
      deliveryId,
    ]);
    order.delivery = { deliveryId, riderId };
  }

  async function pickUp(order, minutes) {
    order.clock = addMinutes(order.clock, minutes);
    const { deliveryId, riderId } = order.delivery;
    await conn.query('CALL start_delivery(?, ?)', [deliveryId, riderId]);
    await conn.query('UPDATE deliveries SET picked_up_at = ? WHERE delivery_id = ?', [
      formatTime(order.clock),
      deliveryId,
    ]);
    await stampHistory(order);
  }

  async function stampDelivered(order) {
    const time = formatTime(order.clock);
    await conn.query('UPDATE deliveries SET delivered_at = ? WHERE delivery_id = ?', [
      time,
      order.delivery.deliveryId,
    ]);
    await conn.query('UPDATE payments SET collected_at = ? WHERE order_id = ?', [
      time,
      order.orderId,
    ]);
    await stampHistory(order);
  }

  async function completeWithCode(order, minutes) {
    order.clock = addMinutes(order.clock, minutes);
    const { deliveryId, riderId } = order.delivery;
    // The seed reads the code from the table; in the app only the customer can see it.
    const [[{ code }]] = await conn.query(
      'SELECT delivery_code AS code FROM deliveries WHERE delivery_id = ?',
      [deliveryId]
    );
    await conn.query('CALL complete_delivery(?, ?, ?, @result, @left)', [
      deliveryId,
      riderId,
      code,
    ]);
    const [[{ result }]] = await conn.query('SELECT @result AS result');
    if (result !== 'OK')
      throw new Error(`complete_delivery returned ${result} for order ${order.orderId}`);
    await stampDelivered(order);
  }

  async function wrongCodes(order, attempts) {
    const { deliveryId, riderId } = order.delivery;
    const [[{ code }]] = await conn.query(
      'SELECT delivery_code AS code FROM deliveries WHERE delivery_id = ?',
      [deliveryId]
    );
    const wrong = code === '0000' ? '1111' : '0000'; // never the real code
    for (let i = 0; i < attempts; i += 1) {
      await conn.query('CALL complete_delivery(?, ?, ?, @result, @left)', [
        deliveryId,
        riderId,
        wrong,
      ]);
    }
    const [[{ result }]] = await conn.query('SELECT @result AS result');
    if (result !== 'LOCKED')
      throw new Error(`expected LOCKED for order ${order.orderId}, got ${result}`);
  }

  async function adminComplete(order, reason, minutes) {
    order.clock = addMinutes(order.clock, minutes);
    await conn.query('CALL admin_complete_delivery(?, ?, ?)', [
      order.delivery.deliveryId,
      adminId,
      reason,
    ]);
    await stampDelivered(order);
  }

  async function fail(order, reason, minutes) {
    order.clock = addMinutes(order.clock, minutes);
    await conn.query('CALL fail_delivery(?, ?, ?)', [
      order.delivery.deliveryId,
      order.delivery.riderId,
      reason,
    ]);
    await stampHistory(order);
  }

  async function cancel(order, byAdmin, minutes) {
    order.clock = addMinutes(order.clock, minutes);
    const actor = byAdmin ? adminId : order.customer.userId;
    await conn.query('CALL cancel_order(?, ?, ?)', [order.orderId, actor, byAdmin]);
    await stampHistory(order);
  }

  // --- The flows. Minutes are the gap since the previous step.
  const deliveryMinutes = () => 15 + Math.floor(random() * 30);
  const flows = {
    placed: async () => {},
    confirmed: async (o) => setStatus(o, 'CONFIRMED', 40),
    packed: async (o) => {
      await setStatus(o, 'CONFIRMED', 40);
      await setStatus(o, 'PACKED', 50);
    },
    claimed: async (o, r) => {
      await flows.packed(o);
      await claim(o, r, 30);
    },
    outForDelivery: async (o, r) => {
      await flows.claimed(o, r);
      await pickUp(o, 20);
    },
    delivered: async (o, r) => {
      await flows.outForDelivery(o, r);
      await completeWithCode(o, deliveryMinutes());
    },
    override: async (o, r) => {
      await flows.outForDelivery(o, r);
      await adminComplete(
        o,
        'Customer phone was off; cash handed over at the hostel reception',
        deliveryMinutes()
      );
    },
    overrideAfterLock: async (o, r) => {
      await flows.outForDelivery(o, r);
      await wrongCodes(o, 5);
      await adminComplete(
        o,
        'Code locked after 5 wrong attempts; customer confirmed by phone',
        deliveryMinutes()
      );
    },
    packedAfterFailure: async (o, r) => {
      await flows.outForDelivery(o, r);
      await fail(o, 'Customer not in room and not answering', 25);
    },
    failedThenDelivered: async (o, r, nextRider) => {
      await flows.packedAfterFailure(o, r);
      await claim(o, nextRider, 15);
      await pickUp(o, 10);
      await completeWithCode(o, deliveryMinutes());
    },
    cancelledByCustomer: async (o) => cancel(o, false, 30),
    cancelledByAdmin: async (o) => {
      await flows.packed(o);
      await cancel(o, true, 20);
    },
  };

  // --- Create the orders. Customers and riders take turns.
  let counter = 0;
  const run = async (plan, placedAtFor) => {
    const delivered = [];
    for (const [index, item] of plan.entries()) {
      const customer = customers[counter % customers.length];
      const rider = riderIds[counter % riderIds.length];
      const nextRider = riderIds[(counter + 1) % riderIds.length];
      counter += 1;
      const order = await placeOrder(customer, item.slot, placedAtFor(item, index));
      // Historical orders are handled on their slot day: confirmed about 2 hours before it starts.
      if (item.slot.startsWith('-')) {
        const slot = slots[item.slot];
        const slotDate = formatTime(new Date(todayMidnight.getTime() + slot.day * DAY_MS)).slice(
          0,
          10
        );
        order.clock = addMinutes(parseTime(`${slotDate} ${slot.start}:00`), -2 * 60);
      }
      await flows[item.flow](order, rider, nextRider);
      if (
        order.delivery &&
        ['delivered', 'override', 'overrideAfterLock', 'failedThenDelivered'].includes(item.flow)
      ) {
        delivered.push(order);
      }
    }
    return delivered;
  };

  // Historical orders were placed the evening before their slot day.
  const deliveredOrders = await run(HISTORICAL_ORDERS, (item, index) => {
    const day = slots[item.slot].day;
    return addMinutes(new Date(todayMidnight.getTime() + (day - 1) * DAY_MS), 20 * 60 + index * 7);
  });
  // Upcoming orders were placed during the last ~30 hours.
  await run(FUTURE_ORDERS, (item, index) => addMinutes(nowTime, -(6 * 60 + index * 90)));

  // --- 8 reviews on delivered items, written a few hours after delivery.
  for (const [index, order] of deliveredOrders.slice(0, REVIEW_TEXTS.length).entries()) {
    const [rating, comment] = REVIEW_TEXTS[index];
    await conn.query(
      `INSERT INTO reviews (order_item_id, user_id, product_id, rating, comment, created_at)
       SELECT oi.order_item_id, o.user_id, oi.product_id, ?, ?, d.delivered_at + INTERVAL 3 HOUR
       FROM order_items oi
       JOIN orders o     ON o.order_id = oi.order_id
       JOIN deliveries d ON d.order_id = o.order_id AND d.delivery_status = 'DELIVERED'
       WHERE oi.order_id = ?
       ORDER BY oi.order_item_id LIMIT 1`,
      [rating, comment, order.orderId]
    );
  }

  // --- Move the historical slots back to their real past dates.
  for (const { slotId, day } of historical) {
    await conn.query(
      'UPDATE delivery_slots SET slot_date = CURDATE() + INTERVAL ? DAY WHERE slot_id = ?',
      [day, slotId]
    );
  }

  // --- Restore the stock levels from spec 9.4.
  for (const { product_id: productId, stock_qty: stock } of originalStock) {
    await conn.query('UPDATE products SET stock_qty = ? WHERE product_id = ?', [stock, productId]);
  }

  console.log(
    `  created ${counter} orders through the stored procedures, and ${REVIEW_TEXTS.length} reviews`
  );
}
