-- Sunrise Coast: core schema
-- Public data (spots, scores) is readable by anyone. All writes go through
-- SECURITY DEFINER functions so the anon key never gets direct write access.

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ───────────────────────── spots ─────────────────────────
create table public.spots (
  id            smallint primary key,
  slug          text unique not null,
  name          text not null,
  region        text not null check (region in ('north', 'central', 'south')),
  state         text not null,
  lat           double precision not null,
  lon           double precision not null,
  coast_order   smallint not null,
  facing_az     smallint not null check (facing_az between 0 and 359),
  horizon_note  text,
  notes         text,
  safety_note   text,
  verified      boolean not null default false
);

-- ───────────────────────── forecast runs + scores ─────────────────────────
create table public.forecast_runs (
  id          bigint generated always as identity primary key,
  run_time    timestamptz not null default now(),
  models      text[] not null,
  status      text not null default 'ok',
  spot_count  integer not null default 0
);

create table public.scores (
  id             bigint generated always as identity primary key,
  run_id         bigint not null references public.forecast_runs (id) on delete cascade,
  spot_id        smallint not null references public.spots (id) on delete cascade,
  target_date    date not null,
  lead_days      smallint not null,
  sunrise        timestamptz not null,
  sunrise_az     real not null,
  civil_dawn     timestamptz not null,
  p_sun          real not null check (p_sun between 0 and 1),
  colour         smallint not null check (colour between 0 and 100),
  confidence     real not null check (confidence between 0 and 1),
  agreement      real not null check (agreement between 0 and 1),
  peak_start     timestamptz not null,
  peak_end       timestamptz not null,
  label          text not null,
  factors        jsonb not null default '[]',
  layers         jsonb not null default '{}',
  features       jsonb not null default '{}',
  model_version  text not null,
  unique (run_id, spot_id, target_date)
);
create index scores_date_spot_run_idx on public.scores (target_date, spot_id, run_id desc);
create index scores_spot_idx on public.scores (spot_id);

-- Latest run's score for every spot/date.
create view public.latest_scores with (security_invoker = true) as
select distinct on (s.spot_id, s.target_date)
  s.*,
  r.run_time,
  sp.slug, sp.name, sp.region, sp.state, sp.lat, sp.lon, sp.coast_order, sp.facing_az
from public.scores s
join public.forecast_runs r on r.id = s.run_id
join public.spots sp on sp.id = s.spot_id
order by s.spot_id, s.target_date, s.run_id desc;

-- ───────────────────────── ratings ─────────────────────────
create table public.ratings (
  id             bigint generated always as identity primary key,
  spot_id        smallint not null references public.spots (id) on delete cascade,
  date           date not null,
  device_id      uuid not null,
  sun_visible    boolean not null,
  stars          smallint not null check (stars between 1 and 5),
  photo_path     text,
  colourfulness  real,
  created_at     timestamptz not null default now(),
  unique (device_id, spot_id, date)
);
create index ratings_spot_date_idx on public.ratings (spot_id, date desc);

-- ───────────────────────── RLS ─────────────────────────
alter table public.spots enable row level security;
alter table public.forecast_runs enable row level security;
alter table public.scores enable row level security;
alter table public.ratings enable row level security;

create policy "spots are public" on public.spots for select to anon, authenticated using (true);
create policy "runs are public" on public.forecast_runs for select to anon, authenticated using (true);
create policy "scores are public" on public.scores for select to anon, authenticated using (true);
-- ratings: no direct policies; read/write via functions (hides device_id).

-- ───────────────────────── ingest (used by the refresh job) ─────────────────────────
create table private.ingest_keys (
  id        smallint primary key default 1 check (id = 1),
  key_hash  text not null
);

