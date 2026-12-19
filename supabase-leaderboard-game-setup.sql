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
