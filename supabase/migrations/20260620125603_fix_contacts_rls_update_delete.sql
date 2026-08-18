
CREATE POLICY "Enable update for authenticated users" ON public.contacts
  FOR UPDATE TO authenticated
  USING (utilisateur_id = auth.uid())
  WITH CHECK (utilisateur_id = auth.uid());

CREATE POLICY "Enable delete for authenticated users" ON public.contacts
  FOR DELETE TO authenticated
  USING (utilisateur_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.contacts TO authenticated;
;
