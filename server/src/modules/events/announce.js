// Live updates: after a successful change, tells the open pages of the people it concerns.
// Topics (web/src/live/useLiveUpdates.js decides what to load again for each):
//   orders   an order, delivery, rider or user changed: staff and the order's customer
//   catalog  fruit, stock, categories, hostels, slots or settings changed: everyone
//   me       something of this user's own changed (cart, profile, account)
import { pool } from '../../db.js';
import { closeUser, hasStreams, send } from './hub.js';

const admins = (s) => s.role === 'ADMIN';
const staff = (s) => s.role !== 'CUSTOMER';
const user = (id) => (s) => s.userId === id;

const CUSTOMER_BY = {
  order: 'SELECT user_id FROM orders WHERE order_id = ?',
  delivery: `SELECT o.user_id FROM deliveries d JOIN orders o ON o.order_id = d.order_id
             WHERE d.delivery_id = ?`,
};

// To staff and to the customer of this order (found by the order's or the delivery's id).
async function sendOrders(by, id) {
  const [[row]] = await pool.query(CUSTOMER_BY[by], [id]);
  send('orders', (s) => staff(s) || s.userId === row?.user_id);
}

async function announce(path, userId) {
  const [area, part, id, action] = path.split('/').filter(Boolean);

  if (area === 'orders') {
    // Placed or cancelled (stock and slot places change too, the cart is emptied), or a review.
    send('orders', (s) => staff(s) || s.userId === userId);
    send('me', user(userId));
    send('catalog');
  } else if (area === 'rider') {
    if (part === 'orders') await sendOrders('order', id);
    else if (part === 'deliveries') await sendOrders('delivery', id);
    else send('orders', (s) => admins(s) || s.userId === userId); // available or not
  } else if (area === 'admin' && part === 'orders') {
    await sendOrders('order', id);
    if (['cancel', 'reschedule'].includes(action)) send('catalog');
  } else if (area === 'admin' && part === 'reset-requests') {
    send('orders', admins); // the list and the bell (D81)
  } else if (area === 'admin' && ['riders', 'users'].includes(part)) {
    send('orders', staff);
    if (id) {
      send('me', user(Number(id)));
      const [[account]] = await pool.query('SELECT status FROM users WHERE user_id = ?', [id]);
      if (account?.status === 'BLOCKED') closeUser(Number(id));
    }
  } else if (area === 'admin') {
    send('catalog');
  } else if (area === 'cart' || area === 'me') {
    send('me', user(userId));
    if (part === 'profile') send('orders', staff); // the name and phone they see
    if (part === 'notifications') send('orders', admins); // "seen by the customer" (D83)
  } else if (area === 'auth') {
    if (part === 'register') send('orders', admins);
    if (part === 'change-password') send('me', user(userId));
    if (part === 'reset-requests' && id !== 'status') send('orders', admins); // a new one (D81)
  }
}

const READ_ONLY = new Set(['GET', 'HEAD', 'OPTIONS']);

// Middleware for /api: when a change has been answered with success, announce it.
export function announceChanges(req, res, next) {
  if (!READ_ONLY.has(req.method)) {
    res.on('finish', () => {
      if (res.statusCode >= 400 || !hasStreams()) return;
      const path = req.originalUrl.split('?')[0].replace(/^\/api/, '');
      announce(path, req.user?.user_id).catch((err) =>
        console.error(`[${req.id}] Live update failed:`, err.message)
      );
    });
  }
  next();
}
