-- Chaque utilisateur n'accède qu'aux objets de SON dossier
-- (les fichiers sont rangés sous "<utilisateur_id>/<projet_id>/...").
DROP POLICY IF EXISTS "Give users authenticated access to folder og9moi_0" ON storage.objects;
DROP POLICY IF EXISTS "Give users authenticated access to folder og9moi_1" ON storage.objects;
DROP POLICY IF EXISTS "Give users authenticated access to folder og9moi_2" ON storage.objects;
DROP POLICY IF EXISTS "Give users authenticated access to folder og9moi_3" ON storage.objects;

CREATE POLICY "docs_select_own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'documents-projets' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "docs_insert_own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documents-projets' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "docs_update_own" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'documents-projets' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'documents-projets' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "docs_delete_own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'documents-projets' AND (storage.foldername(name))[1] = auth.uid()::text);;
