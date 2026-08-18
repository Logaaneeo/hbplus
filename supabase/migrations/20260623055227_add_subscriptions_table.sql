
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id bigint generated always as identity primary key,
  utilisateur_id uuid references auth.users(id) on delete cascade unique,
  plan text not null default 'free' check (plan in ('free', 'beta', 'pro', 'b2b')),
  stripe_customer_id text,
  stripe_subscription_id text,
  stripe_price_id text,
  statut text default 'active' check (statut in ('active', 'cancelled', 'past_due', 'trialing')),
  date_debut timestamptz default now(),
  date_fin timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own subscription"
  ON public.subscriptions FOR SELECT
  USING (auth.uid() = utilisateur_id);

GRANT SELECT ON public.subscriptions TO authenticated;
GRANT INSERT, UPDATE ON public.subscriptions TO service_role;

-- Fonction pour créer automatiquement une subscription free à l'inscription
CREATE OR REPLACE FUNCTION public.handle_new_user_subscription()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.subscriptions (utilisateur_id, plan)
  VALUES (new.id, 'free')
  ON CONFLICT (utilisateur_id) DO NOTHING;
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger sur auth.users
DROP TRIGGER IF EXISTS on_auth_user_created_subscription ON auth.users;
CREATE TRIGGER on_auth_user_created_subscription
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_subscription();
;
