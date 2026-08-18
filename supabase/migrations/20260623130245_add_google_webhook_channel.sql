
-- Table pour stocker les canaux webhook Google Calendar
CREATE TABLE IF NOT EXISTS public.google_webhook_channels (
  id text primary key,
  utilisateur_id uuid references auth.users(id) on delete cascade,
  resource_id text,
  expiration timestamptz,
  created_at timestamptz default now()
);

ALTER TABLE public.google_webhook_channels ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.google_webhook_channels TO service_role;
;
