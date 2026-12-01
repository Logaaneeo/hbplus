create or replace function public.schedule_crm_brain_sent_quote_followup(
  p_opportunity_id bigint,
  p_quote_id bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $function$
declare
  v_user_id uuid := auth.uid();

  v_opportunity public.crm_opportunites%rowtype;
  v_quote public.crm_devis%rowtype;

  v_delay_days integer := 4;
  v_followup_at timestamptz;
  v_now timestamptz := now();

  v_changed boolean := false;
begin
  if v_user_id is null then
    raise exception 'Utilisateur non authentifié.';
  end if;

  if p_opportunity_id is null then
    raise exception 'Opportunité CRM obligatoire.';
  end if;

  if p_quote_id is null then
    raise exception 'Devis CRM obligatoire.';
  end if;

  /*
   * Même ordre de verrouillage que les autres RPC CRM :
   * opportunité puis devis.
   */
  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Opportunité CRM introuvable.';
  end if;

  select *
  into v_quote
  from public.crm_devis
  where id = p_quote_id
    and opportunite_id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Devis CRM introuvable pour cette opportunité.';
  end if;

  /*
   * Ce RPC n'envoie PAS le devis.
   * Il ne s'applique qu'après apply_crm_brain_quote_status('sent').
   */
  if v_quote.statut is distinct from 'sent'
     or v_quote.sent_at is null
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'quote_not_sent',
      'opportunity_id', v_opportunity.id,
      'quote_id', v_quote.id
    );
  end if;

  /*
   * Autorité :
   * MANUAL > RULE
   *
   * Une décision explicite de l'utilisatrice n'est jamais
   * remplacée par la relance automatique.
   */
  if v_opportunity.prochaine_action is not null
     and v_opportunity.prochaine_action_source = 'manual'
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'manual_next_action_preserved',
      'opportunity_id', v_opportunity.id,
      'quote_id', v_quote.id
    );
  end if;

  select r.delai_relance_devis_jours
  into v_delay_days
  from public.crm_regles r
  where r.utilisateur_id = v_user_id;

  v_delay_days := coalesce(
    v_delay_days,
    4
  );

  v_followup_at :=
    v_quote.sent_at
    + make_interval(days => v_delay_days);

  update public.crm_opportunites
  set
    prochaine_action = 'Relancer le devis',
    prochaine_action_at = v_followup_at,
    prochaine_action_source = 'rule',
    prochaine_action_has_time = false,
    prochaine_action_type = 'quote_followup',
    updated_at = v_now
  where id = v_opportunity.id
    and utilisateur_id = v_user_id
    and (
      prochaine_action
        is distinct from 'Relancer le devis'
      or prochaine_action_at
        is distinct from v_followup_at
      or prochaine_action_source
        is distinct from 'rule'
      or prochaine_action_has_time
        is distinct from false
      or prochaine_action_type
        is distinct from 'quote_followup'
    );

  if found then
    v_changed := true;
  end if;

  return jsonb_build_object(
    'applied', v_changed,
    'reason',
      case
        when v_changed
        then 'quote_followup_scheduled'
        else 'no_change'
      end,
    'opportunity_id', v_opportunity.id,
    'quote_id', v_quote.id,
    'followup_at', v_followup_at,
    'delay_days', v_delay_days
  );
end;
$function$;

revoke all
on function public.schedule_crm_brain_sent_quote_followup(
  bigint,
  bigint
)
from public;

grant execute
on function public.schedule_crm_brain_sent_quote_followup(
  bigint,
  bigint
)
to authenticated;

comment on function public.schedule_crm_brain_sent_quote_followup(
  bigint,
  bigint
)
is
'Programme atomiquement la relance CRM typée quote_followup après qu''un devis a été réellement marqué sent par Brain, sans écraser une prochaine action manuelle.';
