
-- Table pour stocker les tokens Google OAuth2
CREATE TABLE IF NOT EXISTS public.google_tokens (
  id bigint generated always as identity primary key,
  utilisateur_id uuid references auth.users(id) on delete cascade unique,
  access_token text not null,
  refresh_token text,
  token_type text default 'Bearer',
  expires_at timestamptz,
  scope text,
  google_calendar_id text default 'primary',
  synchro_active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

ALTER TABLE public.google_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own google tokens"
  ON public.google_tokens FOR ALL
  USING (auth.uid() = utilisateur_id)
  WITH CHECK (auth.uid() = utilisateur_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.google_tokens TO authenticated;
GRANT ALL ON public.google_tokens TO service_role;

-- Table pour tracker les événements synchronisés (éviter les doublons)
CREATE TABLE IF NOT EXISTS public.google_calendar_sync (
  id bigint generated always as identity primary key,
  utilisateur_id uuid references auth.users(id) on delete cascade,
  hbplus_evenement_id bigint references public.evenements(id) on delete cascade,
  google_event_id text not null,
  derniere_synchro timestamptz default now(),
  created_at timestamptz default now(),
  UNIQUE(utilisateur_id, hbplus_evenement_id)
);

ALTER TABLE public.google_calendar_sync ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own sync"
  ON public.google_calendar_sync FOR ALL
  USING (auth.uid() = utilisateur_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.google_calendar_sync TO authenticated;
GRANT ALL ON public.google_calendar_sync TO service_role;
;
