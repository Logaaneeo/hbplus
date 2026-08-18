
SELECT cron.schedule(
  'afternoon-notifications',
  '0 12 * * *',
  $$
  select
    net.http_post(
      url:='https://cqgicpvtrofzuizckfwi.supabase.co/functions/v1/afternoon-notifications',
      headers:='{"Content-Type": "application/json"}'::jsonb,
      body:='{}'::jsonb
    );
  $$
);
;
