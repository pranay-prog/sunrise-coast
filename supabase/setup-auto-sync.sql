-- One-time setup for automatic sync. Run in the Supabase SQL editor after the migrations.
-- Safe to run again: existing secrets are kept.
--
-- 1. Replace YOUR-PROJECT-REF below with your project's ref (Settings → General).
-- 2. Run the whole file.
--
-- The server key and cron key are generated inside the database and stored in Vault;
-- they never need to be copied anywhere.

do $$
declare
  v_key text;
begin
  if not exists (select 1 from vault.secrets where name = 'sunrise_project_url') then
    perform vault.create_secret('https://YOUR-PROJECT-REF.supabase.co', 'sunrise_project_url', 'Base URL for calling edge functions');
  end if;

  if not exists (select 1 from vault.secrets where name = 'sunrise_cron_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'sunrise_cron_key', 'Header pg_cron sends to the sunrise-refresh function');
  end if;

  if not exists (select 1 from vault.secrets where name = 'sunrise_server_key') then
    v_key := encode(extensions.gen_random_bytes(24), 'hex');
    perform vault.create_secret(v_key, 'sunrise_server_key', 'Server key the sunrise-refresh function uses for ingest_run and alerts');
    insert into private.ingest_keys (id, key_hash)
    values (coalesce((select max(id) from private.ingest_keys), 0) + 1, extensions.crypt(v_key, extensions.gen_salt('bf')));
  end if;
end;
$$;

-- Optional, for Telegram alerts and links in messages:
-- select vault.create_secret('123456:ABC...', 'telegram_bot_token', 'Telegram bot token');
-- select vault.create_secret('https://your-app.vercel.app', 'sunrise_site_url', 'Public site URL');

-- Refresh right now (otherwise the next scheduled run picks it up):
-- select private.trigger_refresh('manual');
