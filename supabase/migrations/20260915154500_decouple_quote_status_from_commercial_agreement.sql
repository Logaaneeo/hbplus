/*
 * HB+ V1
 *
 * Le devis est désormais un axe documentaire.
 *
 * Cette RPC :
 * - crée ou met à jour le devis ;
 * - maintient sent_at / accepted_at / locked_at ;
 * - historise uniquement la mutation documentaire.
 *
 * Elle NE :
 * - transforme plus la relation en cliente ;
 * - ne fait plus avancer le pipeline commercial.
 *
 * L'accord commercial est exclusivement géré par :
 * public.apply_crm_commercial_agreement(...)
 */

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

  v_quote_created boolean := false;
  v_quote_changed boolean := false;

  v_now timestamptz := now();
  v_summary text;
begin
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
   * Verrou + propriété de l'opportunité.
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
   * Dernier devis du dossier.
   */
  select *
  into v_quote
  from public.crm_devis
  where opportunite_id = v_opportunity.id
    and utilisateur_id = v_user_id
  order by updated_at desc, id desc
  limit 1
  for update;

  if found then
    v_updated_quote := v_quote;

    update public.crm_devis
    set
      statut = p_status,

      montant_ttc =
        case
          when v_opportunity.montant is not null
               and v_opportunity.montant > 0
               and coalesce(v_quote.montant_ttc, 0) <= 0
          then v_opportunity.montant
          else v_quote.montant_ttc
        end,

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
      v_updated_quote := v_quote;
    end if;

  else
    /*
     * Ligne documentaire minimale.
     */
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
   * Idempotence strictement documentaire.
   */
  if not v_quote_created
     and not v_quote_changed
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'no_change',
      'quote_created', false,
      'quote', to_jsonb(v_updated_quote)
    );
  end if;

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
        'Statut documentaire du devis appliqué atomiquement par Brain : %s.',
        p_status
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

  return jsonb_build_object(
    'applied', true,
    'reason', 'quote_status_applied',
    'quote_created', v_quote_created,
    'quote', to_jsonb(v_updated_quote)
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
