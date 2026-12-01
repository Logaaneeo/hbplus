/*
 * HB+ — Émission atomique d'une facture
 *
 * Règle V1 :
 * - draft sans numéro : modifiable
 * - émission : numéro + dates + verrouillage
 * - une facture émise n'est plus modifiable
 * - l'émission ne modifie PAS la qualification CRM
 */

create or replace function public.issue_crm_invoice(
  p_facture_id bigint
)
returns public.crm_factures
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_invoice public.crm_factures%rowtype;
  v_year integer;
  v_sequence integer;
  v_prefix text;
  v_payment_days integer;
  v_number text;
  v_today date;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception
      'Utilisateur non authentifié';
  end if;

  /*
   * Verrou transactionnel sur la facture.
   */
  select *
  into v_invoice
  from public.crm_factures
  where id = p_facture_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception
      'Facture introuvable';
  end if;

  /*
   * Idempotence :
   * si elle possède déjà un numéro,
   * aucune nouvelle séquence n'est consommée.
   */
  if v_invoice.numero is not null then
    return v_invoice;
  end if;

  if v_invoice.statut <> 'draft' then
    raise exception
      'La facture doit être préparée avant son émission';
  end if;

  if not exists (
    select 1
    from public.crm_facture_lignes l
    where l.facture_id = v_invoice.id
      and l.utilisateur_id = v_user_id
  ) then
    raise exception
      'La facture doit contenir au moins une ligne';
  end if;

  if coalesce(
    v_invoice.montant_ht,
    0
  ) <= 0 then
    raise exception
      'Le montant de la facture doit être confirmé avant émission';
  end if;

  v_today := current_date;

  v_year :=
    extract(
      year from v_today
    )::integer;

  /*
   * Paramètres documentaires de l'activité.
   */
  select
    coalesce(
      nullif(
        trim(prefixe_facture),
        ''
      ),
      'FAC'
    ),

    greatest(
      coalesce(
        delai_paiement_jours,
        30
      ),
      0
    )
  into
    v_prefix,
    v_payment_days
  from public.parametres_activite
  where utilisateur_id = v_user_id;

  if not found then
    raise exception
      'Renseigne d’abord Mon activité avant d’émettre une facture';
  end if;

  /*
   * Compteur annuel dédié aux factures.
   */
  insert into public.crm_document_sequences (
    utilisateur_id,
    document_type,
    annee,
    dernier_numero
  )
  values (
    v_user_id,
    'facture',
    v_year,
    0
  )
  on conflict (
    utilisateur_id,
    document_type,
    annee
  )
  do nothing;

  select dernier_numero
  into v_sequence
  from public.crm_document_sequences
  where utilisateur_id = v_user_id
    and document_type = 'facture'
    and annee = v_year
  for update;

  v_sequence :=
    coalesce(
      v_sequence,
      0
    ) + 1;

  update public.crm_document_sequences
  set
    dernier_numero =
      v_sequence,

    updated_at =
      now()
  where utilisateur_id = v_user_id
    and document_type = 'facture'
    and annee = v_year;

  v_number :=
    v_prefix
    || '-'
    || v_year::text
    || '-'
    || lpad(
      v_sequence::text,
      4,
      '0'
    );

  /*
   * Une facture émise est figée.
   */
  update public.crm_factures
  set
    numero =
      v_number,

    date_emission =
      v_today,

    date_echeance =
      v_today +
      v_payment_days,

    generated_at =
      coalesce(
        generated_at,
        now()
      ),

    locked_at =
      now(),

    updated_at =
      now()
  where id = v_invoice.id
    and utilisateur_id = v_user_id
  returning *
  into v_invoice;

  return v_invoice;
end;
$$;
revoke all
on function public.issue_crm_invoice(bigint)
from public;
grant execute
on function public.issue_crm_invoice(bigint)
to authenticated;
