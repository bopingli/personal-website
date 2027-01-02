-- Scores for sesh.boping.li. Run once in the SQL editor of the Supabase project that life uses.
-- Anyone may read the board and hand in one run a day per browser. The tables themselves are closed:
-- everything goes through sesh_list and sesh_submit.
-- To take a name or score off the board:  delete from public.sesh_board where data->>'name' = '...';
-- To undo all of this:  drop function public.sesh_list(), public.sesh_name_ok(text), public.sesh_submit(text,text,int,text,text,int,int,int,int); drop table public.sesh_board;

create table if not exists public.sesh_board (
  id text primary key,                 -- start of the sha256 of the browser's secret
  day date not null,
  data jsonb not null,                 -- what game.js reads: day, score, run, name, top, hat, tone, v, hist
  updated_at timestamptz not null default now()
);
create index if not exists sesh_board_day on public.sesh_board (day desc, updated_at desc);
alter table public.sesh_board enable row level security;
revoke all on public.sesh_board from public, anon, authenticated;

create or replace function public.sesh_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'data', t.data)), '[]'::jsonb)
  from (select id, data from public.sesh_board order by day desc, updated_at desc limit 400) t;
$$;

-- Names the board refuses: swearing and slurs (also spelled sh1t, f.u.c.k or fuuuck), links and phone numbers.
-- The words are base64 so this file isn't a page of them: "anywhere in the name|only as a whole word", split by spaces.
-- To change them:  select convert_from(decode('...', 'base64'), 'UTF8');  edit, encode again, and run this function again.
create or replace function public.sesh_name_ok(n text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  w text[] := string_to_array(convert_from(decode('ZnVjayBmdWsgbmlnZyBuaWdnYSBmYWdnb3QgY3VudCBiaXRjaCB3aG9yZSBzaGl0aGVhZCBidWxsc2hpdCBhc3Nob2xlIHB1c3N5IHBlbmlzIHZhZ2luYSBibG93am9iIGhhbmRqb2IgZGlsZG8gcmV0YXJkIHRyYW5ueSBra2sgaGl0bGVyIHJhcGlzdCBwYWVkbyBwZWRvcGhpbGUgbW9sZXN0IHBvcm4gaGVudGFpIGppenogY3Vtc2hvdCBjdW1taW5nIG1vdGhlcmYgbWFzdHVyYiB3YW5rZXIgc2x1dCBiYXN0YXJkIGNoaW5nY2hvbmcgd2V0YmFjayBiZWFuZXIgdG93ZWxoZWFkIGtpbGx5b3Vyc2VsZiBzaWVnIGhlaWwgamFja2FzcyBkdW1iYXNzIGRpY2toZWFkIGNvY2tzdWNrIGJhbGxzYWNrIG51dHNhY2sgc2V4eXxuaWcgbmlncyBmYWcgZmFncyBhc3MgYXJzZSBkaWNrIGRpY2tzIGNvY2sgY29ja3MgY3VtIHRpdCB0aXRzIHRpdHR5IHRpdHRpZXMgc2hpdCBzaGl0cyBzaGl0dHkgY3JhcCByYXBlIHJhcGVyIHJhcGVkIHJhcGluZyBzcGljIHNwaWNzIGNvb24gY29vbnMgY2hpbmsgY2hpbmtzIGtpa2Uga2lrZXMgZ29vayBnb29rcyBkeWtlIG5hemkgbmF6aXMgaXNpcyBreXMgaG9lIGhvZXMgdGhvdCBtaWxmIHNleCBhbmFsIGFudXMgYmFsbHMgcGlzcyBwaXNzZWQgdHdhdCBwcmljayBob3JueSBudWRlIG51ZGVzIGJvbmVyIGJvb2IgYm9vYnMgYm9vYmllcyBwZWRvIHNlbWVuIHNwZXJtIG9yZ3kgYmRzbSBqYXAgamFwcyBwYWtpIHBha2lzIGluY2VsIGZjayBmdXEgZmsgd3RmIHN0ZnUgc2h0IGJ0Y2ggYXp6IG5lZ3JvIG5lZ3JvZXMgcXVlZWYgc21lZ21hIGRhbW4gaG9tbyBsZXNibyBjdWNrIHNpbXAgZ29vbiBnb29uZXI=', 'base64'), 'UTF8'), '|');
  base text; form text; x text; pat text; c text; prev text; run int; squeezed text;
begin
  -- accents off, and the letters from other alphabets that pass for Latin ones
  base := translate(regexp_replace(lower(normalize(n, NFKD)), '[\u0300-\u036f]', '', 'g'), 'асеіјорѕухкмтηυοικαεß', 'aceijopsyxkmtnuoikaes');
  if base ~ '(https?|www\.|[a-z0-9-]\.(com|net|org|gg|io|ly|me|tv|xyz|co|li|app|ru|cn)\M)' then return false; end if;
  if length(regexp_replace(base, '[^0-9]', '', 'g')) >= 7 then return false; end if;
  -- once with digits and signs read as letters, once with them read as gaps
  foreach form in array array[translate(base, '01345789@$!|+', 'oieastbgasiit'), base] loop
    squeezed := regexp_replace(form, '[^a-z]', '', 'g');
    for i in 1..2 loop
      foreach x in array string_to_array(w[i], ' ') loop
        -- "nigg" becomes n+i+g{2,}, so stretched words match but a single g doesn't
        pat := ''; prev := ''; run := 0;
        foreach c in array string_to_array(x, null) || ''::text loop
          if c = prev then run := run + 1; else
            if prev <> '' then pat := pat || prev || '{' || run || ',}'; end if; prev := c; run := 1; end if;
        end loop;
        if i = 1 and squeezed ~ pat then return false; end if;
        if i = 2 and ((form !~ '[a-z]{2}' and squeezed ~ ('^' || pat || '$')) or regexp_replace(form, '[^a-z]+', ' ', 'g') ~ ('\m' || pat || '\M')) then return false; end if;
      end loop;
    end loop;
  end loop;
  return true;
end $$;

-- Scores are checked by every browser, which replays the run and leaves out what doesn't add up.
-- Here: sane sizes, today only (the game's day is US Central), and the first run of the day stands.
create or replace function public.sesh_submit(secret text, sday text, sscore int, srun text, sname text,
  stop int, shat int, stone int, sv int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  rid text; today date := (now() at time zone 'America/Chicago')::date; old jsonb; h jsonb := '{}'::jsonb;
begin
  if secret is null or secret !~ '^[0-9a-f]{64}$' then raise exception 'bad secret'; end if;
  if sday is distinct from today::text then raise exception 'not today'; end if;
  if sscore is null or sscore <= 0 or sscore > 100000000 then raise exception 'bad score'; end if;
  if srun is null or srun !~ '^[0-9a-zPQLRUD<>]+$' or length(srun) > 6000 then raise exception 'bad run'; end if;
  if coalesce(btrim(sname), '') = '' or length(sname) > 14 then raise exception 'bad name'; end if;
  if not public.sesh_name_ok(sname) then raise exception 'name refused'; end if;
  if sv is null or sv not between 1 and 99 then raise exception 'bad version'; end if;
  rid := left(encode(sha256(convert_to(secret, 'UTF8')), 'hex'), 24);

  select data into old from public.sesh_board where id = rid for update;
  if old is not null and (old->>'v')::int = sv then
    if old->>'day' = sday then return; end if;
    -- the last seven days stay on the board for "Past days"
    select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into h from (
      select k, v from jsonb_each(coalesce(old->'hist', '{}'::jsonb)
        || jsonb_build_object(old->>'day', jsonb_build_object('score', old->'score', 'run', old->'run', 'v', old->'v'))) e(k, v)
      order by k desc limit 7) s;
  end if;

  insert into public.sesh_board (id, day, data) values (rid, today, jsonb_build_object(
    'day', sday, 'score', sscore, 'run', srun, 'name', sname, 'v', sv, 'hist', h,
    'top', least(greatest(coalesce(stop, 0), 0), 5), 'hat', least(greatest(coalesce(shat, 0), 0), 5), 'tone', least(greatest(coalesce(stone, 1), 0), 4)))
  on conflict (id) do update set day = excluded.day, data = excluded.data, updated_at = now();
end $$;

revoke all on function public.sesh_name_ok(text) from public, anon, authenticated;
revoke all on function public.sesh_list(), public.sesh_submit(text,text,int,text,text,int,int,int,int) from public;
grant execute on function public.sesh_list(), public.sesh_submit(text,text,int,text,text,int,int,int,int) to anon, authenticated;
