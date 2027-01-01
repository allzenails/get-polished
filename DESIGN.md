# Get Polished — Requirements & Design Document

A personal, phone-first web app for organizing a nail polish collection with photos, tracking manicures, and getting smart recommendations on what to wear next — built strictly for **$0/month with no credit card required**.

---

## 1. Tech Stack at a Glance

| Part | Tool | Why |
| :--- | :--- | :--- |
| **Hosting** | Render Static Site | Free, always-on, zero cold starts, auto-deploys from GitHub. |
| **Frontend** | Lightweight HTML / CSS / JS (or Vite + vanilla JS / Preact) | Fast on phones, tiny bundle, no heavy frameworks. |
| **Database** | Supabase Postgres (Free Tier) | Structured tables for polishes, photos, tags, and wear history. |
| **Login / Security** | Supabase Auth + Row Level Security (RLS) | Only you can add/edit/delete; optional read-only public share link later. |
| **Photo Storage** | Supabase Storage (Free Tier, 1 GB) | Simple bucket storage with browser-side compression to fit thousands of photos. |
| **Smart Logic** | Plain JS filters & scoring | Instant, predictable, zero AI/API costs. |

---

## 2. Core Features

### MVP (Phase 1 — Build First)
1. **Owner Login**
   - Simple email + password sign-in via Supabase Auth.
   - All write actions (add/edit/delete polish, upload photos, log wear) require your login.
2. **Polish Collection Library**
   - Visual grid of bottle/swatch photos with lazy loading (`loading="lazy"`).
   - Quick search by name, brand, or notes.
   - Filter chips for color, type/finish, glitter size, "Dan color", season, holiday, and status (active / destashed / wishlist).
   - Sort by: Recently added, Name, Brand, Most worn, Least recently worn, Never worn.
3. **Add / Edit Polish**
   - Upload one or more photos directly from your phone camera or photo library.
   - Automatically compress & resize photos in the browser before uploading.
   - Pick a cover photo for the grid.
