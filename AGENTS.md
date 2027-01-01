# Project Instructions — Get Polished (Nail Polish Organizer & Tracker)

These standing rules apply to all planning, code, and tooling decisions in this repository.

## Core Constraints
- **Audience:** Personal use first (single owner). Optional read-only sharing later.
- **Cost:** Strictly $0/month with **no credit card required** (avoid services that require a card on file, such as Cloudflare R2).
- **Hosting:** Render Static Site (free, always-on, zero cold start, deployed from GitHub).
- **Frontend:** Lightweight HTML / CSS / JS (or Vite + vanilla JS / Preact). Zero heavy UI frameworks.
- **Backend / DB / Auth / Storage:** Supabase Free Tier (Postgres, Auth for owner-only login with Row Level Security / RLS, 1 GB Storage).
- **Photos:** Compress and resize in the browser before uploading (max ~1000–1200 px wide, WebP/JPEG ~75–80% quality) + lazy-load thumbnails (`loading="lazy"`).
- **Smart Logic:** Fast, deterministic rule-based filters and scoring (no AI/API costs).
- **UX & Style:** Phone-first regular mobile-friendly website (no PWA complexity). Explain decisions in plain, beginner-friendly language without bloat.

## Working Guidelines
- Keep code simple, readable, and easy to maintain by one person.
- Never commit secrets or Supabase service-role keys. Only the public Supabase URL and anon/publishable key belong in the frontend, protected by strict RLS policies.
- Prefer plain browser APIs (Canvas for image resizing, `fetch`, CSS Grid/Flexbox) over extra npm dependencies.
- Keep `DESIGN.md` updated when core features, schema, or recommendation rules change.
- Always commit and push `DESIGN.md` and any files created or updated for this project to its GitHub repository so everything stays synced.
