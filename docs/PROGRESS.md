# Progress

One entry per phase (spec rule 8): what was built, what was tested, known issues.

## P0 — Setup (2026-11-24)

**Built**

- npm-workspaces monorepo: `shared`, `server`, `web`; ESLint (flat config), Prettier, `.editorconfig`, `.gitattributes` (LF endings).
- `.env.example` with every variable from spec 17.1; `server/src/config.js` stops at startup if one is missing.
- `db/scripts/create-users.js`: creates `fruita_app` (no DDL) and `fruita_migrator`, plus empty `fruita` and `fruita_test` databases.
- Express app with helmet, JSON body limit, cookie parser, morgan, `GET /api/health` → `{status:'ok', db:'ok'}`, JSON 404 and a central error handler.
- Vite + React + Tailwind (design tokens from 13.1); the home page shows "Hello FRUITA" and the health result through the `/api` proxy.
- Optional `docker-compose.yml` (MySQL 8.4 at +05:00).
- GitHub Actions: install, lint, format check, create DB users, test, build, against a MySQL 8.4 service.

**Tested**

- `server/test/health.test.js` (health ok, JSON 404).
- Lint, format check and web build run locally.
- CI green on PR #1 and on `main` after the merge.
- Verified on Umar's laptop (2026-11-28): `db:create-users` created both accounts and databases with the right grants, `npm test` 2/2 passed, the browser shows "Hello FRUITA · API: ok · Database: ok".

**Status:** P0 complete. Tehreem and Aimen have accepted their invitations to the repository; they set up their laptops by following the README.

**Known issues**

- None yet.

## P1 — Database (2026-11-24 to 2026-11-29)

**Built**

- Migration runner `db/scripts/migrate.js` (applies new files in order, SHA-256 checksum guard),
  `reset.js` (drop, create, migrate, seed; refuses in production; `--no-seed`), `seed.js`.
- `V010`–`V070`: the 17 tables exactly as spec 7.2 (19 CHECK constraints, 25 foreign keys, only
  `cart_items → carts` and `order_items → orders` cascade).
- `V080`: the 10 triggers (status history with `@app_user_id`, low stock, category cycles, rider
  role, quantity steps, review rules).
- `V085`: the 10 stored procedures (spec 8.3), with locking reads where concurrent changes matter
  (D18).
- `V090`: the 8 views (checkout slots, ratings, popularity, low stock, order summary, delivered
  orders, failed deliveries, rider deliveries).
- Demo data (spec 9): settings, first admin, the 9 real NUST hostels, 8 categories, 25 products,
  5 riders, 6 customers with addresses, 25 slots, 30 orders created through the procedures,
  8 reviews.
- `docs/ERD.md`: Mermaid ERD (17 entities, 25 relationships), checked column by column against
  the live schema.

**Tested**

- 37 database tests in `server/test/db/` covering spec T07–T09, T11–T31 and T33–T38 (database
  parts), plus slot overbooking. Total suite: 39 tests, passing 3 runs in a row.
- Concurrency tests force a real overlap (a third session holds a lock until both callers wait).
  They fail on the spec's original `place_order` (2 orders accepted into a 1-order slot; raw
  CHECK error instead of `ERR_STOCK`) and pass with the fix.
- `npm run db:reset` works repeatedly; `db:seed` refuses to load twice.
- Phase 1 checklist (spec 15): migrations V010–V090 ✓, reset twice ✓, seed through procedures ✓,
  DB tests ✓, schema matches section 7 ✓, ERD regenerated ✓.

**Known issues / later**

- T10 (cart stock limit) and T32 (block a rider with open deliveries) are API rules; tested in
  P4 and P6. The API part of T26 (code hidden from riders) is tested in P5.
- Product image files are added in P3 (D16).
- Statistics queries for `docs/queries.sql` are written in P6.

## P2 — Auth and roles (2026-11-30)

**Built**

