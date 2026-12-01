alter table public.crm_interactions
  add column if not exists source_type text,
  add column if not exists source_id text;

create unique index if not exists crm_interactions_source_unique
  on public.crm_interactions (
    utilisateur_id,
    opportunite_id,
    source_type,
    source_id
  )
  where source_type is not null
    and source_id is not null
    and opportunite_id is not null;
