
CREATE TABLE IF NOT EXISTS public.consentements (
  id bigint generated always as identity primary key,
  utilisateur_id uuid references auth.users(id) on delete cascade,
  analytics boolean default false,
  date_consentement timestamptz default now(),
  ip_hash text,
  version text default '1.0'
);

ALTER TABLE public.consentements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own consent" ON public.consentements
  FOR ALL USING (auth.uid() = utilisateur_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.consentements TO authenticated;
;
