create or replace function public.apply_crm_brain_discharge_opportunity(
  p_operation text,
  p_relation_id bigint,
  p_opportunity_id bigint default null,
  p_qualification text default null,
  p_amount numeric default null,
  p_prestation text default null,
  p_next_action_touched boolean default false,
  p_next_action text default null,
  p_next_action_at timestamptz default null,
  p_next_action_has_time boolean default false,
  p_mark_as_new boolean default false,
  p_summary text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_relation public.crm_relations%rowtype;
  v_opportunity public.crm_opportunites%rowtype;

  v_next_action_allowed boolean := true;
  v_next_action text;
  v_next_action_at timestamptz;
  v_next_action_source text;
  v_next_action_has_time boolean;

  v_now timestamptz := now();
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Utilisateur non authentifié.';
  end if;

  if p_operation not in ('create', 'update') then
    raise exception 'Opération CRM Brain invalide : %', p_operation;
  end if;

  select *
  into v_relation
  from public.crm_relations
  where id = p_relation_id
    and utilisateur_id = v_user_id;

  if not found then
    raise exception 'Relation CRM introuvable.';
  end if;

  if p_operation = 'create' then
    if p_opportunity_id is not null then
      raise exception 'Une création ne doit pas cibler une opportunité existante.';
    end if;

    insert into public.crm_opportunites (
      utilisateur_id,
      relation_id,
      prestation,
      montant,
      qualification,
      prochaine_action,
      prochaine_action_at,
      prochaine_action_source,
      prochaine_action_has_time,
      est_nouveau,
      nouveau_at,
      updated_at
    )
    values (
      v_user_id,
      p_relation_id,
      nullif(btrim(p_prestation), ''),
      p_amount,
      coalesce(p_qualification, 'prospecter'),
      case
        when p_next_action_touched
          then nullif(btrim(p_next_action), '')
        else null
      end,
      case
        when p_next_action_touched
          then p_next_action_at
        else null
      end,
      case
        when p_next_action_touched
         and nullif(btrim(p_next_action), '') is not null
          then 'brain'
        else null
      end,
      case
        when p_next_action_touched
         and p_next_action_at is not null
          then p_next_action_has_time
        else null
      end,
      p_mark_as_new,
      case
        when p_mark_as_new then v_now
        else null
      end,
      v_now
    )
    returning *
    into v_opportunity;

  else
    if p_opportunity_id is null then
      raise exception 'Une mise à jour doit cibler une opportunité.';
    end if;

    select *
    into v_opportunity
    from public.crm_opportunites
    where id = p_opportunity_id
      and relation_id = p_relation_id
      and utilisateur_id = v_user_id
    for update;

    if not found then
      raise exception 'Opportunité CRM introuvable.';
    end if;

    if p_next_action_touched then
      if (
        v_opportunity.prochaine_action is not null
        and v_opportunity.prochaine_action_source in (
          'manual',
          'rule'
        )
      ) then
        v_next_action_allowed := false;
      end if;
    end if;

    if p_next_action_touched
       and v_next_action_allowed then

      v_next_action :=
        nullif(btrim(p_next_action), '');

      v_next_action_at :=
        p_next_action_at;

      v_next_action_source :=
        case
          when v_next_action is not null
            then 'brain'
          else null
        end;

      v_next_action_has_time :=
        case
          when p_next_action_at is not null
            then p_next_action_has_time
          else null
        end;

    else
      v_next_action :=
        v_opportunity.prochaine_action;

      v_next_action_at :=
        v_opportunity.prochaine_action_at;

      v_next_action_source :=
        v_opportunity.prochaine_action_source;

      v_next_action_has_time :=
        v_opportunity.prochaine_action_has_time;
    end if;

    update public.crm_opportunites
    set
      qualification =
        case
          when p_qualification is not null
            then p_qualification
          else qualification
        end,

      montant =
        case
          when p_amount is not null
            then p_amount
          else montant
        end,

      prestation =
        case
          when p_prestation is not null
            then nullif(btrim(p_prestation), '')
          else prestation
        end,

      prochaine_action =
        v_next_action,

      prochaine_action_at =
        v_next_action_at,

      prochaine_action_source =
        v_next_action_source,

      prochaine_action_has_time =
        v_next_action_has_time,

      /*
       * Un UPDATE ne transforme jamais à lui seul
       * un dossier existant en "nouveau".
       *
       * p_mark_as_new reste réservé au CREATE.
       */
      est_nouveau =
        est_nouveau,

      nouveau_at =
        nouveau_at,

      updated_at =
        v_now

    where id = v_opportunity.id
      and utilisateur_id = v_user_id

    returning *
    into v_opportunity;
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
    p_relation_id,
    v_opportunity.id,
    'brain',
    'decharge',
    coalesce(
      nullif(btrim(p_summary), ''),
      case
        when p_operation = 'create'
          then 'Opportunité créée par Brain depuis la Décharge.'
        else 'Opportunité mise à jour par Brain depuis la Décharge.'
      end
    ),
    v_now
  );

  return jsonb_build_object(
    'applied',
    true,
    'operation',
    p_operation,
    'next_action_applied',
    case
      when p_next_action_touched
        then v_next_action_allowed
      else false
    end,
    'opportunity',
    to_jsonb(v_opportunity)
  );
end;
$$;

revoke all
on function public.apply_crm_brain_discharge_opportunity(
  text,
  bigint,
  bigint,
  text,
  numeric,
  text,
  boolean,
  text,
  timestamptz,
  boolean,
  boolean,
  text
)
from public;

grant execute
on function public.apply_crm_brain_discharge_opportunity(
  text,
  bigint,
  bigint,
  text,
  numeric,
  text,
  boolean,
  text,
  timestamptz,
  boolean,
  boolean,
  text
)
to authenticated;
