/*
 * HB+ — Cycle de verrouillage des devis
 *
 * Règle canonique :
 * - draft : modifiable
 * - sent : modifiable
 * - accepted : figé
 * - refused : figé
 * - expired : figé
 *
 * L'émission attribue numéro + date mais
 * ne verrouille plus le document.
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
   * Déjà émis : idempotence.
   *
   * IMPORTANT :
   * locked_at n'est plus un critère d'émission.
   */
  if v_quote.numero is not null then
    return v_quote;
  end if;

  if v_quote.statut <> 'draft' then
    raise exception
      'Le devis doit être préparé avant son émission';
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

  if coalesce(v_quote.montant_ht, 0) <= 0 then
    raise exception
      'Le montant du devis doit être confirmé avant émission';
  end if;

  v_today := current_date;
  v_year :=
    extract(year from v_today)::integer;

  select
    coalesce(
      nullif(trim(prefixe_devis), ''),
      'DEV'
    ),
    greatest(
      coalesce(validite_devis_jours, 30),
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

  v_number :=
    v_prefix
    || '-'
    || v_year::text
    || '-'
    || lpad(v_sequence::text, 4, '0');

  update public.crm_devis
  set
    numero = v_number,
    date_emission = v_today,
    date_echeance =
      v_today + v_validity_days,
    generated_at =
      coalesce(generated_at, now()),

    /*
     * PAS de locked_at ici.
     */
    locked_at = null,

    updated_at = now()
  where id = v_quote.id
    and utilisateur_id = v_user_id
  returning *
  into v_quote;

  return v_quote;
end;
$$;
revoke all
on function public.issue_crm_quote(bigint)
from public;
grant execute
on function public.issue_crm_quote(bigint)
to authenticated;
/*
 * Les devis déjà émis pendant notre test précédent
 * ont été verrouillés par l'ancienne règle.
 *
 * On déverrouille uniquement les devis qui ne sont
 * PAS dans un état final.
 */
update public.crm_devis
set
  locked_at = null,
  updated_at = now()
where numero is not null
  and statut in ('draft', 'sent');
