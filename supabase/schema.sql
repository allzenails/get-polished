-- Get Polished — Supabase Database Schema & RLS Policies
-- Run this entire script in the Supabase Dashboard -> SQL Editor.

-- 1. Polishes table
create table if not exists public.polishes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  brand text default '',
  colors text[] default '{}',
  types text[] default '{}',
  glitter_size text default 'none',
  is_dan_color boolean default false,
  is_magnetic boolean default false,
  finish text default 'glossy',
  opacity text default '2 coats',
  depth text default '',
  undertone text default '',
  seasons text[] default '{}',
  holidays text[] default '{}',
  moods text[] default '{}',
  status text default 'owned' check (status in ('owned', 'wishlist', 'low', 'destashed')),
  notes text default '',
  cover_thumb_url text,
  cover_photo_url text,
  bottle_thumb_url text,
  bottle_photo_url text,
  last_worn_at date,
  wear_count integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_polishes_owner on public.polishes(owner_id);
create index if not exists idx_polishes_brand_name on public.polishes(owner_id, lower(brand), lower(name));
create index if not exists idx_polishes_status on public.polishes(owner_id, status);

-- 2. Polish photos (supports multiple photos per bottle, 2 WebP sizes each)
create table if not exists public.polish_photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  polish_id uuid not null references public.polishes(id) on delete cascade,
  thumb_path text not null,
  thumb_url text not null,
  full_path text not null,
  full_url text not null,
  caption text default '',
  is_cover boolean default false,
  created_at timestamptz default now()
);

create index if not exists idx_polish_photos_polish on public.polish_photos(polish_id);

-- 3. Wear logs (one entry per manicure)
create table if not exists public.wear_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  worn_date date not null default current_date,
  rating numeric(3,1) check (rating >= 0 and rating <= 10),
  notes text default '',
  photo_thumb_url text,
  photo_full_url text,
  created_at timestamptz default now()
);

create index if not exists idx_wear_logs_owner_date on public.wear_logs(owner_id, worn_date desc);

-- 4. Multi-polish combos join table
create table if not exists public.wear_log_polishes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  wear_log_id uuid not null references public.wear_logs(id) on delete cascade,
  polish_id uuid not null references public.polishes(id) on delete cascade,
  role text default 'full_hand' check (role in ('full_hand', 'base', 'accent', 'topper', 'top_coat')),
  coats smallint
);

create index if not exists idx_wear_log_polishes_log on public.wear_log_polishes(wear_log_id);
create index if not exists idx_wear_log_polishes_polish on public.wear_log_polishes(polish_id);

-- 5. Custom tags & holidays
create table if not exists public.custom_tags (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('color', 'type', 'mood', 'holiday', 'occasion')),
  label text not null,
  month_day text, -- optional 'MM-DD' for holiday recommendation scoring
  created_at timestamptz default now()
);

create index if not exists idx_custom_tags_owner on public.custom_tags(owner_id, category);

-- 6. Enable Row Level Security (RLS) on every table
alter table public.polishes enable row level security;
alter table public.polish_photos enable row level security;
alter table public.wear_logs enable row level security;
alter table public.wear_log_polishes enable row level security;
alter table public.custom_tags enable row level security;

-- Owner-only policies (private mode)
create policy "owner_all_polishes" on public.polishes
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "owner_all_polish_photos" on public.polish_photos
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "owner_all_wear_logs" on public.wear_logs
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "owner_all_wear_log_polishes" on public.wear_log_polishes
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "owner_all_custom_tags" on public.custom_tags
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- 7. Updated-at trigger for polishes
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_polishes_updated_at on public.polishes;
create trigger trg_polishes_updated_at
  before update on public.polishes
  for each row execute function public.set_updated_at();

-- 8. Storage bucket setup (run in SQL editor or create 'polish-photos' manually in Storage UI)
insert into storage.buckets (id, name, public)
values ('polish-photos', 'polish-photos', true)
on conflict (id) do nothing;

-- Only owner can upload/delete inside their own folder: <owner_id>/...
create policy "owner_upload_photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'polish-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "owner_delete_photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'polish-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "public_read_photos" on storage.objects
  for select using (bucket_id = 'polish-photos');
