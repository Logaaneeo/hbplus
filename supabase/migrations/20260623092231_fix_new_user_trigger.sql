
-- Fonction qui crée toutes les lignes nécessaires pour un nouvel utilisateur
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  -- Créer user_settings
  INSERT INTO public.user_settings (utilisateur_id, onboarding_termine, tour_termine)
  VALUES (new.id, false, false)
  ON CONFLICT (utilisateur_id) DO NOTHING;

  -- Créer subscription free
  INSERT INTO public.subscriptions (utilisateur_id, plan)
  VALUES (new.id, 'free')
  ON CONFLICT (utilisateur_id) DO NOTHING;

  -- Créer streak initial
  INSERT INTO public.streaks (user_id, current_streak, last_active_date, updated_at)
  VALUES (new.id, 0, CURRENT_DATE, now())
  ON CONFLICT (user_id) DO NOTHING;

  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Supprimer les anciens triggers séparés
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created_subscription ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created_streak ON auth.users;

-- Un seul trigger propre
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
;
