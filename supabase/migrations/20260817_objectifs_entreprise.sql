-- ============================================================
-- HB+ V4 · Objectifs d'entreprise
-- ============================================================

create table if not exists public.objectifs_entreprise (
  id uuid primary key default gen_random_uuid(),

  utilisateur_id uuid not null
    references auth.users(id)
    on delete cascade,

  titre text not null,

  description text,

  principal boolean not null default false,

  parent_id uuid
    references public.objectifs_entreprise(id)
    on delete cascade,

  progression integer not null default 0
    check (
      progression >= 0
      and progression <= 100
    ),

  deadline date,

  statut text not null default 'actif'
    check (
      statut in (
        'actif',
        'termine',
        'archive'
      )
    ),

  ordre integer not null default 0,

  created_at timestamptz not null default now(),

  updated_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────
-- Un seul objectif principal actif par utilisatrice
-- ─────────────────────────────────────────────

create unique index if not exists
  objectifs_entreprise_principal_unique
on public.objectifs_entreprise(utilisateur_id)
where
  principal = true
  and statut = 'actif';


-- ─────────────────────────────────────────────
-- Index de lecture
-- ─────────────────────────────────────────────

create index if not exists
  objectifs_entreprise_user_idx
on public.objectifs_entreprise(utilisateur_id);

create index if not exists
  objectifs_entreprise_parent_idx
on public.objectifs_entreprise(parent_id);


-- ─────────────────────────────────────────────
-- RLS
-- ─────────────────────────────────────────────

alter table public.objectifs_entreprise
enable row level security;


drop policy if exists
  "objectifs_entreprise_select_own"
on public.objectifs_entreprise;

create policy
  "objectifs_entreprise_select_own"
on public.objectifs_entreprise
for select
to authenticated
using (
  auth.uid() = utilisateur_id
);


drop policy if exists
  "objectifs_entreprise_insert_own"
on public.objectifs_entreprise;

create policy
  "objectifs_entreprise_insert_own"
on public.objectifs_entreprise
for insert
to authenticated
with check (
  auth.uid() = utilisateur_id
);


drop policy if exists
  "objectifs_entreprise_update_own"
on public.objectifs_entreprise;

create policy
  "objectifs_entreprise_update_own"
on public.objectifs_entreprise
for update
to authenticated
using (
  auth.uid() = utilisateur_id
)
with check (
  auth.uid() = utilisateur_id
);


drop policy if exists
  "objectifs_entreprise_delete_own"
on public.objectifs_entreprise;

create policy
  "objectifs_entreprise_delete_own"
on public.objectifs_entreprise
for delete
to authenticated
using (
  auth.uid() = utilisateur_id
);


-- ─────────────────────────────────────────────
-- Permissions SQL
-- ─────────────────────────────────────────────

grant select, insert, update, delete
on public.objectifs_entreprise
to authenticated;
