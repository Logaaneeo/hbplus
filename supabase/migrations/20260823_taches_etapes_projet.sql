-- ============================================================
-- HB+ — TÂCHES RANGÉES DANS LES ÉTAPES D'UN PROJET
-- ============================================================

alter table public.idees_projets
add column if not exists etape_id uuid null;

-- Si une tentative précédente a créé etape_id en bigint,
-- on la recrée proprement en UUID.
do $$
declare
  type_etape text;
begin
  select data_type
  into type_etape
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'idees_projets'
    and column_name = 'etape_id';

  if type_etape is not null and type_etape <> 'uuid' then

    alter table public.idees_projets
    drop constraint if exists idees_projets_etape_id_fkey;

    alter table public.idees_projets
    drop column etape_id;

    alter table public.idees_projets
    add column etape_id uuid null;

  end if;
end $$;

alter table public.idees_projets
drop constraint if exists idees_projets_etape_id_fkey;

alter table public.idees_projets
add constraint idees_projets_etape_id_fkey
foreign key (etape_id)
references public.etapes_projet(id)
on delete set null;

create index if not exists
idx_idees_projets_etape_id
on public.idees_projets(etape_id);

comment on column public.idees_projets.etape_id is
'Étape du chemin à laquelle cette tâche contribue. NULL = tâche du projet encore sans étape.';
