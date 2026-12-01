-- ============================================================
-- HB+ V1
-- Types de documents commerciaux importables
-- ============================================================

alter table public.commercial_documents
  drop constraint if exists
  commercial_documents_document_type_check;

alter table public.commercial_documents
  add constraint
  commercial_documents_document_type_check
  check (
    document_type in (
      'quote',
      'contract',
      'mission_letter',
      'commercial_proposal',
      'purchase_order',
      'custom'
    )
  );

-- Les modèles HB+ restent volontairement inchangés.
-- quote et purchase_order concernent ici l'import V1.