- API `/api/auth`: register (always CUSTOMER), login, logout, me, change password. bcrypt cost
  12, JWT (`sub` only) in the httpOnly `fruita_session` cookie (7 days, SameSite=Lax).
- Middleware: `loadUser` (reloads the user on every request; blocked or deleted users get 401
  and the cookie is cleared), `requireAuth`, `requireRole`, `mustChangePasswordGuard`, CSRF
  header check, zod `validate`, rate limits (login 10/15 min, register 5/hour), central error
  handler with `utils/dbErrors.js` mapping MySQL errors to `ERR_` codes.
- Role-guarded mounts for `/api/admin`, `/api/rider`, `/api/me`, `/api/cart`, `/api/orders`
  (their routes come in later phases).
- Web: React Router with all 32 routes of spec 12.2 (later pages show a placeholder naming
  their phase), `AuthProvider` (React Query), `RequireRole` / `RequireLogin` / `GuestOnly`
  guards, API client with the CSRF header and global "session ended" handling.
- Pages: Login, Register, Change password (also the forced change after a reset), 403, 404,
  a simple landing page. Shop, Rider and Admin layouts.
- UI components: Button, Input, Select, Card, Alert, Skeleton, EmptyState (Badge, Modal, Table,
  Toast follow when a page needs them).

**Tested**

- 16 API tests (T01–T06, validation, CSRF, logout, password change, real rate limit). Whole
  suite: 55 tests pass.
- Browser check with Chrome against the real API and demo data: 22 checks pass (role
  redirects, `next` after login, wrong password message, form errors, 403/404, forced password
  change, 360 px phone layouts). A third back-to-back run hit the login rate limit (11th
  attempt → 429), which is the intended behaviour.

**Known issues / later**

- Playwright end-to-end tests are added in P4 (spec 14.3, flows 1 and 2).
- The real landing page is P8; the admin password-reset screen is P6.

## P3 — Catalog and product admin (2026-11-30)

**Built**

- API `/api/catalog` (public): category tree, product list with FULLTEXT search (LIKE for 1–2
  letters), category filter including sub-categories, price range, in stock only, six sorts
  (including popular), pages; product page, reviews (first name only), featured fruits,
  active hostels, public settings. Exact stock is never shown in lists.
- API `/api/admin/products` and `/api/admin/categories`: list (inactive too, exact stock),
  create, edit, stock set/adjust, active switch, picture upload; category create, rename,
  move, delete when empty. Picture upload checks magic bytes and re-encodes with sharp to an
  800×800 WebP.
- Web: `/shop` (search, category chips, filter drawer, sort, pages, all in the URL) and
  `/product/:id` (stock badge, origin, health tip, quantity stepper, reviews; Add to cart and
  wishlist send guests to login). Admin: products table with inline stock and Featured /
  Active switches, product form with picture preview, category tree editor.
- 25 placeholder fruit pictures in `db/seed/images/`, copied into `server/uploads/products/`
  by the seed (D30).
- Fixed a Phase 2 bug: a guest's 401 from `/auth/me` cleared the query cache (D32).

**Tested**

