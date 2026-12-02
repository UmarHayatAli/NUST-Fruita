// Loads the demo data from spec section 9.
//   npm run db:seed            -> database fruita
//   npm run db:seed -- --test  -> database fruita_test
// (npm run db:reset runs this automatically after the migrations.)
//
// Reference data (settings, hostels, categories, products) comes from the SQL files in
// db/seed. Accounts, addresses and delivery slots are created here, because passwords
// must be hashed and slot dates depend on today's date. Orders are then created by
// seed-orders.js through the real stored procedures, so the demo data obeys every rule.
//
// In production only S010 (settings) and S015 (first admin) run.
import { copyFile, mkdir, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { connectAsMigrator, isMainModule, splitSqlStatements, targetDatabase } from './lib.js';
import { seedOrders } from './seed-orders.js';

const SEED_DIR = new URL('../seed/', import.meta.url);
const BCRYPT_COST = 12; // spec BR13
const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));

// Development passwords from spec 9.1. Never used in production.
const DEV_PASSWORDS = { admin: 'Admin@12345', rider: 'Rider@12345', customer: 'Customer@123' };

const RIDERS = [
  { name: 'Rider One', email: 'rider1@fruita.local', phone: '03011111111', vehicle: 'Motorbike' },
  { name: 'Rider Two', email: 'rider2@fruita.local', phone: '03022222222', vehicle: 'Bicycle' },
  { name: 'Rider Three', email: 'rider3@fruita.local', phone: '03033333333', vehicle: 'Motorbike' },
  { name: 'Rider Four', email: 'rider4@fruita.local', phone: '03044444444', vehicle: 'Scooter' },
  // rider5 is unavailable, to show that state (spec 9.1).
  {
    name: 'Rider Five',
    email: 'rider5@fruita.local',
    phone: '03055555555',
    vehicle: 'Motorbike',
    unavailable: true,
  },
];

// Students live in hostels; hamza has a HOME default address in G-11 (spec 9.1).
const CUSTOMERS = [
  {
    name: 'Ali Raza',
    email: 'ali@student.nust.edu.pk',
    phone: '03121234567',
    type: 'STUDENT',
    regNo: '2023-NUST-SEECS-0101',
    addresses: [
      {
        type: 'HOSTEL',
        hostel: 'Ghazali',
        block: 'A',
        room: '12',
        landmark: 'Near the mess',
        isDefault: true,
      },
      { type: 'HOSTEL', hostel: 'Razi', block: 'B', room: '204' },
    ],
  },
  {
    name: 'Sara Khan',
    email: 'sara@student.nust.edu.pk',
    phone: '03131234567',
    type: 'STUDENT',
    regNo: '2023-NUST-SMME-0202',
    addresses: [{ type: 'HOSTEL', hostel: 'Amna', block: 'C', room: '7', isDefault: true }],
  },
  {
    name: 'Hamza Ahmed',
    email: 'hamza@gmail.com',
    phone: '+923141234567',
    type: 'EXTERNAL',
    addresses: [
      {
        type: 'HOME',
        house: 'House 14',
        street: 'Street 5, G-11/2',
        landmark: 'Opposite the park',
        isDefault: true,
      },
    ],
  },
  {
    name: 'Ayesha Malik',
    email: 'ayesha@student.nust.edu.pk',
    phone: '03151234567',
    type: 'STUDENT',
    regNo: '2024-NUST-NBS-0303',
    addresses: [{ type: 'HOSTEL', hostel: 'Fatima', room: '21', isDefault: true }],
  },
  {
    name: 'Usman Tariq',
    email: 'usman@seecs.edu.pk',
    phone: '03161234567',
    type: 'STAFF',
    addresses: [
      { type: 'HOME', house: 'House 9', street: 'Faculty Housing, NUST H-12', isDefault: true },
    ],
  },
  {
    name: 'Blocked Customer',
    email: 'blocked@example.com',
    phone: '03171234567',
    type: 'EXTERNAL',
    blockedReason: 'Repeated fake orders',
    addresses: [],
  },
];

