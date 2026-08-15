-- ============================================================
-- HB+ · Intelligence métier V1
-- Décisions séparées des idées / tâches.
-- À exécuter dans Supabase SQL Editor AVANT de brancher DecisionFlow.
-- ============================================================

create table if not exists public.decisions (
  id uuid primary key default gen_random_uuid(),
  utilisateur_id uuid not null,
  question text not null,
  sphere text not null default 'pro'
    check (sphere in ('pro', 'perso')),
  statut text not null default 'ouverte'
    check (statut in ('ouverte', 'reportee', 'decidee')),
  importance integer not null default 2
    check (importance between 1 and 3),
  projet_id bigint null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  decided_at timestamptz null
);

create index if not exists decisions_utilisateur_statut_idx
  on public.decisions(utilisateur_id, statut);

alter table public.decisions enable row level security;

drop policy if exists "decisions_select_own" on public.decisions;
create policy "decisions_select_own"
on public.decisions
for select
using (auth.uid() = utilisateur_id);

drop policy if exists "decisions_insert_own" on public.decisions;
create policy "decisions_insert_own"
on public.decisions
for insert
with check (auth.uid() = utilisateur_id);

drop policy if exists "decisions_update_own" on public.decisions;
create policy "decisions_update_own"
on public.decisions
for update
using (auth.uid() = utilisateur_id)
with check (auth.uid() = utilisateur_id);

drop policy if exists "decisions_delete_own" on public.decisions;
create policy "decisions_delete_own"
on public.decisions
for delete
using (auth.uid() = utilisateur_id);

-- Realtime
do $$
begin
  alter publication supabase_realtime add table public.decisions;
exception
  when duplicate_object then null;
end $$;
