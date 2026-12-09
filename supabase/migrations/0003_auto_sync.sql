-- Automatic sync: Supabase itself refreshes the forecast on a schedule.
--
--   pg_cron  ──(4×/day)──▶  private.trigger_refresh()  ──pg_net──▶  edge function "sunrise-refresh"
--                                                                   ├─ fetch Open-Meteo, score 48 spots × 3 days
--                                                                   ├─ ingest_run(...)
--                                                                   └─ Telegram alerts (if a bot token is in Vault)
--
-- Secrets live in Supabase Vault (see supabase/setup-auto-sync.sql). Nothing here is exposed to the API
-- except sync_status(), which returns timestamps only.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ── Server keys: allow more than one (local scripts + the scheduled job) ──
alter table private.ingest_keys drop constraint if exists ingest_keys_id_check;
alter table private.ingest_keys alter column id drop default;

create or replace function private.require_key(p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_key is null or not exists (
    select 1 from private.ingest_keys k where extensions.crypt(p_key, k.key_hash) = k.key_hash
  ) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.require_key(text) from public;

create or replace function public.ingest_run(p_key text, p_models text[], p_scores jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare v_run bigint;
begin
  perform private.require_key(p_key);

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

-- ── Job log ──
create table if not exists private.sync_log (
  id           bigserial primary key,
  trigger      text not null,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  ok           boolean,
  run_id       bigint,
  detail       text
);

-- ── Called by the edge function (service role only) ──
create or replace function public.server_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'server_key',         (select decrypted_secret from vault.decrypted_secrets where name = 'sunrise_server_key'),
    'cron_key',           (select decrypted_secret from vault.decrypted_secrets where name = 'sunrise_cron_key'),
    'telegram_bot_token', (select decrypted_secret from vault.decrypted_secrets where name = 'telegram_bot_token'),
    'site_url',           (select decrypted_secret from vault.decrypted_secrets where name = 'sunrise_site_url'));
$$;

create or replace function public.sync_begin(p_trigger text)
returns bigint
language sql
security definer
set search_path = ''
as $$
  insert into private.sync_log (trigger) values (left(p_trigger, 40)) returning id;
$$;

create or replace function public.sync_finish(p_id bigint, p_ok boolean, p_run_id bigint, p_detail text)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.sync_log
  set finished_at = now(), ok = p_ok, run_id = p_run_id, detail = left(p_detail, 1000)
  where id = p_id;
$$;

-- ── Public: when did data last update? (timestamps only, no error text) ──
create or replace function public.sync_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'last_success', (select max(finished_at) from private.sync_log where ok),
    'last_run',     (select max(run_time) from public.forecast_runs),
    'last_failed',  coalesce((select not ok from private.sync_log where finished_at is not null order by id desc limit 1), false));
$$;

revoke all on function public.server_config() from public, anon, authenticated;
revoke all on function public.sync_begin(text) from public, anon, authenticated;
revoke all on function public.sync_finish(bigint, boolean, bigint, text) from public, anon, authenticated;
grant execute on function public.server_config() to service_role;
grant execute on function public.sync_begin(text) to service_role;
grant execute on function public.sync_finish(bigint, boolean, bigint, text) to service_role;
revoke all on function public.sync_status() from public;
grant execute on function public.sync_status() to anon, authenticated, service_role;

-- The edge function uses the service role for these too.
grant execute on function public.ingest_run(text, text[], jsonb) to service_role;
grant execute on function public.alert_subscriptions(text) to service_role;
grant execute on function public.alert_log_get(text, date) to service_role;
grant execute on function public.alert_record(text, bigint, date, text, jsonb, boolean) to service_role;
grant execute on function public.alert_unsubscribe(text, bigint) to service_role;

-- ── Trigger (used by cron; run `select private.trigger_refresh('manual');` to refresh now) ──
create or replace function private.trigger_refresh(p_trigger text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'sunrise_project_url');
  v_key text := (select decrypted_secret from vault.decrypted_secrets where name = 'sunrise_cron_key');
begin
  if v_url is null or v_key is null then
    raise exception 'auto-sync secrets missing: run supabase/setup-auto-sync.sql';
  end if;
  return net.http_post(
    url := v_url || '/functions/v1/sunrise-refresh',
    body := jsonb_build_object('trigger', p_trigger),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', v_key),
    timeout_milliseconds := 30000);
end;
$$;
revoke all on function private.trigger_refresh(text) from public;

-- ── Schedule (UTC). IST = UTC + 5:30. ──
select cron.schedule('sunrise-midday',  '30 6 * * *',  $$select private.trigger_refresh('midday')$$);   -- 12:00 PM IST
select cron.schedule('sunrise-evening', '0 15 * * *',  $$select private.trigger_refresh('evening')$$);  --  8:30 PM IST + evening alerts
select cron.schedule('sunrise-retry',   '30 17 * * *', $$select private.trigger_refresh('retry')$$);    -- 11:00 PM IST, only if the evening run failed
select cron.schedule('sunrise-dawn',    '30 22 * * *', $$select private.trigger_refresh('dawn')$$);     --  4:00 AM IST + morning updates
-- Keep the job log small.
select cron.schedule('sunrise-log-prune', '0 0 * * 0', $$delete from private.sync_log where started_at < now() - interval '60 days'$$);
