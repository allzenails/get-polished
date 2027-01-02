# Get Polished — Requirements & Design Document

A personal, phone-first web app for organizing a large nail polish collection (**500+ polishes, 1,500+ photos**), tracking multi-polish manicures, and getting smart recommendations on what to wear next — built strictly for **$0/month with no credit card required**.

---

## 1. Tech Stack at a Glance

| Part | Tool | Why |
| :--- | :--- | :--- |
| **Hosting** | Render Static Site | Free, always-on, zero cold starts, auto-deploys from GitHub. |
| **Frontend** | Vite + vanilla JS | Lightweight, clean ES modules, `.env` support for Supabase keys, zero heavy UI frameworks. |
| **Database** | Supabase Postgres (Free Tier) | Structured tables for polishes, photos, custom tags, and multi-polish wear history. |
| **Login / Security** | Supabase Auth + Row Level Security (RLS) | Owner-only login at launch; optional read-only public share link in Phase 2. |
| **Photo Storage** | Supabase Storage (Free Tier, 1 GB) | Two-size WebP compression in the browser to stay well under 1 GB even with 1,500–5,000+ photos. |
| **Smart Logic** | Plain JS filters & scoring | Instant, predictable, zero AI/API costs. |

---

## 2. Core Features

### MVP (Phase 1 — Build First)
1. **Owner Login**
   - Simple email + password sign-in via Supabase Auth.
   - All read/write actions are owner-only via strict RLS policies.
2. **Polish Collection Library (500+ ready)**
   - Fast visual grid using **200px WebP thumbnails** (`loading="lazy"`) with pagination / "Load more" (48 items per page) so scrolling 500+ polishes stays snappy on mobile.
   - Instant search by name, brand, or notes.
   - Filter chips for color, type/finish, glitter size, "Dan color", season, holiday, mood, and status (`owned`, `wishlist`, `low`, `destashed`).
   - Sort by: Recently added, Name, Brand, Most worn, Least recently worn, Never worn.
3. **Add / Edit Polish + Duplicate Check**
   - Upload one or more photos directly from your phone camera or photo library.
   - Automatically generates **2 WebP sizes** in the browser before uploading (thumbnail + full view).
   - **Duplicate check:** As you type Brand + Name, the form gently warns if a matching or very similar polish already exists (with a quick link to open it).
   - **"Save & Add Another"** button that keeps the last brand/status selected for rapid entry.
   - Optional **CSV Import** tool to bring in existing spreadsheet rows without duplicates.
4. **Custom Tags & Holidays Manager**
   - Default US holidays + personal occasions included out of the box.
   - Simple settings screen to add/edit/remove custom tags (colors, types, moods, occasions/holidays with optional date ranges).
5. **Wear History & Multi-Polish Combos**
   - Log a manicure with **1 or more polishes** from day 1 (e.g., base color + magnetic topper + matte top coat), with optional role labels (`base`, `accent`, `topper`, `top_coat`, `full_hand`).
   - Chronological wear log (timeline list with optional mani selfie).
   - Simple **Recap** view: total manicures this month/year, most-worn polishes/colors/brands, "unworn gems" count, and % of manicures using a "Dan color".
6. **Smart Recommendations ("Pick for Me")**
   - Deterministic, rule-based scorer suggesting top 3–5 polishes based on:
     - Upcoming holiday (default + custom)
     - Current season
     - Least-recently-used / never worn
     - Optional user filters (e.g., "Dan color only", "magnetic only", mood)
   - Plain-English reason under each pick (e.g., *"Matches Winter + New Year's • Never worn yet"*).
   - **Shuffle** button to rotate through top-scoring candidates.
7. **Theme Switcher**
   - Quick switch button supporting:
     - **System** (follows device light/dark preference)
     - **Light** (neutral gallery — accurate polish colors)
     - **Dark**
     - **Pastel** (with sub-palette selector: **Complementary**, **Contrasting**, or **Soft/Monochrome**)
   - Preference saved in `localStorage`.

