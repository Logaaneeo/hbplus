
-- Fix streaks
GRANT SELECT, INSERT, UPDATE ON public.streaks TO authenticated;

-- Fix user_settings
GRANT SELECT, INSERT, UPDATE ON public.user_settings TO authenticated;

-- Fix push_subscriptions — la colonne s'appelle user_id pas utilisateur_id
-- Vérifier la structure réelle
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'push_subscriptions' AND column_name = 'utilisateur_id'
  ) THEN
    -- La colonne s'appelle user_id, on ajoute un alias via une vue ou on laisse tel quel
    RAISE NOTICE 'push_subscriptions utilise user_id pas utilisateur_id';
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_subscriptions TO authenticated;

-- Fix subscriptions
GRANT SELECT ON public.subscriptions TO authenticated;

-- Fix consentements
GRANT SELECT, INSERT, UPDATE ON public.consentements TO authenticated;

-- Fix feedbacks  
GRANT SELECT, INSERT ON public.feedbacks TO authenticated;

-- Fix checkout_sessions
GRANT SELECT ON public.checkout_sessions TO authenticated;
;
