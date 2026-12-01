-- ============================================================
-- HB+ — CRM ACTIONS
-- Transition atomique d'une action pending vers done/cancelled.
-- ============================================================
--
-- IMPORTANT :
-- - travaille uniquement pour l'utilisateur authentifié ;
-- - une action ne peut être clôturée que depuis pending ;
-- - un rejeu de la même transition est idempotent ;
-- - une transition contradictoire est refusée ;
-- - NE modifie PAS crm_opportunites.prochaine_action ;
-- - NE déclenche PAS Brain.
-- ============================================================

create or replace function public.transition_crm_action_status(
  p_action_id bigint,
  p_status text
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_action public.crm_actions%rowtype;
  v_status text;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Utilisateur non authentifié.';
  end if;

  v_status :=
    btrim(
      coalesce(
        p_status,
        ''
      )
    );

  if v_status not in (
    'done',
    'cancelled'
  ) then
    raise exception
      'Statut de clôture CRM action invalide : %',
      v_status;
  end if;

  /*
   * Verrouille la ligne afin que deux clôtures concurrentes
   * ne puissent pas appliquer deux décisions contradictoires.
   */
  select *
  into v_action
  from public.crm_actions
  where id = p_action_id
    and utilisateur_id = v_user_id
  for update;

  if v_action.id is null then
    raise exception
      'Action CRM introuvable ou non autorisée.';
  end if;

  /*
   * Rejeu exact :
   * l'état demandé est déjà atteint.
   */
  if v_action.status = v_status then
    return jsonb_build_object(
      'action',
      to_jsonb(v_action),
      'applied',
      false,
      'reason',
      'already_in_status'
    );
  end if;

  /*
   * Une action déjà clôturée ne peut pas être transformée
   * en une autre clôture.
   *
   * Ex. done -> cancelled est interdit.
   */
  if v_action.status <> 'pending' then
    raise exception
      'Transition CRM action interdite : % -> %',
      v_action.status,
      v_status;
  end if;

  update public.crm_actions
  set
    status = v_status,

    completed_at =
      case
        when v_status = 'done'
          then now()
        else null
      end,

    updated_at = now()
  where id = v_action.id
    and utilisateur_id = v_user_id
    and status = 'pending'
  returning *
  into v_action;

  if v_action.id is null then
    raise exception
      'Action CRM modifiée concurremment.';
  end if;

  return jsonb_build_object(
    'action',
    to_jsonb(v_action),
    'applied',
    true,
    'reason',
    'transitioned'
  );
end;
$$;


revoke all
on function public.transition_crm_action_status(
  bigint,
  text
)
from public;


grant execute
on function public.transition_crm_action_status(
  bigint,
  text
)
to authenticated;


comment on function public.transition_crm_action_status(
  bigint,
  text
) is
'Clôt atomiquement une action CRM appartenant à l''utilisateur authentifié depuis pending vers done ou cancelled. Un rejeu exact est idempotent. Ne modifie ni prochaine_action ni Brain.';
