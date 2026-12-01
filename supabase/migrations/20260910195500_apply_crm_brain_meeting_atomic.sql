create or replace function public.apply_crm_brain_meeting(
  p_opportunity_id bigint,
  p_date date,
  p_time timetz default null,
  p_title text default null,
  p_notes text default null,
  p_summary text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_opportunity public.crm_opportunites%rowtype;
  v_event public.evenements%rowtype;
  v_existing_event_id bigint;
  v_event_title text;
  v_created boolean := false;
  v_summary text;
begin
  /*
   * ==========================================================
   * AUTHENTIFICATION
   * ==========================================================
   */
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception
      'Utilisateur non authentifié.';
  end if;

  if p_opportunity_id is null then
    raise exception
      'Opportunité CRM obligatoire.';
  end if;

  if p_date is null then
    raise exception
      'Date du rendez-vous obligatoire.';
  end if;

  /*
   * ==========================================================
   * VERROU OPPORTUNITÉ
   * ==========================================================
   *
   * Ce verrou garantit également qu'un double appel Brain
   * concurrent concernant la même opportunité ne peut pas
   * créer deux rendez-vous CRM en parallèle.
   */
  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception
      'Opportunité CRM introuvable.';
  end if;

  /*
   * Même contrat que syncCRMMeetingForOpportunity :
   * un seul événement CRM principal est synchronisé pour
   * l'opportunité.
   */
  select id
  into v_existing_event_id
  from public.evenements
  where utilisateur_id = v_user_id
    and crm_opportunite_id = v_opportunity.id
  order by date asc nulls last,
           heure asc nulls last,
           id asc
  limit 1
  for update;

  v_event_title :=
    nullif(trim(coalesce(p_title, '')), '');

  if v_event_title is null then
    v_event_title :=
      nullif(
        trim(
          coalesce(
            v_opportunity.prestation,
            ''
          )
        ),
        ''
      );
  end if;

  if v_event_title is null then
    v_event_title :=
      'Rendez-vous commercial';
  end if;

  /*
   * ==========================================================
   * MUTATION ÉVÉNEMENT
   * ==========================================================
   */
  if v_existing_event_id is not null then

    update public.evenements
    set
      titre = v_event_title,
      date = p_date,
      heure = p_time,
      tag = 'Rendez-vous',
      sphere = 'pro',
      source = 'crm',
      notes =
        nullif(
          trim(
            coalesce(
              p_notes,
              ''
            )
          ),
          ''
        )
    where id = v_existing_event_id
      and utilisateur_id = v_user_id
    returning *
    into v_event;

    if not found then
      raise exception
        'Le rendez-vous CRM n''a pas pu être mis à jour.';
    end if;

    v_created := false;

  else

    insert into public.evenements (
      utilisateur_id,
      crm_opportunite_id,
      titre,
      date,
      heure,
      duree_minutes,
      tag,
      sphere,
      source,
      notes
    )
    values (
      v_user_id,
      v_opportunity.id,
      v_event_title,
      p_date,
      p_time,
      60,
      'Rendez-vous',
      'pro',
      'crm',
      nullif(
        trim(
          coalesce(
            p_notes,
            ''
          )
        ),
        ''
      )
    )
    returning *
    into v_event;

    v_created := true;

  end if;

  /*
   * ==========================================================
   * HISTORIQUE BRAIN OBLIGATOIRE
   * ==========================================================
   *
   * Cet INSERT appartient à la même transaction PostgreSQL
   * que l'INSERT / UPDATE de l'événement.
   *
   * S'il échoue :
   * le rendez-vous est automatiquement rollbacké.
   */
  v_summary :=
    nullif(
      trim(
        coalesce(
          p_summary,
          ''
        )
      ),
      ''
    );

  if v_summary is null then
    v_summary :=
      case
        when v_created then
          'Rendez-vous commercial créé atomiquement par Brain depuis la Décharge.'
        else
          'Rendez-vous commercial mis à jour atomiquement par Brain depuis la Décharge.'
      end;
  end if;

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
    'brain',
    'decharge',
    v_summary,
    now()
  );

  return jsonb_build_object(
    'applied', true,
    'created', v_created,
    'event', to_jsonb(v_event)
  );
end;
$$;

revoke all
on function public.apply_crm_brain_meeting(
  bigint,
  date,
  timetz,
  text,
  text,
  text
)
from public;

grant execute
on function public.apply_crm_brain_meeting(
  bigint,
  date,
  timetz,
  text,
  text,
  text
)
to authenticated;