### Nice-to-Have Later (Phase 2)
- **Optional read-only sharing:** Toggle public read-only view (with RLS allowing `SELECT` only when enabled, hiding private notes).
- **Backup / Export:** One-click CSV/JSON export of your collection and wear history.

---

## 3. Fields & Tags

### Core Fields
| Field | Type | Examples |
| :--- | :--- | :--- |
| **Name** | Text | *Velvet Midnight*, *Sugar Plum* |
| **Brand** | Text / dropdown | *ILNP*, *Mooncat*, *Holo Taco*, *OPI* |
| **Colors** | Multi-select tags | Red, Pink, Coral, Orange, Yellow, Green, Teal, Blue, Purple, Neutral/Nude, Brown, Black, White, Gray, Gold, Silver, Rose Gold, Multichrome |
| **Types / Special Effects** | Multi-select tags | Creme, Sheer/Jelly, Shimmer, Pearl, Metallic, Foil, Glitter, Flakie, Holographic (Linear/Scattered), Magnetic, Thermal, Solar, Glow-in-the-Dark, Crackle, Topper, Matte |
| **Glitter Size** | Single choice | None, Micro/Dust, Fine, Medium, Chunky, Mixed |
| **Dan Color** | Yes/No toggle | Quick filter for Dan's favorites |

### Recommended Extra Fields
| Field | Type | Why It Helps |
| :--- | :--- | :--- |
| **Opacity / Coats** | Single choice | `1 coat`, `2 coats`, `3+ coats`, `Sheer / Topper` |
| **Finish** | Single choice | `Glossy`, `Matte`, `Satin`, `Textured/Sand` |
| **Undertone / Depth** | Single choice | `Cool`, `Warm`, `Neutral` and `Light`, `Medium`, `Dark` |
| **Seasons** | Multi-select tags | `Spring`, `Summer`, `Fall`, `Winter`, `All-Season` |
| **Holidays / Occasions** | Multi-select tags | US defaults (`New Year's`, `Valentine's Day`, `St. Patrick's`, `Easter`, `4th of July`, `Halloween`, `Thanksgiving`, `Christmas/Winter Holidays`) + personal occasions (`Birthday`, `Anniversary`, `Vacation`, `Concert/Event`, `Date Night`, `Everyday`) |
| **Mood / Vibe** | Multi-select tags | `Cozy`, `Bold`, `Subtle/Clean`, `Playful`, `Edgy`, `Glam`, `Spooky`, `Festive` |
| **Collection Status** | Single choice | `Owned` (default), `Wishlist`, `Low / Almost Empty`, `Destashed` |
| **Notes** | Short text | Formula quirks, staining warning, best pairing, or purchase info |

---

## 4. Database Schema (Supabase Postgres)

Row Level Security (RLS) is enabled on every table (`auth.uid() = owner_id`).

