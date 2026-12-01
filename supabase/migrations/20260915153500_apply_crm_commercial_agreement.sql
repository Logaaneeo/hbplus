create or replace function public.apply_crm_commercial_agreement(
  p_opportunity_id bigint,
  p_summary text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_now timestamptz := now();

  v_opportunity public.crm_opportunites%rowtype;
  v_relation public.crm_relations%rowtype;

  v_updated_opportunity public.crm_opportunites%rowtype;
  v_updated_relation public.crm_relations%rowtype;

  v_summary text;

  v_opportunity_changed boolean := false;
  v_relation_changed boolean := false;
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
   * ==========================================================
   * OPPORTUNITÉ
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
   * Un accord commercial ne doit jamais rouvrir
   * silencieusement une affaire déjà terminée ou archivée.
   */

  if v_opportunity.qualification in (
    'termine',
    'archive'
  ) then
    raise exception
      'Cette affaire est déjà clôturée.';
  end if;

  /*
   * ==========================================================
   * RELATION
   * ==========================================================
   */

  select *
  into v_relation
  from public.crm_relations
  where id = v_opportunity.relation_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception
      'Relation CRM introuvable.';
  end if;

  /*
   * ==========================================================
   * RELATION -> CLIENT
   * ==========================================================
   */

  if v_relation.statut_relation <> 'client' then

    update public.crm_relations
    set
      statut_relation = 'client',
      updated_at = v_now
    where id = v_relation.id
      and utilisateur_id = v_user_id
    returning *
    into v_updated_relation;

    if not found then
      raise exception
        'Le statut client de la relation n''a pas pu être appliqué.';
    end if;

    v_relation_changed := true;

  else
    v_updated_relation := v_relation;
  end if;

  /*
   * ==========================================================
   * OPPORTUNITÉ -> À PLANIFIER
   * ==========================================================
   *
   * Si la prestation est déjà réellement planifiée,
   * on ne la fait pas régresser vers À planifier.
   *
   * Sinon l'accord commercial fait entrer l'affaire
   * dans la phase d'exécution client.
   */

  if v_opportunity.qualification not in (
    'a_planifier',
    'planifie'
  ) then

    update public.crm_opportunites
    set
      qualification = 'a_planifier',

      /*
       * Une action manuelle existante reste prioritaire.
       * Sinon HB+ pose la conséquence métier naturelle.
       */
      prochaine_action =
        case
          when prochaine_action_source = 'manual'
               and nullif(
                 trim(
                   coalesce(
                     prochaine_action,
                     ''
                   )
                 ),
                 ''
               ) is not null
          then prochaine_action
          else 'Planifier la prestation'
        end,

      prochaine_action_at =
        case
          when prochaine_action_source = 'manual'
               and nullif(
                 trim(
                   coalesce(
                     prochaine_action,
                     ''
                   )
                 ),
                 ''
               ) is not null
          then prochaine_action_at
          else null
        end,

      prochaine_action_source =
        case
          when prochaine_action_source = 'manual'
               and nullif(
                 trim(
                   coalesce(
                     prochaine_action,
                     ''
                   )
                 ),
                 ''
               ) is not null
          then prochaine_action_source
          else 'rule'
        end,

      updated_at = v_now

    where id = v_opportunity.id
      and utilisateur_id = v_user_id

    returning *
    into v_updated_opportunity;

    if not found then
      raise exception
        'L''opportunité commerciale n''a pas pu être mise à jour.';
    end if;

    v_opportunity_changed := true;

  else
    v_updated_opportunity := v_opportunity;
  end if;

  /*
   * ==========================================================
   * IDEMPOTENCE
   * ==========================================================
   */

  if not v_relation_changed
     and not v_opportunity_changed
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'commercial_agreement_already_applied',
      'relation', to_jsonb(v_updated_relation),
      'opportunity', to_jsonb(v_updated_opportunity)
    );
  end if;

  /*
   * ==========================================================
   * HISTORIQUE
   * ==========================================================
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
      'Accord commercial obtenu. La relation devient cliente et la prestation est à planifier.';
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
    'commercial',
    'crm',
    v_summary,
    v_now
  );

  return jsonb_build_object(
    'applied', true,
    'reason', 'commercial_agreement_applied',
    'relation_changed', v_relation_changed,
    'opportunity_changed', v_opportunity_changed,
    'relation', to_jsonb(v_updated_relation),
    'opportunity', to_jsonb(v_updated_opportunity)
  );
end;
$$;

revoke all
on function public.apply_crm_commercial_agreement(
  bigint,
  text
)
from public;

grant execute
on function public.apply_crm_commercial_agreement(
  bigint,
  text
)
to authenticated;
