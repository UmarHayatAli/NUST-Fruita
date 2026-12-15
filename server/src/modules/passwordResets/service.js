// Password reset requests (D81). A customer or rider who forgot the password asks the shop from
// the login page; the admin checks on WhatsApp that it really is them (the request code) and
// approves or rejects. On approval the server sets a temporary password, which then shows on the
// browser that asked, before login. The admin never sees it (BR13); no email is sent (spec A10).
//
// The browser keeps a random token; the table stores only its SHA-256 hash. The copy of the
// temporary password is encrypted with a key derived from the server's secret, so a copy of the
// database alone does not reveal it, and it is handed out only for the right token.
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
  randomInt,
} from 'node:crypto';
import bcrypt from 'bcryptjs';
import { generateTempPassword } from '@fruita/shared';
import { config } from '../../config.js';
import { pool } from '../../db.js';
import { AppError } from '../../utils/appError.js';
import { inTransaction } from '../admin/accountStatus.js';

const BCRYPT_COST = 12; // BR13
const WAIT_DAYS = 2; // how long a request waits for the admin
const SHOW_HOURS = 24; // how long an approved password shows on the browser that asked
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no look-alikes (I, L, O, 0, 1)

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

// Only the last 10 digits count: 03001234567 and +923001234567 are the same number.
const digits = (phone) => phone.replace(/\D/g, '').slice(-10);

// AES-256-GCM. The token's hash is bound in as extra data, so a copy cannot be moved to
// another request.
const KEY = Buffer.from(hkdfSync('sha256', config.jwtSecret, 'fruita', 'password reset', 32));

function seal(text, tokenHash) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', KEY, iv);
  cipher.setAAD(Buffer.from(tokenHash));
  const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

