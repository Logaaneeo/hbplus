-- ============================================================
-- HB+ — CRM INTERACTIONS ↔ BRAIN PREPARED ACTION
-- ============================================================
--
-- Objectif :
-- rattacher une interaction CRM à l'action Brain exacte
-- qui l'a produite, sans fragiliser l'historique métier.
--
-- Invariants :
-- 1. lien optionnel pour ne pas impacter les interactions existantes ;
-- 2. suppression d'une action Brain => historique CRM conservé ;
-- 3. une action Brain ne peut produire qu'une seule interaction CRM.
-- ============================================================

alter table public.crm_interactions
add column if not exists brain_prepared_action_id uuid null;

alter table public.crm_interactions
drop constraint if exists crm_interactions_brain_prepared_action_id_fkey;

alter table public.crm_interactions
add constraint crm_interactions_brain_prepared_action_id_fkey
foreign key (brain_prepared_action_id)
references public.brain_prepared_actions(id)
on delete set null;

create unique index if not exists crm_interactions_brain_prepared_action_unique
on public.crm_interactions (brain_prepared_action_id)
where brain_prepared_action_id is not null;

comment on column public.crm_interactions.brain_prepared_action_id is
'Action Brain préparée/exécutée ayant produit cette interaction CRM. Sert notamment à garantir l''idempotence des effets post-exécution.';
