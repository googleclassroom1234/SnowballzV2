-- Snowballz badge catalog, assignments, and permission gates.
-- Applied to Supabase project ltmdfhcbldhyahmranzy.

create table if not exists public.snowballz_badge_catalog (
  badge_key text primary key,
  label text not null check (char_length(trim(label)) between 1 and 40),
  category text not null check (category in ('Staff','Community','Achievements','Special','Custom')),
  color text not null default '#75b7ff' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  permission text,
  is_custom boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.snowballz_user_badges (
  user_id uuid not null references auth.users(id) on delete cascade,
  badge_key text not null references public.snowballz_badge_catalog(badge_key) on delete cascade,
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key(user_id,badge_key)
);
alter table public.snowballz_badge_catalog enable row level security;
alter table public.snowballz_user_badges enable row level security;
grant select on public.snowballz_badge_catalog to anon, authenticated;
grant select on public.snowballz_user_badges to anon, authenticated;
drop policy if exists "Badge catalog is publicly readable" on public.snowballz_badge_catalog;
create policy "Badge catalog is publicly readable" on public.snowballz_badge_catalog for select to anon, authenticated using (true);
drop policy if exists "User badges are publicly readable" on public.snowballz_user_badges;
create policy "User badges are publicly readable" on public.snowballz_user_badges for select to anon, authenticated using (true);

insert into public.snowballz_badge_catalog(badge_key,label,category,color,permission) values
('owner','Owner','Staff','#e8bd75','all'),('admin','Admin','Staff','#ef7181','all'),
('moderator','Moderator','Staff','#75b7ff','chat_moderation'),('developer','Developer','Staff','#a78bfa','developer_tools'),
('support','Support','Staff','#66d6a1','support_tools'),('vip','VIP','Community','#f5c65d',null),
('og','OG','Community','#e8bd75',null),('tester','Tester','Community','#75b7ff',null),
('beta','Beta','Community','#a78bfa',null),('verified','Verified','Community','#66d6a1',null),
('booster','Booster','Community','#f08bc2',null),('first_steps','First Steps','Achievements','#75b7ff',null),
('gamer','Gamer','Achievements','#66d6a1',null),('dedicated','Dedicated','Achievements','#e8bd75',null),
('legend','Legend','Achievements','#f5c65d',null),('social','Social','Achievements','#75b7ff',null),
('veteran','Veteran','Achievements','#a78bfa',null),('event_winner','Event Winner','Special','#f5c65d',null),
('giveaway_winner','Giveaway Winner','Special','#f08bc2',null),('bug_hunter','Bug Hunter','Special','#66d6a1',null),
('contributor','Contributor','Special','#75b7ff',null),('founding_member','Founding Member','Special','#e8bd75',null),
('snowballz_official','Snowballz Official','Special','#75b7ff',null)
on conflict (badge_key) do update set label=excluded.label,category=excluded.category,color=excluded.color,permission=excluded.permission;

create or replace function public.snowballz_has_permission(p_permission text)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists (
    select 1 from public.snowballz_user_badges ub
    join public.snowballz_badge_catalog bc on bc.badge_key=ub.badge_key
    where ub.user_id=auth.uid() and (bc.permission='all' or bc.permission=p_permission)
  ) or (p_permission='all' and exists (
    select 1 from public.profiles p where p.id=auth.uid() and lower(p.username)='king'
  ));
$$;
revoke all on function public.snowballz_has_permission(text) from public;
grant execute on function public.snowballz_has_permission(text) to authenticated;

create or replace function public.snowballz_is_admin()
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select public.snowballz_has_permission('all')
     or exists (select 1 from public.profiles p where p.id=auth.uid() and lower(p.username)='king');
$$;
revoke all on function public.snowballz_is_admin() from public;
grant execute on function public.snowballz_is_admin() to authenticated;

create or replace function public.snowballz_assign_badge(p_user_id uuid,p_badge_key text,p_grant boolean default true)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.snowballz_is_admin() then raise exception 'You do not have permission to manage badges.'; end if;
  if p_badge_key='owner' and not exists(select 1 from public.profiles where id=auth.uid() and lower(username)='king') then
    raise exception 'Only the existing Owner account can assign the Owner badge.';
  end if;
  if p_badge_key='owner' and not p_grant and exists(select 1 from public.profiles where id=p_user_id and lower(username)='king') then
    raise exception 'The existing King account must retain its Owner badge.';
  end if;
  if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'Account not found.'; end if;
  if not exists(select 1 from public.snowballz_badge_catalog where badge_key=p_badge_key) then raise exception 'Badge not found.'; end if;
  if p_grant then
    insert into public.snowballz_user_badges(user_id,badge_key,granted_by) values(p_user_id,p_badge_key,auth.uid())
    on conflict(user_id,badge_key) do nothing;
  else
    delete from public.snowballz_user_badges where user_id=p_user_id and badge_key=p_badge_key;
  end if;
  return true;
end;
$$;
revoke all on function public.snowballz_assign_badge(uuid,text,boolean) from public;
grant execute on function public.snowballz_assign_badge(uuid,text,boolean) to authenticated;

create or replace function public.snowballz_create_custom_badge(p_label text,p_color text,p_user_id uuid default null)
returns text language plpgsql security definer set search_path=public,pg_temp as $$
declare v_key text;
begin
  if not public.snowballz_is_admin() then raise exception 'You do not have permission to create badges.'; end if;
  if length(trim(coalesce(p_label,'')))<1 or length(trim(p_label))>40 then raise exception 'Badge names must be 1-40 characters.'; end if;
  if coalesce(p_color,'') !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'Choose a valid hex color.'; end if;
  v_key := 'custom_' || substr(md5(lower(trim(p_label)) || clock_timestamp()::text),1,16);
  insert into public.snowballz_badge_catalog(badge_key,label,category,color,is_custom)
  values(v_key,trim(p_label),'Custom',p_color,true);
  if p_user_id is not null then perform public.snowballz_assign_badge(p_user_id,v_key,true); end if;
  return v_key;
end;
$$;
revoke all on function public.snowballz_create_custom_badge(text,text,uuid) from public;
grant execute on function public.snowballz_create_custom_badge(text,text,uuid) to authenticated;

-- Existing King account retains permanent Owner status.
insert into public.snowballz_user_badges(user_id,badge_key)
select id,'owner' from public.profiles where lower(username)='king'
on conflict(user_id,badge_key) do nothing;

-- Keep the legacy role table in sync so older RLS policies also recognize staff.
insert into public.user_roles(user_id, role)
select id, 'admin' from public.profiles where lower(username)='king'
on conflict (user_id) do update set role='admin';

-- The Owner badge is reserved for the existing King account.
delete from public.snowballz_user_badges ub
using public.profiles p
where ub.user_id=p.id and lower(p.username)<>'king' and ub.badge_key='owner';

-- Keep older policies that call is_admin() aligned with badge-based permissions.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = 'admin'
  ) or public.snowballz_is_admin();
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
