alter table public.taches_projet
  add column if not exists evenement_id bigint references public.evenements(id) on delete set null;

alter table public.projets
  add column if not exists evenement_id bigint references public.evenements(id) on delete set null;;
