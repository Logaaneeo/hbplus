-- ============================================================
-- HB+ — CRM FOLLOW-UP ACTIONS
-- Atomic processing of quote follow-ups.
--
-- Invariants:
-- - authenticated owner only;
-- - opportunity row locked before mutation;
-- - mutation + history in the same transaction;
-- - explicit human action has authority over rule/brain;
-- - stale UI / replay does not create false history.
-- ============================================================


-- ============================================================
-- 1. FOLLOW-UP DONE — NO ANSWER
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
    raise exception 'Opportunité CRM introuvable ou non autorisée';
  end if;

  /*
   * Protection stale state / double clic.
   *
   * Le navigateur indique exactement quelle prochaine action
   * il pense être en train de traiter.
   *
   * Si le dossier a déjà changé, aucune mutation et aucun
   * faux événement d'historique ne sont produits.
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
'Enregistre atomiquement une relance devis sans réponse, clôt la prochaine action courante et écrit son historique, avec protection contre les états périmés et doubles clics.';



-- ============================================================
-- 2. RESCHEDULE FOLLOW-UP
-- ============================================================

create or replace function public.reschedule_crm_followup(
  p_opportunity_id bigint,
  p_next_at timestamptz,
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

  if p_next_at is null then
    raise exception 'La date de prochaine relance est obligatoire';
  end if;

  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Opportunité CRM introuvable ou non autorisée';
  end if;

  /*
   * Même garde-fou :
   * on ne remplace jamais silencieusement une prochaine action
   * ayant changé depuis l'affichage du dossier.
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
    prochaine_action = 'Relancer le devis',
    prochaine_action_at = p_next_at,
    prochaine_action_source = 'manual',
    prochaine_action_has_time = true,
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
    format(
      'Relance reprogrammée · %s.',
      to_char(
        p_next_at at time zone 'UTC',
        'YYYY-MM-DD HH24:MI UTC'
      )
    ),
    now()
  )
  returning id
  into v_interaction_id;

  return jsonb_build_object(
    'applied', true,
    'reason', 'followup_rescheduled',
    'opportunity_id', v_opportunity.id,
    'interaction_id', v_interaction_id,
    'next_action', 'Relancer le devis',
    'next_action_at', p_next_at,
    'next_action_source', 'manual',
    'next_action_has_time', true
  );
end;
$$;


revoke all
on function public.reschedule_crm_followup(
  bigint,
  timestamptz,
  text,
  timestamptz
)
from public;

grant execute
on function public.reschedule_crm_followup(
  bigint,
  timestamptz,
  text,
  timestamptz
)
to authenticated;


comment on function public.reschedule_crm_followup(
  bigint,
  timestamptz,
  text,
  timestamptz
) is
'Reprogramme atomiquement une relance devis manuelle et écrit son historique, avec protection contre les états périmés et doubles clics.';

