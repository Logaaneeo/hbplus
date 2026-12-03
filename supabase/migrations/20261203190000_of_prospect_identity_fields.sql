alter table public.of_opportunite_details
  add column if not exists prenom text,
  add column if not exists nom text;

comment on column public.of_opportunite_details.prenom is 'Prénom renseigné dans la fiche prospect OF';
comment on column public.of_opportunite_details.nom is 'Nom renseigné dans la fiche prospect OF';