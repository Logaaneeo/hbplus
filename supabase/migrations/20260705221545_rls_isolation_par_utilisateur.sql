
-- ─────────────────────────────────────────────────────────────
-- Isolation multi-locataire : chaque utilisateur ne voit / ne
-- modifie QUE ses propres lignes. Remplace les policies "true".
-- ─────────────────────────────────────────────────────────────

-- 1. Repartir propre : suppression de TOUTES les policies existantes
--    sur les 10 tables (une policy "true" oubliée ré-ouvrirait tout,
--    car les policies permissives sont OR'ées).
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT policyname, tablename FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('idees','projets','taches_projet','notes_projet',
                        'documents_projet','evenements','contacts',
                        'historique_idees','idees_projets','utilisateurs')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

-- 2. Tables avec colonne utilisateur_id (uuid) → scope direct.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['idees','projets','taches_projet','notes_projet',
                           'documents_projet','evenements','contacts','historique_idees']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format($f$CREATE POLICY "%1$s_select_own" ON public.%1$I FOR SELECT TO authenticated USING (utilisateur_id = auth.uid())$f$, t);
    EXECUTE format($f$CREATE POLICY "%1$s_insert_own" ON public.%1$I FOR INSERT TO authenticated WITH CHECK (utilisateur_id = auth.uid())$f$, t);
    EXECUTE format($f$CREATE POLICY "%1$s_update_own" ON public.%1$I FOR UPDATE TO authenticated USING (utilisateur_id = auth.uid()) WITH CHECK (utilisateur_id = auth.uid())$f$, t);
    EXECUTE format($f$CREATE POLICY "%1$s_delete_own" ON public.%1$I FOR DELETE TO authenticated USING (utilisateur_id = auth.uid())$f$, t);
  END LOOP;
END $$;

-- 3. idees_projets : liaison (bigint) → jointure sur idees.
ALTER TABLE public.idees_projets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "idees_projets_select_own" ON public.idees_projets FOR SELECT TO authenticated
  USING (idee_id IN (SELECT id FROM public.idees WHERE utilisateur_id = auth.uid()));
CREATE POLICY "idees_projets_insert_own" ON public.idees_projets FOR INSERT TO authenticated
  WITH CHECK (idee_id IN (SELECT id FROM public.idees WHERE utilisateur_id = auth.uid()));
CREATE POLICY "idees_projets_delete_own" ON public.idees_projets FOR DELETE TO authenticated
  USING (idee_id IN (SELECT id FROM public.idees WHERE utilisateur_id = auth.uid()));
CREATE POLICY "idees_projets_update_own" ON public.idees_projets FOR UPDATE TO authenticated
  USING (idee_id IN (SELECT id FROM public.idees WHERE utilisateur_id = auth.uid()))
  WITH CHECK (idee_id IN (SELECT id FROM public.idees WHERE utilisateur_id = auth.uid()));

-- 4. utilisateurs : table héritée, pas de colonne uuid → on scope
--    par email (chaque user ne lit/écrit que sa propre ligne).
--    Stoppe la fuite d'emails/noms de tous les inscrits.
ALTER TABLE public.utilisateurs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "utilisateurs_select_own" ON public.utilisateurs FOR SELECT TO authenticated
  USING (email = (auth.jwt() ->> 'email'));
CREATE POLICY "utilisateurs_update_own" ON public.utilisateurs FOR UPDATE TO authenticated
  USING (email = (auth.jwt() ->> 'email')) WITH CHECK (email = (auth.jwt() ->> 'email'));

-- 5. Durcissement des deux fonctions SECURITY DEFINER (hygiène) :
--    search_path figé + retrait de l'exécution directe par les clients
--    (elles restent appelées normalement par leurs triggers).
ALTER FUNCTION public.handle_new_user() SET search_path = '';
ALTER FUNCTION public.handle_new_user_subscription() SET search_path = '';
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user_subscription() FROM anon, authenticated;
;
