-- ════════════════════════════════════════════════════════════════════════════
-- DOO RONG (ดูโรง) — 001_init.sql
-- Schema for cinema layouts. Public READ-ONLY via RLS; writes restricted to admins
-- (JWT app_metadata.role = 'admin') or the service_role key (bypasses RLS).
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";

-- ── Helper: is the current JWT an admin? ────────────────────────────────────
create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

-- ── cinema_chains ───────────────────────────────────────────────────────────
create table if not exists public.cinema_chains (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique,
  display_name     text not null,
  placeholder_note text,
  created_at       timestamptz not null default now()
);

-- ── branches ────────────────────────────────────────────────────────────────
create table if not exists public.branches (
  id               uuid primary key default gen_random_uuid(),
  chain_id         uuid not null references public.cinema_chains(id) on delete cascade,
  slug             text not null,
  display_name     text not null,
  location_area    text,
  placeholder_note text,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  unique (chain_id, slug)
);
create index if not exists branches_chain_idx on public.branches(chain_id);

-- ── auditoriums ─────────────────────────────────────────────────────────────
create table if not exists public.auditoriums (
  id                      uuid primary key default gen_random_uuid(),
  branch_id               uuid not null references public.branches(id) on delete cascade,
  code                    text not null,
  display_name            text not null,
  screen_type             text not null default 'standard'
                            check (screen_type in ('standard', 'giant')),
  screen_width_m          numeric(6,2) not null check (screen_width_m > 0),
  screen_height_m         numeric(6,2) not null check (screen_height_m > 0),
  screen_curve_radius_m   numeric(7,2) check (screen_curve_radius_m is null or screen_curve_radius_m > 0),
  distance_to_first_row_m numeric(6,2) not null check (distance_to_first_row_m > 0),
  row_pitch_m             numeric(5,2) not null check (row_pitch_m between 0.8 and 2.5),
  riser_height_m          numeric(5,2) not null check (riser_height_m between 0 and 1),
  glb_model_url           text,
  model_config_json       jsonb,
  seat_layout_json        jsonb not null,
  sort_order              int not null default 0,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (branch_id, code)
);
create index if not exists auditoriums_branch_idx on public.auditoriums(branch_id);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists auditoriums_touch on public.auditoriums;
create trigger auditoriums_touch before update on public.auditoriums
  for each row execute function public.touch_updated_at();

-- ── seat_reviews (future phase — UI behind ENABLE_COMMUNITY_REVIEWS=false) ──
create table if not exists public.seat_reviews (
  id             uuid primary key default gen_random_uuid(),
  auditorium_id  uuid not null references public.auditoriums(id) on delete cascade,
  seat_code      text not null,
  rating         smallint not null check (rating between 1 and 5),
  photo_url      text,
  comment        text check (char_length(comment) <= 1000),
  created_at     timestamptz not null default now()
);
create index if not exists seat_reviews_aud_seat_idx on public.seat_reviews(auditorium_id, seat_code);

-- ════════════════════════════════════════════════════════════════════════════
-- Row Level Security
-- ════════════════════════════════════════════════════════════════════════════
alter table public.cinema_chains enable row level security;
alter table public.branches      enable row level security;
alter table public.auditoriums   enable row level security;
alter table public.seat_reviews  enable row level security;

create policy "public read chains"      on public.cinema_chains for select using (true);
create policy "public read branches"    on public.branches      for select using (is_active);
create policy "public read auditoriums" on public.auditoriums   for select using (true);
create policy "public read reviews"     on public.seat_reviews  for select using (true);

create policy "admin write chains" on public.cinema_chains
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write branches" on public.branches
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write auditoriums" on public.auditoriums
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write reviews" on public.seat_reviews
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
