-- ============================================================
-- HB+ — CRM FOLLOW-UP NO ANSWER
-- Protection contre replay sans relance active
--
-- Invariant :
-- "Pas de réponse" traite une relance réellement active.
-- Une opportunité sans prochaine_action ne peut pas produire
-- une nouvelle interaction "pas de réponse".
-- ============================================================

create or replace function public.process_crm_followup_no_answer(
  p_opportunity_id bigint,
  p_expected_next_action text,
  p_expected_next_action_at timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_opportunity public.crm_opportunites%rowtype;
  v_interaction_id bigint;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Authentification requise';
  end if;

  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception
      'Opportunité CRM introuvable ou non autorisée';
  end if;

  /*
   * Une relance sans réponse ne peut être enregistrée
   * que s'il existe réellement une prochaine action à traiter.
   *
   * Cela bloque les replays après qu'une première relance
   * a déjà clôturé la prochaine action.
   */
  if v_opportunity.prochaine_action is null then
    return jsonb_build_object(
      'applied', false,
      'reason', 'no_active_followup',
      'opportunity_id', v_opportunity.id
    );
  end if;

  /*
   * Protection stale state :
   * le navigateur doit traiter exactement l'action
   * actuellement stockée en base.
   */
  if
    v_opportunity.prochaine_action
      is distinct from p_expected_next_action
    or
    v_opportunity.prochaine_action_at
      is distinct from p_expected_next_action_at
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'stale_next_action',
      'opportunity_id', v_opportunity.id
    );
  end if;

  update public.crm_opportunites
  set
    qualification = 'devis',
    prochaine_action = null,
    prochaine_action_at = null,
    prochaine_action_source = null,
    prochaine_action_has_time = null,
    updated_at = now()
  where id = v_opportunity.id
    and utilisateur_id = v_user_id;

  insert into public.crm_interactions (
    utilisateur_id,
    relation_id,
    opportunite_id,
    type,
    canal,
    contenu,
    interaction_at
  )
  values (
    v_user_id,
    v_opportunity.relation_id,
    v_opportunity.id,
    'relance',
    'crm',
    'Relance devis effectuée · pas de réponse.',
    now()
  )
  returning id
  into v_interaction_id;

  return jsonb_build_object(
    'applied', true,
    'reason', 'no_answer_recorded',
    'opportunity_id', v_opportunity.id,
    'interaction_id', v_interaction_id
  );
end;
$$;

revoke all
on function public.process_crm_followup_no_answer(
  bigint,
  text,
  timestamptz
)
from public;

grant execute
on function public.process_crm_followup_no_answer(
  bigint,
  text,
  timestamptz
)
to authenticated;

comment on function public.process_crm_followup_no_answer(
  bigint,
  text,
  timestamptz
) is
'Enregistre atomiquement une relance devis sans réponse uniquement lorsqu’une prochaine action active existe. Bloque les replays après clôture et les états périmés.';
