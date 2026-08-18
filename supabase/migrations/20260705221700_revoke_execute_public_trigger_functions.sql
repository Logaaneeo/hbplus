-- Le droit d'exécution venait du rôle "public" (hérité par anon/authenticated).
-- On le retire : ces fonctions ne doivent être appelées que par leurs triggers,
-- qui s'exécutent indépendamment de ce GRANT.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user_subscription() FROM public;;
