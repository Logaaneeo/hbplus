-- ============================================================
-- HB+ — BRAIN NIVEAU 2
-- Validation humaine atomique d'une action préparée.
--
-- prepared -> approved
--
-- Cette fonction :
-- - exige une utilisatrice authentifiée ;
-- - verrouille l'action ;
-- - vérifie l'ownership ;
-- - refuse toute transition incohérente ;
-- - ne déclenche AUCUNE exécution métier.
-- ============================================================

create or replace function public.approve_brain_prepared_action(
  p_action_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_action public.brain_prepared_actions%rowtype;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Authentification requise.';
  end if;

  select *
  into v_action
  from public.brain_prepared_actions
  where id = p_action_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Action Brain introuvable ou non autorisée.';
  end if;

  if v_action.status = 'approved' then
    return jsonb_build_object(
      'applied', false,
      'reason', 'already_approved',
      'action', to_jsonb(v_action)
    );
  end if;

  if v_action.status <> 'prepared' then
    return jsonb_build_object(
      'applied', false,
      'reason', 'invalid_status',
      'current_status', v_action.status,
      'action', to_jsonb(v_action)
    );
  end if;

  update public.brain_prepared_actions
  set
    status = 'approved',
    approved_at = now(),
    updated_at = now()
  where id = v_action.id
  returning *
  into v_action;

  return jsonb_build_object(
    'applied', true,
    'reason', 'approved',
    'action', to_jsonb(v_action)
  );
end;
$$;

revoke all
on function public.approve_brain_prepared_action(uuid)
from public;

grant execute
on function public.approve_brain_prepared_action(uuid)
to authenticated;

comment on function public.approve_brain_prepared_action(uuid) is
'Valide explicitement une action préparée par Brain. Cette validation ne déclenche aucune exécution métier.';
