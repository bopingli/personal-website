-- design.boping.li boards, kept in the same Supabase project as life.boping.li.
-- Run in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
--
-- Nobody can read or write these tables directly. Everything goes through the functions below:
-- visitors (no passphrase) only ever get boards marked "shown" and the images those boards use;
-- the owner's passphrase is checked with public.check_pass(), the same one life.boping.li uses.

create table if not exists public.design_boards (
  id text primary key,
  name text not null default 'Board',
  shown boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  thumb text,
  updated_at timestamptz not null default now()
);
alter table public.design_boards enable row level security;
revoke all on public.design_boards from anon, authenticated;

create table if not exists public.design_images (
  id text primary key,
  data text not null,
  created_at timestamptz not null default now()
);
alter table public.design_images enable row level security;
revoke all on public.design_images from anon, authenticated;

create or replace function public.design_ok(pass text) returns boolean
language sql security definer set search_path = public, extensions as $$
  select coalesce(pass, '') <> '' and public.check_pass(pass);
$$;

-- the board list (no drawing data): everything for the owner, shown boards for everyone else
create or replace function public.design_list(pass text)
returns table (id text, name text, shown boolean, thumb text, updated_at timestamptz)
language plpgsql security definer set search_path = public, extensions as $$
declare ok boolean := public.design_ok(pass);
begin
  return query select b.id, b.name, b.shown, b.thumb, b.updated_at
    from public.design_boards b where b.shown or ok order by b.updated_at desc;
end $$;

create or replace function public.design_get(pass text, bid text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare b public.design_boards;
begin
  select * into b from public.design_boards where id = bid;
  if not found then return null; end if;
  if not b.shown and not public.design_ok(pass) then return null; end if;
  return jsonb_build_object('id', b.id, 'name', b.name, 'shown', b.shown, 'data', b.data, 'updated_at', b.updated_at);
end $$;

-- images: the owner gets any; visitors only those placed on a shown board
create or replace function public.design_images_get(pass text, ids text[])
returns table (id text, data text)
language plpgsql security definer set search_path = public, extensions as $$
declare ok boolean := public.design_ok(pass);
begin
  return query select i.id, i.data from public.design_images i
    where i.id = any(ids) and (ok or exists (
      select 1 from public.design_boards b
      where b.shown and b.data -> 'items' @> jsonb_build_array(jsonb_build_object('src', i.id))));
end $$;

-- save a whole board; returns the new updated_at, or null if the passphrase is wrong
create or replace function public.design_save(pass text, bid text, bname text, bshown boolean, bdata jsonb, bthumb text)
returns timestamptz
language plpgsql security definer set search_path = public, extensions as $$
declare t timestamptz := clock_timestamp();
begin
  if not public.design_ok(pass) then return null; end if;
  insert into public.design_boards (id, name, shown, data, thumb, updated_at)
  values (bid, coalesce(nullif(bname, ''), 'Board'), coalesce(bshown, false), bdata, bthumb, t)
  on conflict (id) do update set name = excluded.name, shown = excluded.shown, data = excluded.data,
    thumb = coalesce(excluded.thumb, public.design_boards.thumb), updated_at = t;
  return t;
end $$;

create or replace function public.design_delete(pass text, bid text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.design_ok(pass) then return false; end if;
  delete from public.design_boards where id = bid;
  return true;
end $$;

create or replace function public.design_put_image(pass text, iid text, idata text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.design_ok(pass) then return false; end if;
  insert into public.design_images (id, data) values (iid, idata) on conflict (id) do nothing;
  return true;
end $$;

revoke all on function public.design_ok(text) from public, anon, authenticated;
revoke all on function public.design_list(text) from public;
revoke all on function public.design_get(text, text) from public;
revoke all on function public.design_images_get(text, text[]) from public;
revoke all on function public.design_save(text, text, text, boolean, jsonb, text) from public;
revoke all on function public.design_delete(text, text) from public;
revoke all on function public.design_put_image(text, text, text) from public;
grant execute on function public.design_list(text) to anon, authenticated;
grant execute on function public.design_get(text, text) to anon, authenticated;
grant execute on function public.design_images_get(text, text[]) to anon, authenticated;
grant execute on function public.design_save(text, text, text, boolean, jsonb, text) to anon, authenticated;
grant execute on function public.design_delete(text, text) to anon, authenticated;
grant execute on function public.design_put_image(text, text, text) to anon, authenticated;
