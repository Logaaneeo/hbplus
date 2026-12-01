-- HB+ — Catalogue commercial
-- Distingue :
-- actif = proposé ou non dans HB+
-- archive = rangé hors du catalogue courant

alter table public.crm_catalogue
  add column archive boolean not null default false;

comment on column public.crm_catalogue.actif is
  'true = produit proposé dans HB+ ; false = produit temporairement désactivé';

comment on column public.crm_catalogue.archive is
  'true = produit archivé et masqué du catalogue courant';

create index if not exists crm_catalogue_user_archive_idx
  on public.crm_catalogue (utilisateur_id, archive);
