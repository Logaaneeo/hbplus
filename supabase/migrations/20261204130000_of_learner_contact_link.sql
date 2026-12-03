-- Rattachement stable entre le contact CRM et sa fiche apprenant OF.
-- La conversion d'un devis accepté réutilise le contact existant, sans doublon.
alter table public.of_apprenants
  add column if not exists contact_id bigint
  references public.contacts(id) on delete set null;

create unique index if not exists of_apprenants_org_contact_uidx
  on public.of_apprenants (organisation_id, contact_id)
  where contact_id is not null;

comment on column public.of_apprenants.contact_id is
'Contact CRM d’origine. Permet de faire évoluer une fiche prospect vers un dossier apprenant sans créer une seconde identité.';
