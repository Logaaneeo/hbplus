
-- DELETE manquant sur projets
CREATE POLICY "Enable delete for authenticated users" ON public.projets
  FOR DELETE TO authenticated
  USING (utilisateur_id = auth.uid());

-- Supprimer la policy INSERT en doublon sur notes_projet
DROP POLICY IF EXISTS "Enable insert for users based on user_id" ON public.notes_projet;
;