function unseal(sealed, tokenHash) {
  const data = Buffer.from(sealed, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', KEY, data.subarray(0, 12));
  decipher.setAAD(Buffer.from(tokenHash));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
}

// Ends a user's open requests. Called when they log in, change their password, ask again
// (statuses = ['PENDING']), or when the admin resets the password from the user's page.
export async function closeOpenRequests(db, userId, statuses = ['PENDING', 'APPROVED']) {
  await db.query(
    `UPDATE password_reset_requests SET status = 'CLOSED', temp_password_enc = NULL
     WHERE user_id = ? AND status IN (?)`,
    [userId, statuses]
  );
}

// POST /api/auth/reset-requests. The reply is the same whether or not the email and phone
// belong to a customer or rider, so nobody can find out which accounts exist. A request for a
// customer or rider is stored even when the phone is wrong, marked phone_matches = FALSE, so the
// admin sees it with a warning (D86); an unknown email stores nothing. Admin accounts are never
// reset this way (spec 10.9): they use the rescue command (D82).
export async function requestReset({ email, phone }) {
  const token = randomBytes(32).toString('base64url');
  const code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
  const [[user]] = await pool.query(
    "SELECT user_id, phone FROM users WHERE email = ? AND role IN ('CUSTOMER', 'RIDER')",
    [email]
  );
  if (user) {
    const matches = digits(user.phone) === digits(phone);
    await inTransaction(async (conn) => {
      // The account is locked first, so two requests at once cannot both stay open.
      await conn.query('SELECT user_id FROM users WHERE user_id = ? FOR UPDATE', [user.user_id]);
      await closeOpenRequests(conn, user.user_id, ['PENDING']); // asking again replaces it
      await conn.query(
        `INSERT INTO password_reset_requests
           (user_id, token_hash, request_code, expires_at, typed_phone, phone_matches)
         VALUES (?, ?, ?, NOW() + INTERVAL ? DAY, ?, ?)`,
        [user.user_id, hashToken(token), code, WAIT_DAYS, phone, matches]
      );
    });
  }
  return { token, request_code: code, wait_days: WAIT_DAYS };
}

// POST /api/auth/reset-requests/status {token}: PENDING, APPROVED (with the temporary
// password), REJECTED, EXPIRED or CLOSED. An unknown token answers PENDING, exactly like a
// request that is still waiting; the browser gives up after wait_days.
export async function getStatus(token) {
  const tokenHash = hashToken(token);
  const [[row]] = await pool.query(
    `SELECT status, temp_password_enc, expires_at, expires_at <= NOW() AS expired
     FROM password_reset_requests WHERE token_hash = ?`,
    [tokenHash]
  );
  if (!row) return { status: 'PENDING' };
  if (['PENDING', 'APPROVED'].includes(row.status) && row.expired) return { status: 'EXPIRED' };
  if (row.status !== 'APPROVED') return { status: row.status };
  try {
    return {
      status: 'APPROVED',
      temp_password: unseal(row.temp_password_enc, tokenHash),
      shown_until: row.expires_at,
    };
  } catch {
    return { status: 'EXPIRED' }; // the server's secret changed since: ask again
  }
}

// GET /api/admin/reset-requests: the waiting requests (oldest first, they were asked first)
// and those of the last 7 days (newest first).
export async function listRequests() {
  const open = "r.status = 'PENDING' AND r.expires_at > NOW()";
  const [rows] = await pool.query(
    `SELECT r.request_id, r.request_code, r.status, r.requested_at, r.handled_at, r.expires_at,
            (${open}) AS is_open, r.typed_phone, r.phone_matches, u.user_id, u.full_name, u.email, u.phone, u.role,
            u.status AS account_status, a.full_name AS handled_by_name
     FROM password_reset_requests r
     JOIN users u ON u.user_id = r.user_id
     LEFT JOIN users a ON a.user_id = r.handled_by
     WHERE (${open}) OR r.requested_at > NOW() - INTERVAL 7 DAY
     ORDER BY r.requested_at DESC, r.request_id DESC
     LIMIT 100`
  );
  const requests = rows.map(({ is_open: isOpen, ...r }) => ({
    ...r,
    phone_matches: Boolean(r.phone_matches),
    state: r.status === 'PENDING' ? (isOpen ? 'WAITING' : 'EXPIRED') : r.status,
  }));
  return {
    open: requests.filter((r) => r.state === 'WAITING').reverse(),
    recent: requests.filter((r) => r.state !== 'WAITING'),
  };
}

// Locks the account, then the request (the same order as requestReset, so the two cannot
// deadlock), and checks that the request is still waiting.
async function lockWaiting(conn, requestId) {
  const [[found]] = await conn.query(
    'SELECT user_id FROM password_reset_requests WHERE request_id = ?',
    [requestId]
  );
  if (!found) throw new AppError(404, 'ERR_NOT_FOUND', 'Request not found');
  const [[user]] = await conn.query('SELECT status FROM users WHERE user_id = ? FOR UPDATE', [
    found.user_id,
  ]);
  const [[request]] = await conn.query(
    `SELECT user_id, token_hash, status, expires_at <= NOW() AS expired
     FROM password_reset_requests WHERE request_id = ? FOR UPDATE`,
    [requestId]
  );
  if (request.status !== 'PENDING') {
    throw new AppError(409, 'ERR_NOT_OPEN', 'This request was already handled. Reload the list.');
  }
  return { ...request, accountStatus: user.status };
}

// POST /api/admin/reset-requests/:id/approve
export function approveRequest(requestId, adminId) {
  return inTransaction(async (conn) => {
    const request = await lockWaiting(conn, requestId);
    if (request.expired) {
      throw new AppError(409, 'ERR_NOT_OPEN', 'This request has expired. They can ask again.');
    }
    if (request.accountStatus === 'BLOCKED') {
      throw new AppError(
        409,
        'ERR_BLOCKED',
        'This account is blocked. Unblock it first, or reject the request.'
      );
    }
    const password = generateTempPassword();
    await conn.query(
      'UPDATE users SET password_hash = ?, must_change_password = TRUE WHERE user_id = ?',
      [await bcrypt.hash(password, BCRYPT_COST), request.user_id]
    );
    await closeOpenRequests(conn, request.user_id, ['APPROVED']); // their passwords stop working
    await conn.query(
      `UPDATE password_reset_requests
       SET status = 'APPROVED', temp_password_enc = ?, handled_by = ?, handled_at = NOW(),
           expires_at = NOW() + INTERVAL ? HOUR
       WHERE request_id = ?`,
      [seal(password, request.token_hash), adminId, SHOW_HOURS, requestId]
    );
    return { request_id: requestId, status: 'APPROVED' };
  });
}

// POST /api/admin/reset-requests/:id/reject: the password stays as it was.
export function rejectRequest(requestId, adminId) {
  return inTransaction(async (conn) => {
    await lockWaiting(conn, requestId);
    await conn.query(
      `UPDATE password_reset_requests SET status = 'REJECTED', handled_by = ?, handled_at = NOW()
       WHERE request_id = ?`,
      [adminId, requestId]
    );
    return { request_id: requestId, status: 'REJECTED' };
  });
}
