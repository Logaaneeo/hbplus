create or replace function public.cancel_crm_meeting(
  p_opportunity_id bigint,
  p_event_id bigint
)
returns jsonb
language plpgsql
set search_path to 'public'
as $function$
declare
  v_user_id uuid;
  v_opportunity public.crm_opportunites%rowtype;
  v_event public.evenements%rowtype;
  v_interaction public.crm_interactions%rowtype;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Authentification requise';
  end if;

  if p_opportunity_id is null then
    raise exception 'Opportunité CRM obligatoire.';
  end if;

  if p_event_id is null then
    raise exception 'Rendez-vous CRM obligatoire.';
  end if;

  /*
   * Sérialise les mutations CRM concernant cette opportunité.
   */
  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception
      'Opportunité CRM introuvable ou non autorisée.';
  end if;

  /*
   * Le rendez-vous doit appartenir simultanément :
   * - à l'utilisatrice ;
   * - à l'opportunité fournie.
   *
   * On ne permet donc pas à cette RPC de supprimer
   * un événement agenda générique.
   */
  select *
  into v_event
  from public.evenements
  where id = p_event_id
    and utilisateur_id = v_user_id
    and crm_opportunite_id = v_opportunity.id
  for update;

  if not found then
    return jsonb_build_object(
      'applied', false,
      'reason', 'meeting_not_found'
    );
  end if;

  delete from public.evenements
  where id = v_event.id
    and utilisateur_id = v_user_id
    and crm_opportunite_id = v_opportunity.id;

  /*
   * Historique métier obligatoire dans la même transaction.
   * Si cet INSERT échoue, le DELETE est rollbacké.
   */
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
    'note',
    'HB+ CRM',
    concat(
      'Rendez-vous annulé : ',
      coalesce(v_event.titre, 'Rendez-vous commercial'),
      ' · ',
      coalesce(v_event.date::text, 'date inconnue'),
      case
        when v_event.heure is not null
          then concat(' à ', left(v_event.heure::text, 5))
        else ''
      end
    ),
    now()
  )
  returning *
  into v_interaction;

  return jsonb_build_object(
    'applied', true,
    'opportunity_id', v_opportunity.id,
    'event', to_jsonb(v_event),
    'interaction', to_jsonb(v_interaction)
  );
end;
$function$;

revoke all on function public.cancel_crm_meeting(bigint, bigint)
from public;

revoke all on function public.cancel_crm_meeting(bigint, bigint)
from anon;

grant execute on function public.cancel_crm_meeting(bigint, bigint)
to authenticated;
