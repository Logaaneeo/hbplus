-- ============================================================
-- HB+ CRM
-- Relier les événements du Planning aux opportunités commerciales
-- ============================================================
--
-- Un rendez-vous commercial reste un événement Planning normal.
-- Il peut simplement être rattaché à une opportunité CRM.
--
-- ON DELETE SET NULL :
-- supprimer une opportunité ne supprime pas automatiquement
-- un événement réel/historique du Planning.
-- ============================================================

alter table public.evenements
  add column if not exists crm_opportunite_id bigint null;
alter table public.evenements
  drop constraint if exists evenements_crm_opportunite_id_fkey;
alter table public.evenements
  add constraint evenements_crm_opportunite_id_fkey
  foreign key (crm_opportunite_id)
  references public.crm_opportunites(id)
  on delete set null;
create index if not exists evenements_crm_opportunite_id_idx
  on public.evenements(crm_opportunite_id);
comment on column public.evenements.crm_opportunite_id is
  'Opportunité CRM éventuellement liée à cet événement Planning.';
