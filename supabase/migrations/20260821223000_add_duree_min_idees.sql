-- ============================================================
-- HB+ · Durée estimée des tâches / imprévus
-- ============================================================

alter table public.idees
  add column if not exists duree_min integer;

comment on column public.idees.duree_min is
  'Durée estimée de l''élément en minutes.';
