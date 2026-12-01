-- ============================================================
-- HB+ — CRM COMMERCIAL CALL
--
-- Enregistre atomiquement un appel commercial réel :
-- - ownership utilisateur ;
-- - verrouillage opportunité ;
-- - interaction CRM ;
-- - traitement du signal NEW ;
-- - conservation volontaire de nouveau_at ;
-- - aucune mutation de prochaine_action.
--
-- Le résultat commercial de la relance reste une action
-- humaine distincte : pas de réponse / devis accepté / refusé.
-- ============================================================

create or replace function public.register_crm_commercial_call(
  p_opportunity_id bigint,
  p_summary text
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_opportunity public.crm_opportunites%rowtype;
  v_interaction public.crm_interactions%rowtype;
  v_summary text;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Authentification requise';
  end if;

  v_summary := nullif(trim(coalesce(p_summary, '')), '');

  if v_summary is null then
    v_summary := 'Appel commercial';
  end if;

  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception
      'Opportunité CRM introuvable ou non autorisée';
  end if;

  /*
   * L'appel est une interaction commerciale effective.
   * On historise l'appel dans la même transaction.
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
    'appel',
    'telephone',
    v_summary,
    now()
  )
  returning *
  into v_interaction;

  /*
   * Un signal NEW est considéré traité après une interaction
   * commerciale effective.
   *
   * nouveau_at reste volontairement intact :
   * il représente la date du dernier signal entrant.
   *
   * Aucune prochaine action n'est clôturée ici.
   */
  if v_opportunity.est_nouveau is true then
    update public.crm_opportunites
    set
      est_nouveau = false,
      updated_at = now()
    where id = v_opportunity.id
      and utilisateur_id = v_user_id;
  end if;

  return jsonb_build_object(
    'applied', true,
    'opportunity_id', v_opportunity.id,
    'new_flag_cleared', v_opportunity.est_nouveau is true,
    'interaction', jsonb_build_object(
      'id', v_interaction.id,
      'utilisateur_id', v_interaction.utilisateur_id,
      'relation_id', v_interaction.relation_id,
      'opportunite_id', v_interaction.opportunite_id,
      'type', v_interaction.type,
      'canal', v_interaction.canal,
      'contenu', v_interaction.contenu,
      'interaction_at', v_interaction.interaction_at,
      'created_at', v_interaction.created_at
    )
  );
end;
$$;


revoke all
on function public.register_crm_commercial_call(
  bigint,
  text
)
from public;

grant execute
on function public.register_crm_commercial_call(
  bigint,
  text
)
to authenticated;


comment on function public.register_crm_commercial_call(
  bigint,
  text
) is
'Enregistre atomiquement un appel commercial et traite le signal NEW sans modifier la prochaine action ni son résultat commercial.';

