-- Snowballz username/password accounts and cloud game saves
-- Run once in Supabase SQL Editor for project ltmdfhcbldhyahmranzy.

create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username));

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.game_saves to authenticated;

drop policy if exists "Users create their own profile" on public.profiles;
create policy "Users create their own profile"
  on public.profiles for insert to authenticated
  with check (id = auth.uid());

create or replace function public.snowballz_create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text;
begin
  v_username := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  if v_username !~ '^[a-z0-9_]{3,32}$' then
    raise exception 'Username must be 3-32 letters, numbers, or underscores.';
  end if;

  insert into public.profiles (id, username, display_name)
  values (new.id, v_username, v_username);

  return new;
end;
$$;

drop trigger if exists snowballz_auth_user_profile on auth.users;
create trigger snowballz_auth_user_profile
  after insert on auth.users
  for each row execute function public.snowballz_create_profile_for_auth_user();

-- Existing game_saves RLS policies are retained. Ensure the owner policies are present.
drop policy if exists "Users create own game saves" on public.game_saves;
create policy "Users create own game saves"
  on public.game_saves for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users read own game saves" on public.game_saves;
create policy "Users read own game saves"
  on public.game_saves for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users update own game saves" on public.game_saves;
create policy "Users update own game saves"
  on public.game_saves for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users delete own game saves" on public.game_saves;
create policy "Users delete own game saves"
  on public.game_saves for delete to authenticated
  using (user_id = auth.uid());
