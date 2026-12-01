alter table public.crm_opportunites
  add column if not exists prochaine_action_has_time boolean;

comment on column public.crm_opportunites.prochaine_action_has_time is
  'Indique si l heure de prochaine_action_at a ete explicitement definie et doit etre affichee.';;
