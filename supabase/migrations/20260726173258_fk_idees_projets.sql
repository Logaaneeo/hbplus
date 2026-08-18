-- Nettoyer les références orphelines (projet supprimé) pour ne pas bloquer la FK.
update public.idees i
set projet_id = null
where projet_id is not null
  and not exists (select 1 from public.projets p where p.id = i.projet_id);

-- La clé étrangère manquante : c'est elle que PostgREST exige pour la jointure idees->projets.
alter table public.idees
  add constraint idees_projet_id_fkey
  foreign key (projet_id) references public.projets(id) on delete set null;;
