-- ============================================================
-- HB+ — BRAIN NIVEAU 2
-- Actions préparées en attente de validation humaine.
--
-- IMPORTANT :
-- - prepared != approved
-- - approved != executed
-- - une action ne peut être présentée comme exécutée
--   que si son état et sa preuve d'exécution l'attestent.
-- ============================================================

create table public.brain_prepared_actions (
  id uuid primary key default gen_random_uuid(),

  utilisateur_id uuid not null
    references auth.users(id)
    on delete cascade,

  -- Contexte métier facultatif.
  relation_id bigint null
    references public.crm_relations(id)
    on delete cascade,

  opportunite_id bigint null,

  projet_id bigint null,

  -- Type générique : le Niveau 2 n'est pas limité aux emails.
  action_type text not null,

  -- Résumé lisible par l'utilisatrice.
  title text not null,

  -- Pourquoi Brain a préparé cette action.
  rationale text null,

  -- Données nécessaires à la préparation / exécution.
  -- Exemple email :
  -- {
  --   "to": "...",
  --   "subject": "...",
  --   "body": "..."
  -- }
  payload jsonb not null default '{}'::jsonb,

  -- Contexte ayant servi à produire l'action.
  context jsonb not null default '{}'::jsonb,

  status text not null default 'prepared',

  prepared_at timestamptz not null default now(),
  approved_at timestamptz null,
  executed_at timestamptz null,
  cancelled_at timestamptz null,
  failed_at timestamptz null,

  -- Preuve factuelle de l'exécution réelle.
  -- Ex. identifiant SMTP / interaction / document / événement.
  execution_proof jsonb null,

  -- Résultat structuré éventuel.
  result jsonb null,

  error_message text null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint brain_prepared_actions_status_check
    check (
      status in (
        'prepared',
        'approved',
        'executed',
        'cancelled',
        'obsolete',
        'failed'
      )
    ),

  constraint brain_prepared_actions_action_type_check
    check (
      action_type in (
        'email',
        'meeting',
        'crm_update',
        'document',
        'project_action',
        'web_research'
      )
    ),

  constraint brain_prepared_actions_executed_contract_check
    check (
      (
        status = 'executed'
        and executed_at is not null
        and execution_proof is not null
      )
      or
      (
        status <> 'executed'
        and executed_at is null
      )
    ),

  constraint brain_prepared_actions_approved_contract_check
    check (
      (
        status in ('approved', 'executed', 'failed')
        and approved_at is not null
      )
      or
      (
        status not in ('approved', 'executed', 'failed')
      )
    ),

  constraint brain_prepared_actions_cancelled_contract_check
    check (
      (
        status in ('cancelled', 'obsolete')
        and cancelled_at is not null
      )
      or
      (
        status not in ('cancelled', 'obsolete')
        and cancelled_at is null
      )
    ),

  constraint brain_prepared_actions_failed_contract_check
    check (
      (
        status = 'failed'
        and failed_at is not null
        and error_message is not null
      )
      or
      (
        status <> 'failed'
        and failed_at is null
      )
    ),

  constraint brain_prepared_actions_opportunity_owner_fkey
    foreign key (
      opportunite_id,
      utilisateur_id
    )
    references public.crm_opportunites(
      id,
      utilisateur_id
    )
    on delete cascade,

  constraint brain_prepared_actions_project_owner_fkey
    foreign key (
      projet_id,
      utilisateur_id
    )
    references public.projets(
      id,
      utilisateur_id
    )
    on delete cascade
);

create index brain_prepared_actions_user_status_idx
  on public.brain_prepared_actions (
    utilisateur_id,
    status,
    prepared_at desc
  );

create index brain_prepared_actions_opportunity_idx
  on public.brain_prepared_actions (
    opportunite_id
  )
  where opportunite_id is not null;

create index brain_prepared_actions_project_idx
  on public.brain_prepared_actions (
    projet_id
  )
  where projet_id is not null;

alter table public.brain_prepared_actions
  enable row level security;

create policy brain_prepared_actions_select_own
on public.brain_prepared_actions
for select
using (
  utilisateur_id = (
    select auth.uid()
  )
);

create policy brain_prepared_actions_insert_own
on public.brain_prepared_actions
for insert
with check (
  utilisateur_id = (
    select auth.uid()
  )
  and (
    relation_id is null
    or exists (
      select 1
      from public.crm_relations r
      where r.id = relation_id
        and r.utilisateur_id = (
          select auth.uid()
        )
    )
  )
);

-- Pas de policy UPDATE générale volontairement.
--
-- Les transitions de cycle de vie seront ensuite effectuées
-- par des RPC dédiées :
-- prepared -> approved
-- prepared/approved -> cancelled|obsolete
-- approved -> executed|failed
--
-- Cela empêchera le frontend de déclarer arbitrairement
-- une action "executed".

comment on table public.brain_prepared_actions is
'Registre persistant des actions préparées par Brain. Sépare strictement préparation, validation humaine et exécution réelle.';

comment on column public.brain_prepared_actions.execution_proof is
'Preuve structurée obligatoire lorsqu’une action est réellement exécutée.';

comment on column public.brain_prepared_actions.payload is
'Contenu concret préparé par Brain, par exemple destinataire, objet et corps d’un email.';