### `polishes`
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` (PK) | Auto-generated |
| `owner_id` | `uuid` | Links to `auth.users(id)` |
| `name` | `text` | Required |
| `brand` | `text` | Optional (indexed for duplicate check & sorting) |
| `colors` | `text[]` | Array of color tags |
| `types` | `text[]` | Array of special effect/type tags |
| `glitter_size` | `text` | `none`, `micro`, `fine`, `medium`, `chunky`, `mixed` |
| `is_dan_color` | `boolean` | Default `false` |
| `finish` | `text` | `glossy`, `matte`, `satin`, `textured` |
| `opacity` | `text` | `1 coat`, `2 coats`, `3+ coats`, `sheer/topper` |
| `depth` | `text` | `light`, `medium`, `dark` |
| `undertone` | `text` | `warm`, `cool`, `neutral` |
| `seasons` | `text[]` | Array of season tags |
| `holidays` | `text[]` | Array of holiday/occasion tags |
| `moods` | `text[]` | Array of mood tags |
| `status` | `text` | `owned`, `wishlist`, `low`, `destashed` |
| `notes` | `text` | Optional personal notes |
| `cover_thumb_url` | `text` | Cached 200px thumbnail URL for fast grid loading |
| `cover_photo_url` | `text` | Cached 800–1000px photo URL |
| `last_worn_at` | `date` | Updated automatically when logging a wear |
| `wear_count` | `integer` | Counter for fast sorting |
| `created_at` / `updated_at` | `timestamptz` | Auto timestamps |

### `polish_photos`
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` (PK) | Auto-generated |
| `owner_id` | `uuid` | Links to `auth.users(id)` |
| `polish_id` | `uuid` (FK) | References `polishes(id)` (`ON DELETE CASCADE`) |
| `thumb_path` / `thumb_url` | `text` | ~200px WebP thumbnail |
| `full_path` / `full_url` | `text` | ~800–1000px WebP full photo |
| `caption` | `text` | Optional (e.g., *"2 coats, unmagnetized"*, *"cold state"*) |
| `is_cover` | `boolean` | Default `false` |
| `created_at` | `timestamptz` | Auto timestamp |

### `wear_logs` & `wear_log_polishes` (Multi-Polish Combos)
**`wear_logs`:**
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` (PK) | Auto-generated |
| `owner_id` | `uuid` | Links to `auth.users(id)` |
| `worn_date` | `date` | Required (defaults to today) |
| `rating` | `smallint` | Optional 1–5 |
| `notes` | `text` | Optional (e.g., *"lasted 6 days"*) |
| `photo_thumb_url` / `photo_full_url` | `text` | Optional mani selfie |
| `created_at` | `timestamptz` | Auto timestamp |

**`wear_log_polishes`:**
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` (PK) | Auto-generated |
| `owner_id` | `uuid` | Links to `auth.users(id)` |
| `wear_log_id` | `uuid` (FK) | References `wear_logs(id)` (`ON DELETE CASCADE`) |
| `polish_id` | `uuid` (FK) | References `polishes(id)` (`ON DELETE CASCADE`) |
| `role` | `text` | `base`, `accent`, `topper`, `top_coat`, `full_hand` |
| `coats` | `smallint` | Optional |

### `custom_tags`
Stores user-defined tags, occasions, and holidays so you can customize them in the app.

| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` (PK) | Auto-generated |
| `owner_id` | `uuid` | Links to `auth.users(id)` |
| `category` | `text` | `color`, `type`, `mood`, `holiday`, `occasion` |
| `label` | `text` | Display name |
| `month_day` | `text` | Optional `MM-DD` (for holiday scoring in recommendations) |
| `created_at` | `timestamptz` | Auto timestamp |

---

## 5. Photo Upload & Two-Size Compression Flow

To keep a **500+ polish (1,500+ photo)** collection fast on mobile and comfortably under Supabase's **1 GB free storage**:

1. User taps **Add Photo** (`<input type="file" accept="image/*">`).
2. Browser draws the image onto an off-screen `<canvas>` and produces **two WebP files**:
   - **Thumbnail:** ~**160–200 px** (cropped/zoomed square for clean uniform grids), ~75% quality → roughly **8–15 KB**.
   - **Full view:** max **800–1000 px** longest side (preserves aspect ratio), ~75–80% quality → roughly **60–110 KB**.
   - (Falls back to JPEG if a browser doesn't support WebP encoding.)
3. Both files upload to the `polish-photos` Supabase Storage bucket.
4. At ~100 KB combined average per photo, **1 GB holds ~10,000 photos**.
5. Grid cards load **only** the tiny thumbnail with `loading="lazy"`; full photos load only when opening a polish detail page.

---

## 6. Recommendation Rules ("Pick for Me")

Runs locally in plain JavaScript — instant, predictable, and free.

### Step 1: Filter Candidates
- Start with `status = 'owned'`.
- Apply any active filters (e.g., "Dan color only", specific color/type/glitter size, mood).

### Step 2: Score Each Polish
| Rule | Points | Reason Shown |
| :--- | :---: | :--- |
| Matches **upcoming holiday / occasion** (within 21 days, incl. custom dates) | **+30** | *"Great for Valentine's Day"* |
| Matches **current season** | **+20** | *"Matches Winter"* |
| Matches **`All-Season`** | **+5** | *"All-season favorite"* |
| **Never worn** yet | **+25** | *"Never worn yet!"* |
| **Not worn in 180+ days** | **+20** | *"Unworn in 6+ months"* |
| **Not worn in 90–179 days** | **+12** | *"Haven't worn in a while"* |
| **Not worn in 30–89 days** | **+5** | *"Ready for a rotation"* |
| **Worn in last 30 days** | **-25** | *"Recently worn"* |
| Matches active **Dan color** / **mood** / **type** filter | **+10** | *"Matches your filter"* |

### Step 3: Pick & Explain
- Sort descending by total score (tie-break: oldest `last_worn_at`, then alphabetical).
- Show **top 3–5 picks** with a **Shuffle** button and the top 1–2 plain-English reasons under each card.

---

## 7. Page Layout (Phone-First)

**4-tab bottom navigation bar** on mobile (top bar on desktop) + compact **Theme Switch** button in the header:

1. **Collection** (Home)
   - Search bar + horizontal scrollable filter chips (`Dan Color`, `Color`, `Type`, `Glitter`, `Season`, `Sort`).
   - 2–3 column square thumbnail grid on phones (4–5 columns on desktop) with "Load more" pagination.
   - Floating **+ Add** button.
2. **Pick for Me** (Recommendations)
   - Quick filter toggles (*Current Season*, *Upcoming Holiday*, *Dan Color only*, *Unworn only*).
   - Top 3–5 cards with photo, tags, plain-English reason, and **Wear this** button.
3. **History & Recap**
   - Summary cards at top (Manicures this month/year, Most worn brand, Unworn count, % Dan colors).
   - Timeline of past multi-polish manicures with roles (`base`, `topper`, etc.), photo, and notes.
4. **Settings / Tags & Import**
   - Theme switcher (`System` / `Light` / `Dark` / `Pastel` + sub-palette).
   - Manage custom tags & holidays.
   - CSV spreadsheet import tool.
   - Sign out.


---

## Update: Two-photo cards & visual polish
- **Two photos per polish:** `polishes.cover_thumb_url` / `cover_photo_url` = **nails** (used as the thumbnail); `bottle_thumb_url` / `bottle_photo_url` = **bottle** (new columns, migration `add_bottle_photo_columns`).
- Each collection card shows nails + bottle side by side, with a small **Add / Edit** button under each (uploads are compressed in-browser like all photos). The same buttons appear in the detail modal, and the Add form has an optional bottle photo field.
- Visual refresh: soft gradient backdrop, violet→pink accent gradient (brand, primary buttons, active chips, FAB), rounder cards with layered shadows, hover lift, fade-in animations (respecting reduced motion), focus rings, serif headings.

### Revision: card/detail split + UX audit
- Collection cards show **only the nails thumbnail** (no photo buttons). The **detail view** shows Nails + Bottle as two equal square photos with captions and Add/Edit buttons.
- UX fixes: search no longer loses focus while typing (focus/caret/scroll preserved across renders, search debounced 180 ms); Esc closes the detail view; page scroll locks behind it; detail opens as a bottom sheet on phones; no replayed animations on every re-render; larger touch targets; clearer empty states.

- **Flat emoji:** emoji render in Google's monochrome *Noto Emoji* font (via `@font-face` + `unicode-range` in `styles.css`), so they inherit text color (e.g. white on active chips) instead of using color emoji.
