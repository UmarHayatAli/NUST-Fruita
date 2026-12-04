# Security checklist (spec section 11)

Every row of section 11, how it is done and what proves it. Tests are in `server/test/`.

| Row              | How                                                                                                                       | Proof                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| SQL injection    | Parameterised queries; `multipleStatements: false`; ORDER BY from a fixed list                                            | `catalog.test.js` T39; `security.test.js` (two statements refused)                                                |
| Passwords        | bcrypt cost 12; at least 8 characters with a letter and a digit; temporary ones shown once, then changed                  | `auth.test.js` T06; `adminManage.test.js`; `security.test.js` (no hash in replies)                                |
| Sessions         | JWT with only `sub`, 7 days, httpOnly, SameSite=Lax; the user is reloaded on every request                                | `auth.test.js` T05; `security.test.js` (cookie, payload, forged token). `secure` follows `COOKIE_SECURE`          |
| CSRF             | Every change needs `X-Requested-With: fruita`                                                                             | `auth.test.js`; `security.test.js` (POST, PUT, PATCH, DELETE)                                                     |
| Authorisation    | `requireRole` on every area; own rows only (404); riders never get the code                                               | `auth.test.js` T04; `orders.test.js`; `me.test.js`; `cart.test.js`; `rider.test.js` T26                           |
| Rate limits      | Login 10 per 15 min, register 5 per hour, reset requests 5 per hour, orders and reviews 30 per hour; 429 with Retry-After | `rateLimit.test.js` (login, reset requests); register and order limits use the same code and are read, not tested |
| Input            | zod on bodies, queries and params; maximum lengths; emails lower-cased                                                    | 422 tests in every API file; `security.test.js`                                                                   |
| Uploads          | Magic bytes, 2 MB, re-encoded to 800x800 WebP, random name, `nosniff`                                                     | `adminCatalog.test.js` T40                                                                                        |
| Headers          | helmet with a CSP: self, Google Fonts, data: images (and blob: for the picture preview)                                   | `security.test.js`; the production site was opened in Chrome on 2026-12-02 with no blocked content                |
| Transactions     | Procedures, or `beginTransaction` with rollback                                                                           | `checkout.test.js` T12, T16; `concurrency.test.js`                                                                |
| Errors           | One JSON shape; no stack or SQL text in production; request id in the log                                                 | `security.test.js` (413, 400, 404); a production probe on 2026-12-02                                              |
| Personal data    | Addresses and phones only for the owner, the admin and the rider holding the delivery                                     | `rider.test.js` (not before claiming, not after finishing); `orders.test.js`                                      |
| Secrets          | `.env` is git-ignored; `.env.example` has no secret values                                                                | `git log --all -- .env` is empty (2026-12-02)                                                                     |
| Database account | The API uses `fruita_app`, which cannot run DDL                                                                           | `security.test.js` (CREATE, DROP and ALTER refused)                                                               |

Live updates (`GET /api/events`, D74) need a login, send only topic names to the people concerned,
and close when the account is blocked: `events.test.js`.

Forgotten passwords (D81, `passwordResets.test.js`):

- The reply to a reset request is the same whether or not the email and phone match a customer or rider,
  and an unknown token answers "waiting" like a real one, so nobody can find out which accounts
  exist. Admin accounts cannot use it.
- The browser's token is 32 random bytes; the table stores only its SHA-256 hash. The temporary
  password is kept encrypted (AES-256-GCM, key derived from `JWT_SECRET`, bound to the token
  hash) and is given out only for the right token, with `Cache-Control: no-store`, for 24 hours.
- The admin approves only after checking on WhatsApp that the request code came from the
  account's phone number, and never sees the password (BR13). It must be changed at the first
  login (`must_change_password`). Logging in, changing the password or asking again closes older
  requests.
- A forgotten admin password is reset on the server with `npm run admin:reset-password` (D82);
  there is no web route for it.

Inline styles are allowed by the CSP because React and the charts set them; inline scripts are not.
