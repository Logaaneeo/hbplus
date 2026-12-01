-- ============================================================
-- HB+ — CRM
-- Transition atomique des devis arrivés à échéance de relance
--
-- Source de vérité :
-- crm_opportunites.prochaine_action_at
--
-- Invariant :
-- toute mutation métier réelle doit laisser une trace visible
-- dans l'historique CRM.
-- ============================================================

create or replace function public.process_due_crm_quote_followups()
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_opportunity record;
  v_latest_quote record;
  v_applied_ids bigint[] := '{}'::bigint[];
  v_applied_count integer := 0;
begin
  if v_user_id is null then
    raise exception 'Utilisateur non authentifié.';
  end if;

  /*
   * On ne traite que les opportunités appartenant à
   * l'utilisatrice courante et réellement arrivées à échéance.
   *
   * FOR UPDATE garantit qu'une même opportunité ne peut pas
   * être mutée simultanément par deux exécutions concurrentes.
   */
  for v_opportunity in
    select
      o.id,
      o.relation_id,
      o.prochaine_action,
      o.prochaine_action_at
    from public.crm_opportunites o
    where
      o.utilisateur_id = v_user_id
      and o.qualification = 'devis'
      and o.prochaine_action_at is not null
      and o.prochaine_action_at <= now()
    order by
      o.prochaine_action_at asc,
      o.id asc
    for update
  loop
    /*
     * Reproduit la règle métier actuelle :
     * seul le devis le plus récent de l'opportunité compte.
     */
    select
      d.id,
      d.statut
    into v_latest_quote
    from public.crm_devis d
    where
      d.utilisateur_id = v_user_id
      and d.opportunite_id = v_opportunity.id
    order by d.id desc
    limit 1;

    /*
     * Aucun devis, ou dernier devis non envoyé :
     * aucune mutation et aucun faux historique.
     */
    if
      v_latest_quote.id is null
      or v_latest_quote.statut <> 'sent'
    then
      continue;
    end if;

    update public.crm_opportunites
    set
      qualification = 'a_relancer',
      updated_at = now()
    where
      id = v_opportunity.id
      and utilisateur_id = v_user_id
      and qualification = 'devis'
      and prochaine_action_at is not null
      and prochaine_action_at <= now();

    if not found then
      continue;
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
      'Échéance de relance atteinte : dossier passé automatiquement à « À relancer ».',
      now()
    );

    v_applied_ids :=
      array_append(
        v_applied_ids,
        v_opportunity.id
      );

    v_applied_count :=
      v_applied_count + 1;
  end loop;

  return jsonb_build_object(
    'applied',
    v_applied_count > 0,
    'count',
    v_applied_count,
    'opportunity_ids',
    to_jsonb(v_applied_ids)
  );
end;
$$;

revoke all
on function public.process_due_crm_quote_followups()
from public;

grant execute
on function public.process_due_crm_quote_followups()
to authenticated;

comment on function public.process_due_crm_quote_followups()
is
'Traite atomiquement les opportunités CRM dont la relance de devis est arrivée à échéance. Ne bascule vers a_relancer que si le dernier devis est toujours sent et ajoute une interaction d''historique pour chaque mutation réelle.';
