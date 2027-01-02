-- note.boping.li, kept in the same Supabase project as life.boping.li.
-- Supabase refuses an update or delete without a where when the page calls it, so always write one.
-- Run in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
--
-- Unlike life and design, nothing here is public. Both tables are closed, and every function below
-- needs a token. A device gets one for the "It's me" phrase: the page (js/cloud.js) asks life's
-- check_pass() whether the phrase is right, then uses it here as the password, setting it the first time.
-- Only a bcrypt hash of it is stored, and only a SHA-256 of each device's token.
--
-- Changed the phrase in life? The notes are safe. Run this, then say "It's me" here straight away:
--   delete from public.note_auth; delete from public.note_tokens;

create table if not exists public.note_items (
  id text primary key,
  kind text not null check (kind in ('note', 'file')),
  data jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  seq bigint not null,
  updated_at timestamptz not null default now()
);
create index if not exists note_items_seq on public.note_items (seq);
create sequence if not exists public.note_seq;

create table if not exists public.note_auth (
  id int primary key default 1 check (id = 1),
  hash text not null,
  fails int not null default 0,
  last_fail timestamptz
);
create table if not exists public.note_tokens (
  hash text primary key,
  created_at timestamptz not null default now(),
  used_at timestamptz not null default now()
);

alter table public.note_items enable row level security;
alter table public.note_auth enable row level security;
alter table public.note_tokens enable row level security;
revoke all on public.note_items, public.note_auth, public.note_tokens from public, anon, authenticated;
revoke all on sequence public.note_seq from public, anon, authenticated;

create or replace function public.note_token_new() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare t text := encode(gen_random_bytes(32), 'hex');
begin
  insert into public.note_tokens (hash) values (encode(digest(t, 'sha256'), 'hex'));
  return t;
end $$;

create or replace function public.note_ok(tok text) returns boolean
language sql security definer set search_path = public, extensions as $$
  select exists (select 1 from public.note_tokens where hash = encode(digest(coalesce(tok, ''), 'sha256'), 'hex'));
$$;

-- has a password been chosen yet?
create or replace function public.note_ready() returns boolean
language sql security definer set search_path = public, extensions as $$
  select exists (select 1 from public.note_auth);
$$;

-- choose the password. Works only while there isn't one.
create or replace function public.note_setup(pass text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if length(coalesce(pass, '')) < 10 then return jsonb_build_object('error', 'short'); end if;
  insert into public.note_auth (id, hash) values (1, crypt(pass, gen_salt('bf', 10))) on conflict (id) do nothing;
  if not found then return jsonb_build_object('error', 'taken'); end if;
  return jsonb_build_object('token', public.note_token_new());
end $$;

-- sign in. After 10 wrong tries in a row, everyone waits 10 minutes (devices already signed in don't notice).
create or replace function public.note_login(pass text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a public.note_auth;
begin
  select * into a from public.note_auth where id = 1 for update;
  if not found then return jsonb_build_object('error', 'setup'); end if;
  if a.fails >= 10 and a.last_fail > now() - interval '10 minutes' then return jsonb_build_object('error', 'wait'); end if;
  if a.hash <> crypt(coalesce(pass, ''), a.hash) then
    update public.note_auth set last_fail = now(), fails = case when a.fails >= 10 then 1 else a.fails + 1 end where id = 1;
    return jsonb_build_object('error', 'wrong');
  end if;
  update public.note_auth set fails = 0 where id = 1;
  return jsonb_build_object('token', public.note_token_new());
end $$;

create or replace function public.note_logout(tok text) returns void
language sql security definer set search_path = public, extensions as $$
  delete from public.note_tokens where hash = encode(digest(coalesce(tok, ''), 'sha256'), 'hex');
$$;

-- everything that changed after "since", oldest first, a page at a time
create or replace function public.note_pull(tok text, since bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.note_ok(tok) then return jsonb_build_object('error', 'token'); end if;
  return jsonb_build_object('items', coalesce((
    select jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'data', i.data, 'deleted', i.deleted, 'seq', i.seq) order by i.seq)
    from (select * from public.note_items where seq > coalesce(since, 0) order by seq limit 40) i), '[]'::jsonb));
end $$;

-- save one item. "base" is the seq this device last saw (0 for new). If another device saved in
-- between, nothing is written and its version comes back.
create or replace function public.note_push(tok text, iid text, ikind text, base bigint, idata jsonb, idel boolean) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare cur public.note_items; n bigint;
begin
  if not public.note_ok(tok) then return jsonb_build_object('error', 'token'); end if;
  -- one save at a time, so seq numbers become visible in order and a pull never skips one
  perform pg_advisory_xact_lock(7466601);
  select * into cur from public.note_items where id = iid;
  if found and cur.seq <> coalesce(base, 0) then
    return jsonb_build_object('conflict', jsonb_build_object('id', cur.id, 'kind', cur.kind, 'data', cur.data, 'deleted', cur.deleted, 'seq', cur.seq));
  end if;
  n := nextval('public.note_seq');
  insert into public.note_items (id, kind, data, deleted, seq, updated_at)
  values (iid, ikind, case when idel then '{}'::jsonb else idata end, coalesce(idel, false), n, now())
  on conflict (id) do update set data = excluded.data, deleted = excluded.deleted, seq = n, updated_at = now();
  return jsonb_build_object('seq', n);
end $$;

revoke all on function public.note_token_new(), public.note_ok(text) from public, anon, authenticated;
revoke all on function public.note_ready(), public.note_setup(text), public.note_login(text), public.note_logout(text),
  public.note_pull(text, bigint), public.note_push(text, text, text, bigint, jsonb, boolean) from public;
grant execute on function public.note_ready(), public.note_setup(text), public.note_login(text), public.note_logout(text),
  public.note_pull(text, bigint), public.note_push(text, text, text, bigint, jsonb, boolean) to anon, authenticated;
