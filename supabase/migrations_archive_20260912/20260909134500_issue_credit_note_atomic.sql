/*
 * HB+ — Émission atomique d'un avoir
 *
 * Règle V1 :
 * - draft sans numéro : modifiable
 * - émission : numéro + date + verrouillage
 * - un avoir émis n'est plus modifiable
 * - compteur annuel dédié : document_type = 'avoir'
 * - préfixe V1 : AV
 */

create or replace function public.issue_crm_credit_note(
  p_avoir_id bigint
)
returns public.crm_avoirs
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_credit_note public.crm_avoirs%rowtype;
  v_invoice public.crm_factures%rowtype;
  v_year integer;
  v_sequence bigint;
  v_number text;
  v_today date;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception
      'Utilisateur non authentifié';
  end if;

  /*
   * Verrou transactionnel sur l'avoir.
   */
  select *
  into v_credit_note
  from public.crm_avoirs
  where id = p_avoir_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception
      'Avoir introuvable';
  end if;

  /*
   * Idempotence :
   * un avoir déjà numéroté ne consomme
   * jamais une nouvelle séquence.
   */
  if v_credit_note.numero is not null then
    return v_credit_note;
  end if;

  if v_credit_note.statut <> 'draft' then
    raise exception
      'L''avoir doit être préparé avant son émission';
  end if;

  /*
   * La facture d'origine doit exister
   * et appartenir à la même utilisatrice.
   */
  select *
  into v_invoice
  from public.crm_factures
  where id = v_credit_note.facture_id
    and utilisateur_id = v_user_id;

  if not found then
    raise exception
      'Facture d''origine introuvable';
  end if;

  /*
   * On ne crée pas d'avoir sur une facture
   * qui n'a jamais été émise.
   */
  if v_invoice.numero is null then
    raise exception
      'La facture d''origine doit être émise avant de créer un avoir';
  end if;

  /*
   * Cohérence relationnelle.
   */
  if v_invoice.relation_id <> v_credit_note.relation_id then
    raise exception
      'L''avoir et la facture doivent appartenir à la même relation';
  end if;

  /*
   * Au moins une ligne.
   */
  if not exists (
    select 1
    from public.crm_avoir_lignes l
    where l.avoir_id = v_credit_note.id
      and l.utilisateur_id = v_user_id
  ) then
    raise exception
      'L''avoir doit contenir au moins une ligne';
  end if;

  /*
   * Montant obligatoire.
   */
  if coalesce(
    v_credit_note.montant_ht,
    0
  ) <= 0 then
    raise exception
      'Le montant de l''avoir doit être confirmé avant émission';
  end if;

  /*
   * Un avoir ne peut pas dépasser la facture
   * d'origine en V1.
   *
   * Le contrôle cumulé de plusieurs avoirs
   * sera ajouté séparément.
   */
  if coalesce(
    v_credit_note.montant_ttc,
    0
  ) > coalesce(
    v_invoice.montant_ttc,
    0
  ) + 0.005 then
    raise exception
      'Le montant de l''avoir dépasse le montant de la facture d''origine';
  end if;

  v_today := current_date;

  v_year :=
    extract(
      year from v_today
    )::integer;

  /*
   * Compteur annuel dédié aux avoirs.
   */
  insert into public.crm_document_sequences (
    utilisateur_id,
    document_type,
    annee,
    dernier_numero
  )
  values (
    v_user_id,
    'avoir',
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
    and document_type = 'avoir'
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
    and document_type = 'avoir'
    and annee = v_year;

  v_number :=
    'AV'
    || '-'
    || v_year::text
    || '-'
    || lpad(
      v_sequence::text,
      4,
      '0'
    );

  /*
   * Snapshots :
   * l'avoir reprend l'identité documentaire
   * figée de la facture d'origine.
   */
  update public.crm_avoirs
  set
    numero =
      v_number,

    statut =
      'issued',

    date_emission =
      v_today,

    vendeur_snapshot =
      coalesce(
        vendeur_snapshot,
        v_invoice.vendeur_snapshot
      ),

    client_snapshot =
      coalesce(
        client_snapshot,
        v_invoice.client_snapshot
      ),

    conditions_snapshot =
      coalesce(
        conditions_snapshot,
        v_invoice.conditions_snapshot
      ),

    mentions_snapshot =
      case
        when mentions_snapshot = '[]'::jsonb
          then coalesce(
            v_invoice.mentions_snapshot,
            '[]'::jsonb
          )
        else mentions_snapshot
      end,

    generated_at =
      coalesce(
        generated_at,
        now()
      ),

    locked_at =
      now(),

    updated_at =
      now()

  where id = v_credit_note.id
    and utilisateur_id = v_user_id

  returning *
  into v_credit_note;

  return v_credit_note;
end;
$$;


revoke all
on function public.issue_crm_credit_note(bigint)
from public;


grant execute
on function public.issue_crm_credit_note(bigint)
to authenticated;
