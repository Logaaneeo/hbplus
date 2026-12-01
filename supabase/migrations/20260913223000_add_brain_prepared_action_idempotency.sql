-- ============================================================
-- HB+ — BRAIN NIVEAU 2
-- Idempotence des actions préparées automatiquement.
--
-- trigger_key identifie le déclencheur métier ayant produit
-- l'action Brain.
--
-- NULL reste autorisé pour les créations sans déclencheur
-- idempotent explicite, notamment les flux manuels existants.
-- ============================================================

alter table public.brain_prepared_actions
  add column trigger_key text null;

create unique index brain_prepared_actions_user_trigger_key_uidx
  on public.brain_prepared_actions (
    utilisateur_id,
    trigger_key
  )
  where trigger_key is not null;

comment on column public.brain_prepared_actions.trigger_key is
'Clé stable du déclencheur métier. Garantit qu’un même événement ne produit qu’une seule action préparée Brain par utilisatrice.';


create or replace function public.create_crm_brain_prepared_action(
  p_opportunity_id bigint,
  p_action_type text,
  p_title text,
  p_rationale text default null,
  p_payload jsonb default '{}'::jsonb,
  p_context jsonb default '{}'::jsonb,
  p_trigger_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_opportunity public.crm_opportunites%rowtype;
  v_action public.brain_prepared_actions%rowtype;
  v_title text;
  v_trigger_key text;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Authentification requise.';
  end if;

  if p_opportunity_id is null then
    raise exception 'Opportunité CRM requise.';
  end if;

  v_title := btrim(coalesce(p_title, ''));

  if v_title = '' then
    raise exception 'Titre de l''action Brain requis.';
  end if;

  if p_action_type is null
     or p_action_type not in (
       'email',
       'meeting',
       'crm_update',
       'document',
       'project_action',
       'web_research'
     ) then
    raise exception 'Type d''action Brain invalide.';
  end if;

  if p_payload is null
     or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Payload Brain invalide.';
  end if;

  if p_context is null
     or jsonb_typeof(p_context) <> 'object' then
    raise exception 'Contexte Brain invalide.';
  end if;

  v_trigger_key :=
    nullif(
      btrim(
        coalesce(
          p_trigger_key,
          ''
        )
      ),
      ''
    );

  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = v_user_id
  for share;

  if not found then
    raise exception 'Opportunité CRM introuvable ou non autorisée.';
  end if;

  /*
   * Retour idempotent rapide.
   */
  if v_trigger_key is not null then
    select *
    into v_action
    from public.brain_prepared_actions
    where utilisateur_id = v_user_id
      and trigger_key = v_trigger_key
    limit 1;

    if found then
      return jsonb_build_object(
        'applied',
        false,
        'reason',
        'already_prepared',
        'action',
        to_jsonb(v_action)
      );
    end if;
  end if;

  /*
   * L'index UNIQUE reste l'autorité finale contre deux
   * créations concurrentes du même déclencheur.
   */
  begin
    insert into public.brain_prepared_actions (
      utilisateur_id,
      relation_id,
      opportunite_id,
      action_type,
      title,
      rationale,
      payload,
      context,
      trigger_key
    )
    values (
      v_user_id,
      v_opportunity.relation_id,
      v_opportunity.id,
      p_action_type,
      v_title,
      nullif(
        btrim(
          coalesce(
            p_rationale,
            ''
          )
        ),
        ''
      ),
      p_payload,
      p_context,
      v_trigger_key
    )
    returning *
    into v_action;

  exception
    when unique_violation then
      if v_trigger_key is null then
        raise;
      end if;

      select *
      into v_action
      from public.brain_prepared_actions
      where utilisateur_id = v_user_id
        and trigger_key = v_trigger_key
      limit 1;

      if not found then
        raise;
      end if;

      return jsonb_build_object(
        'applied',
        false,
        'reason',
        'already_prepared',
        'action',
        to_jsonb(v_action)
      );
  end;

  return jsonb_build_object(
    'applied',
    true,
    'reason',
    'prepared',
    'action',
    to_jsonb(v_action)
  );
end;
$$;

revoke all
on function public.create_crm_brain_prepared_action(
  bigint,
  text,
  text,
  text,
  jsonb,
  jsonb,
  text
)
from public;

grant execute
on function public.create_crm_brain_prepared_action(
  bigint,
  text,
  text,
  text,
  jsonb,
  jsonb,
  text
)
to authenticated;

comment on function public.create_crm_brain_prepared_action(
  bigint,
  text,
  text,
  text,
  jsonb,
  jsonb,
  text
) is
'Crée de façon idempotente une action préparée Brain depuis une opportunité CRM. trigger_key identifie le déclencheur métier.';
