create or replace function public.apply_crm_brain_qualification(
  p_opportunity_id bigint,
  p_qualification text,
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
  v_updated_opportunity public.crm_opportunites%rowtype;
  v_summary text;
  v_has_planning_event boolean := false;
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

  /*
   * Le CHECK PostgreSQL protège déjà la colonne.
   * Cette validation donne néanmoins une erreur métier claire
   * avant toute tentative d'UPDATE.
   */
  if p_qualification is null
     or p_qualification not in (
       'prospecter',
       'devis',
       'a_relancer',
       'a_planifier',
       'planifie',
       'termine',
       'archive'
     )
  then
    raise exception
      'Qualification CRM invalide.';
  end if;

  /*
   * ==========================================================
   * VERROU + PROPRIÉTÉ
   * ==========================================================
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
   * Pas de mutation = pas de faux événement historique.
   */
  if v_opportunity.qualification = p_qualification then
    return jsonb_build_object(
      'applied', false,
      'reason', 'qualification_unchanged',
      'opportunity', to_jsonb(v_opportunity)
    );
  end if;

  /*
   * ==========================================================
   * GARDE-FOU PLANIFIÉ
   * ==========================================================
   *
   * Contrat identique à assertCRMOpportunityCanBePlanned():
   * au moins un événement de cette opportunité doit posséder
   * une date réelle avant le passage en "planifie".
   */
  if p_qualification = 'planifie' then

    select exists (
      select 1
      from public.evenements
      where utilisateur_id = v_user_id
        and crm_opportunite_id = v_opportunity.id
        and date is not null
    )
    into v_has_planning_event;

    if not v_has_planning_event then
      raise exception
        'Ajoute d’abord une date de rendez-vous avant de passer cette affaire en Planifié.';
    end if;

  end if;

  /*
   * ==========================================================
   * MUTATION QUALIFICATION
   * ==========================================================
   */
  update public.crm_opportunites
  set
    qualification = p_qualification,
    updated_at = now()
  where id = v_opportunity.id
    and utilisateur_id = v_user_id
  returning *
  into v_updated_opportunity;

  if not found then
    raise exception
      'La qualification CRM n''a pas pu être mise à jour.';
  end if;

  /*
   * ==========================================================
   * HISTORIQUE BRAIN OBLIGATOIRE
   * ==========================================================
   *
   * L'UPDATE de l'opportunité et cette interaction appartiennent
   * à la même transaction PostgreSQL.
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
      format(
        'Qualification CRM modifiée atomiquement par Brain depuis la Décharge : %s → %s.',
        v_opportunity.qualification,
        p_qualification
      );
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
    'reason', 'qualification_applied',
    'previous_qualification',
      v_opportunity.qualification,
    'opportunity',
      to_jsonb(v_updated_opportunity)
  );
end;
$$;

revoke all
on function public.apply_crm_brain_qualification(
  bigint,
  text,
  text
)
from public;

grant execute
on function public.apply_crm_brain_qualification(
  bigint,
  text,
  text
)
to authenticated;
