# DESIGN.md: NUST FRUITA

> **Status: applied on 2026-12-03** (decisions D75 to D78). Change the website's look only in line
> with this file, and update this file when the look changes.

The visual language of a premium fruit shop that delivers to hostels. Each rule comes with its
reason, so it can be followed in cases it does not name.

## 1. Theme and atmosphere

A fruit stall in morning light: a pale leaf-green page, deep green, ripe colour. One beautiful real
fruit per screen, very large words, much empty space, few sentences.

- **Real.** Every fruit is a photograph. No drawn, low-poly or cartoon fruit.
- **Ripe.** Strong colour comes from the fruit and from the panel behind it. The rest stays quiet.
- **Generous.** One idea per screen. Space is part of the design.
- **Honest.** Prices, stock and hostel counts come from the database. Claims such as "organic" or
  "farm fresh" appear only if the store can stand behind them.

## 2. Colours

Tokens in `web/tailwind.config.js`. Components use the names, never the hex values.

| Token        | Value     | Use                                                |
| ------------ | --------- | -------------------------------------------------- |
| `canvas`     | `#F5F7F2` | Page background (a pale leaf tint, not cream)      |
| `surface`    | `#FFFFFF` | Cards, forms, dialogs, tables                      |
| `ink`        | `#15201A` | Main text; active navigation pill                  |
| `muted`      | `#4D5A51` | Secondary text (on `canvas` and white only)        |
| `line`       | `#DDE4DA` | Hairlines                                          |
| `brand`      | `#1B5E3B` | Primary buttons, links, focus ring                 |
| `brand-dark` | `#123F28` | Hover; the dark "Delivered to your hostel" band    |
| `accent`     | `#F5A524` | Mango: the cart count, the last landing section    |
| `berry`      | `#B3202E` | Low-stock words                                    |
| status       | unchanged | success, warning, danger, info; always with a word |

Contrast (WCAG, normal text needs 4.5): white on `brand` 7.7; `brand` on `canvas` 7.2; `muted` on
`canvas` 6.7; `ink` on every fruit field 7 or more. On a fruit colour, prices and stock words use
`ink` or a white badge (`onColour`), never `muted` or `berry` (too faint there).

**Fruit colours** (`web/src/components/catalog/tones.js`). Each fruit has a family, found from its
name, so fruits added later get one too. `field` is behind the landing hero and the featured
chapters; `soft` is behind the photo on shop cards, the product page, the cart, orders and the
health-tip cards; `deep` is only for the large decorative words on the landing page (never for
text that must be read).

| Family | field     | soft      | deep      | Fruits                                                              |
| ------ | --------- | --------- | --------- | ------------------------------------------------------------------- |
| mango  | `#F8C94A` | `#FCEBB8` | `#EAAD27` | mangoes                                                             |
| red    | `#F4A3A0` | `#FADCDA` | `#E97F7B` | watermelon, strawberry, cherry, pomegranate, plum, red apple        |
| orange | `#F9A66C` | `#FDE1CC` | `#F0843F` | kinnow, malta, grapefruit, apricot, papaya, peach, persimmon, melon |
| yellow | `#F2DE6B` | `#FAF1C2` | `#E0C23A` | banana, lemon, golden apple, pineapple                              |
| green  | `#BFD98A` | `#E5EFD2` | `#A1C163` | guava, pear, kiwi, grapes; anything not matched                     |
| brown  | `#D9B48F` | `#EFE2D3` | `#C6966A` | dates                                                               |

## 3. Typography

Both fonts are files in `web/public/fonts/` (SIL Open Font Licence), loaded with `@font-face` in
`web/src/styles/index.css`.

| Role          | Class                        | Size (phone to desktop) | Notes                           |
| ------------- | ---------------------------- | ----------------------- | ------------------------------- |
| Hero title    | `font-display text-hero`     | 48 to 104 px            | Gloock, line height 0.95        |
| Section title | `font-display text-section`  | 40 to 72 px             | Gloock                          |
| Page title    | `font-display text-page`     | 36 to 56 px             | Gloock, shop and customer pages |
| Fruit name    | `font-display`               | 20 to 72 px             | Gloock on cards, tiles, product |
| Body          | `font-sans`                  | 15 to 18 px             | Figtree, line height 1.5 to 1.6 |
| Price         | `font-semibold tabular-nums` | as the body             | Figtree, figures line up        |

- Gloock has one weight; `.font-display` forbids a fake bold.
- Admin and rider pages use Figtree everywhere (`font-heading` is Figtree).
- Fluid sizes use `clamp()`. Long fruit names wrap; nothing overflows at 320 px.

## 4. Photographs

- Product photos: cut-out fruit on a transparent 800 × 800 WebP, same names as `db/seed/images/`,
  shown whole (`object-contain`) on the fruit's colour. Admin uploads of ordinary photos also
  work; they are shown whole too.
- Three context photographs in `web/public/photos/` (orchard, strawberries, market).
- Every photograph is credited in `docs/IMAGE_CREDITS.md` and on `/credits`. Only licensed
  photographs, stored in the project (the Content-Security-Policy blocks other sites).
- Meaningful photographs have alt text; decorative ones have an empty alt. Width and height are
  set on every image; the first screen's photo loads first, the rest when needed.

