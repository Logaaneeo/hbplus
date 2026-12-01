create or replace function public.apply_crm_brain_quote_status(
  p_opportunity_id bigint,
  p_status text,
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
  v_quote public.crm_devis%rowtype;
  v_updated_quote public.crm_devis%rowtype;

  v_relation public.crm_relations%rowtype;

  v_quote_created boolean := false;
  v_quote_changed boolean := false;
  v_relation_changed boolean := false;

  v_now timestamptz := now();
  v_summary text;
begin
  /*
   * ==========================================================
   * AUTHENTIFICATION + VALIDATION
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

  if p_status is null
     or p_status not in (
       'draft',
       'sent',
       'accepted',
       'refused',
       'expired'
     )
  then
    raise exception
      'Statut devis CRM invalide : %.',
      coalesce(p_status, 'null');
  end if;

  /*
   * ==========================================================
   * OPPORTUNITÉ — VERROU + PROPRIÉTÉ
   * ==========================================================
   *
   * Le verrou sur l'opportunité sérialise également les
   * mutations Brain documentaires concernant ce dossier.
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
   * ==========================================================
   * RELATION — VERROU + PROPRIÉTÉ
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
   * DEVIS EXISTANT
   * ==========================================================
   *
   * Contrat identique au helper JS :
   * dernier devis de l'opportunité par updated_at DESC.
   */
  select *
  into v_quote
  from public.crm_devis
  where opportunite_id = v_opportunity.id
    and utilisateur_id = v_user_id
  order by updated_at desc, id desc
  limit 1
  for update;

  /*
   * ==========================================================
   * UPDATE DU DEVIS EXISTANT
   * ==========================================================
   */
  if found then

    /*
     * Par défaut, si aucune différence métier n'est trouvée,
     * le résultat reste le devis existant.
     */
    v_updated_quote := v_quote;

    update public.crm_devis
    set
      statut = p_status,

      /*
       * Le montant commercial de l'opportunité répare uniquement
       * un montant_ttc absent / nul / égal à zéro.
       */
      montant_ttc =
        case
          when v_opportunity.montant is not null
               and v_opportunity.montant > 0
               and coalesce(v_quote.montant_ttc, 0) <= 0
          then v_opportunity.montant
          else v_quote.montant_ttc
        end,

      /*
       * sent_at et accepted_at représentent la première preuve.
       */
      sent_at =
        case
          when p_status in ('sent', 'accepted')
               and v_quote.sent_at is null
          then v_now
          else v_quote.sent_at
        end,

      accepted_at =
        case
          when p_status = 'accepted'
               and v_quote.accepted_at is null
          then v_now
          else v_quote.accepted_at
        end,

      /*
       * accepted / refused / expired = document figé.
       * draft / sent = document modifiable.
       */
      locked_at =
        case
          when p_status in (
            'accepted',
            'refused',
            'expired'
          )
          then coalesce(
            v_quote.locked_at,
            v_now
          )

          when p_status in (
            'draft',
            'sent'
          )
          then null

          else v_quote.locked_at
        end,

      updated_at = v_now

    where id = v_quote.id
      and utilisateur_id = v_user_id
      and (
        /*
         * IDEMPOTENCE :
         * on écrit uniquement si l'état métier final diffère.
         *
         * updated_at n'entre volontairement PAS dans cette
         * comparaison : il ne doit jamais créer une mutation
         * à lui seul.
         */
        v_quote.statut
          is distinct from p_status

        or v_quote.montant_ttc
          is distinct from (
            case
              when v_opportunity.montant is not null
                   and v_opportunity.montant > 0
                   and coalesce(
                     v_quote.montant_ttc,
                     0
                   ) <= 0
              then v_opportunity.montant
              else v_quote.montant_ttc
            end
          )

        or v_quote.sent_at
          is distinct from (
            case
              when p_status in (
                'sent',
                'accepted'
              )
                   and v_quote.sent_at is null
              then v_now
              else v_quote.sent_at
            end
          )

        or v_quote.accepted_at
          is distinct from (
            case
              when p_status = 'accepted'
                   and v_quote.accepted_at is null
              then v_now
              else v_quote.accepted_at
            end
          )

        or v_quote.locked_at
          is distinct from (
            case
              when p_status in (
                'accepted',
                'refused',
                'expired'
              )
              then coalesce(
                v_quote.locked_at,
                v_now
              )

              when p_status in (
                'draft',
                'sent'
              )
              then null

              else v_quote.locked_at
            end
          )
      )

    returning *
    into v_updated_quote;

    if found then
      v_quote_changed := true;
    else
      /*
       * Aucun champ métier du devis n'avait besoin
       * d'être modifié.
       */
      v_updated_quote := v_quote;
    end if;

  /*
   * ==========================================================
   * CRÉATION D'UNE LIGNE DE SUIVI DOCUMENTAIRE MINIMALE
   * ==========================================================
   */
  else

    insert into public.crm_devis (
      utilisateur_id,
      relation_id,
      opportunite_id,
      catalogue_id,
      libelle,
      montant_ttc,
      statut,
      sent_at,
      accepted_at,
      locked_at,
      updated_at
    )
    values (
      v_user_id,
      v_opportunity.relation_id,
      v_opportunity.id,
      v_opportunity.catalogue_id,
      v_opportunity.prestation,

      case
        when v_opportunity.montant is not null
        then v_opportunity.montant
        else 0
      end,

      p_status,

      case
        when p_status in ('sent', 'accepted')
        then v_now
        else null
      end,

      case
        when p_status = 'accepted'
        then v_now
        else null
      end,

      /*
       * Correction de cohérence :
       * un devis créé directement comme accepté/refusé/expiré
       * est déjà finalisé et doit donc être verrouillé.
       */
      case
        when p_status in (
          'accepted',
          'refused',
          'expired'
        )
        then v_now
        else null
      end,

      v_now
    )
    returning *
    into v_updated_quote;

    v_quote_created := true;

  end if;

  /*
   * ==========================================================
   * RÈGLE MÉTIER :
   * DEVIS ACCEPTÉ => RELATION CLIENT
   * ==========================================================
   *
   * Ce changement n'est pas une deuxième décision de Brain.
   * C'est une conséquence métier déterministe du devis accepté.
   */
  if p_status = 'accepted'
     and v_relation.statut_relation <> 'client'
  then

    update public.crm_relations
    set
      statut_relation = 'client',
      updated_at = v_now
    where id = v_relation.id
      and utilisateur_id = v_user_id;

    if not found then
      raise exception
        'Le statut client de la relation n''a pas pu être appliqué.';
    end if;

    v_relation_changed := true;

  end if;

  /*
   * ==========================================================
   * IDEMPOTENCE GLOBALE
   * ==========================================================
   *
   * Aucun historique Brain ne doit être créé si :
   * - aucun devis n'a été créé ;
   * - aucun champ métier du devis n'a changé ;
   * - aucune conséquence métier sur la relation n'a changé.
   */
  if not v_quote_created
     and not v_quote_changed
     and not v_relation_changed
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'no_change',
      'quote_created', false,
      'relation_changed', false,
      'quote', to_jsonb(v_updated_quote),
      'relation', to_jsonb(v_relation)
    );
  end if;

  /*
   * ==========================================================
   * HISTORIQUE BRAIN OBLIGATOIRE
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
      format(
        'Statut du devis appliqué atomiquement par Brain depuis la Décharge : %s.%s',
        p_status,
        case
          when p_status = 'accepted'
          then ' La relation commerciale est cliente.'
          else ''
        end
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
    v_now
  );

  /*
   * ==========================================================
   * RÉSULTAT
   * ==========================================================
   */
  return jsonb_build_object(
    'applied', true,
    'reason', 'quote_status_applied',
    'quote_created', v_quote_created,
    'relation_changed', v_relation_changed,
    'quote', to_jsonb(v_updated_quote),
    'relation',
      case
        when p_status = 'accepted'
        then (
          select to_jsonb(r)
          from public.crm_relations r
          where r.id = v_relation.id
            and r.utilisateur_id = v_user_id
        )
        else to_jsonb(v_relation)
      end
  );
end;
$$;

revoke all
on function public.apply_crm_brain_quote_status(
  bigint,
  text,
  text
)
from public;

grant execute
on function public.apply_crm_brain_quote_status(
  bigint,
  text,
  text
)
to authenticated;
