-- Publier les tables lues par WorkMom pour que Realtime diffuse leurs changements.
alter publication supabase_realtime add table public.idees;
alter publication supabase_realtime add table public.evenements;
alter publication supabase_realtime add table public.projets;
alter publication supabase_realtime add table public.contextes_de_vie;

-- Sans REPLICA IDENTITY FULL, un DELETE ne transporte que la clé primaire :
-- le filtre par utilisateur_id ne pourrait pas s'appliquer et l'événement serait perdu.
alter table public.idees replica identity full;
alter table public.evenements replica identity full;
alter table public.projets replica identity full;
alter table public.contextes_de_vie replica identity full;;