// The demo products point at /uploads/products/<slug>.webp. The pictures are kept in git under
// db/seed/images (the uploads folder itself is not in git), and copied into place here.
async function copySeedImages() {
  const from = fileURLToPath(new URL('images/', SEED_DIR));
  const to = path.resolve(REPO_ROOT, process.env.UPLOAD_DIR || 'server/uploads', 'products');
  await mkdir(to, { recursive: true });
  const files = (await readdir(from)).filter((f) => f.endsWith('.webp'));
  await Promise.all(files.map((f) => copyFile(path.join(from, f), path.join(to, f))));
  return files.length;
}

async function runSqlFile(conn, file) {
  const sql = await readFile(new URL(file, SEED_DIR), 'utf8');
  for (const statement of splitSqlStatements(sql)) await conn.query(statement);
  console.log(`  loaded ${file}`);
}

// S015: the first admin. There is no route that creates an admin (spec 2.4), so it comes from here.
// Written in JavaScript instead of SQL because the password has to be hashed.
async function createFirstAdmin(conn, isProduction) {
  const email = (
    isProduction ? process.env.ADMIN_INITIAL_EMAIL : 'admin@fruita.local'
  )?.toLowerCase();
  const password = isProduction ? process.env.ADMIN_INITIAL_PASSWORD : DEV_PASSWORDS.admin;
  if (!email || !password) {
    throw new Error('Set ADMIN_INITIAL_EMAIL and ADMIN_INITIAL_PASSWORD in .env for production');
  }
  const [existing] = await conn.query('SELECT user_id FROM users WHERE email = ?', [email]);
  if (existing.length > 0) {
    console.log(`  S015 admin ${email} already exists`);
    return existing[0].user_id;
  }
  const [result] = await conn.query(
    `INSERT INTO users (full_name, email, phone, password_hash, role, user_type)
     VALUES ('Store Admin', ?, '03001234567', ?, 'ADMIN', 'STAFF')`,
    [email, await bcrypt.hash(password, BCRYPT_COST)]
  );
  console.log(`  S015 created admin ${email}`);
  return result.insertId;
}

