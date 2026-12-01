-- HB+ CRM ↔ PROJET
-- Liaison / détachement atomiques d'un projet à une opportunité CRM.
--
-- Invariants :
-- 1. L'utilisatrice doit posséder l'opportunité ET le projet.
-- 2. Un projet ne peut être lié qu'à une seule opportunité à la fois.
-- 3. Mutation + historique CRM appartiennent à la même transaction.
-- 4. Un replay de la même commande ne crée aucun faux événement.
-- 5. Aucun changement silencieux de dossier n'est autorisé.

-- ============================================================
-- 1. ASSOCIER UN PROJET À UNE OPPORTUNITÉ
-- ============================================================

create or replace function public.link_crm_project_to_opportunity(
  p_project_id bigint,
  p_opportunity_id bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_opportunity public.crm_opportunites%rowtype;
  v_project public.projets%rowtype;
  v_project_label text;
begin
  if v_user_id is null then
    raise exception 'Utilisateur non connecté';
  end if;

  /*
   * Verrouillage du dossier CRM.
   */
  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Dossier commercial introuvable.';
  end if;

  /*
   * Verrouillage du projet.
   *
   * Le filtre utilisateur empêche toute association
   * avec un projet appartenant à une autre utilisatrice.
   */
  select *
  into v_project
  from public.projets
  where id = p_project_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Projet introuvable.';
  end if;

  /*
   * Idempotence :
   * le projet est déjà lié exactement à ce dossier.
   *
   * Aucun UPDATE.
   * Aucun faux événement d'historique.
   */
  if v_project.crm_opportunite_id = v_opportunity.id then
    return jsonb_build_object(
      'applied', false,
      'reason', 'already_linked',
      'project', to_jsonb(v_project)
    );
  end if;

  /*
   * Un projet déjà rattaché à une autre opportunité
   * ne peut pas être déplacé implicitement.
   */
  if v_project.crm_opportunite_id is not null then
    raise exception
      'Ce projet est déjà associé à un autre dossier commercial.';
  end if;

  update public.projets
  set crm_opportunite_id = v_opportunity.id
  where id = v_project.id
    and utilisateur_id = v_user_id
    and crm_opportunite_id is null
  returning *
  into v_project;

  if not found then
    raise exception
      'Le projet a été modifié simultanément. Association annulée.';
  end if;

  v_project_label :=
    coalesce(
      nullif(
        btrim(
          coalesce(v_project.nom, '')
        ),
        ''
      ),
      'Projet sans nom'
    );

  /*
   * Historique obligatoire.
   *
   * Si cet INSERT échoue, PostgreSQL annule également
   * l'association du projet.
   */
  insert into public.crm_interactions (
    utilisateur_id,
    relation_id,
    opportunite_id,
    type,
    canal,
    contenu,
    interaction_at
  ) values (
    v_user_id,
    v_opportunity.relation_id,
    v_opportunity.id,
    'commercial',
    'crm',
    format(
      'Projet « %s » associé au dossier.',
      v_project_label
    ),
    now()
  );

  return jsonb_build_object(
    'applied', true,
    'reason', 'project_linked',
    'project', to_jsonb(v_project)
  );
end;
$$;


-- ============================================================
-- 2. DÉTACHER UN PROJET D'UNE OPPORTUNITÉ
-- ============================================================

create or replace function public.unlink_crm_project_from_opportunity(
  p_project_id bigint,
  p_opportunity_id bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_opportunity public.crm_opportunites%rowtype;
  v_project public.projets%rowtype;
  v_project_label text;
begin
  if v_user_id is null then
    raise exception 'Utilisateur non connecté';
  end if;

  /*
   * Même ordre de verrouillage que pour l'association :
   * opportunité puis projet.
   */
  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Dossier commercial introuvable.';
  end if;

  select *
  into v_project
  from public.projets
  where id = p_project_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Projet introuvable.';
  end if;

  /*
   * Idempotence :
   * déjà détaché = aucune mutation, aucun historique.
   */
  if v_project.crm_opportunite_id is null then
    return jsonb_build_object(
      'applied', false,
      'reason', 'already_unlinked',
      'project', to_jsonb(v_project)
    );
  end if;

  /*
   * Interdire le détachement depuis le mauvais dossier.
   */
  if v_project.crm_opportunite_id <> v_opportunity.id then
    raise exception
      'Ce projet n''est pas associé à ce dossier commercial.';
  end if;

  v_project_label :=
    coalesce(
      nullif(
        btrim(
          coalesce(v_project.nom, '')
        ),
        ''
      ),
      'Projet sans nom'
    );

  update public.projets
  set crm_opportunite_id = null
  where id = v_project.id
    and utilisateur_id = v_user_id
    and crm_opportunite_id = v_opportunity.id
  returning *
  into v_project;

  if not found then
    raise exception
      'Le projet a été modifié simultanément. Détachement annulé.';
  end if;

  /*
   * Historique obligatoire.
   *
   * Si l'INSERT échoue, le détachement est rollback.
   */
  insert into public.crm_interactions (
    utilisateur_id,
    relation_id,
    opportunite_id,
    type,
    canal,
    contenu,
    interaction_at
  ) values (
    v_user_id,
    v_opportunity.relation_id,
    v_opportunity.id,
    'commercial',
    'crm',
    format(
      'Projet « %s » détaché du dossier.',
      v_project_label
    ),
    now()
  );

  return jsonb_build_object(
    'applied', true,
    'reason', 'project_unlinked',
    'project', to_jsonb(v_project)
  );
end;
$$;


-- ============================================================
-- 3. PERMISSIONS
-- ============================================================

revoke all
on function public.link_crm_project_to_opportunity(
  bigint,
  bigint
)
from public;

grant execute
on function public.link_crm_project_to_opportunity(
  bigint,
  bigint
)
to authenticated;


revoke all
on function public.unlink_crm_project_from_opportunity(
  bigint,
  bigint
)
from public;

grant execute
on function public.unlink_crm_project_from_opportunity(
  bigint,
  bigint
)
to authenticated;
