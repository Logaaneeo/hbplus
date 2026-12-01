begin;

-- ============================================================
-- HB+ — BRAIN EXECUTION FINALIZE
--
-- Finalisation serveur d'une action Brain déjà claimée.
--
-- SUCCESS :
-- executing -> executed
-- avec executed_at + execution_proof obligatoires.
--
-- FAILURE :
-- executing -> failed
-- avec failed_at + error_message obligatoires.
--
-- Ces RPC sont réservées au service_role.
-- ============================================================


-- ------------------------------------------------------------
-- 1. FINALISATION SUCCÈS
-- ------------------------------------------------------------

create or replace function public.finalize_brain_prepared_action_execution_success(
  p_utilisateur_id uuid,
  p_action_id uuid,
  p_execution_proof jsonb,
  p_result jsonb default null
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

  if p_execution_proof is null
     or p_execution_proof = '{}'::jsonb
  then
    raise exception 'execution_proof requise';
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

  if v_action.status is distinct from 'executing' then
    return jsonb_build_object(
      'applied', false,
      'reason', 'invalid_status',
      'action', to_jsonb(v_action)
    );
  end if;

  update public.brain_prepared_actions
  set
    status = 'executed',
    executed_at = now(),
    execution_proof = p_execution_proof,
    result = p_result,
    error_message = null,
    failed_at = null,
    updated_at = now()
  where id = v_action.id
    and utilisateur_id = p_utilisateur_id
  returning *
  into v_action;

  return jsonb_build_object(
    'applied', true,
    'reason', 'executed',
    'action', to_jsonb(v_action)
  );
end;
$$;


-- ------------------------------------------------------------
-- 2. FINALISATION ÉCHEC
-- ------------------------------------------------------------

create or replace function public.finalize_brain_prepared_action_execution_failure(
  p_utilisateur_id uuid,
  p_action_id uuid,
  p_error_message text,
  p_result jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action public.brain_prepared_actions%rowtype;
  v_error_message text;
begin
  if p_utilisateur_id is null then
    raise exception 'utilisateur_id requis';
  end if;

  if p_action_id is null then
    raise exception 'action_id requis';
  end if;

  v_error_message := trim(coalesce(p_error_message, ''));

  if v_error_message = '' then
    raise exception 'error_message requise';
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

  if v_action.status = 'failed' then
    return jsonb_build_object(
      'applied', false,
      'reason', 'already_failed',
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

  if v_action.status is distinct from 'executing' then
    return jsonb_build_object(
      'applied', false,
      'reason', 'invalid_status',
      'action', to_jsonb(v_action)
    );
  end if;

  update public.brain_prepared_actions
  set
    status = 'failed',
    failed_at = now(),
    error_message = v_error_message,
    result = p_result,
    executed_at = null,
    execution_proof = null,
    updated_at = now()
  where id = v_action.id
    and utilisateur_id = p_utilisateur_id
  returning *
  into v_action;

  return jsonb_build_object(
    'applied', true,
    'reason', 'failed',
    'action', to_jsonb(v_action)
  );
end;
$$;


-- ------------------------------------------------------------
-- 3. SÉCURITÉ
-- ------------------------------------------------------------

revoke all
on function public.finalize_brain_prepared_action_execution_success(
  uuid,
  uuid,
  jsonb,
  jsonb
)
from public;

revoke all
on function public.finalize_brain_prepared_action_execution_success(
  uuid,
  uuid,
  jsonb,
  jsonb
)
from anon;

revoke all
on function public.finalize_brain_prepared_action_execution_success(
  uuid,
  uuid,
  jsonb,
  jsonb
)
from authenticated;

grant execute
on function public.finalize_brain_prepared_action_execution_success(
  uuid,
  uuid,
  jsonb,
  jsonb
)
to service_role;


revoke all
on function public.finalize_brain_prepared_action_execution_failure(
  uuid,
  uuid,
  text,
  jsonb
)
from public;

revoke all
on function public.finalize_brain_prepared_action_execution_failure(
  uuid,
  uuid,
  text,
  jsonb
)
from anon;

revoke all
on function public.finalize_brain_prepared_action_execution_failure(
  uuid,
  uuid,
  text,
  jsonb
)
from authenticated;

grant execute
on function public.finalize_brain_prepared_action_execution_failure(
  uuid,
  uuid,
  text,
  jsonb
)
to service_role;


comment on function public.finalize_brain_prepared_action_execution_success(
  uuid,
  uuid,
  jsonb,
  jsonb
)
is
'Finalise une action Brain executing en executed uniquement lorsqu’une preuve réelle d’exécution est fournie par le backend.';


comment on function public.finalize_brain_prepared_action_execution_failure(
  uuid,
  uuid,
  text,
  jsonb
)
is
'Finalise une action Brain executing en failed lorsqu’une tentative réelle d’exécution a échoué.';

commit;
