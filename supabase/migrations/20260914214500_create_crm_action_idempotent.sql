-- ============================================================
-- HB+ — CRM ACTIONS
-- Création idempotente d'une action commerciale.
-- ============================================================
--
-- Cette RPC :
-- 1. travaille uniquement pour l'utilisateur authentifié ;
-- 2. vérifie que l'opportunité lui appartient ;
-- 3. crée l'action si elle n'existe pas ;
-- 4. retourne l'action existante en cas de rejeu ;
-- 5. NE modifie PAS crm_opportunites.prochaine_action.
-- ============================================================

create or replace function public.create_crm_action_idempotent(
  p_opportunity_id bigint,
  p_title text,
  p_due_at timestamptz default null,
  p_has_time boolean default false,
  p_source text default 'manual',
  p_action_type text default null,
  p_source_type text default null,
  p_source_id text default null,
  p_idempotency_key text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_action public.crm_actions%rowtype;
  v_title text;
  v_source text;
  v_idempotency_key text;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Utilisateur non authentifié.';
  end if;

  v_title := btrim(coalesce(p_title, ''));

  if v_title = '' then
    raise exception 'Titre CRM action manquant.';
  end if;

  v_source := btrim(coalesce(p_source, 'manual'));

  if v_source not in ('manual', 'rule', 'brain') then
    raise exception 'Source CRM action invalide : %', v_source;
  end if;

  if coalesce(p_has_time, false) = true
     and p_due_at is null then
    raise exception
      'Une action CRM avec has_time=true doit avoir une échéance.';
  end if;

  if not exists (
    select 1
    from public.crm_opportunites o
    where o.id = p_opportunity_id
      and o.utilisateur_id = v_user_id
  ) then
    raise exception
      'Opportunité CRM introuvable ou non autorisée.';
  end if;

  v_idempotency_key :=
    nullif(
      btrim(
        coalesce(
          p_idempotency_key,
          ''
        )
      ),
      ''
    );

  -- ----------------------------------------------------------
  -- Cas sans clé d'idempotence :
  -- chaque appel représente volontairement une nouvelle action.
  -- ----------------------------------------------------------

  if v_idempotency_key is null then
    insert into public.crm_actions (
      utilisateur_id,
      opportunite_id,
      title,
      status,
      due_at,
      has_time,
      source,
      action_type,
      source_type,
      source_id,
      idempotency_key,
      metadata
    )
    values (
      v_user_id,
      p_opportunity_id,
      v_title,
      'pending',
      p_due_at,
      coalesce(p_has_time, false),
      v_source,
      nullif(btrim(coalesce(p_action_type, '')), ''),
      nullif(btrim(coalesce(p_source_type, '')), ''),
      nullif(btrim(coalesce(p_source_id, '')), ''),
      null,
      coalesce(p_metadata, '{}'::jsonb)
    )
    returning *
    into v_action;

    return jsonb_build_object(
      'action',
      to_jsonb(v_action),
      'applied',
      true,
      'reason',
      'created'
    );
  end if;

  -- ----------------------------------------------------------
  -- Cas idempotent :
  -- la même action métier ne peut être créée qu'une fois.
  -- ----------------------------------------------------------

  insert into public.crm_actions (
    utilisateur_id,
    opportunite_id,
    title,
    status,
    due_at,
    has_time,
    source,
    action_type,
    source_type,
    source_id,
    idempotency_key,
    metadata
  )
  values (
    v_user_id,
    p_opportunity_id,
    v_title,
    'pending',
    p_due_at,
    coalesce(p_has_time, false),
    v_source,
    nullif(btrim(coalesce(p_action_type, '')), ''),
    nullif(btrim(coalesce(p_source_type, '')), ''),
    nullif(btrim(coalesce(p_source_id, '')), ''),
    v_idempotency_key,
    coalesce(p_metadata, '{}'::jsonb)
  )
  on conflict (
    utilisateur_id,
    idempotency_key
  )
  where idempotency_key is not null
  do nothing
  returning *
  into v_action;

  if v_action.id is not null then
    return jsonb_build_object(
      'action',
      to_jsonb(v_action),
      'applied',
      true,
      'reason',
      'created'
    );
  end if;

  select *
  into v_action
  from public.crm_actions
  where utilisateur_id = v_user_id
    and idempotency_key = v_idempotency_key
  limit 1;

  if v_action.id is null then
    raise exception
      'Action CRM idempotente introuvable après conflit.';
  end if;

  return jsonb_build_object(
    'action',
    to_jsonb(v_action),
    'applied',
    false,
    'reason',
    'already_exists'
  );
end;
$$;

revoke all
  on function public.create_crm_action_idempotent(
    bigint,
    text,
    timestamptz,
    boolean,
    text,
    text,
    text,
    text,
    text,
    jsonb
  )
  from public;

grant execute
  on function public.create_crm_action_idempotent(
    bigint,
    text,
    timestamptz,
    boolean,
    text,
    text,
    text,
    text,
    text,
    jsonb
  )
  to authenticated;

comment on function public.create_crm_action_idempotent(
  bigint,
  text,
  timestamptz,
  boolean,
  text,
  text,
  text,
  text,
  text,
  jsonb
) is
'Crée une action commerciale CRM pour l''utilisateur authentifié. Une idempotency_key non nulle garantit qu''un rejeu retourne l''action existante sans duplication.';
