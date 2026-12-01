-- ============================================================
-- HB+ — ENREGISTRER UNE RELANCE DEVIS RÉELLEMENT ENVOYÉE PAR BRAIN
-- ============================================================
--
-- Cette primitive intervient APRÈS :
--   1. validation utilisateur,
--   2. envoi SMTP réel,
--   3. finalisation de l'action Brain en "executed".
--
-- Elle ne décide PAS de la prochaine action commerciale.
-- Elle ne prétend PAS qu'aucune réponse n'a été reçue.
--
-- Invariants :
-- - service_role uniquement ;
-- - action Brain réellement exécutée ;
-- - uniquement les relances devis Brain Level 2 ;
-- - interaction CRM idempotente via brain_prepared_action_id ;
-- - invalidation de "Relancer le devis" uniquement si cette règle
--   est toujours exactement l'état courant.
-- ============================================================

create or replace function public.record_brain_quote_followup_sent(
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
  v_opportunity public.crm_opportunites%rowtype;
  v_existing_interaction_id bigint;
  v_interaction_id bigint;
  v_interaction_created boolean := false;
  v_rule_cleared boolean := false;
  v_qualification_restored boolean := false;
begin
  if auth.role() <> 'service_role' then
    raise exception 'service_role required';
  end if;

  if p_utilisateur_id is null or p_action_id is null then
    raise exception 'p_utilisateur_id and p_action_id are required';
  end if;

  select *
  into v_action
  from public.brain_prepared_actions
  where id = p_action_id
    and utilisateur_id = p_utilisateur_id
  for update;

  if not found then
    raise exception 'Brain prepared action not found';
  end if;

  if v_action.status <> 'executed' then
    raise exception 'Brain prepared action must be executed';
  end if;

  if v_action.action_type <> 'email' then
    raise exception 'Brain prepared action must be an email';
  end if;

  if coalesce(v_action.context ->> 'source', '') <> 'brain_level_2' then
    raise exception 'Unsupported Brain action source';
  end if;

  if coalesce(v_action.context ->> 'triggerKind', '') <> 'quote_followup_due' then
    raise exception 'Unsupported Brain action trigger';
  end if;

  if v_action.opportunite_id is null then
    raise exception 'Brain prepared action has no CRM opportunity';
  end if;

  select *
  into v_opportunity
  from public.crm_opportunites
  where id = v_action.opportunite_id
    and utilisateur_id = p_utilisateur_id
  for update;

  if not found then
    raise exception 'CRM opportunity not found';
  end if;

  if v_action.relation_id is distinct from v_opportunity.relation_id then
    raise exception 'Brain action relation does not match CRM opportunity';
  end if;

  -- ----------------------------------------------------------
  -- 1. HISTORIQUE CRM — IDEMPOTENT
  -- ----------------------------------------------------------

  select id
  into v_existing_interaction_id
  from public.crm_interactions
  where brain_prepared_action_id = v_action.id
  limit 1;

  if v_existing_interaction_id is null then
    insert into public.crm_interactions (
      utilisateur_id,
      relation_id,
      opportunite_id,
      type,
      canal,
      contenu,
      interaction_at,
      brain_prepared_action_id
    )
    values (
      p_utilisateur_id,
      v_opportunity.relation_id,
      v_opportunity.id,
      'relance',
      'email',
      'Relance devis envoyée par Brain.',
      coalesce(v_action.executed_at, now()),
      v_action.id
    )
    on conflict (brain_prepared_action_id)
      where brain_prepared_action_id is not null
    do nothing
    returning id into v_interaction_id;

    if v_interaction_id is not null then
      v_interaction_created := true;
    else
      select id
      into v_interaction_id
      from public.crm_interactions
      where brain_prepared_action_id = v_action.id
      limit 1;
    end if;
  else
    v_interaction_id := v_existing_interaction_id;
  end if;

  -- ----------------------------------------------------------
  -- 2. INVALIDATION STALE-SAFE DE LA RÈGLE TERMINÉE
  -- ----------------------------------------------------------
  --
  -- On ne touche à l'opportunité que si le dossier dit encore
  -- exactement : règle HB+ "Relancer le devis" / quote_followup.
  --
  -- Une modification plus récente, notamment manuelle, est protégée.
  -- ----------------------------------------------------------

  /*
   * Si le dossier est encore dans l'étape "À relancer",
   * l'envoi réel de cette relance le replace dans l'étape
   * documentaire "devis" : le devis est toujours envoyé
   * et nous sommes désormais en attente de la suite.
   *
   * Toute qualification plus récente est préservée.
   */
  v_qualification_restored :=
    v_opportunity.qualification = 'a_relancer';

  update public.crm_opportunites
  set
    qualification =
      case
        when qualification = 'a_relancer'
          then 'devis'
        else qualification
      end,
    prochaine_action = null,
    prochaine_action_at = null,
    prochaine_action_source = null,
    prochaine_action_type = null,
    prochaine_action_has_time = false,
    updated_at = now()
  where id = v_opportunity.id
    and utilisateur_id = p_utilisateur_id
    and prochaine_action = 'Relancer le devis'
    and prochaine_action_source = 'rule'
    and prochaine_action_type = 'quote_followup';

  v_rule_cleared := found;

  if not v_rule_cleared then
    v_qualification_restored := false;
  end if;

  return jsonb_build_object(
    'success', true,
    'actionId', v_action.id,
    'opportunityId', v_opportunity.id,
    'interactionId', v_interaction_id,
    'interactionCreated', v_interaction_created,
    'ruleCleared', v_rule_cleared,
    'qualificationRestored', v_qualification_restored
  );
end;
$$;

revoke all on function public.record_brain_quote_followup_sent(uuid, uuid)
from public, anon, authenticated;

grant execute on function public.record_brain_quote_followup_sent(uuid, uuid)
to service_role;

comment on function public.record_brain_quote_followup_sent(uuid, uuid) is
'Enregistre de façon idempotente une relance devis réellement envoyée par Brain et retire uniquement la règle quote_followup encore courante. Ne décide pas de la prochaine action.';
