-- Brain worker
-- Vérifie toutes les 5 minutes les relances de devis arrivées à échéance.
-- Le secret d'authentification reste stocké dans Supabase Vault.

select cron.schedule(
  'brain-worker-due-quote-followups',
  '*/5 * * * *',
  $cron$
    select net.http_post(
      url := 'https://cqgicpvtrofzuizckfwi.supabase.co/functions/v1/brain-worker',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-brain-worker-secret',
        (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'brain_worker_secret'
          limit 1
        )
      ),
      body := jsonb_build_object(
        'source', 'cron',
        'requested_at', now()
      ),
      timeout_milliseconds := 10000
    );
  $cron$
);
