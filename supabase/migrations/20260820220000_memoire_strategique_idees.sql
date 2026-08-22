-- ============================================================
-- HB+ · Mémoire stratégique Brain
-- Une idée/tâche peut dormir puis remonter au bon moment.
-- ============================================================

alter table public.idees
  add column if not exists temporalite_detectee boolean default false,
  add column if not exists evenement_temporel text,
  add column if not exists date_evenement date,
  add column if not exists attention_at date,
  add column if not exists temporalite_source text,
  add column if not exists confiance_temporelle numeric(4,3),
  add column if not exists statut_attention text default 'maintenant',
  add column if not exists score_strategique numeric default 0,
  add column if not exists raison_strategique text,
  add column if not exists analyse_strategique_at timestamptz;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'idees_statut_attention_check'
  ) then
    alter table public.idees
      add constraint idees_statut_attention_check
      check (
        statut_attention in (
          'plus_tard',
          'a_surveiller',
          'fenetre_approche',
          'maintenant',
          'urgent'
        )
      );
  end if;
end $$;

create index if not exists idx_idees_attention_at
  on public.idees(attention_at)
  where archive = false;

create index if not exists idx_idees_statut_attention
  on public.idees(statut_attention)
  where archive = false;

create index if not exists idx_idees_score_strategique
  on public.idees(score_strategique desc)
  where archive = false;
