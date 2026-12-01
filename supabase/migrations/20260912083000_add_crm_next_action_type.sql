alter table public.crm_opportunites
  add column if not exists prochaine_action_type text null;

alter table public.crm_opportunites
  drop constraint if exists crm_opportunites_prochaine_action_type_check;

alter table public.crm_opportunites
  add constraint crm_opportunites_prochaine_action_type_check
  check (
    prochaine_action_type is null
    or prochaine_action_type in ('quote_followup')
  );

comment on column public.crm_opportunites.prochaine_action_type is
  'Nature métier structurée de la prochaine action. NULL = action non typée. quote_followup = relance de devis.';
