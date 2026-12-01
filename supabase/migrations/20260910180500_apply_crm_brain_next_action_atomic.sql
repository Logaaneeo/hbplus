-- HB+ CRM
-- Mutation atomique d'une prochaine action décidée par Brain.
--
-- Invariants :
-- 1. MANUEL > RÈGLE HB+ > BRAIN
-- 2. Brain ne modifie jamais une opportunité sans historique.
-- 3. Mutation + interaction appartiennent à la même transaction PostgreSQL.

create or replace function public.apply_crm_brain_next_action(
  p_opportunity_id bigint,
  p_next_action text default null,
  p_next_action_at timestamptz default null,
  p_next_action_has_time boolean default false,
  p_summary text default null,
  p_force_override boolean default false
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_opportunity public.crm_opportunites%rowtype;
  v_next_action text;
begin
  if v_user_id is null then
    raise exception 'Utilisateur non connecté';
  end if;

  /*
   * Verrouiller le dossier pendant toute la décision.
   *
   * Cela supprime la fenêtre de concurrence entre :
   * lecture de la source -> contrôle -> écriture.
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

  v_next_action :=
    nullif(
      btrim(
        coalesce(
          p_next_action,
          ''
        )
      ),
      ''
    );

  /*
   * ==========================================================
   * MANUEL > RÈGLE HB+ > BRAIN
   * ==========================================================
   *
   * Sans invalidation explicite par l'orchestrateur,
   * Brain ne peut jamais écraser une action manuelle
   * ou une règle HB+ actuellement active.
   */
  if
    coalesce(p_force_override, false) = false
    and v_opportunity.prochaine_action is not null
    and v_opportunity.prochaine_action_source = 'manual'
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'manual_protected'
    );
  end if;

  if
    coalesce(p_force_override, false) = false
    and v_opportunity.prochaine_action is not null
    and v_opportunity.prochaine_action_source = 'rule'
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'rule_protected'
    );
  end if;

  /*
   * Mutation Brain.
   */
  update public.crm_opportunites
  set
    prochaine_action = v_next_action,

    prochaine_action_at =
      case
        when v_next_action is null
          then null
        else p_next_action_at
      end,

    prochaine_action_has_time =
      case
        when v_next_action is null
          then null
        when p_next_action_at is null
          then null
        else coalesce(
          p_next_action_has_time,
          false
        )
      end,

    prochaine_action_source =
      case
        when v_next_action is null
          then null
        else 'brain'
      end,

    updated_at = now()

  where id = p_opportunity_id
    and utilisateur_id = v_user_id

  returning *
  into v_opportunity;

  /*
   * AUDIT TRAIL OBLIGATOIRE.
   *
   * Aucun try/catch best-effort ici.
   * Si cet INSERT échoue, PostgreSQL annule également
   * l'UPDATE précédent.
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
    'brain',
    'brain',
    coalesce(
      nullif(
        btrim(
          coalesce(
            p_summary,
            ''
          )
        ),
        ''
      ),
      'Brain a mis à jour la prochaine action.'
    ),
    now()
  );

  return jsonb_build_object(
    'applied', true,
    'reason', 'brain_applied',

    'opportunity',
    to_jsonb(v_opportunity)
  );
end;
$$;


revoke all
on function public.apply_crm_brain_next_action(
  bigint,
  text,
  timestamptz,
  boolean,
  text,
  boolean
)
from public;


grant execute
on function public.apply_crm_brain_next_action(
  bigint,
  text,
  timestamptz,
  boolean,
  text,
  boolean
)
to authenticated;
