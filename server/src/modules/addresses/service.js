// Saved addresses (F05, spec 10.5). A customer only ever sees and changes their own; another
// customer's address id answers 404, so ids cannot be probed (spec 11).
//   - One default per customer: the UNIQUE key on the generated column default_owner (BR8).
//     Setting a new default clears the old one first, in the same transaction.
//   - HOSTEL needs hostel + room, HOME needs house + street: CHECK ck_addresses_type (BR1),
//     also checked by zod first so the form can show the message under the field.
//   - Only active hostels can be chosen (F05).
// Orders copy the address when they are placed, so deleting a saved one is always allowed.
import { addressFields, addressSchema } from '@fruita/shared';
import { pool } from '../../db.js';
import { AppError } from '../../utils/appError.js';

const COLUMNS = `a.address_id, a.address_type, a.hostel_id, h.hostel_name, h.gender_type,
  a.block_or_wing, a.room_no, a.house_no, a.street_area, a.city, a.landmark, a.is_default`;

const toAddress = (row) => ({ ...row, is_default: Boolean(row.is_default) });
const notFound = () => new AppError(404, 'ERR_NOT_FOUND', 'Address not found');
const ADDRESS_COLUMNS = Object.keys(addressFields); // address_type, hostel_id, ..., landmark

// GET /me/addresses: default first, then newest.
export async function listAddresses(userId) {
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM addresses a LEFT JOIN hostels h ON h.hostel_id = a.hostel_id
     WHERE a.user_id = ? ORDER BY a.is_default DESC, a.address_id DESC`,
    [userId]
  );
  return rows.map(toAddress);
}

async function getAddress(userId, addressId, db = pool) {
  const [rows] = await db.query(
    `SELECT ${COLUMNS} FROM addresses a LEFT JOIN hostels h ON h.hostel_id = a.hostel_id
     WHERE a.address_id = ? AND a.user_id = ?`,
    [addressId, userId]
  );
  if (!rows[0]) throw notFound();
  return toAddress(rows[0]);
}

async function requireActiveHostel(db, address) {
  if (address.address_type !== 'HOSTEL') return;
  const [[hostel]] = await db.query('SELECT is_active FROM hostels WHERE hostel_id = ?', [
    address.hostel_id,
  ]);
  if (hostel && !hostel.is_active) {
    throw new AppError(422, 'ERR_VALIDATION', 'Deliveries to this hostel are paused', {
      field: 'hostel_id',
    });
  }
  // An unknown hostel id is refused by the foreign key (error 1452 -> 422).
}

// Runs fn inside a transaction, after locking the customer's address rows, so two requests
// that both set a default cannot interleave.
async function withAddressLock(userId, fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('SELECT address_id FROM addresses WHERE user_id = ? FOR UPDATE', [userId]);
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

const clearDefault = (conn, userId) =>
  conn.query('UPDATE addresses SET is_default = FALSE WHERE user_id = ? AND is_default = TRUE', [
    userId,
  ]);

// POST /me/addresses. The first saved address becomes the default automatically.
export async function createAddress(userId, data) {
  const addressId = await withAddressLock(userId, async (conn) => {
    await requireActiveHostel(conn, data);
    const [[{ count }]] = await conn.query(
      'SELECT COUNT(*) AS count FROM addresses WHERE user_id = ?',
      [userId]
    );
    const isDefault = data.is_default || count === 0;
    if (isDefault) await clearDefault(conn, userId);
    const [result] = await conn.query(
      `INSERT INTO addresses (user_id, ${ADDRESS_COLUMNS.join(', ')}, is_default)
       VALUES (?, ${ADDRESS_COLUMNS.map(() => '?').join(', ')}, ?)`,
      [userId, ...ADDRESS_COLUMNS.map((c) => data[c]), isDefault]
    );
    return result.insertId;
  });
  return getAddress(userId, addressId);
}

// PATCH /me/addresses/:id: the sent fields are merged with the saved address, and the result
// must still be a valid address (zod gives the field messages).
export async function updateAddress(userId, addressId, changes) {
  await withAddressLock(userId, async (conn) => {
    const current = await getAddress(userId, addressId, conn);
    const { is_default: makeDefault, ...fields } = changes;
    const merged = Object.fromEntries(ADDRESS_COLUMNS.map((c) => [c, current[c]]));
    Object.assign(merged, fields);
    const parsed = addressSchema.safeParse(merged);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new AppError(422, 'ERR_VALIDATION', issue.message, { field: issue.path.join('.') });
    }
    await requireActiveHostel(conn, parsed.data);
    if (makeDefault) await clearDefault(conn, userId);
    await conn.query(
      `UPDATE addresses SET ${ADDRESS_COLUMNS.map((c) => `${c} = ?`).join(', ')}
         ${makeDefault !== undefined ? ', is_default = ?' : ''}
       WHERE address_id = ? AND user_id = ?`,
      [
        ...ADDRESS_COLUMNS.map((c) => parsed.data[c]),
        ...(makeDefault !== undefined ? [makeDefault] : []),
        addressId,
        userId,
      ]
    );
  });
  return getAddress(userId, addressId);
}

// POST /me/addresses/:id/default
export async function setDefault(userId, addressId) {
  await withAddressLock(userId, async (conn) => {
    await getAddress(userId, addressId, conn); // 404 if not theirs
    await clearDefault(conn, userId);
    await conn.query('UPDATE addresses SET is_default = TRUE WHERE address_id = ?', [addressId]);
  });
  return getAddress(userId, addressId);
}

// DELETE /me/addresses/:id
export async function deleteAddress(userId, addressId) {
  const [result] = await pool.query('DELETE FROM addresses WHERE address_id = ? AND user_id = ?', [
    addressId,
    userId,
  ]);
  if (result.affectedRows === 0) throw notFound();
}
