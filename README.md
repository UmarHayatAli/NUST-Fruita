# NUST FRUITA

Online fruit shop that delivers to NUST hostel rooms and home addresses, with cash on delivery,
admin-defined delivery slots and a rider portal that confirms delivery with a 4-digit code.
Database Systems semester project.

- Full specification: [docs/SPEC.pdf](docs/SPEC.pdf)
- Database diagram (ERD): [docs/ERD.md](docs/ERD.md)
- Decisions where the spec was unclear: [docs/DECISIONS.md](docs/DECISIONS.md)
- What has been built so far: [docs/PROGRESS.md](docs/PROGRESS.md)

## Current status

_Last updated: 2026-12-15 (riders hand their collected cash over to the admin, and both see what is still held). This section is updated after every step, so it always shows where
the project is._

**Now:** Phases 1 to 9 are on `main`. Phases 1 to 6 came through pull requests #2 to #4;
**Phases 7 to 9 (reviews and wishlist; landing page; hardening)** and everything below reached
`main` on 2026-12-12, so `main` and `UmarHayatAli` are the same. Also on `main`: **live updates** (open pages
show changes by themselves, no refresh needed) and **safer admin actions** (an order a rider claimed
cannot be taken away by accident; the slot the customer chose is locked), and the **new look**
(2026-12-03): real fruit photographs everywhere instead of drawn placeholders, a new landing page
whose hero shows the featured fruits on their own colours (the 3D scene is gone), new fonts,
buttons, header, phone menu, product cards and login pages, and a **Photo credits** page. Later
the same day: a **second, richer landing page** (the fruit's name set very large behind it,
arrows, featured fruits as scrolling chapters with where each comes from, hostel names, tip
cards), **Delete** for delivery slots that no order has used, and pictures that refresh instead of
staying cached for a week. See `DESIGN.md` and decisions D75 to D80. New on 2026-12-04:
**Forgot password?** A customer or rider asks the shop from the login page, sends the shown code on
WhatsApp, the admin approves on the new **Password resets** page, and the temporary password
appears on their own device before login (D81). A forgotten admin password is reset on
the server with `npm run admin:reset-password`, and admins and riders now have "Change password"
in their menu (D82). New on 2026-12-12: the landing page shows **What customers say** (the
newest good reviews and the shop's average rating) instead of the "How it works" and hostel
sections, and each row on the admin **Products** page has a small **Edit** button (clicking the
name no longer opens the editor). New on 2026-12-13: **slot change notifications**. When the admin
moves an order to another slot, a reason is required, and the customer sees the new time, the old
time and the reason in a **bell** in the shop header and on the order page (D83). New on 2026-12-15:
**cash with riders**. A rider holds the cash of every order they delivered until they bring it to
the shop. The admin's new **Cash with riders** page shows what each rider holds, order by order;
the admin counts the cash and presses **Received**, which saves the handover with the admin's name.
The rider's new **My cash** page shows what they hold, what they handed over today and in total,
and every handover. The dashboard warns about cash held since an earlier day, and rider statistics
now count cash on the day it was collected (D84). Also new: a customer whose reset request got
no answer for a day (for example after a wrong phone number) can **Ask again** (D85), and a request with a wrong phone number now reaches the admin, marked in
red (D86). Left in Phase 9: the test on a real phone. Next: Phase 10 (delivery).

| Phase 6 step | What it adds                                                                                                                             | Status  |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1            | Admin management: riders (create, block), users (search, details, block, reset password), hostels, delivery slots (week view, copy week) | ✅ Done |
| 2            | Statistics with charts; `docs/queries.sql`                                                                                               | ✅ Done |
| 3            | Dashboard with alert bell, landing page editor, end-to-end flow 5                                                                        | ✅ Done |

| Phase 5 step | What it adds                                                                                                                                                                                                                                    | Status  |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1            | Admin orders: list with filters and order page with only the valid actions (confirm, pack, assign/reassign rider, reschedule, cancel, complete with a reason); failed-delivery and new-order alerts; rider block; tests T19, T20, T29, T31, T32 | ✅ Done |
| 2            | Rider portal: available orders, claim, my deliveries, pick up, enter the customer's code, report a failed delivery, availability switch, my stats; tests T23–T28, T30                                                                           | ✅ Done |
| 3            | End-to-end flows 3 and 4 (admin and rider together), wrap-up                                                                                                                                                                                    | ✅ Done |

| Phase 4 step | What it adds                                                                                                          | Status  |
| ------------ | --------------------------------------------------------------------------------------------------------------------- | ------- |
| 1            | Profile: edit name and phone; saved addresses (add, edit, delete, one default) on `/profile`; the shared address form | ✅ Done |
| 2            | Cart: add from the product page, change amounts, remove; stock limits and problem badges; item count in the header    | ✅ Done |
| 3            | Checkout: address form (with "Use my default address"), WhatsApp, delivery slot picker, review and place order        | ✅ Done |
| 4            | My orders and order page with timeline, cancel; spec tests T10–T17, T21–T22; end-to-end tests                         | ✅ Done |

| Phase 3 step | What it adds                                                                                                                                        | Status  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1            | Catalog API: category tree, product list with search, filters, sorting and paging, product page, reviews, featured fruits; test T39                 | ✅ Done |
| 2            | Shop pages `/shop` and `/product/:id`: search, category chips, filter drawer, sort, pages, quantity stepper, reviews; 25 placeholder fruit pictures | ✅ Done |
| 3            | Admin: products (inline stock, Featured / Active switches), product form with picture upload, category tree; test T40                               | ✅ Done |

| Phase 2 step | What it adds                                                                                                                                    | Status  |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1            | Backend: register, login, logout, me, change password; session cookie, role guards, forced password change, CSRF and rate limits; tests T01–T06 | ✅ Done |
| 2            | Frontend: login, register and change-password pages; Shop, Rider and Admin layouts with role redirects; 403 and 404 pages                       | ✅ Done |

**Try the newest work:**

```powershell
git checkout main
git pull
npm install
npm run db:reset
npm test
npm run dev
```

`npm test` should end with `Tests 247 passed (247)`. Then open http://localhost:5173 for the landing page (click the small fruit
buttons or the arrows in the first screen, then scroll down to the featured fruits and customer reviews) and http://localhost:5173/shop to browse
the fruit (search, categories, filters, sorting, product pages). Log in as the admin and open
**Orders** (confirm, pack, assign riders), **Products** (press **Edit** on a row) and **Categories** to add, edit, hide and restock fruit and upload pictures. Log in
as a customer: add fruit to the **Cart** (the header shows the count), press **Checkout** to place
an order (cash on delivery), follow it in **My orders** (cancel it while it is Placed or
Confirmed), and open **Profile** to edit your details and saved addresses. Log in
with the [demo accounts](#demo-accounts): the admin lands on the admin dashboard, riders on
the rider page, customers on the shop. Riders can claim packed orders, pick them up and enter the customer's code. Every page is built.
To try a forgotten password: log out, press **Forgot password?** on the login page, enter a
customer's email and phone (for example `sara@student.nust.edu.pk`, `03131234567`), then log in as
the admin in another browser (or a private window) and approve it under **Password resets**. Back
on the first browser, the bell at the top shows the temporary password. Press **Ctrl+C** in the
terminal to stop.

**End-to-end tests** (a real browser clicks through the shop; spec 14.3). Once per laptop run
`npx playwright install chromium`, then `npm run test:e2e` (stop `npm run dev` first or leave it
running, both work). It rebuilds your demo database first. Good result: `21 passed`.

Phase 1 below is complete.

**Tehreem and Aimen:** please read your own area's files (C6) and ask about anything unclear.
On `main`, Tehreem please review Phase 3 (`server/src/modules/catalog/`,
`server/src/modules/admin/`, `web/src/pages/shop/`, `web/src/pages/admin/`) and Aimen Phase 4's
addresses and cart (`server/src/modules/addresses/`, `server/src/modules/cart/`,
`web/src/pages/customer/`).

**Phase 1 (complete)**

| Phase 1 step | What it adds                                                                              | Status    |
| ------------ | ----------------------------------------------------------------------------------------- | --------- |
| 1            | Database builder (`npm run db:migrate`, `npm run db:reset`) and the 17 tables (V010–V070) | ✅ Done   |
| 2            | The 10 triggers (V080)                                                                    | ✅ Done   |
| 3            | The 10 stored procedures (V085): place order, cancel, claim, pickup, code, fail, …        | ✅ Done   |
| 4            | The 8 views (V090) for checkout slots, alerts and statistics (a 9th came with V110)       | ✅ Done   |
| 5            | Demo data: 25 fruits, 9 NUST hostels, test accounts, 30 orders                            | ✅ Done   |
| 6            | Database tests (spec T07–T38)                                                             | ✅ Done   |
| 7            | ERD picture, docs, merge into `main`                                                      | ✅ Merged |

**Recent changes that affect your laptop**

Everything below marked "on `UmarHayatAli`" is now on `main` too (2026-12-12). If you have not
pulled for a while, run the [catch-up steps](#catch-up-to-where-umar-is) once: `git pull`,
`npm install`, `npm run db:reset`.

- 2026-12-15 (reset requests with a wrong phone): a new database file, `V130` (two new columns in
  `password_reset_requests`). Run `npm run db:migrate` (keeps your data), then start `npm run dev`
  again.
- 2026-12-15 (cash with riders): a new database file, `V120` (one new table, `cash_handovers`, a
  new column in `payments`, one view, one procedure, one trigger). Run `npm run db:migrate` (keeps
  your data), otherwise the new pages fail. Then start `npm run dev` again.
- 2026-12-13 (slot change notifications): a new database file, `V110` (two new columns in
  `order_slot_changes`, one new view, one changed procedure). Run `npm run db:migrate` (keeps your
  data), otherwise moving an order to another slot fails. Then start `npm run dev` again.
- 2026-12-12 (on `main`): the landing page shows customer reviews (a new address,
  `/api/catalog/reviews/latest`), and admin products have an Edit button. Nothing to install and
  no database change: `git pull`, then start `npm run dev` again.
- 2026-12-04 (forgotten passwords, on `UmarHayatAli`): a new database file, `V100` (one new table,
  `password_reset_requests`). Run `npm run db:migrate` (keeps your data), otherwise logging in
  fails. Then start `npm run dev` again.
- 2026-12-03 (later, on `UmarHayatAli`): browsers kept the old round placeholder pictures for up
  to a week. Pictures now load from a new address and the server tells the browser to check them
  every time, so the real photographs appear by themselves (no Ctrl+F5 needed).
- 2026-12-03 (new look, on `UmarHayatAli`): real fruit photographs in `db/seed/images/`, and three
  packages removed (`three`, `@react-three/fiber`, `gsap`). Run `npm install`, then
  `npm run db:reset` to copy the new photographs into `server/uploads/products/` (or copy the 25
  files from `db/seed/images/` there yourself to keep your data). The fonts are now files of the
  project, so the website no longer needs Google Fonts.
- 2026-12-02 (live updates, on `UmarHayatAli`): a new database file, `V095` (one new table, two changed
  procedures). Run `npm run db:migrate` (keeps your data), then start `npm run dev` again.
- 2026-12-02 (Phase 9, on `UmarHayatAli`): new development packages (`@axe-core/playwright`,
  `@vitest/coverage-v8`). Run `npm install`.
- 2026-12-02 (Phase 8, on `UmarHayatAli`): new packages for the landing page (`three`,
  `@react-three/fiber`, `gsap`). Run `npm install`.
- 2026-12-02 (Phase 6 step 2, on `UmarHayatAli`): a new package (`recharts`, for charts). Run `npm install`.
- 2026-12-01 (Phase 4 step 4, on `UmarHayatAli`): a new development package (`@playwright/test`,
  for the end-to-end tests). Run `npm install`, and once `npx playwright install chromium`.
- 2026-11-30 (Phase 3 step 3, on `UmarHayatAli`): a new package (`multer`, for picture uploads).
  Run `npm install`.
- 2026-11-30 (Phase 3, on `UmarHayatAli`): a new package (`sharp`, for images) and 25 fruit
  pictures in `db/seed/images/`. Run `npm install`, then `npm run db:reset`: the reset copies the
  pictures into `server/uploads/products/` (that folder is not in git). Without it the shop shows
  a plain fruit icon instead of each picture.
- 2026-11-30 (Phase 2, on `UmarHayatAli`): new packages for login and for the website pages
  (`jsonwebtoken`, `express-rate-limit`, `react-router-dom`, `@tanstack/react-query`,
  `react-hook-form`, `lucide-react`). Run `npm install` after switching to that branch.
- 2026-11-29: the database tests found two real bugs in the spec's `place_order` (two
  customers at the same moment could overbook a slot, or get a confusing error for the last
  stock). `V085__procedures.sql` was corrected. Run `npm run db:reset` again (step C4).
- 2026-11-29: the demo data now uses the real NUST hostel names. Run `npm run db:reset` again
  (step C4) to get them.
- 2026-11-29: a new package (`bcryptjs`, for password hashing) was added. Run `npm install` (step C2)
  before `npm run db:reset`.
- 2026-11-28: `npm run db:create-users` now also turns on a MySQL setting needed to create
  triggers. Run it once more (step C3 below), otherwise `db:reset` fails with a "SUPER privilege"
  error.

## Catch up to where Umar is

Do [sections 3 and 4](#3-install-the-tools-once-per-laptop) first (one-time setup). Then run
these in the VS Code terminal, inside the `NUST-Fruita` folder.

**C1. Get the latest work**

```powershell
git checkout main
git pull
```

Everything (Phases 1 to 9) is on `main`, so this is all you need. (Once you have your own branch, see
[Daily workflow](#5-daily-workflow): there you run `git pull origin main` instead.)

**C2. Install any new packages**

```powershell
npm install
```

**C3. Re-run the database account script** (use your own MySQL root password)

```powershell
$env:MYSQL_ROOT_PASSWORD='your-root-password'; npm run db:create-users
```

**C4. Build the database**

```powershell
npm run db:reset
```

This takes about 10 seconds. Good result, ending with:

```
fruita: 15 migration(s) applied
  loaded S010__settings.sql
  S015 created admin admin@fruita.local
  ...
  created 30 orders through the stored procedures, and 8 reviews
fruita: demo data loaded. Orders: PLACED 5, CONFIRMED 4, PACKED 4, OUT_FOR_DELIVERY 3, DELIVERED 12, CANCELLED 2
```

(The last line also ends with `. Product images: 25`.)

You now have the same demo shop as everyone else: 25 fruits, the 9 NUST hostels, 8 categories, 14
upcoming delivery slots and 30 orders in every status. The demo accounts are listed in
[Demo accounts](#demo-accounts).

**C5. Look at it in MySQL Workbench** (optional)

Open your connection, expand the **`fruita`** database, then **Tables**: you should see the 19
tables plus `schema_migrations`. To count the triggers, stored procedures and views, run these
in a query tab (they should print `10`, `10` and `9`):

```sql
SELECT COUNT(*) FROM information_schema.triggers WHERE trigger_schema = 'fruita';
SELECT COUNT(*) FROM information_schema.routines WHERE routine_schema = 'fruita' AND routine_type = 'PROCEDURE';
SELECT COUNT(*) FROM information_schema.views WHERE table_schema = 'fruita';
```

In Workbench they also appear under **`fruita` → Stored Procedures** and **Views**.

To see the demo data, run for example:

```sql
SELECT order_status, COUNT(*) FROM orders GROUP BY order_status;
SELECT * FROM v_order_summary;
SELECT * FROM v_low_stock;
```

**C6. Read your own area's database code** (for the viva)

All files are in `db/`: the `V0xx` files in `db/migrations/`, the `S0xx` files in `db/seed/`, the scripts in `db/scripts/`.

| Member  | Files to read                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Umar    | `V050__slots_orders.sql`, `V060__payments_deliveries.sql`, `order_status_history` in `V070`; triggers `trg_orders_ai/au`, `trg_order_items_bi` in `V080`; all 10 procedures in `V085__procedures.sql`; views `v_available_slots`, `v_order_summary`, `v_delivered_orders`, `v_failed_needing_action`, `v_rider_deliveries` in `V090`; `V110__slot_change_notifications.sql` (view `v_customer_notifications`); `V120__rider_cash_handovers.sql` (table `cash_handovers`, view `v_rider_cash`, procedure `receive_rider_cash`, trigger `trg_payments_bu`); the demo orders in `scripts/seed-orders.js` |
| Tehreem | `V030__catalog.sql`, `site_settings` in `V040`, `reviews` in `V070`; triggers `trg_products_bi/bu`, `trg_categories_bu`, `trg_reviews_bi` in `V080`; views `v_product_ratings`, `v_low_stock`, `v_product_sales_30d` in `V090__views.sql`; demo settings, categories and products in `seed/S010`, `S030`, `S040`                                                                                                                                                                                                                                                                                      |
| Aimen   | `V010__users_riders_hostels.sql`, `V020__addresses.sql`, `carts`, `cart_items`, `wishlist_items` in `V040`; triggers `trg_riders_bi`, `trg_cart_items_bi/bu` in `V080`; demo hostels in `seed/S020__hostels.sql`, demo accounts and addresses in `scripts/seed.js`                                                                                                                                                                                                                                                                                                                                    |

Every table, trigger, procedure, view and seed file has comments explaining why it exists. Ask Umar about anything unclear.

### Demo accounts

Created by `npm run db:reset` (development only, spec 9.1). Log in with these at
http://localhost:5173/login (Phase 2 onward).

| Role     | Email                                                                                                                                | Password       | Notes                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------- | -------------------------------------------------------- |
| Admin    | `admin@fruita.local`                                                                                                                 | `Admin@12345`  |                                                          |
| Rider    | `rider1@fruita.local` … `rider5@fruita.local`                                                                                        | `Rider@12345`  | rider5 is set to unavailable                             |
| Customer | `ali@student.nust.edu.pk`, `sara@student.nust.edu.pk`, `hamza@gmail.com`, `ayesha@student.nust.edu.pk`, `usman@seecs.edu.pk` (staff) | `Customer@123` | Students have hostel addresses; hamza has a G-11 address |
| Customer | `blocked@example.com`                                                                                                                | `Customer@123` | Blocked ("Repeated fake orders"), cannot log in          |

**Hostels in the demo data:** boys: Ghazali, Beruni, Rehmat, Razi, Zakriya, Hajveri, Liaquat;
girls: Amna, Fatima. Liaquat is switched off in the demo, to show the "deliveries paused" state.

**C7. Run the automated tests**

```powershell
npm test
```

This rebuilds the separate test database `fruita_test` (your demo data in `fruita` is not
touched) and runs 39 tests, including two customers or two riders acting at the same moment.
Good result:

```
 ✓ test/db/deliveries.test.js (13 tests)
 ✓ test/db/orders.test.js (11 tests)
 ✓ test/db/constraints.test.js (8 tests)
 ✓ test/db/concurrency.test.js (3 tests)
 ✓ test/db/reviews.test.js (2 tests)
 ✓ test/health.test.js (2 tests)
      Tests  39 passed (39)
```

The tests are in `server/test/db/`, one file per topic. Each test name starts with its number
from spec section 14.2 (for example `T16`), so you can find the test for any business rule.

**Important:** your own work goes on your own branch (see [Daily workflow](#5-daily-workflow)),
never on `main` and never on someone else's branch.

## Contents

- [Current status](#current-status)
- [Catch up to where Umar is](#catch-up-to-where-umar-is)
- [Demo accounts](#demo-accounts)

1. [Team and division of work](#1-team-and-division-of-work)
2. [How the three of us share work](#2-how-the-three-of-us-share-work)
3. [Install the tools (once per laptop)](#3-install-the-tools-once-per-laptop)
4. [Get the project and set it up (once per laptop)](#4-get-the-project-and-set-it-up-once-per-laptop)
5. [Daily workflow](#5-daily-workflow)
6. [Team rules](#6-team-rules)
7. [Build phases and owners](#7-build-phases-and-owners)
8. [Scripts](#8-scripts)
9. [Folder structure](#9-folder-structure)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Team and division of work

The work is split by business area (spec section 16). Each person owns their area from end to
end: the tables, the triggers and procedures, the backend API and the pages. In the viva, each
person explains their own area line by line.

|                                 | Umar Hayat Ali                                                                                                                                                                                                      | Tehreem                                                                                                                      | Aimen                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **Area**                        | Orders and delivery                                                                                                                                                                                                 | Catalog and inventory                                                                                                        | Users, auth and cart                                                               |
| **Tables**                      | `delivery_slots`, `orders`, `order_items`, `payments`, `deliveries`, `order_status_history`                                                                                                                         | `categories`, `products`, `reviews`, `site_settings`                                                                         | `users`, `riders`, `hostels`, `addresses`, `carts`, `cart_items`, `wishlist_items` |
| **Triggers, procedures, views** | All 10 stored procedures, `trg_orders_ai/au`, `trg_order_items_bi`, views `v_available_slots`, `v_order_summary`, `v_delivered_orders`, `v_failed_needing_action`, `v_rider_deliveries`, `v_customer_notifications` | `trg_products_bi/bu`, `trg_categories_bu`, `trg_reviews_bi`, views `v_product_ratings`, `v_low_stock`, `v_product_sales_30d` | `trg_riders_bi`, `trg_cart_items_bi/bu`                                            |
| **Backend modules**             | orders, rider, admin orders/slots/stats/alerts                                                                                                                                                                      | catalog, admin products/categories/settings, reviews                                                                         | auth, me, addresses, cart, wishlist, admin users/riders/hostels                    |
| **Pages**                       | checkout, my orders, rider portal, admin orders, slots, dashboard, statistics                                                                                                                                       | shop, product page, admin products, categories, settings, animated landing page                                              | login, register, profile, cart, wishlist, admin users, riders, hostels             |
| **Extra role**                  | Team lead: setup, CI, merging                                                                                                                                                                                       | Landing page (Phase 8)                                                                                                       | Shared UI components (`web/src/components/ui`)                                     |

**Shared by everyone:** `shared/` (validation rules and constants), and tests for your own area.

**Team status (2026-11-28):** all three members have access to the GitHub repository. Umar's laptop
is fully set up (Phase 0 verified). Tehreem and Aimen set up their laptops by following
[sections 3 and 4](#3-install-the-tools-once-per-laptop).

| Member         | GitHub access | Laptop setup (sections 3–4) |
| -------------- | ------------- | --------------------------- |
| Umar Hayat Ali | ✅ Owner      | ✅ Done                     |
| Tehreem        | ✅ Accepted   | In progress                 |
| Aimen          | ✅ Accepted   | In progress                 |

## 2. How the three of us share work

- **GitHub holds all the code**: frontend (`web/`), backend (`server/`) and database (`db/`).
- **The database is never copied between laptops.** Each person installs MySQL on their own
  laptop. The whole database (tables, triggers, procedures, views and demo data) is written as
  SQL files in `db/`. Running `npm run db:reset` builds exactly the same database on any laptop.
- **`.env` is private.** It holds your own passwords and is never uploaded. Each person creates
  their own.
- **Test orders you create while clicking around stay on your laptop.** Everyone gets the same
  demo data from the seed, so this does not matter.
- If your database gets broken, `npm run db:reset` wipes it and rebuilds it in seconds.

| Thing                         | How it reaches the others                    |
| ----------------------------- | -------------------------------------------- |
| Frontend and backend code     | `git push` / `git pull` through GitHub       |
| Database design and demo data | SQL files on GitHub, then `npm run db:reset` |
| MySQL itself                  | Each person installs it once                 |
| `.env` passwords              | Never shared                                 |

## 3. Install the tools (once per laptop)

You need: **Git**, **Node.js 20 or newer**, **MySQL 8**, **VS Code** and a **GitHub account**.

### Step 3.1: Check what you already have

Open **PowerShell** (press the Windows key, type `PowerShell`, press Enter) and run these one at
a time:

```powershell
git --version
node -v
npm -v
code --version
Get-Service *mysql*
```

| Command               | Good result                                    | If you see an error                                                               |
| --------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------- |
| `git --version`       | `git version 2.x`                              | Install Git (step 3.2)                                                            |
| `node -v`             | `v20.x` or higher                              | Install Node.js (step 3.3). If it shows v18 or lower, install the new one over it |
| `npm -v`              | any version number                             | Comes with Node.js                                                                |
| `code --version`      | a version number                               | Install VS Code (step 3.4)                                                        |
| `Get-Service *mysql*` | a row with `Running` and a name like `MySQL80` | Install MySQL (step 3.5). If it shows `Stopped`, see Troubleshooting              |

Skip any step below for a tool you already have.

### Step 3.2: Install Git

1. Go to https://git-scm.com/download/win and download the installer.
2. Run it and click **Next** on every screen (the defaults are fine).
3. Close PowerShell, open a new one, and check: `git --version`
4. Tell Git your name and email (use the email of your GitHub account):

```powershell
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

### Step 3.3: Install Node.js

1. Go to https://nodejs.org and download the **LTS** version.
2. Run the installer and click **Next** on every screen.
3. Close PowerShell, open a new one, and check: `node -v`

### Step 3.4: Install VS Code

1. Go to https://code.visualstudio.com and download it.
2. During installation, tick **"Add to PATH"** and **"Add 'Open with Code' action"**.

### Step 3.5: Install MySQL

1. Go to https://dev.mysql.com/downloads/installer/ and download **MySQL Installer for Windows**
   (the larger file). On the next page click **"No thanks, just start my download"**.
2. Run it and choose **Server only** (or **Full**, which also installs MySQL Workbench, useful
   for viewing tables).
3. Keep the default port **3306**.
4. When it asks for a **root password**, choose one and **write it down**. You need it in step 4.4.
5. Keep **"Configure MySQL Server as a Windows Service"** ticked and **"Start at system startup"**.
6. Finish, then check in a new PowerShell: `Get-Service *mysql*` should show `Running`.

### Step 3.6: GitHub access

1. Create an account at https://github.com if you don't have one.
2. Send your GitHub username to Umar. Umar adds you under
   **Settings → Collaborators → Add people**.
3. Accept the invitation email from GitHub.

## 4. Get the project and set it up (once per laptop)

### Step 4.1: Download the project

In PowerShell, go to the folder where you want the project (for example `D:\`) and clone it:

```powershell
cd D:\
git clone https://github.com/UmarHayatAli/NUST-Fruita.git
cd NUST-Fruita
code .
```

VS Code opens the project. From now on, use VS Code's built-in terminal: menu **Terminal → New
Terminal**. It opens already inside the project folder.

### Step 4.2: Install the project's packages

```powershell
npm install
```

This takes a few minutes and creates a `node_modules` folder.

### Step 4.3: Create your private `.env` file

1. Copy the template:

   ```powershell
   copy .env.example .env
   code .env
   ```

2. In the `.env` file, fill in three lines (use letters and numbers only, no spaces):

   ```
   DB_APP_PASSWORD=MakeUpPassword1
   DB_MIGRATOR_PASSWORD=MakeUpPassword2
   JWT_SECRET=
   ```

3. For `JWT_SECRET`, run this in the terminal, copy the long line it prints, and paste it after
   `JWT_SECRET=`:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

4. Save with **Ctrl+S**. Do not change any other line.

### Step 4.4: Create the database accounts

Replace `your-root-password` with the MySQL root password from step 3.5:

```powershell
$env:MYSQL_ROOT_PASSWORD='your-root-password'; npm run db:create-users
```

Good result: `Created databases fruita, fruita_test and users [ 'fruita_app', 'fruita_migrator' ]`

This creates two MySQL accounts the app uses (spec 8.5) and two empty databases: `fruita` for
running the app and `fruita_test` for automated tests.

### Step 4.5: Run the tests

```powershell
npm test
```

Good result: all tests pass (green).

### Step 4.6: Start the app

```powershell
npm run dev
```

Open http://localhost:5173 in your browser. You should see **"Hello FRUITA · API: ok ·
Database: ok"**. Press **Ctrl+C** in the terminal to stop.

### Step 4.7: Build the database (from Phase 1 onward)

Run:

```powershell
npm run db:reset
```

This creates all 20 tables, triggers, procedures and views and loads the demo data. Run it again
whenever a `git pull` brings changes in `db/`.

## 5. Daily workflow

Each person has **one personal branch** for all their work, for the whole project:

| Person  | Branch         |
| ------- | -------------- |
| Umar    | `UmarHayatAli` |
| Tehreem | `Tehreem`      |
| Aimen   | `Aimen`        |

`main` is the shared, finished version. Work reaches `main` only through a pull request at the
end of a phase (or a finished piece of work). After the merge you **keep working on the same
branch**; it is never deleted.

**Once: create your branch** (Tehreem and Aimen; use your own name)

```powershell
git checkout main
git pull
git checkout -b Tehreem
git push -u origin Tehreem
```

**Every day**

```powershell
# 1. Go to your branch and bring in everything the others have merged into main
git checkout Tehreem
git pull origin main

# 2. If that changed anything in db/, rebuild your database
npm run db:reset

# 3. ... do the work, run the app and the tests ...
npm test

# 4. Save your work and upload it
git add -A
git commit -m "feat(catalog): add the shop page"
git push
```

**When a phase (or a finished piece) is ready**, on GitHub:

1. Open a pull request from **your branch** into **`main`** (**Pull requests → New pull request**,
   base: `main`, compare: your branch).
2. Write what changed and how you tested it (add screenshots for pages).
3. Ask a teammate to review it.
4. When CI is green and the teammate approves, click **Merge**.
5. Tell the group, so the others run `git pull origin main` on their branches.

**Don't skip step 1 of "Every day".** Pulling `main` into your branch often keeps it close to
the others' work, so merges stay small and easy.

## 6. Team rules

1. **Code goes through your own branch and a pull request**, never straight to `main`. Small
   README or docs updates may go straight to `main`.
2. **Never commit `.env`.** It is already ignored by Git; don't force-add it.
3. **Never edit a database migration that is already merged.** Add a new numbered file instead.
   Claim the number in the group chat first (V100, V110, V120, ...) so two people don't use the
   same one.
4. **Stay in your own area's files** where possible. If you must change someone else's file,
   tell them first.
5. **One branch per person** (`UmarHayatAli`, `Tehreem`, `Aimen`); never commit on someone else's branch.
6. **Commit messages:** `feat(cart): ...`, `fix(db): ...`, `docs: ...` (Conventional Commits).
7. **Sync points:** at the end of Phases 1, 2, 4, 5 and 6, everyone runs `git pull origin main` on
   their branch, then `npm run db:reset` and `npm test`, and checks that everything works on their laptop.
8. **Understand what you merge.** Everyone must be able to explain their area in the viva.

## 7. Build phases and owners

| Phase | Goal                                                                                       | Owner                                                              | Status                                                         |
| ----- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------- |
| P0    | Repository, tooling, MySQL, CI                                                             | Umar                                                               | Done (merged, PR #1)                                           |
| P1    | Full database: 17 tables, triggers, procedures, views, seed data, DB tests                 | All three (Umar builds; Tehreem and Aimen review their own tables) | Done (merged, PR #2); ERD and notes on `main`                  |
| P2    | Login, register, roles, layouts, forced password change; shared UI components              | Aimen                                                              | Merged (PR #3)                                                 |
| P3    | Shop, product page, admin products and categories, image upload                            | Tehreem                                                            | Merged (PR #3)                                                 |
| P4    | Addresses and cart (Aimen); checkout, place and cancel order, my orders (Umar)             | Aimen + Umar                                                       | Merged (PR #3)                                                 |
| P5    | Admin order handling, rider portal, delivery code, failed delivery                         | Umar                                                               | Merged (PR #3, #4)                                             |
| P6    | Admin users, riders, hostels (Aimen); slots, alerts, statistics (Umar); settings (Tehreem) | All three                                                          | Merged (PR #4)                                                 |
| P7    | Reviews and ratings (Tehreem); wishlist (Aimen)                                            | Tehreem + Aimen                                                    | On `main` (2026-12-12)                                         |
| P8    | Animated landing page (can start from week 4)                                              | Tehreem                                                            | On `main` (2026-12-12)                                         |
| P9    | Security checks, full tests, accessibility, performance                                    | All three                                                          | On `main` with live updates (2026-12-12); real phone test open |
| P10   | README, report, demo rehearsal                                                             | All three                                                          |                                                                |

Every phase ends with a checklist from spec section 15. A phase is finished only when its
checklist passes, CI is green, and `docs/PROGRESS.md` is updated.

## 8. Scripts

Run these from the project folder.

| Script                         | Does                                                                                                                                                |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm install`                  | Installs all packages                                                                                                                               |
| `npm run dev`                  | Starts the API (port 4000) and the web app (port 5173)                                                                                              |
| `npm test`                     | Runs all automated tests                                                                                                                            |
| `npm run test:coverage`        | Runs all tests and checks that 80 % of the API code is covered                                                                                      |
| `npm run test:e2e`             | Runs the end-to-end browser tests (rebuilds the demo database first)                                                                                |
| `npm run lint`                 | Checks code style problems                                                                                                                          |
| `npm run format`               | Auto-formats all files                                                                                                                              |
| `npm run build`                | Builds the web app into `web/dist`                                                                                                                  |
| `npm run db:create-users`      | Creates the `fruita_app` and `fruita_migrator` MySQL accounts                                                                                       |
| `npm run db:migrate`           | Runs only the new database migration files                                                                                                          |
| `npm run db:reset`             | Deletes and rebuilds the database with the demo data (`-- --no-seed` for an empty one)                                                              |
| `npm run db:seed`              | Loads the demo data into an empty database                                                                                                          |
| `npm run admin:reset-password` | Lists the admin emails; with `-- --email <admin email>` gives that admin a temporary password (add `--new-email <email>` to change the login email) |

## 9. Folder structure

```
db/        database: migrations (tables, triggers, procedures, views), seed data, scripts
shared/    validation rules and constants used by both server and web
server/    backend: Express REST API
web/       frontend: React website (Vite + Tailwind)
docs/      specification, decisions, progress
.github/   automatic checks (CI) that run on every pull request
```

## 10. Troubleshooting

| Problem                                                             | Fix                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `'git'`, `'node'` or `'code'` is not recognized                     | Close PowerShell (and VS Code), open it again. If it still fails, reinstall the tool                                                                                                                                                                                                                                                |
| `Get-Service *mysql*` shows `Stopped`                               | Open PowerShell **as Administrator** and run `Start-Service <name>` (use the name shown, for example `MySQL80`)                                                                                                                                                                                                                     |
| `Access denied for user 'root'`                                     | The root password in step 4.4 is wrong                                                                                                                                                                                                                                                                                              |
| `Missing environment variables: ...`                                | Your `.env` is missing a value; compare it with `.env.example`                                                                                                                                                                                                                                                                      |
| Browser shows `Database: down`                                      | MySQL isn't running, or step 4.4 wasn't done                                                                                                                                                                                                                                                                                        |
| `npm run format:check` fails in CI                                  | Run `npm run format`, then commit again                                                                                                                                                                                                                                                                                             |
| Port 4000 or 5173 already in use                                    | Another `npm run dev` is still running; close that terminal                                                                                                                                                                                                                                                                         |
| `Could not read package.json`                                       | You are in the wrong folder. The terminal line must end with `NUST-Fruita>`; run `cd NUST-Fruita` first                                                                                                                                                                                                                             |
| Forgot the MySQL root password                                      | Open MySQL Workbench. Right-click your connection → **Edit Connection** shows the **User Name** (usually `root`). If the connection opens without asking for a password, run `ALTER USER CURRENT_USER() IDENTIFIED BY 'NewPassword1';` in a query tab to set a new one. If it asks for a password you don't know, ask Umar for help |
| Where to keep my passwords                                          | In a text file **outside** the `NUST-Fruita` folder (for example one folder up). Git only uploads files inside the project folder                                                                                                                                                                                                   |
| `You do not have the SUPER privilege and binary logging is enabled` | Run `npm run db:create-users` again (step C3), then `npm run db:reset`                                                                                                                                                                                                                                                              |
| `... was changed after it was applied`                              | Someone edited an old migration file. Undo your edit with `git checkout -- db/migrations/<file>`; never edit a merged migration, add a new one                                                                                                                                                                                      |
| A customer or rider forgot their password                           | **Forgot password?** on the login page, then the admin approves under **Password resets**. The admin can also open **Users**, the person, **Reset password**                                                                                                                                                                        |
| The admin forgot the password                                       | On the server laptop run `npm run admin:reset-password -- --email admin@fruita.local`, log in with the temporary password it prints and choose a new one                                                                                                                                                                            |
