-- ════════════════════════════════════════════════════════════════════════════
-- DOO RONG (ดูโรง) — 003_feedback_and_analytics.sql
-- User feedback inbox + privacy-friendly page visit analytics for /admin.
-- Public can INSERT; only service_role / admins can SELECT/UPDATE/DELETE.
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.feedback_messages (
  id               uuid primary key default gen_random_uuid(),
  category         text not null default 'suggestion'
                     check (category in ('bug', 'suggestion', 'theater_request', 'other')),
  auditorium_code  text,
  seat_code        text,
  rating           smallint check (rating is null or rating between 1 and 5),
  message          text not null check (char_length(message) between 2 and 2000),
  contact          text check (contact is null or char_length(contact) <= 200),
  user_agent       text,
  status           text not null default 'new'
                     check (status in ('new', 'reviewed', 'resolved')),
  created_at       timestamptz not null default now()
);
create index if not exists feedback_created_idx on public.feedback_messages(created_at desc);
create index if not exists feedback_status_idx  on public.feedback_messages(status);

create table if not exists public.page_visits (
  id               uuid primary key default gen_random_uuid(),
  path             text not null default '/',
  auditorium_code  text,
  device_type      text not null default 'desktop'
                     check (device_type in ('mobile', 'tablet', 'desktop')),
  referrer         text,
  visitor_hash     text,
  created_at       timestamptz not null default now()
);
create index if not exists page_visits_created_idx on public.page_visits(created_at desc);
create index if not exists page_visits_hash_idx    on public.page_visits(visitor_hash);

-- ── Row Level Security ──────────────────────────────────────────────────────
alter table public.feedback_messages enable row level security;
alter table public.page_visits       enable row level security;

-- Public can submit feedback and visit pings; NO public read/update/delete
create policy "public insert feedback" on public.feedback_messages
  for insert with check (true);

create policy "public insert visits" on public.page_visits
  for insert with check (true);

create policy "admin manage feedback" on public.feedback_messages
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin read visits" on public.page_visits
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
