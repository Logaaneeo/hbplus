alter table public.crm_opportunites
  add column if not exists prochaine_action_source text null;

alter table public.crm_opportunites
  drop constraint if exists crm_opportunites_prochaine_action_source_check;

alter table public.crm_opportunites
  add constraint crm_opportunites_prochaine_action_source_check
  check (
    prochaine_action_source is null
    or prochaine_action_source in ('manual', 'rule', 'brain')
  );;