## 5. Components

- **Buttons** (`Button`, `buttonClass()`): pills, at least 44 px high, never wrapping. `primary`
  (white on `brand`), `secondary` (white with a thin ink ring), `ghost`, `danger`, and for colour
  panels `outline` and `ink`. They darken on hover and press to 0.97.
- **Fruit card** (`ProductCard`): white card, photo on its `soft` colour, Gloock name, price per
  unit, stock in words, rating. Lifts 2 px on hover; the fruit rises a little. Out of stock: the
  photo loses colour and the words say so.
- **Quantity** (`QuantityStepper`): minus, amount, plus in one pill.
- **Forms**: white fields 48 px high, label always visible, error text under the field.
- **Header** (shop): logo left, links centre, account right; see-through over the landing hero,
  `canvas` after scrolling. Phones: logo, cart, menu button; the menu fills the screen. A bell
  appears for a visitor only while this browser has a password reset request (D81); it holds
  only that message, with a `berry` dot when there is news.
- **Footer** (shop): shop and help links, WhatsApp, photo credits.
- **Tables and dashboards** (admin, rider) stay compact and quiet.

## 6. Layout

- Content width 1216 px (`max-w-7xl` with 32 px sides); colour bands reach the edges.
- Section padding 96 px on phones, 128 px on desktop. Each landing section is about one screen.
- Corners: inputs 12, cards 18, tiles 28, panels and photos 32 px, buttons full.
- Depth comes from colour, overlap and one soft shadow, not from boxes inside boxes.

**Landing page** (`web/src/pages/public/Landing.jsx`, D78)

1. Hero: title, subtitle and banner from the database; "Shop now" and "How delivery works". The
   chosen fruit on a turning wheel, on its own colour, with the last word of its name set very
   large behind it in `deep`. A bar along the bottom: "05 / 06" with Previous and Next arrows,
   one round button per fruit, the chosen fruit's name and price with a View button. It opens
   on the brightest fruit.
2. How it works: orchard photograph with the delivery-code card (as on the order page) over its
   corner, and three numbered steps.
3. Featured fruits: one chapter per fruit (number, origin, name, description, price, stock,
   rating, "Shop {fruit}"). On wide screens one photograph on the fruit's colour stays in place
   while the chapters scroll past; phones show each chapter with its own photograph.
4. Delivered to your hostel: the hostel names set large, then the hostel count, Rs 0 delivery
   and cash; on `brand-dark`.
5. Good for you: one card per featured fruit, its health tip set large on its `soft` colour.
6. Hungry for something fresh?: large words on `accent`, the strawberry photograph running to
   the right edge.

Large decorative words (the hero's fruit name, the chapter number) are drawn by CSS from a
`data-` attribute: they are decoration, the same words are always written as normal text too.

## 7. Motion

Movement shows where things come from; it never delays buying. Custom curves in Tailwind:
`ease-out` = `cubic-bezier(0.23, 1, 0.32, 1)`.

| Moment          | Movement                                                | Time       |
| --------------- | ------------------------------------------------------- | ---------- |
| Hero, on load   | Words rise in one after another; fruit settles          | 700–900 ms |
| Hero, on choice | Fruit turns in on the wheel; its name and colour follow | 900 ms     |
| Featured        | Photograph and colour follow the chapter in the middle  | 700 ms     |
| Page change     | Short rise and fade                                     | 260 ms     |
| Hover           | Card lifts 2 px, photo zooms 1.03, link underlines draw | 300 ms     |
| Press           | Button scales to 0.97                                   | 150 ms     |
| Cart count      | The number pops when it changes                         | 320 ms     |
| Hostel count    | Counts up once when seen                                | 900 ms     |

- Only `transform`, `opacity` and colours move. No bounce, no fade-in of sections on scroll, no
  timer that changes things by itself, no scroll that is taken over.
- `prefers-reduced-motion`: everything is still and complete (tested in `e2e/landing.spec.js`).

## 8. Phones and access

- Checked at 390, 768, 1024 and 1440 px. Below 1024 px the hero stacks: words, then the fruit.
- Touch targets at least 44 × 44 px; visible focus on everything that can be used with a keyboard;
  a "Skip to content" link first.
- Headings in order, one `h1` per page, the same content with and without animation.
- axe finds no serious issue on the 10 key pages (`e2e/accessibility.spec.js`).

## 9. Do and do not

| Do                               | Do not                                |
| -------------------------------- | ------------------------------------- |
| One large real fruit per screen  | Drawn, cartoon or low-poly fruit      |
| Few, large words                 | Long centred paragraphs               |
| One strong colour per fruit      | Gradients and glass effects           |
| Real numbers from the database   | Invented ratings, discounts or awards |
| Fast, calm admin and rider pages | Landing-page effects in work pages    |
| Our own layout and words         | Copying a reference design            |

## 10. Notes for whoever changes the look

- Read this file before changing the look of a page, and ask when it does not answer the question.
- Existing rules win where they differ: `docs/SPEC.pdf`, `docs/DECISIONS.md`, `docs/SECURITY.md`.
  This design changed the colours and fonts of spec 13.1 (D75), the hero of D67 (D76) and the
  pictures of D30 (D77).
