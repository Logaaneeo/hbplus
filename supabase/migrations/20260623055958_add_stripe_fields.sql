
-- Ajouter les champs Stripe à la table subscriptions si pas déjà là
ALTER TABLE public.subscriptions 
  ADD COLUMN IF NOT EXISTS stripe_customer_id text,
  ADD COLUMN IF NOT EXISTS stripe_subscription_id text,
  ADD COLUMN IF NOT EXISTS stripe_price_id text,
  ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean default false,
  ADD COLUMN IF NOT EXISTS current_period_end timestamptz;

-- Table des sessions checkout (pour tracker les paiements en attente)
CREATE TABLE IF NOT EXISTS public.checkout_sessions (
  id text primary key,
  utilisateur_id uuid references auth.users(id) on delete cascade,
  statut text default 'pending' check (statut in ('pending', 'complete', 'expired')),
  created_at timestamptz default now()
);

ALTER TABLE public.checkout_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read their own sessions" ON public.checkout_sessions
  FOR SELECT USING (auth.uid() = utilisateur_id);
GRANT SELECT ON public.checkout_sessions TO authenticated;
GRANT INSERT, UPDATE ON public.checkout_sessions TO service_role;
;
