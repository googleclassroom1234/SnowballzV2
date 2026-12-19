-- Snowballz server announcements and scheduled events
-- Run once in the Supabase SQL Editor for project ltmdfhcbldhyahmranzy.
-- Writes are restricted by RLS to the existing King admin account.

create table if not exists public.snowballz_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  message text not null check (char_length(trim(message)) between 1 and 2000),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists snowballz_announcements_active_created_idx
  on public.snowballz_announcements (is_active, created_at desc);

create table if not exists public.snowballz_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null check (char_length(trim(description)) between 1 and 2000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint snowballz_events_valid_window check (ends_at > starts_at)
);
create index if not exists snowballz_events_active_window_idx
  on public.snowballz_events (is_active, starts_at, ends_at);

alter table public.snowballz_announcements enable row level security;
alter table public.snowballz_events enable row level security;

grant select on public.snowballz_announcements to anon, authenticated;
grant insert, update, delete on public.snowballz_announcements to authenticated;
grant select on public.snowballz_events to anon, authenticated;
grant insert, update, delete on public.snowballz_events to authenticated;

drop policy if exists "Public read active Snowballz announcements" on public.snowballz_announcements;
create policy "Public read active Snowballz announcements"
  on public.snowballz_announcements for select to anon, authenticated
  using (is_active);
drop policy if exists "King can view all Snowballz announcements" on public.snowballz_announcements;
create policy "King can view all Snowballz announcements"
  on public.snowballz_announcements for select to authenticated
  using (public.snowballz_is_admin());

drop policy if exists "King manages Snowballz announcements" on public.snowballz_announcements;
create policy "King manages Snowballz announcements"
  on public.snowballz_announcements for all to authenticated
  using (public.snowballz_is_admin())
  with check (public.snowballz_is_admin());

drop policy if exists "Public read active Snowballz events" on public.snowballz_events;
create policy "Public read active Snowballz events"
  on public.snowballz_events for select to anon, authenticated
  using (is_active);
drop policy if exists "King can view all Snowballz events" on public.snowballz_events;
create policy "King can view all Snowballz events"
  on public.snowballz_events for select to authenticated
  using (public.snowballz_is_admin());

drop policy if exists "King manages Snowballz events" on public.snowballz_events;
create policy "King manages Snowballz events"
  on public.snowballz_events for all to authenticated
  using (public.snowballz_is_admin())
  with check (public.snowballz_is_admin());

-- Live updates for open Snowballz pages. Ignore if already published.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='snowballz_announcements') then
      alter publication supabase_realtime add table public.snowballz_announcements;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='snowballz_events') then
      alter publication supabase_realtime add table public.snowballz_events;
    end if;
  end if;
end $$;
