-- Snowballz V2 live database verification
-- Run this in the SQL Editor for project ltmdfhcbldhyahmranzy AFTER
-- supabase-setup.sql, admin-setup.sql, and supabase-chat-complete-setup.sql.
-- This is read-only. Copy the result grid back into ChatGPT if any row says MISSING.

with checks(check_name, object_exists, detail) as (
  select 'public chat messages table', to_regclass('public.snowballz_chat_messages') is not null,
         coalesce(to_regclass('public.snowballz_chat_messages')::text, 'MISSING')
  union all
  select 'chat members table', to_regclass('public.snowballz_chat_members') is not null,
         coalesce(to_regclass('public.snowballz_chat_members')::text, 'MISSING')
  union all
  select 'friend requests table', to_regclass('public.snowballz_friend_requests') is not null,
         coalesce(to_regclass('public.snowballz_friend_requests')::text, 'MISSING')
  union all
  select 'friendships table', to_regclass('public.snowballz_friendships') is not null,
         coalesce(to_regclass('public.snowballz_friendships')::text, 'MISSING')
  union all
  select 'direct messages table', to_regclass('public.snowballz_dm_messages') is not null,
         coalesce(to_regclass('public.snowballz_dm_messages')::text, 'MISSING')
  union all
  select 'play sessions table', to_regclass('public.play_sessions') is not null,
         coalesce(to_regclass('public.play_sessions')::text, 'MISSING')
  union all
  select 'ensure chat member RPC', to_regprocedure('public.snowballz_ensure_chat_member()') is not null,
         coalesce(to_regprocedure('public.snowballz_ensure_chat_member()')::text, 'MISSING')
  union all
  select 'DM read receipt RPC', to_regprocedure('public.snowballz_mark_dms_read(bigint)') is not null,
         coalesce(to_regprocedure('public.snowballz_mark_dms_read(bigint)')::text, 'MISSING')
  union all
  select 'all-time leaderboard RPC', to_regprocedure('public.snowballz_leaderboard_playtime()') is not null,
         coalesce(to_regprocedure('public.snowballz_leaderboard_playtime()')::text, 'MISSING')
  union all
  select 'weekly leaderboard RPC', to_regprocedure('public.snowballz_leaderboard_weekly_playtime()') is not null,
         coalesce(to_regprocedure('public.snowballz_leaderboard_weekly_playtime()')::text, 'MISSING')
  union all
  select 'per-game leaderboard RPC', to_regprocedure('public.snowballz_leaderboard_game_playtime(text)') is not null,
         coalesce(to_regprocedure('public.snowballz_leaderboard_game_playtime(text)')::text, 'MISSING')
)
select check_name, case when object_exists then 'OK' else 'MISSING' end as status, detail
from checks
order by check_name;

-- Data counts (zero is valid; these help distinguish empty tables from missing tables).
select 'public chat messages' as metric, count(*)::bigint as row_count from public.snowballz_chat_messages
union all
select 'chat members', count(*)::bigint from public.snowballz_chat_members
union all
select 'play sessions', count(*)::bigint from public.play_sessions
union all
select 'profiles', count(*)::bigint from public.profiles;

-- RPC smoke tests. These should run without errors even when there are no sessions yet.
select * from public.snowballz_leaderboard_playtime();
select * from public.snowballz_leaderboard_weekly_playtime();
