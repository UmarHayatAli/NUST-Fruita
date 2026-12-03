// The admin's way back in (D82). There is no web page for this on purpose: an admin cannot
// reset another admin (spec 10.9), and whoever can run this on the server already controls it.
//   npm run admin:reset-password                                       lists the admin emails
//   npm run admin:reset-password -- --email admin@fruita.local         new temporary password
//   npm run admin:reset-password -- --email old@x.com --new-email new@x.com   also a new email
// Add --test to work on fruita_test. The temporary password is printed once and must be
// changed at the next login (must_change_password), like every reset (BR13).
import { parseArgs } from 'node:util';
import bcrypt from 'bcryptjs';
import { emailSchema, generateTempPassword } from '@fruita/shared';
import { connectAsMigrator, isMainModule, targetDatabase } from './lib.js';

const BCRYPT_COST = 12; // spec BR13

function validEmail(value) {
  const result = emailSchema.safeParse(value);
  if (!result.success) throw new Error(`"${value}" is not a valid email address`);
  return result.data;
}

// Without email: { admins: [emails] }. With email: { email, temp_password }.
export async function resetAdminPassword(database, { email, newEmail } = {}) {
  const conn = await connectAsMigrator(database);
  try {
    if (!email) {
      const [admins] = await conn.query(
        "SELECT email FROM users WHERE role = 'ADMIN' ORDER BY user_id"
      );
      return { admins: admins.map((a) => a.email) };
    }
    const current = validEmail(email);
    const [[admin]] = await conn.query(
      "SELECT user_id FROM users WHERE email = ? AND role = 'ADMIN'",
      [current]
    );
    if (!admin) throw new Error(`No admin account has the email ${current}`);
    const next = newEmail ? validEmail(newEmail) : current;
    const [[taken]] = await conn.query(
      'SELECT user_id FROM users WHERE email = ? AND user_id <> ?',
      [next, admin.user_id]
    );
    if (taken) throw new Error(`${next} is already used by another account`);

    const password = generateTempPassword();
    await conn.query(
      'UPDATE users SET email = ?, password_hash = ?, must_change_password = TRUE WHERE user_id = ?',
      [next, await bcrypt.hash(password, BCRYPT_COST), admin.user_id]
    );
    return { email: next, temp_password: password };
  } finally {
    await conn.end();
  }
}

if (isMainModule(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      email: { type: 'string' },
      'new-email': { type: 'string' },
      test: { type: 'boolean' },
    },
  });
  const database = targetDatabase();
  resetAdminPassword(database, { email: values.email, newEmail: values['new-email'] })
    .then((result) => {
      if (result.admins) {
        console.log(`Admin accounts in ${database}: ${result.admins.join(', ') || 'none'}`);
        console.log('Run again with:  npm run admin:reset-password -- --email <one of them>');
        return;
      }
      console.log(`${database}: admin ${result.email}`);
      console.log(`Temporary password: ${result.temp_password}`);
      console.log('Log in with it and choose a new password. It is not shown again.');
    })
    .catch((err) => {
      console.error(`Admin reset failed: ${err.message}`);
      process.exit(1);
    });
}
