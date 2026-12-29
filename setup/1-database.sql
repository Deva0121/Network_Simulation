-- LabWire accounts and approval. Paste into Supabase, SQL Editor, and press Run. Safe to run again.
-- The browser is never trusted: every rule below is enforced here, in the database.

create schema if not exists private;

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text not null default '',
  reason      text not null default '',
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references auth.users (id) on delete set null
);

-- Every new account starts as pending. What people type at sign-up can only fill in their name and reason.
create or replace function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, reason)
  values (new.id, coalesce(new.email, ''),
          left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80),
          left(coalesce(new.raw_user_meta_data ->> 'reason', ''), 300))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists labwire_new_user on auth.users;
create trigger labwire_new_user after insert on auth.users for each row execute function private.on_new_user();

-- A changed email address needs a fresh approval, unless the person is an administrator.
create or replace function private.on_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
     set email = coalesce(new.email, ''),
         status = case when is_admin then status else 'pending' end
   where id = new.id;
  return new;
end $$;
drop trigger if exists labwire_email_change on auth.users;
create trigger labwire_email_change after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function private.on_email_change();

-- Accounts that already existed before this script ran.
insert into public.profiles (id, email) select id, coalesce(email, '') from auth.users on conflict (id) do nothing;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and is_admin and status = 'approved')
$$;

-- People may read their own row. Administrators may read all. Nobody may write directly.
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
drop policy if exists "read own profile or all as admin" on public.profiles;
create policy "read own profile or all as admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

-- The only way to change someone's access.
create or replace function public.decide_access(p_user uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only an administrator can do this.' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('approved', 'rejected', 'pending') then raise exception 'Unknown status.' using errcode = '22023'; end if;
  if exists (select 1 from public.profiles where id = p_user and is_admin) then raise exception 'An administrator''s access cannot be changed here.' using errcode = '42501'; end if;
  update public.profiles set status = p_status, decided_at = now(), decided_by = (select auth.uid()) where id = p_user;
  if not found then raise exception 'That account no longer exists.' using errcode = 'P0002'; end if;
end $$;

revoke all on function private.on_new_user(), private.on_email_change(), private.is_admin() from public, anon, authenticated;
revoke all on function public.decide_access(uuid, text) from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function public.decide_access(uuid, text) to authenticated;
