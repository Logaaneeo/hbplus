-- ============================================================
-- HB+ V1
-- Etat commercial des documents
--
-- statut            = cycle technique du document
-- commercial_status = résultat commercial du document
-- ============================================================

alter table public.commercial_documents
  add column if not exists commercial_status text
    not null
    default 'pending';

alter table public.commercial_documents
  drop constraint if exists
  commercial_documents_commercial_status_check;

alter table public.commercial_documents
  add constraint
  commercial_documents_commercial_status_check
  check (
    commercial_status in (
      'pending',
      'accepted',
      'refused',
      'expired'
    )
  );

create index if not exists
  commercial_documents_commercial_status_idx
on public.commercial_documents (
  utilisateur_id,
  commercial_status
);

comment on column
  public.commercial_documents.commercial_status
is
  'Etat commercial du document, indépendant de son cycle technique : pending, accepted, refused ou expired.';