4. **Wear History & Recap**
   - One-tap **"Wear this now"** button on any polish (saves today's date, optional notes/photo/combo).
   - Chronological wear log (timeline / calendar-style list).
   - Simple **Recap** view: total manicures this month/year, most-worn colors/brands, "unworn gems" count, and how many "Dan colors" you wore.
5. **Smart Recommendations ("What should I wear?")**
   - Deterministic, rule-based scorer that suggests top 3–5 polishes based on:
     - Current season & upcoming holiday
     - Least-recently-used / never worn
     - Optional user filters (e.g., "Dan color only", "magnetic only", "mood: cozy")
   - Shows a short **plain-English reason** for each pick (e.g., *"Matches Winter + New Year's • Never worn yet"*).

### Nice-to-Have Later (Phase 2)
- **Optional read-only sharing:** Toggle specific collections or the whole library to a public read-only view (with RLS allowing `SELECT` only when enabled, and hiding private notes).
- **Manicure combos / layering:** Tag a wear entry with multiple polishes (e.g., base color + magnetic topper + matte top coat).
- **Backup / Export:** One-click CSV/JSON export of your collection and wear history.

---

## 3. Recommended Fields & Tags

### Required / Mentioned Fields
| Field | Type | Examples |
| :--- | :--- | :--- |
| **Name** | Text | *Velvet Midnight*, *Sugar Plum* |
| **Colors** | Multi-select tags | Red, Pink, Coral, Orange, Yellow, Green, Teal, Blue, Purple, Neutral/Nude, Brown, Black, White, Gray, Gold, Silver, Rose Gold, Multichrome |
| **Types / Special Effects** | Multi-select tags | Creme, Sheer/Jelly, Shimmer, Pearl, Metallic, Foil, Glitter, Flakie, Holographic (Linear/Scattered), Magnetic, Thermal, Solar, Glow-in-the-Dark, Crackle, Topper, Matte |
| **Glitter Size** | Single choice | None, Micro/Dust, Fine, Medium, Chunky, Mixed |
| **Dan Color** | Yes/No toggle | Quick filter for Dan's favorites |

### Recommended Extra Fields
| Field | Type | Why It Helps |
| :--- | :--- | :--- |
| **Brand** | Text / dropdown | Easy grouping and recap stats (e.g., *ILNP*, *Mooncat*, *Holo Taco*, *OPI*). |
| **Opacity / Coats** | Single choice | `1 coat`, `2 coats`, `3+ coats`, `Sheer / Topper` — helps plan quick vs. patient manicures. |
| **Undertone / Depth** | Single choice | `Cool`, `Warm`, `Neutral` and `Light`, `Medium`, `Dark` — great for seasonal picks. |
| **Finish** | Single choice | `Glossy`, `Matte`, `Satin`, `Textured/Sand`. |
| **Seasons** | Multi-select tags | `Spring`, `Summer`, `Fall`, `Winter`, `All-Season`. |
| **Holidays / Occasions** | Multi-select tags | `New Year's`, `Valentine's Day`, `St. Patrick's`, `Easter`, `4th of July`, `Halloween`, `Thanksgiving`, `Christmas/Winter Holidays`, `Birthday`, `Vacation`, `Date Night`, `Everyday`. |
| **Mood / Vibe** | Multi-select tags | `Cozy`, `Bold`, `Subtle/Clean`, `Playful`, `Edgy`, `Glam`, `Spooky`, `Festive`. |
| **Collection Status** | Single choice | `In Collection` (default), `Wishlist`, `Low / Almost Empty`, `Destashed`. |
| **Notes** | Short text | Formula quirks, staining warning, best pairing, or where you bought it. |

---

## 4. Database Schema (Supabase Postgres)

Using simple, beginner-friendly tables with Row Level Security (RLS) enabled on every table.

### `polishes`
Stores one row per bottle in your collection.

| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` (PK) | Auto-generated |
| `owner_id` | `uuid` | Links to `auth.users(id)` |
| `name` | `text` | Required |
| `brand` | `text` | Optional |
| `colors` | `text[]` | Array of color tags (e.g. `['purple', 'silver']`) |
| `types` | `text[]` | Array of types (e.g. `['magnetic', 'shimmer']`) |
| `glitter_size` | `text` | `none`, `micro`, `fine`, `medium`, `chunky`, `mixed` |
| `is_dan_color` | `boolean` | Default `false` |
| `finish` | `text` | `glossy`, `matte`, `satin`, `textured` |
| `opacity` | `text` | `1 coat`, `2 coats`, `3+ coats`, `sheer/topper` |
| `depth` | `text` | `light`, `medium`, `dark` |
| `undertone` | `text` | `warm`, `cool`, `neutral` |
| `seasons` | `text[]` | Array of season tags |
| `holidays` | `text[]` | Array of holiday/occasion tags |
| `moods` | `text[]` | Array of mood tags |
| `status` | `text` | `owned`, `wishlist`, `low`, `destashed` (default `owned`) |
| `notes` | `text` | Optional personal notes |
| `cover_photo_url` | `text` | Cached URL of the main photo for fast grid loading |
| `last_worn_at` | `date` | Optional shortcut updated when logging a wear |
| `wear_count` | `integer` | Optional shortcut counter for fast sorting |
| `created_at` | `timestamptz` | Auto timestamp |
| `updated_at` | `timestamptz` | Auto timestamp |

### `polish_photos`
Supports multiple photos per polish (bottle shot, swatch stick, nail selfie, magnetic/thermal shift).

| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` (PK) | Auto-generated |
| `owner_id` | `uuid` | Links to `auth.users(id)` |
| `polish_id` | `uuid` (FK) | References `polishes(id)` (`ON DELETE CASCADE`) |
| `storage_path` | `text` | Path in Supabase Storage bucket (e.g., `owner_id/polish_id/abc.webp`) |
| `public_url` | `text` | Display URL |
| `caption` | `text` | Optional (e.g., *"2 coats, unmagnetized"*, *"cold state"*) |
| `is_cover` | `boolean` | Default `false` |
| `created_at` | `timestamptz` | Auto timestamp |

### `wear_logs`
Tracks every time you wear a polish.

| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | `uuid` (PK) | Auto-generated |
| `owner_id` | `uuid` | Links to `auth.users(id)` |
| `polish_id` | `uuid` (FK) | References `polishes(id)` (`ON DELETE CASCADE`) |
| `worn_date` | `date` | Required (defaults to today) |
| `coats` | `smallint` | Optional |
| `rating` | `smallint` | Optional 1–5 |
| `notes` | `text` | Optional (e.g., *"lasted 6 days, chipped index"*) |
| `photo_url` | `text` | Optional mani selfie |
| `created_at` | `timestamptz` | Auto timestamp |

### Security (RLS Policies)
- **Private mode (default):** Only `auth.uid() = owner_id` can `SELECT`, `INSERT`, `UPDATE`, or `DELETE` rows in all three tables.
- **Optional read-only share later:** Add a separate `share_settings` table or column and allow public `SELECT` on non-private fields only when sharing is turned on.

---

## 5. Photo Upload & Compression Flow

To stay comfortably inside Supabase's **1 GB free storage** while keeping the app snappy on mobile data:

1. User taps **Add Photo** on their phone (`<input type="file" accept="image/*">`).
2. JavaScript loads the image into an off-screen `<canvas>`.
3. Resize proportionally so the **longest side is max 1000–1200 px**.
4. Export as **WebP** at ~**75–80% quality** (falling back to JPEG if a browser doesn't support WebP encoding).
   - A typical 3–5 MB phone photo shrinks to roughly **80–180 KB**.
   - At ~150 KB average, **1 GB holds ~6,500+ photos**.
5. Upload the compressed blob to the `polish-photos` Supabase Storage bucket.
6. Save the metadata row in `polish_photos`.
7. In the collection grid, render images with `loading="lazy"` and fixed aspect-ratio boxes so scrolling stays smooth without layout jumps.

---

## 6. Recommendation Rules ("What Should I Wear?")

All recommendations run locally in plain JavaScript — instant, transparent, and free.

### Step 1: Filter Candidates
- Start with `status = 'owned'` (exclude `wishlist` and `destashed`).
- Apply any filters the user toggled (e.g., "Dan color only", specific color/type/glitter size, mood).

### Step 2: Score Each Polish (Deterministic Points)
| Rule | Points | Explanation shown to user |
| :--- | :---: | :--- |
| Matches **upcoming holiday** (within next 21 days) | **+30** | *"Great for Valentine's Day"* |
| Matches **current season** | **+20** | *"Matches Winter"* |
| Matches **`All-Season`** | **+5** | *"All-season favorite"* |
| **Never worn** yet | **+25** | *"Never worn yet!"* |
| **Not worn in 180+ days** | **+20** | *"Unworn in 6+ months"* |
| **Not worn in 90–179 days** | **+12** | *"Haven't worn in a while"* |
| **Not worn in 30–89 days** | **+5** | *"Ready for a rotation"* |
| **Worn in last 30 days** | **-25** | *"Recently worn"* |
| Matches user's chosen **Dan color** / **mood** / **type** filter | **+10** | *"Matches your filter"* |

### Step 3: Pick & Explain
- Sort descending by total score (tie-break: oldest `last_worn_at`, then alphabetical).
- Display the **top 3–5 picks** with a **Shuffle** button (randomly rotates among the top-scoring pool so it doesn't feel repetitive).
- Include the top 1–2 matched reasons under each card.

---

## 7. Page Layout (Phone-First)

Simple **4-tab bottom navigation bar** on mobile (top bar on desktop):

1. **Collection** (Home)
   - Search bar + horizontal scrollable filter chips (`Dan Color`, `Color`, `Type`, `Glitter`, `Season`, `Sort`).
   - 2-column photo grid on phones (3–4 columns on tablets/desktop).
   - Floating **+ Add** button.
2. **Pick for Me** (Recommendations)
   - Quick mood/filter toggles (*Current Season*, *Upcoming Holiday*, *Dan Color only*, *Unworn only*).
   - Large cards for top 3–5 picks with cover photo, tags, plain-English reason, and a **Wear this** button.
3. **History & Recap**
   - Summary cards at top (Total manicures this month/year, Most worn brand, Unworn polishes left, % Dan colors).
   - Timeline list of past manicures with photo, date, polish name, and notes.
4. **Polish Detail / Add & Edit** (Drawer or dedicated view)
   - Swipeable photo gallery (bottle, swatch, nail photos).
   - All tags displayed as clean pills.
   - Big **Wear this now** button.
   - **Edit** and **Delete** buttons.

---

## 8. Build Roadmap (Suggested Order)

1. Set up Supabase project (tables, Storage bucket, RLS policies).
2. Scaffold lightweight frontend + Render Static Site config.
3. Build Auth (login/logout) + Collection grid + Add/Edit with photo compression.
4. Add Wear History logging + Recap stats.
5. Add Rule-Based Recommendations ("Pick for Me").
6. Polish mobile UX & optionally add read-only sharing later.
