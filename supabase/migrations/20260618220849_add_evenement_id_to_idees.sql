alter table public.idees
  add column if not exists evenement_id bigint references public.evenements(id) on delete set null;;
