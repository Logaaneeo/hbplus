
-- =========================================================
-- HB+ — Ressources privées des modèles de documents
-- =========================================================

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'document-template-assets',
  'document-template-assets',
  false,
  5242880,
  array[
    'image/png',
    'image/jpeg',
    'image/webp'
  ]::text[]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;


-- =========================================================
-- Storage RLS
-- Convention :
-- utilisateur_id/template_id/fichier
-- =========================================================

drop policy if exists
  document_template_assets_select_own
on storage.objects;

create policy
  document_template_assets_select_own
on storage.objects
for select
to authenticated
using (
  bucket_id =
    'document-template-assets'
  and
  (storage.foldername(name))[1] =
    auth.uid()::text
);


drop policy if exists
  document_template_assets_insert_own
on storage.objects;

create policy
  document_template_assets_insert_own
on storage.objects
for insert
to authenticated
with check (
  bucket_id =
    'document-template-assets'
  and
  (storage.foldername(name))[1] =
    auth.uid()::text
);


drop policy if exists
  document_template_assets_update_own
on storage.objects;

create policy
  document_template_assets_update_own
on storage.objects
for update
to authenticated
using (
  bucket_id =
    'document-template-assets'
  and
  (storage.foldername(name))[1] =
    auth.uid()::text
)
with check (
  bucket_id =
    'document-template-assets'
  and
  (storage.foldername(name))[1] =
    auth.uid()::text
);


drop policy if exists
  document_template_assets_delete_own
on storage.objects;

create policy
  document_template_assets_delete_own
on storage.objects
for delete
to authenticated
using (
  bucket_id =
    'document-template-assets'
  and
  (storage.foldername(name))[1] =
    auth.uid()::text
);


-- =========================================================
-- Logo entreprise
-- On stocke uniquement le chemin Storage.
-- Jamais une URL signée durable.
-- =========================================================

alter table public.parametres_activite
  add column if not exists
    logo_path text null;


comment on column
  public.parametres_activite.logo_path
is
  'Chemin privé Supabase Storage du logo entreprise.';


-- =========================================================
-- Mise en page des modèles
-- =========================================================

alter table public.document_templates
  add column if not exists
    page_settings jsonb not null
    default '{
      "format": "A4",
      "orientation": "portrait",
      "margins": {
        "top": 20,
        "right": 20,
        "bottom": 20,
        "left": 20
      },
      "headerHeight": 15,
      "footerHeight": 15,
      "showPageNumbers": false
    }'::jsonb;


alter table public.document_templates
  add column if not exists
    header_rich jsonb null;


alter table public.document_templates
  add column if not exists
    footer_rich jsonb null;


comment on column
  public.document_templates.page_settings
is
  'Configuration de page du modèle. Dimensions exprimées en millimètres.';


comment on column
  public.document_templates.header_rich
is
  'Contenu riche TipTap de l''en-tête du document.';


comment on column
  public.document_templates.footer_rich
is
  'Contenu riche TipTap du pied de page du document.';

