/*
 * ==========================================================
 * HB+ — EMISSION ATOMIQUE D'UN DEVIS
 * ==========================================================
 *
 * Emission != envoi.
 *
 * L'émission :
 * - attribue le numéro définitif ;
 * - fixe la date d'émission ;
 * - fixe la date de validité ;
 * - fige le document via locked_at ;
 * - conserve statut = draft tant que l'envoi
 *   n'a pas réellement été enregistré.
 *
 * La séquence est verrouillée transactionnellement.
 */

create or replace function public.issue_crm_quote(
  p_devis_id bigint
)
returns public.crm_devis
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_quote public.crm_devis%rowtype;
  v_year integer;
  v_sequence integer;
  v_prefix text;
  v_validity_days integer;
  v_number text;
  v_today date;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Utilisateur non authentifié';
  end if;

  /*
   * Verrouillage du devis.
   * Deux transactions ne peuvent pas émettre
   * simultanément le même brouillon.
   */
  select *
  into v_quote
  from public.crm_devis
  where id = p_devis_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Devis introuvable';
  end if;

  /*
   * Idempotence :
   * si le document a déjà été émis,
   * on retourne simplement sa version existante.
   */
  if v_quote.numero is not null
     or v_quote.locked_at is not null then
    return v_quote;
  end if;

  if v_quote.statut <> 'draft' then
    raise exception
      'Seul un brouillon peut être émis';
  end if;

  if not exists (
    select 1
    from public.crm_devis_lignes l
    where l.devis_id = v_quote.id
      and l.utilisateur_id = v_user_id
  ) then
    raise exception
      'Le devis doit contenir au moins une ligne';
  end if;

  /*
   * On interdit l'émission d'un document
   * fiscalement incomplet à 0 €.
   */
  if coalesce(v_quote.montant_ht, 0) <= 0 then
    raise exception
      'Le montant du devis doit être confirmé avant émission';
  end if;

  v_today := current_date;
  v_year := extract(year from v_today)::integer;

  /*
   * Réglages documentaires.
   */
  select
    coalesce(
      nullif(trim(prefixe_devis), ''),
      'DEV'
    ),
    greatest(
      coalesce(
        validite_devis_jours,
        30
      ),
      0
    )
  into
    v_prefix,
    v_validity_days
  from public.parametres_activite
  where utilisateur_id = v_user_id;

  if not found then
    raise exception
      'Renseigne d’abord Mon activité avant d’émettre un devis';
  end if;

  /*
   * Création éventuelle de la séquence.
   *
   * ON CONFLICT garantit qu'une seule ligne
   * utilisateur/type/année existe.
   */
  insert into public.crm_document_sequences (
    utilisateur_id,
    document_type,
    annee,
    dernier_numero
  )
  values (
    v_user_id,
    'devis',
    v_year,
    0
  )
  on conflict (
    utilisateur_id,
    document_type,
    annee
  )
  do nothing;

  /*
   * Verrouillage explicite de la séquence annuelle.
   */
  select dernier_numero
  into v_sequence
  from public.crm_document_sequences
  where utilisateur_id = v_user_id
    and document_type = 'devis'
    and annee = v_year
  for update;

  v_sequence :=
    coalesce(v_sequence, 0) + 1;

  update public.crm_document_sequences
  set
    dernier_numero = v_sequence,
    updated_at = now()
  where utilisateur_id = v_user_id
    and document_type = 'devis'
    and annee = v_year;

  /*
   * Format V1 :
   *
   * DEV-2026-0001
   * DEV-2026-0002
   * ...
   */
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
   * Verrouillage documentaire définitif.
   *
   * Le statut reste draft :
   * le document est émis mais pas encore
   * nécessairement envoyé au client.
   */
  update public.crm_devis
  set
    numero = v_number,
    date_emission = v_today,
    date_echeance =
      v_today +
      v_validity_days,
    generated_at =
      coalesce(
        generated_at,
        now()
      ),
    locked_at = now(),
    updated_at = now()
  where id = v_quote.id
    and utilisateur_id = v_user_id
  returning *
  into v_quote;

  return v_quote;
end;
$$;
/*
 * L'appel RPC est réservé aux utilisateurs authentifiés.
 */
revoke all
on function public.issue_crm_quote(bigint)
from public;
grant execute
on function public.issue_crm_quote(bigint)
to authenticated;
