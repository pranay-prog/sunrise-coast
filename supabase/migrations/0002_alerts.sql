-- Telegram alerts.
-- Subscriber data lives in the `private` schema (not exposed by the API).
-- The app can only create a short-lived pending token; everything that
-- touches chat IDs requires the server key (same secret as ingest_run).

create table private.alert_pending (
  token           text primary key,
  spots           text[] not null,
  threshold       smallint not null,
  morning_update  boolean not null,
  created_at      timestamptz not null default now()
);

create table private.alert_subscriptions (
  chat_id         bigint primary key,
  spots           text[] not null,
  threshold       smallint not null,
  morning_update  boolean not null default true,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table private.alert_log (
  chat_id      bigint not null,
  target_date  date not null,
  kind         text not null check (kind in ('evening', 'morning')),
  payload      jsonb not null,
  sent         boolean not null,
  created_at   timestamptz not null default now(),
  primary key (chat_id, target_date, kind)
);

-- Shared check for the server key.
create or replace function private.require_key(p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_hash text;
begin
  select key_hash into v_hash from private.ingest_keys where id = 1;
  if v_hash is null or p_key is null or extensions.crypt(p_key, v_hash) <> v_hash then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.require_key(text) from public;

-- ── Called by the app (no key): start a subscription, returns a one-hour token ──
create or replace function public.alert_create_pending(p_spots text[], p_threshold smallint, p_morning_update boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text;
  v_known int;
begin
  if p_spots is null or cardinality(p_spots) < 1 or cardinality(p_spots) > 12 then
    raise exception 'choose between 1 and 12 spots';
  end if;
  select count(*) into v_known from public.spots where slug = any (p_spots);
  if v_known <> cardinality(p_spots) then raise exception 'unknown spot'; end if;
  if p_threshold not in (25, 45, 65, 85) then raise exception 'bad threshold'; end if;

  delete from private.alert_pending where created_at < now() - interval '1 day';
  if (select count(*) from private.alert_pending where created_at > now() - interval '10 minutes') > 300 then
    raise exception 'too many requests, try again shortly';
  end if;

  v_token := encode(extensions.gen_random_bytes(12), 'hex');
  insert into private.alert_pending (token, spots, threshold, morning_update)
  values (v_token, p_spots, p_threshold, coalesce(p_morning_update, true));
  return v_token;
end;
$$;

-- ── Called by the bot ──
create or replace function public.alert_link(p_key text, p_token text, p_chat_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare p private.alert_pending;
begin
  perform private.require_key(p_key);
  delete from private.alert_pending
  where token = p_token and created_at > now() - interval '1 hour'
  returning * into p;
  if p.token is null then return null; end if;

  insert into private.alert_subscriptions (chat_id, spots, threshold, morning_update)
  values (p_chat_id, p.spots, p.threshold, p.morning_update)
  on conflict (chat_id) do update
    set spots = excluded.spots, threshold = excluded.threshold, morning_update = excluded.morning_update,
        active = true, updated_at = now();
  return jsonb_build_object('spots', p.spots, 'threshold', p.threshold, 'morning_update', p.morning_update);
end;
$$;

create or replace function public.alert_status(p_key text, p_chat_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare s private.alert_subscriptions;
begin
  perform private.require_key(p_key);
  select * into s from private.alert_subscriptions where chat_id = p_chat_id and active;
  if s.chat_id is null then return null; end if;
  return jsonb_build_object('spots', s.spots, 'threshold', s.threshold, 'morning_update', s.morning_update);
end;
$$;

create or replace function public.alert_unsubscribe(p_key text, p_chat_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_key(p_key);
  update private.alert_subscriptions set active = false, updated_at = now() where chat_id = p_chat_id and active;
  return found;
end;
$$;

-- ── Called by the alert job ──
create or replace function public.alert_subscriptions(p_key text)
returns table (chat_id bigint, spots text[], threshold smallint, morning_update boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_key(p_key);
  return query select s.chat_id, s.spots, s.threshold, s.morning_update
               from private.alert_subscriptions s where s.active;
end;
$$;

create or replace function public.alert_log_get(p_key text, p_date date)
returns table (chat_id bigint, kind text, payload jsonb, sent boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_key(p_key);
  return query select l.chat_id, l.kind, l.payload, l.sent from private.alert_log l where l.target_date = p_date;
end;
$$;

create or replace function public.alert_record(p_key text, p_chat_id bigint, p_date date, p_kind text, p_payload jsonb, p_sent boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_key(p_key);
  insert into private.alert_log (chat_id, target_date, kind, payload, sent)
  values (p_chat_id, p_date, p_kind, p_payload, p_sent)
  on conflict (chat_id, target_date, kind) do update set payload = excluded.payload, sent = excluded.sent, created_at = now();
end;
$$;

revoke all on function public.alert_create_pending(text[], smallint, boolean) from public;
revoke all on function public.alert_link(text, text, bigint) from public;
revoke all on function public.alert_status(text, bigint) from public;
revoke all on function public.alert_unsubscribe(text, bigint) from public;
revoke all on function public.alert_subscriptions(text) from public;
revoke all on function public.alert_log_get(text, date) from public;
revoke all on function public.alert_record(text, bigint, date, text, jsonb, boolean) from public;
grant execute on function public.alert_create_pending(text[], smallint, boolean) to anon, authenticated;
grant execute on function public.alert_link(text, text, bigint) to anon, authenticated;
grant execute on function public.alert_status(text, bigint) to anon, authenticated;
grant execute on function public.alert_unsubscribe(text, bigint) to anon, authenticated;
grant execute on function public.alert_subscriptions(text) to anon, authenticated;
grant execute on function public.alert_log_get(text, date) to anon, authenticated;
grant execute on function public.alert_record(text, bigint, date, text, jsonb, boolean) to anon, authenticated;
