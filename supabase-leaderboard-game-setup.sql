-- Snowballz leaderboard expansion
-- Run this in the Supabase SQL Editor AFTER supabase-chat-complete-setup.sql.
-- Adds per-game playtime rankings. Uses the existing play_sessions table and
-- deliberately does not reference the optional/previously-missing show_on_lb column.

create or replace function public.snowballz_leaderboard_game_playtime(p_game_id text)
returns table(rank bigint, username text, display_name text, total_seconds bigint)
language sql
stable
security definer
set search_path = public
as $$
  select
    row_number() over (order by sum(greatest(0, extract(epoch from
      (least(coalesce(ps.ended_at, now()), ps.started_at + interval '4 hours') - ps.started_at)))) desc) as rank,
    p.username,
    p.display_name,
    sum(greatest(0, extract(epoch from
      (least(coalesce(ps.ended_at, now()), ps.started_at + interval '4 hours') - ps.started_at))))::bigint as total_seconds
  from public.play_sessions ps
  join public.profiles p on p.id = ps.user_id
  where ps.started_at is not null
    and ps.game_id = p_game_id
  group by p.id, p.username, p.display_name
  order by total_seconds desc
  limit 100;
$$;

grant execute on function public.snowballz_leaderboard_game_playtime(text) to anon, authenticated;

 
-- Enable realtime delivery for direct messages and friend requests.
-- Existing public chat realtime setup remains unchanged.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='snowballz_dm_messages') then
      alter publication supabase_realtime add table public.snowballz_dm_messages;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='snowballz_friend_requests') then
      alter publication supabase_realtime add table public.snowballz_friend_requests;
    end if;
  else
    raise notice 'supabase_realtime publication is unavailable; realtime notifications are disabled.';
  end if;
end;
$$;
