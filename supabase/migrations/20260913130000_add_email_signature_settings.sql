begin;

alter table public.parametres_activite
  add column if not exists email_signature_enabled boolean
  not null default false;

alter table public.parametres_activite
  add column if not exists email_signature text
  null;

comment on column public.parametres_activite.email_signature_enabled is
'Indique si la signature email de l’activité doit être ajoutée automatiquement aux emails CRM.';

comment on column public.parametres_activite.email_signature is
'Contenu de la signature email ajoutée automatiquement aux emails CRM.';

commit;
