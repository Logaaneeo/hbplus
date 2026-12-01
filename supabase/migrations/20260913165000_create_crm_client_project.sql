begin;

-- ============================================================
-- HB+ — Création atomique d'un Projet client depuis le CRM
--
-- Contrat :
-- - l'utilisatrice doit posséder l'opportunité ;
-- - création directement liée via crm_opportunite_id ;
-- - aucun projet orphelin ;
-- - historique CRM dans la même transaction ;
-- - un double clic / replay réutilise le projet client existant.
-- ============================================================

create or replace function public.create_crm_client_project(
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
  v_project_name text;
begin
  if v_user_id is null then
    raise exception 'Utilisateur non connecté';
  end if;

  -- Verrouille l'opportunité pour rendre la création sérialisée.
  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Dossier commercial introuvable.';
  end if;

  -- Idempotence :
  -- si un projet est déjà lié à cette opportunité,
  -- on le retourne au lieu d'en créer un deuxième.
  select *
  into v_project
  from public.projets
  where utilisateur_id = v_user_id
    and crm_opportunite_id = v_opportunity.id
  order by created_at asc, id asc
  limit 1;

  if found then
    return jsonb_build_object(
      'applied', false,
      'reason', 'already_exists',
      'project', to_jsonb(v_project)
    );
  end if;

  v_project_name :=
    case
      when nullif(
        btrim(
          coalesce(
            v_opportunity.prestation,
            ''
          )
        ),
        ''
      ) is not null
      then
        'Projet client — ' ||
        btrim(v_opportunity.prestation)
      else
        'Projet client'
    end;

  insert into public.projets (
    utilisateur_id,
    nom,
    description,
    emoji,
    statut,
    progression,
    archive,
    impact,
    sphere,
    crm_opportunite_id
  ) values (
    v_user_id,
    v_project_name,
    '',
    '🎯',
    'En cours',
    0,
    false,
    3,
    'pro',
    v_opportunity.id
  )
  returning *
  into v_project;

  -- Historique CRM dans la même transaction.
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
      'Projet client « %s » créé.',
      coalesce(
        nullif(btrim(v_project.nom), ''),
        'Projet client'
      )
    ),
    now()
  );

  return jsonb_build_object(
    'applied', true,
    'reason', 'project_created',
    'project', to_jsonb(v_project)
  );
end;
$$;

revoke all
on function public.create_crm_client_project(bigint)
from public;

grant execute
on function public.create_crm_client_project(bigint)
to authenticated;

commit;