async function createRiders(conn, hash) {
  const ids = [];
  for (const r of RIDERS) {
    // A rider is a users row plus a riders row (subtype), always together (spec 2.4).
    const [user] = await conn.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role, user_type)
       VALUES (?, ?, ?, ?, 'RIDER', 'EXTERNAL')`,
      [r.name, r.email, r.phone, hash]
    );
    await conn.query('INSERT INTO riders (rider_id, vehicle_type, is_available) VALUES (?, ?, ?)', [
      user.insertId,
      r.vehicle,
      !r.unavailable,
    ]);
    if (!r.unavailable) ids.push(user.insertId);
  }
  console.log(`  created ${RIDERS.length} riders`);
  return ids; // only the available riders take part in demo deliveries
}

async function createCustomers(conn, hash) {
  const customers = [];
  for (const c of CUSTOMERS) {
    const [user] = await conn.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role, user_type, nust_reg_no)
       VALUES (?, ?, ?, ?, 'CUSTOMER', ?, ?)`,
      [c.name, c.email, c.phone, hash, c.type, c.regNo ?? null]
    );
    const userId = user.insertId;

    let defaultAddress = null;
    for (const a of c.addresses) {
      const [[hostel]] = a.hostel
        ? await conn.query('SELECT hostel_id FROM hostels WHERE hostel_name = ?', [a.hostel])
        : [[null]];
      const row = {
        address_type: a.type,
        hostel_id: hostel?.hostel_id ?? null,
        block_or_wing: a.block ?? null,
        room_no: a.room ?? null,
        house_no: a.house ?? null,
        street_area: a.street ?? null,
        landmark: a.landmark ?? null,
      };
      await conn.query(
        `INSERT INTO addresses (user_id, address_type, hostel_id, block_or_wing, room_no, house_no,
                                street_area, landmark, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          row.address_type,
          row.hostel_id,
          row.block_or_wing,
          row.room_no,
          row.house_no,
          row.street_area,
          row.landmark,
          Boolean(a.isDefault),
        ]
      );
      if (a.isDefault) defaultAddress = row;
    }

    if (c.blockedReason) {
      // ck_users_block: a BLOCKED user must have both blocked_at and blocked_reason.
      await conn.query(
        "UPDATE users SET status = 'BLOCKED', blocked_at = NOW(), blocked_reason = ? WHERE user_id = ?",
        [c.blockedReason, userId]
      );
    } else {
      customers.push({ userId, name: c.name, phone: c.phone, address: defaultAddress });
    }
  }
  console.log(`  created ${CUSTOMERS.length} customers and their addresses`);
  return customers; // active customers only; they place the demo orders
}

// Delivery slots (spec 9.5): the next 7 days x two windows (10:00-12:00 and 17:00-19:00),
// capacity 30. Tomorrow evening gets capacity 2 and is filled by two demo orders ("slot full").
async function createFutureSlots(conn) {
  const slots = {};
  for (let day = 1; day <= 7; day += 1) {
    for (const [window, start, end] of [
      ['AM', '10:00', '12:00'],
      ['PM', '17:00', '19:00'],
    ]) {
      const capacity = day === 1 && window === 'PM' ? 2 : 30;
      const [result] = await conn.query(
        `INSERT INTO delivery_slots (slot_date, start_time, end_time, max_orders)
         VALUES (CURDATE() + INTERVAL ? DAY, ?, ?, ?)`,
        [day, start, end, capacity]
      );
      slots[`${day}${window}`] = { slotId: result.insertId, day, start };
    }
  }
  console.log('  created 14 future delivery slots');
  return slots;
}

export async function seed(database = targetDatabase()) {
  const isProduction = process.env.NODE_ENV === 'production';
  const conn = await connectAsMigrator(database);
  try {
    await runSqlFile(conn, 'S010__settings.sql');
    const adminId = await createFirstAdmin(conn, isProduction);
    if (isProduction) {
      console.log(`${database}: production seed done (settings and first admin only)`);
      return;
    }

    const [[{ count }]] = await conn.query('SELECT COUNT(*) AS count FROM hostels');
    if (count > 0) throw new Error('Demo data is already loaded. Run "npm run db:reset" instead.');

    await runSqlFile(conn, 'S020__hostels.sql');
    await runSqlFile(conn, 'S030__categories.sql');
    await runSqlFile(conn, 'S040__products.sql');
    const images = await copySeedImages();

    // Hash each password once and reuse it: hashing at cost 12 is deliberately slow.
    const riderHash = await bcrypt.hash(DEV_PASSWORDS.rider, BCRYPT_COST);
    const customerHash = await bcrypt.hash(DEV_PASSWORDS.customer, BCRYPT_COST);
    const riderIds = await createRiders(conn, riderHash);
    const customers = await createCustomers(conn, customerHash);
    const futureSlots = await createFutureSlots(conn);

    await seedOrders(conn, { adminId, riderIds, customers, futureSlots });

    const [summary] = await conn.query(
      'SELECT order_status, COUNT(*) AS n FROM orders GROUP BY order_status ORDER BY order_status'
    );
    console.log(
      `${database}: demo data loaded. Orders: ${summary.map((r) => `${r.order_status} ${r.n}`).join(', ')}. Product images: ${images}`
    );
  } finally {
    await conn.end();
  }
}

if (isMainModule(import.meta.url)) {
  seed().catch((err) => {
    console.error(`Seed failed: ${err.message}`);
    process.exit(1);
  });
}
