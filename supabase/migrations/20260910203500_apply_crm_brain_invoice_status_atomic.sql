create or replace function public.apply_crm_brain_invoice_status(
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
  v_invoice public.crm_factures%rowtype;
  v_updated_invoice public.crm_factures%rowtype;

  v_now timestamptz := now();
  v_today date := now()::date;

  v_best_amount numeric := 0;

  v_invoice_created boolean := false;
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
       'paid',
       'late',
       'cancelled'
     )
  then
    raise exception
      'Statut facture CRM invalide : %.',
      coalesce(p_status, 'null');
  end if;

  /*
   * ==========================================================
   * OPPORTUNITÉ — VERROU + PROPRIÉTÉ
   * ==========================================================
   *
   * Ce verrou sérialise les mutations Brain documentaires
   * concernant le même dossier commercial.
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
   * DEVIS LIÉ OBLIGATOIRE
   * ==========================================================
   *
   * Contrat identique au helper JS :
   * on utilise le dernier devis de l'opportunité.
   *
   * Brain ne fabrique jamais silencieusement un devis
   * pour pouvoir enregistrer une facture.
   */
  select *
  into v_quote
  from public.crm_devis
  where opportunite_id = v_opportunity.id
    and utilisateur_id = v_user_id
  order by updated_at desc, id desc
  limit 1
  for update;

  if not found then
    raise exception
      'Impossible de suivre une facture sans devis lié à cette opportunité';
  end if;

  /*
   * ==========================================================
   * FACTURE EXISTANTE
   * ==========================================================
   *
   * Même logique que le helper JS :
   * dernière facture liée au devis.
   */
  select *
  into v_invoice
  from public.crm_factures
  where devis_id = v_quote.id
    and utilisateur_id = v_user_id
  order by updated_at desc, id desc
  limit 1
  for update;

  /*
   * ==========================================================
   * MEILLEUR MONTANT DOCUMENTAIRE CONNU
   * ==========================================================
   */
  v_best_amount :=
    case
      when coalesce(v_quote.montant_ttc, 0) > 0
      then v_quote.montant_ttc

      when coalesce(v_opportunity.montant, 0) > 0
      then v_opportunity.montant

      else 0
    end;

  /*
   * ==========================================================
   * UPDATE FACTURE EXISTANTE
   * ==========================================================
   */
  if found then

    update public.crm_factures
    set
      statut = p_status,

      montant_ttc =
        case
          when v_best_amount > 0
               and coalesce(v_invoice.montant_ttc, 0) <= 0
          then v_best_amount
          else v_invoice.montant_ttc
        end,

      /*
       * Une facture envoyée conserve sa première
       * preuve d'émission.
       */
      sent_at =
        case
          when p_status = 'sent'
               and v_invoice.sent_at is null
          then v_now

          /*
           * Une facture payée a nécessairement été
           * émise auparavant.
           */
          when p_status = 'paid'
               and v_invoice.sent_at is null
          then v_now

          else v_invoice.sent_at
        end,

      date_emission =
        case
          when p_status in ('sent', 'paid')
               and v_invoice.date_emission is null
          then v_today

          else v_invoice.date_emission
        end,

      paid_at =
        case
          when p_status = 'paid'
               and v_invoice.paid_at is null
          then v_now

          else v_invoice.paid_at
        end,

      updated_at = v_now

    where id = v_invoice.id
      and utilisateur_id = v_user_id

    returning *
    into v_updated_invoice;

  /*
   * ==========================================================
   * CRÉATION D'UNE LIGNE DE SUIVI DOCUMENTAIRE MINIMALE
   * ==========================================================
   *
   * Aucun numéro fiscal n'est inventé.
   * Aucun montant HT / TVA n'est déduit artificiellement.
   */
  else

    insert into public.crm_factures (
      utilisateur_id,
      relation_id,
      devis_id,
      catalogue_id,
      libelle,
      montant_ttc,
      statut,
      date_emission,
      sent_at,
      paid_at,
      updated_at
    )
    values (
      v_user_id,
      v_opportunity.relation_id,
      v_quote.id,

      coalesce(
        v_opportunity.catalogue_id,
        v_quote.catalogue_id
      ),

      coalesce(
        nullif(
          trim(
            coalesce(
              v_opportunity.prestation,
              ''
            )
          ),
          ''
        ),
        v_quote.libelle
      ),

      v_best_amount,

      p_status,

      case
        when p_status in (
          'sent',
          'paid'
        )
        then v_today
        else null
      end,

      case
        when p_status in (
          'sent',
          'paid'
        )
        then v_now
        else null
      end,

      case
        when p_status = 'paid'
        then v_now
        else null
      end,

      v_now
    )
    returning *
    into v_updated_invoice;

    v_invoice_created := true;

  end if;

  /*
   * ==========================================================
   * HISTORIQUE BRAIN OBLIGATOIRE
   * ==========================================================
   *
   * Facture + interaction sont dans la même transaction.
   * Si l'interaction échoue, la facture est rollbackée.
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
        'Statut de facture appliqué atomiquement par Brain depuis la Décharge : %s.',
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

  /*
   * ==========================================================
   * RÉSULTAT
   * ==========================================================
   */
  return jsonb_build_object(
    'applied', true,
    'reason', 'invoice_status_applied',
    'invoice_created', v_invoice_created,
    'invoice', to_jsonb(v_updated_invoice),
    'quote', to_jsonb(v_quote),
    'opportunity', to_jsonb(v_opportunity)
  );
end;
$$;

revoke all
on function public.apply_crm_brain_invoice_status(
  bigint,
  text,
  text
)
from public;

grant execute
on function public.apply_crm_brain_invoice_status(
  bigint,
  text,
  text
)
to authenticated;