create or replace function public.ingest_run(p_key text, p_models text[], p_scores jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
  v_run  bigint;
begin
  select key_hash into v_hash from private.ingest_keys where id = 1;
  if v_hash is null or extensions.crypt(p_key, v_hash) <> v_hash then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  insert into public.forecast_runs (models, spot_count)
  values (p_models, jsonb_array_length(p_scores))
  returning id into v_run;

  insert into public.scores (
    run_id, spot_id, target_date, lead_days, sunrise, sunrise_az, civil_dawn,
    p_sun, colour, confidence, agreement, peak_start, peak_end, label,
    factors, layers, features, model_version)
  select v_run, x.spot_id, x.target_date, x.lead_days, x.sunrise, x.sunrise_az, x.civil_dawn,
         x.p_sun, x.colour, x.confidence, x.agreement, x.peak_start, x.peak_end, x.label,
         x.factors, x.layers, x.features, x.model_version
  from jsonb_to_recordset(p_scores) as x(
    spot_id smallint, target_date date, lead_days smallint, sunrise timestamptz,
    sunrise_az real, civil_dawn timestamptz, p_sun real, colour smallint,
    confidence real, agreement real, peak_start timestamptz, peak_end timestamptz,
    label text, factors jsonb, layers jsonb, features jsonb, model_version text);

  return v_run;
end;
$$;

revoke all on function public.ingest_run(text, text[], jsonb) from public;
grant execute on function public.ingest_run(text, text[], jsonb) to anon, authenticated;

-- ───────────────────────── "where should I go?" ─────────────────────────
create or replace function public.best_near(p_lat double precision, p_lon double precision,
                                            p_radius_km double precision, p_date date)
returns table (
  slug text, name text, region text, state text, lat double precision, lon double precision,
  distance_km double precision, colour smallint, p_sun real, confidence real, label text,
  sunrise timestamptz, peak_start timestamptz, peak_end timestamptz)
language sql
stable
set search_path = ''
as $$
  select l.slug, l.name, l.region, l.state, l.lat, l.lon,
         extensions.st_distance(
           extensions.st_makepoint(l.lon, l.lat)::extensions.geography,
           extensions.st_makepoint(p_lon, p_lat)::extensions.geography) / 1000.0 as distance_km,
         l.colour, l.p_sun, l.confidence, l.label, l.sunrise, l.peak_start, l.peak_end
  from public.latest_scores l
  where l.target_date = p_date
    and extensions.st_dwithin(
          extensions.st_makepoint(l.lon, l.lat)::extensions.geography,
          extensions.st_makepoint(p_lon, p_lat)::extensions.geography,
          p_radius_km * 1000.0)
  order by l.colour desc, distance_km asc;
$$;

-- ───────────────────────── ratings API ─────────────────────────
create or replace function public.submit_rating(
  p_device uuid, p_slug text, p_date date, p_sun_visible boolean, p_stars smallint,
  p_photo_path text default null, p_colourfulness real default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_spot  smallint;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_id    bigint;
begin
  select id into v_spot from public.spots where slug = p_slug;
  if v_spot is null then raise exception 'unknown spot'; end if;
  if p_date < v_today - 2 or p_date > v_today then raise exception 'date out of range'; end if;
  if p_stars < 1 or p_stars > 5 then raise exception 'stars out of range'; end if;
  if p_photo_path is not null and p_photo_path !~ '^ratings/[0-9a-f-]{36}/[A-Za-z0-9._-]+$' then
    raise exception 'bad photo path';
  end if;

  insert into public.ratings (spot_id, date, device_id, sun_visible, stars, photo_path, colourfulness)
  values (v_spot, p_date, p_device, p_sun_visible, p_stars, p_photo_path, p_colourfulness)
  on conflict (device_id, spot_id, date) do update
    set sun_visible = excluded.sun_visible,
        stars = excluded.stars,
        photo_path = coalesce(excluded.photo_path, public.ratings.photo_path),
        colourfulness = coalesce(excluded.colourfulness, public.ratings.colourfulness)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.spot_ratings(p_slug text, p_limit integer default 12)
returns table (date date, sun_visible boolean, stars smallint, photo_path text,
               colourfulness real, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.date, r.sun_visible, r.stars, r.photo_path, r.colourfulness, r.created_at
  from public.ratings r join public.spots s on s.id = r.spot_id
  where s.slug = p_slug
  order by r.created_at desc
  limit least(greatest(p_limit, 1), 50);
$$;

create or replace function public.accuracy_summary()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with joined as (
    select r.sun_visible, r.stars, l.p_sun, l.colour, l.region
    from public.ratings r
    join public.latest_scores l on l.spot_id = r.spot_id and l.target_date = r.date
  )
  select jsonb_build_object(
    'ratings', (select count(*) from public.ratings),
    'matched', count(*),
    'brier', avg(power(p_sun - case when sun_visible then 1 else 0 end, 2)),
    'hit_rate', avg(case when (p_sun >= 0.5) = sun_visible then 1.0 else 0.0 end),
    'colour_mae', avg(abs(colour - (stars - 1) * 25)),
    'by_region', coalesce((
      select jsonb_object_agg(region, n) from (
        select region, count(*) as n from joined group by region) g), '{}'::jsonb)
  )
  from joined;
$$;

revoke all on function public.submit_rating(uuid, text, date, boolean, smallint, text, real) from public;
revoke all on function public.spot_ratings(text, integer) from public;
revoke all on function public.accuracy_summary() from public;
grant execute on function public.submit_rating(uuid, text, date, boolean, smallint, text, real) to anon, authenticated;
grant execute on function public.spot_ratings(text, integer) to anon, authenticated;
grant execute on function public.accuracy_summary() to anon, authenticated;
grant execute on function public.best_near(double precision, double precision, double precision, date) to anon, authenticated;

-- ───────────────────────── photo storage ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sunrise-photos', 'sunrise-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "anyone can upload rating photos"
on storage.objects for insert to anon, authenticated
with check (bucket_id = 'sunrise-photos' and (storage.foldername(name))[1] = 'ratings');
