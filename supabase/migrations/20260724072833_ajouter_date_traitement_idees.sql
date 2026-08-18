-- L'historique doit dire À QUELLE HEURE une chose a été réglée.
-- `traite` est un booléen : il ne porte aucune date. On ajoute l'horodatage.
alter table public.idees add column if not exists date_traitement timestamptz;

-- Les éléments déjà cochés gardent une trace plausible plutôt que rien du tout.
update public.idees
   set date_traitement = coalesce(date_traitement, created_at)
 where traite = true and date_traitement is null;

create index if not exists idees_date_traitement_idx
  on public.idees (utilisateur_id, date_traitement desc);;
