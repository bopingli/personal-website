-- Scores for sesh.boping.li. Run once in the SQL editor of the Supabase project that life uses.
-- Anyone may read the board and hand in one run a day per browser. The tables themselves are closed:
-- everything goes through the two functions at the bottom.
-- To take a name or score off the board:  delete from public.sesh_board where data->>'name' = '...';
-- To undo all of this:  drop function public.sesh_list(), public.sesh_submit(text,text,int,text,text,int,int,int,int); drop table public.sesh_board;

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

revoke all on function public.sesh_list(), public.sesh_submit(text,text,int,text,text,int,int,int,int) from public;
grant execute on function public.sesh_list(), public.sesh_submit(text,text,int,text,text,int,int,int,int) to anon, authenticated;
