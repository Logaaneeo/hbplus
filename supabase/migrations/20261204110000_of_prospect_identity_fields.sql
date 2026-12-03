-- Champs d'identification et de facturation conditionnels du prospect OF.
-- Ils restent optionnels : la fiche ne collecte que les données utiles au contexte.

alter table public.of_opportunite_details
  add column if not exists type_client text
    check (type_client is null or type_client in ('particulier','entreprise')),
  add column if not exists date_naissance date,
  add column if not exists adresse text,
  add column if not exists code_postal text,
  add column if not exists ville text,
  add column if not exists pays text,
  add column if not exists raison_sociale text,
  add column if not exists siret text,
  add column if not exists payeur_nom text,
  add column if not exists payeur_email text,
  add column if not exists payeur_adresse text;

comment on column public.of_opportunite_details.date_naissance is
'Information facultative à collecter uniquement lorsqu’un document ou le dispositif de financement l’exige.';
comment on column public.of_opportunite_details.siret is
'SIRET de la structure payeuse ou employeuse, selon le contexte.';
