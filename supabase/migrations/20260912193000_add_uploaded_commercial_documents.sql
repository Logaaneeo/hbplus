begin;

-- ============================================================
-- HB+ — DOCUMENTS CRM IMPORTES
--
-- commercial_documents reste l'agrégat documentaire du dossier.
--
-- source_type = generated :
--   document produit depuis un modèle HB+
--
-- source_type = uploaded :
--   fichier fourni directement par l'utilisatrice
--
-- Les documents historiques deviennent implicitement "generated"
-- grâce au DEFAULT.
-- ============================================================

alter table public.commercial_documents
  add column if not exists source_type text
    not null
    default 'generated';

alter table public.commercial_documents
  add column if not exists storage_path text;

alter table public.commercial_documents
  add column if not exists file_name text;

alter table public.commercial_documents
  add column if not exists mime_type text;

alter table public.commercial_documents
  add column if not exists file_size bigint;

alter table public.commercial_documents
  add column if not exists sent_at timestamptz;


-- ------------------------------------------------------------
-- ORIGINE
-- ------------------------------------------------------------

alter table public.commercial_documents
  drop constraint if exists commercial_documents_source_type_check;

alter table public.commercial_documents
  add constraint commercial_documents_source_type_check
  check (
    source_type in (
      'generated',
      'uploaded'
    )
  );


-- ------------------------------------------------------------
-- TAILLE FICHIER
-- ------------------------------------------------------------

alter table public.commercial_documents
  drop constraint if exists commercial_documents_file_size_check;

alter table public.commercial_documents
  add constraint commercial_documents_file_size_check
  check (
    file_size is null
    or file_size >= 0
  );


-- ------------------------------------------------------------
-- CONTRAT DOCUMENT IMPORTE
--
-- Un document uploaded doit impérativement avoir :
-- - un chemin Storage
-- - un nom de fichier
--
-- On ne force volontairement ni MIME ni taille :
-- certains fichiers/clients peuvent ne pas les fournir.
-- ------------------------------------------------------------

alter table public.commercial_documents
  drop constraint if exists commercial_documents_uploaded_file_check;

alter table public.commercial_documents
  add constraint commercial_documents_uploaded_file_check
  check (
    source_type <> 'uploaded'
    or (
      storage_path is not null
      and length(trim(storage_path)) > 0
      and file_name is not null
      and length(trim(file_name)) > 0
    )
  );


create index if not exists
  commercial_documents_user_opportunity_source_idx
on public.commercial_documents (
  utilisateur_id,
  opportunite_id,
  source_type
);


comment on column public.commercial_documents.source_type is
  'Origine du document : generated depuis HB+ ou uploaded par l utilisatrice.';

comment on column public.commercial_documents.storage_path is
  'Chemin privé Supabase Storage. Ne jamais stocker une URL signée ici.';

comment on column public.commercial_documents.sent_at is
  'Dernier envoi réussi du document au client.';


commit;
