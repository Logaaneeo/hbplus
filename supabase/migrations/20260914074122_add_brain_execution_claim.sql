begin;

-- ============================================================
-- HB+ — BRAIN EXECUTION CLAIM
--
-- Objectif :
-- empêcher deux exécuteurs concurrents d'exécuter deux fois
-- la même action validée.
--
-- Nouveau cycle :
-- prepared -> approved -> executing -> executed
--                                  \-> failed
-- ============================================================


-- ------------------------------------------------------------
-- 1. TRACE DU DÉBUT D'EXÉCUTION
-- ------------------------------------------------------------

alter table public.brain_prepared_actions
  add column if not exists execution_started_at timestamptz null;

comment on column public.brain_prepared_actions.execution_started_at is
'Instant où Brain a acquis atomiquement le droit d’exécuter cette action. Ne constitue pas une preuve d’exécution réussie.';


-- ------------------------------------------------------------
-- 2. BACKFILL DÉFENSIF
--
-- Permet à la nouvelle contrainte d'être compatible avec
-- d'éventuelles actions executed / failed déjà existantes.
-- ------------------------------------------------------------

update public.brain_prepared_actions
set execution_started_at =
  coalesce(
    executed_at,
    failed_at,
    approved_at,
    updated_at,
    created_at
  )
where status in ('executed', 'failed')
  and execution_started_at is null;


-- ------------------------------------------------------------
-- 3. LIFECYCLE
-- ------------------------------------------------------------

alter table public.brain_prepared_actions
  drop constraint if exists brain_prepared_actions_status_check;

alter table public.brain_prepared_actions
  add constraint brain_prepared_actions_status_check
  check (
    status in (
      'prepared',
      'approved',
      'executing',
      'executed',
      'cancelled',
      'obsolete',
      'failed'
    )
  );


-- Une action en cours d'exécution a nécessairement
-- été approuvée auparavant.

alter table public.brain_prepared_actions
  drop constraint if exists brain_prepared_actions_approved_contract_check;

alter table public.brain_prepared_actions
  add constraint brain_prepared_actions_approved_contract_check
  check (
    (
      status in (
        'approved',
        'executing',
        'executed',
        'failed'
      )
      and approved_at is not null
    )
    or
    (
      status not in (
        'approved',
        'executing',
        'executed',
        'failed'
      )
    )
  );


-- Le début d'exécution est tracé uniquement lorsqu'une
-- tentative d'exécution a réellement commencé.
--
-- approved n'est PAS executing.
-- executing n'est PAS executed.

alter table public.brain_prepared_actions
  add constraint brain_prepared_actions_execution_started_contract_check
  check (
    (
      status in (
        'executing',
        'executed',
        'failed'
      )
      and execution_started_at is not null
    )
    or
    (
      status not in (
        'executing',
        'executed',
        'failed'
      )
      and execution_started_at is null
    )
  );


-- ------------------------------------------------------------
-- 4. CLAIM ATOMIQUE D'EXÉCUTION
--
-- Ce RPC :
-- - est réservé au service_role ;
-- - verrouille l'action ;
-- - vérifie son propriétaire ;
-- - ne claim QUE approved ;
-- - fait approved -> executing dans la même transaction ;
-- - ne constitue PAS une preuve d'envoi.
--
-- Deux appels concurrents ne peuvent donc pas obtenir
-- simultanément le droit d'exécuter la même action.
-- ------------------------------------------------------------

create or replace function public.claim_brain_prepared_action_execution(
  p_utilisateur_id uuid,
  p_action_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action public.brain_prepared_actions%rowtype;
begin
  if p_utilisateur_id is null then
    raise exception 'utilisateur_id requis';
  end if;

  if p_action_id is null then
    raise exception 'action_id requis';
  end if;

  select *
  into v_action
  from public.brain_prepared_actions
  where id = p_action_id
    and utilisateur_id = p_utilisateur_id
  for update;

  if not found then
    return jsonb_build_object(
      'applied', false,
      'reason', 'action_not_found'
    );
  end if;

  if v_action.status = 'executing' then
    return jsonb_build_object(
      'applied', false,
      'reason', 'already_executing',
      'action', to_jsonb(v_action)
    );
  end if;

  if v_action.status = 'executed' then
    return jsonb_build_object(
      'applied', false,
      'reason', 'already_executed',
      'action', to_jsonb(v_action)
    );
  end if;

  if v_action.status = 'failed' then
    return jsonb_build_object(
      'applied', false,
      'reason', 'already_failed',
      'action', to_jsonb(v_action)
    );
  end if;

  if v_action.status is distinct from 'approved' then
    return jsonb_build_object(
      'applied', false,
      'reason', 'invalid_status',
      'action', to_jsonb(v_action)
    );
  end if;

  update public.brain_prepared_actions
  set
    status = 'executing',
    execution_started_at = now(),
    updated_at = now()
  where id = v_action.id
    and utilisateur_id = p_utilisateur_id
  returning *
  into v_action;

  return jsonb_build_object(
    'applied', true,
    'reason', 'claimed',
    'action', to_jsonb(v_action)
  );
end;
$$;


-- ------------------------------------------------------------
-- 5. SÉCURITÉ
--
-- SECURITY DEFINER + public schema :
-- aucun accès navigateur n'est autorisé.
-- Seul le backend service_role peut acquérir le claim.
-- ------------------------------------------------------------

revoke all
on function public.claim_brain_prepared_action_execution(
  uuid,
  uuid
)
from public;

revoke all
on function public.claim_brain_prepared_action_execution(
  uuid,
  uuid
)
from anon;

revoke all
on function public.claim_brain_prepared_action_execution(
  uuid,
  uuid
)
from authenticated;

grant execute
on function public.claim_brain_prepared_action_execution(
  uuid,
  uuid
)
to service_role;


comment on function public.claim_brain_prepared_action_execution(
  uuid,
  uuid
)
is
'Claim serveur atomique d’une action Brain validée. Effectue approved -> executing et empêche deux exécuteurs concurrents d’acquérir simultanément la même action. Ne constitue jamais une preuve d’exécution réussie.';

commit;
