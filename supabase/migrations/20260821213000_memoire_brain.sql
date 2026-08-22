-- ============================================================
-- HB+ · Mémoire Brain générique
-- Informations et souvenirs hors Banque / TOP 3
-- ============================================================

create table if not exists public.memoire_brain (
  id uuid primary key default gen_random_uuid(),

  utilisateur_id uuid not null,

  texte text not null,

  type_source text not null default 'information',
  source text not null default 'decharge',

  sphere text not null default 'pro',

  contexte jsonb default '{}'::jsonb,

  date_evenement date,
  attention_at date,

  archive boolean not null default false,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_memoire_brain_utilisateur
  on public.memoire_brain(utilisateur_id);

create index if not exists idx_memoire_brain_attention_at
  on public.memoire_brain(attention_at)
  where archive = false;

create index if not exists idx_memoire_brain_type_source
  on public.memoire_brain(type_source)
  where archive = false;


-- ============================================================
-- SÉCURITÉ — isolation stricte par utilisatrice
-- ============================================================

alter table public.memoire_brain
  enable row level security;

create policy "memoire_brain_select_own"
  on public.memoire_brain
  for select
  to authenticated
  using (utilisateur_id = auth.uid());

create policy "memoire_brain_insert_own"
  on public.memoire_brain
  for insert
  to authenticated
  with check (utilisateur_id = auth.uid());

create policy "memoire_brain_update_own"
  on public.memoire_brain
  for update
  to authenticated
  using (utilisateur_id = auth.uid())
  with check (utilisateur_id = auth.uid());

create policy "memoire_brain_delete_own"
  on public.memoire_brain
  for delete
  to authenticated
  using (utilisateur_id = auth.uid());