- 17 catalog API tests (incl. T39 SQL injection) and 18 admin tests (incl. T40 renamed
  `.php`, 2 MB limit, damaged picture, cycles, delete rules, "deactivated product leaves the
  shop but stays in old orders"). Whole suite: 90 tests pass.
- Browser checks with Chrome: shop and product pages 33/33, admin pages 31/31 (desktop and
  390 px phone, no console errors).

**Known issues / later**

- Real fruit photos can replace the placeholders (`docs/IMAGE_CREDITS.md`).
- Cart (P4) and wishlist (P7) buttons only show a note for logged-in customers until then.
- Featured fruits can be set per product now; the `PUT /featured` settings screen is P6.

## P4 — Cart and checkout (2026-11-30 to 2026-12-01)

**Built**

- `/api/me`: edit name and phone; saved addresses (add, edit, delete, one default in one
  transaction). The address form and its rules are shared with checkout (`shared/`).
- `/api/cart`: persistent cart with stock limits, quantity steps checked by MySQL, and
  problem flags (inactive, out of stock, not enough stock) that block checkout.
- `/api/orders`: open slots grouped by date; place order through `place_order` with a
  store-open check and an Idempotency-Key (10 minutes, per customer, successes only); my
  orders; order page (items, address, slot, payment, timeline by role, rider first name, the
  delivery code only while OUT_FOR_DELIVERY); cancel through `cancel_order`.
- Web: `/profile`, `/cart` (header count, "Change to N kg"), two-step `/checkout` (empty form,
  "Use my default address", saved-address picker, WhatsApp, slot picker, review),
  `/orders`, `/orders/:id` (timeline, delivery code card, cancel with confirmation, refresh
  every 20 s until final).

**Tested**

- 137 unit and API tests, including T10–T17, T21 and T22 through the API, idempotency
  (double click, same moment, failed attempt, per customer) and the last-stock race.
- End-to-end flows 1 and 2 (Playwright, `npm run test:e2e`); CI is set up to run them on the
  pull request.
- Browser checks with Chrome: profile 18/18, cart 23/23, checkout 23/23 (including a forced
  slot-full race), orders 11/11, plus the shop 33/33 again.

**Known issues / later**

- The admin's order screens and the rider portal are P5; until then orders move forward
  only in the demo data or the database.
- Reviews ("Write a review" on delivered items) come with P7.

## P5 — Orders, riders, delivery (2026-12-01 to 2026-12-02)

**Built**

- Admin: orders list with filters and alerts; order page with only the actions valid now
  (confirm, pack, assign/reassign, reschedule, cancel, complete with a reason), all through
  the stored procedures. Riders list and block, slots list, alerts (the parts P5 needs, D51).
- Rider portal: available orders, claim, my deliveries (Active / Done), pickup, code entry
  with lock after 5 wrong tries, failed delivery, availability switch, own statistics.
- The delivery code is shown to the customer only while OUT_FOR_DELIVERY, to the admin, and
  never to riders (their queries do not select it).

**Tested**

- 172 unit and API tests, including T19, T20 and T23-T32 and the forced block/claim race.
- End-to-end flows 1-4 pass locally, also with CI-like settings (`NODE_ENV=test`, UTC).
- Browser checks with Chrome: admin orders 22/22, rider portal 23/23 (390 px phone).

**Known issues / later**

- Flow 3's "admin statistics include it" (D58) was added with the statistics in P6.
- Pull request #3 (merged 2026-12-02, CI green) brought P2 to P5 up to the rider portal into `main`;
  end-to-end flows 3 and 4 follow with the next pull request.

## P6 — Admin management and statistics (2026-12-02)

**Built**

- Riders (create with a temporary password, block), users (search, details, block, reset
  password), hostels, delivery slots (week view, capacity, copy week).
- Statistics: sales by day, week and month, top fruits, hostels, riders with drill-down;
  charts and tables; `docs/queries.sql` with 18 commented queries.
- Dashboard with key numbers, notification panel and 30-day revenue; bell in the header.
- Landing page editor (text, store switch, featured fruits); the landing page reads its text
  from the database.

**Tested**

- 203 unit and API tests. Statistics are compared with separate SQL on the base tables; every
  statement of `docs/queries.sql` is run by a test.
- End-to-end flows 1 to 5 pass locally. Flow 3 now checks the admin statistics too.
- Browser checks with Chrome: management 35/35, statistics 16/16, dashboard and editor 13/13
  (desktop and 390 px phone).

**Known issues / later**

- The animated landing page is P8; until then `/` is a simple page with the editable text.
- The "fresh" badge (F11, optional) is not shown in the shop.

## P7 — Reviews and wishlist (2026-12-02)

**Built**

- "Write a review" on delivered order lines (stars and comment); ratings on cards and product
  pages from `v_product_ratings` (since P3); popularity sort (since P3, D29).
- Wishlist: heart on the product page, `/wishlist` with Add to cart and Remove.
- All 32 routes are real pages; the placeholder page is removed.

**Tested**

- 208 unit and API tests, including T33 and T34 through the API; end-to-end flows 1 to 5.
- Browser check with Chrome: 16/16 (desktop and 390 px phone).

## P8 — Landing page (2026-12-02)

**Built**

- Six sections (spec 13.3): 3D hero with scroll camera, how it works, featured fruits
  carousel, delivered to your hostel (count up), health tips marquee, final call and footer.
  Text, featured fruits and the number of hostels come from the database.
- Still picture instead of the 3D scene for reduced motion, no WebGL, low memory or a 3D error.

**Tested**

- End-to-end: flows 1 to 5, plus 4 landing tests (sections, reduced motion, no WebGL, low memory).
- Lighthouse 12 on the production build, on one laptop (2026-12-02): mobile performance 92, 93, 93 with
  the default slow 4G (target 70), accessibility 100. LCP 2.7 s on slow 4G and 1.0 s on a fast 4G profile
  (60 ms, 9 Mbps, 4x CPU; target 2.5 s). The phone fruit positions were adjusted after these runs.

**Known issues / later**

- Not tried on a real phone yet (P9). Lighthouse ran with the software WebGL of headless Chrome.

## P9 — Hardening (2026-12-02, real phone test still open)

- Every row of spec section 11 is listed with its proof in `docs/SECURITY.md`.
- Fixed: 500 answers for oversized or badly encoded requests; the CSP of spec 11; production
  serving of the website; review stars not announced by screen readers.
- 216 unit and API tests (T01 to T40); coverage of `server/src/modules` about 99 %.
- 21 browser tests: flows 1-5, landing, axe on 10 pages (no serious issue); flows 1-4 and the
  landing page also at 390 x 844.
- Open: manual test on a real phone for the customer and rider flows; CI has not run P8 and P9 yet.

## After P9 — Safer admin actions and live updates (2026-12-02)

Found when the team tried the website by hand with a phone and a laptop.

**Built**

- `V095`: an admin page that is out of date cannot take an order away from the rider who claimed
  it (D72); the customer's slot is locked unless the delivery could not happen in it (D73); table
  `order_slot_changes` (18 tables, 29 foreign keys).
- Admin order page: "Claimed by …" instead of the assign box; taking an order away is confirmed;
  slot moves in the history. The customer sees a slot move on the order.
- Live updates for customers, admin and riders (D74): `server/src/modules/events/`,
  `web/src/live/useLiveUpdates.js`.
- The stock box no longer loses what the admin is typing when the stock changes meanwhile.

**Tested**

- 226 unit and API tests, including claim against assign at the same moment, and who receives
  which update.
- 21 browser tests; flow 3 checks that the admin's and the customer's open pages follow the rider
  without a reload.

**Known issues / later**

- Guests (not logged in) see changes when they open or return to a page, not immediately.

## Premium look (2026-12-03)

The team lead asked for a premium, realistic look from the landing page to the end.

**Built**

- 25 real fruit photographs (free licences, backgrounds removed) in place of the drawn
  placeholders (D77); credits in `docs/IMAGE_CREDITS.md` and on the new page `/credits`.
- Design system in `DESIGN.md` (D75): Gloock and Figtree as project files, new colours, one colour
  family per fruit (`web/src/components/catalog/tones.js`), pill buttons, new cards, stepper,
  chips and fields.
- Landing page rebuilt (D76): photograph hero with a fruit wheel on the fruit's colour, How it
  works with a photograph, featured tiles, delivery numbers, health tips, last call. The 3D scene
  and `three`, `@react-three/fiber`, `gsap` are removed.
- Shop layout: header see-through over the hero, phone menu with the cart always in view, footer,
  short page transitions, "Skip to content". Split-screen login, sign-up and change-password
  pages. Product page, cart and order photos on the fruit's colour.

**Tested**

- 226 unit and API tests; lint and Prettier clean.
- 19 browser tests (the landing tests now check the hero's fruit choice and reduced motion); axe
  finds no serious issue on the 10 pages.
- Screenshots checked at 1440, 1024, 768 and 390 px.

**Second round (same day)**, after the team lead's feedback ("just average", round shapes
instead of fruit, no way to delete a slot):

- The round shapes were old placeholder pictures kept by the browser: `/uploads` was cached for
  7 days and the photographs kept the same file names. Now `max-age=0` (D80); Ctrl+F5 once.
- Landing page, second version (D78): giant fruit name behind a larger photograph, a bottom bar
  with "05 / 06", arrows and the fruit buttons; featured fruits as scrolling chapters with
  origin, description, price, stock and rating (the photograph stays in place on wide screens);
  hostel names set large; health-tip cards; full-bleed last call. `GET /api/catalog/featured`
  also returns `description` and `origin`.
- Admin can delete a delivery slot no order has used (D79); a used slot answers 409 and should be
  switched off instead.
- Tested: 227 unit and API tests, 20 browser tests (new: slot delete; arrows, chapters and hostel
  names on the landing page), axe clean, screenshots at 1440, 1024 and 390 px.

**Known issues / later**

- Three photographs could be better: the grapes have a flat top edge, the guava is spotted, the
  Chaunsa mango has a faint round mark.

## Forgotten passwords (2026-12-04)

The team lead found that a customer or rider who forgot the password had no way back: repeated wrong
passwords only ended in "wait 15 minutes", the spec has no emails, and a forgotten admin password
could not be reset by anyone.

**Built**

- "Forgot password?" on the login page, also offered after a wrong password or too many tries.
  `/forgot-password` asks for the email and the phone number of the account and shows a
  4-character request code to send to the shop on WhatsApp (D81).
- New table `password_reset_requests` (V100). The browser keeps a secret token; the table keeps
  only its hash. The same reply whether or not the details match.
- Admin: new page **Password resets** (`/admin/reset-requests`) with Approve and Reject; the
  requests also count in the bell and appear on the dashboard. Approving sets a temporary
  password made by the server; the admin never sees it.
- Before login, the asking browser shows the answer in a bell in the shop header and on
  the login page: the temporary password with Copy and Log in. Logging in with it leads to
  choosing a new password (existing forced change).
- `npm run admin:reset-password` for a forgotten admin password, and optionally a new admin email
  (D82). "Change password" in the admin and rider header menus.

**Tested**

- 242 unit and API tests (15 new: matching and non-matching requests, a rider's request, approve, reject, expiry,
  blocked account, asking again, closing on login and on password change, the 5-per-hour limit,
  the admin command). Lint and Prettier clean.
- 21 browser tests: the whole flow (wrong password, request, admin approves, bell, log in, new
  password). axe finds no serious issue on 12 pages (new: `/forgot-password`,
  `/admin/reset-requests`).
- Screenshots at 1280 and 390 px.

## Slot change notifications (2026-12-13)

**Built**

- The admin must give a reason when moving an order to another slot. The form says the customer
  sees it (D83).
- A bell in the shop header for logged-in customers, with the number of new notifications. It
  shows the order, the new time, the old time and the reason, and opens the order. The badge appears without a
  reload. The order page shows the reason too.
- The admin's order page shows the reason and whether the customer has seen it.
- Database (V110): columns `reason` and `seen_at` and the CHECK `ck_slot_changes_reason` in
  `order_slot_changes`, the view `v_customer_notifications`, and `admin_reschedule_order` with the
  new parameter `p_reason`. No new table or trigger.

**Tested**

- 247 unit and API tests (new: missing or short reason, the customer's list, another customer
  sees and changes nothing, marking as seen). Lint and Prettier clean.
- 23 browser tests (new, on desktop and phone: failed delivery, the admin moves the order, the
  customer's badge, reason and link). Screenshots at 1280 and 390 px.
