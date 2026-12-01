begin;

-- ============================================================
-- HB+ 22.8ac
-- Structured semantic contract for CRM quote follow-ups
-- ============================================================

create or replace function public.mark_crm_quote_sent_and_schedule_followup(
  p_quote_id bigint,
  p_opportunity_id bigint
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();

  v_opportunity public.crm_opportunites%rowtype;
  v_quote public.crm_devis%rowtype;

  v_now timestamptz := now();
  v_sent_at timestamptz;

  v_delay_days integer := 4;
  v_followup_at timestamptz;

  v_quote_changed boolean := false;
  v_qualification_changed boolean := false;
  v_followup_changed boolean := false;
begin
  if v_user_id is null then
    raise exception 'Utilisateur non authentifié.';
  end if;

  if p_quote_id is null then
    raise exception 'Devis CRM obligatoire.';
  end if;

  if p_opportunity_id is null then
    raise exception 'Opportunité CRM obligatoire.';
  end if;

  /*
   * L'opportunité est verrouillée en premier afin de conserver
   * un ordre de verrouillage cohérent avec les autres RPC CRM.
   */
  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Opportunité CRM introuvable.';
  end if;

  /*
   * Le devis demandé doit appartenir à la même utilisatrice
   * ET à l'opportunité demandée.
   */
  select *
  into v_quote
  from public.crm_devis
  where id = p_quote_id
    and opportunite_id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Devis CRM introuvable pour cette opportunité.';
  end if;

  /*
   * Un document finalisé ne peut pas être renvoyé comme s'il
   * s'agissait encore d'un brouillon / devis actif.
   */
  if v_quote.statut in ('accepted', 'refused', 'expired') then
    raise exception
      'Impossible de marquer comme envoyé un devis finalisé (%).',
      v_quote.statut;
  end if;

  /*
   * sent_at représente la PREMIÈRE preuve d'envoi.
   * Un second appel ne déplace jamais cette date.
   */
  v_sent_at := coalesce(
    v_quote.sent_at,
    v_now
  );

  update public.crm_devis
  set
    statut = 'sent',
    sent_at = v_sent_at,
    locked_at = null,
    updated_at = v_now
  where id = v_quote.id
    and utilisateur_id = v_user_id
    and (
      v_quote.statut is distinct from 'sent'
      or v_quote.sent_at is null
      or v_quote.locked_at is not null
    );

  if found then
    v_quote_changed := true;
  end if;

  /*
   * Règle utilisatrice éventuelle.
   * L'absence de ligne crm_regles conserve le défaut métier : 4 jours.
   */
  select r.delai_relance_devis_jours
  into v_delay_days
  from public.crm_regles r
  where r.utilisateur_id = v_user_id;

  v_delay_days := coalesce(
    v_delay_days,
    4
  );

  v_followup_at :=
    v_sent_at
    + make_interval(days => v_delay_days);

  /*
   * Conséquence documentaire déterministe :
   * un devis réellement envoyé place le dossier
   * dans l'étape commerciale "devis".
   *
   * Cette mutation est indépendante de l'autorité
   * de la prochaine action.
   */
  update public.crm_opportunites
  set
    qualification = 'devis',
    updated_at = v_now
  where id = v_opportunity.id
    and utilisateur_id = v_user_id
    and qualification is distinct from 'devis';

  if found then
    v_qualification_changed := true;
  end if;

  /*
   * Autorité :
   *
   * MANUAL > RULE
   *
   * Une prochaine action explicitement décidée par l'utilisatrice
   * n'est jamais écrasée par la règle automatique d'envoi du devis.
   *
   * En revanche, une action absente, RULE ou BRAIN peut être
   * remplacée par la conséquence déterministe du devis envoyé.
   */
  if not (
    v_opportunity.prochaine_action is not null
    and v_opportunity.prochaine_action_source = 'manual'
  )
  then

    update public.crm_opportunites
    set
      prochaine_action = 'Relancer le devis',
      prochaine_action_at = v_followup_at,
      prochaine_action_source = 'rule',
      prochaine_action_has_time = false,
      prochaine_action_type = 'quote_followup',
      updated_at = v_now
    where id = v_opportunity.id
      and utilisateur_id = v_user_id
      and (
        prochaine_action
          is distinct from 'Relancer le devis'
        or prochaine_action_at
          is distinct from v_followup_at
        or prochaine_action_source
          is distinct from 'rule'
        or prochaine_action_has_time
          is distinct from false
        or prochaine_action_type
          is distinct from 'quote_followup'
      );

    if found then
      v_followup_changed := true;
    end if;

  end if;

  /*
   * Historique uniquement si une mutation réelle a eu lieu.
   */
  if v_quote_changed
     or v_qualification_changed
     or v_followup_changed
  then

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
      case
        when v_followup_changed then
          format(
            'Devis marqué comme envoyé. Relance programmée dans %s jour%s.',
            v_delay_days,
            case
              when v_delay_days = 1 then ''
              else 's'
            end
          )

        when
          v_opportunity.prochaine_action is not null
          and v_opportunity.prochaine_action_source = 'manual'
        then
          'Devis marqué comme envoyé. La prochaine action manuelle existante a été conservée.'

        else
          'Devis marqué comme envoyé.'
      end,
      v_now
    );

  end if;

  return jsonb_build_object(
    'applied',
      v_quote_changed
      or v_qualification_changed
      or v_followup_changed,

    'quote_changed',
      v_quote_changed,

    'qualification_changed',
      v_qualification_changed,

    'followup_changed',
      v_followup_changed,

    'manual_next_action_preserved',
      (
        v_opportunity.prochaine_action is not null
        and v_opportunity.prochaine_action_source = 'manual'
      ),

    'sent_at',
      v_sent_at,

    'followup_at',
      case
        when
          v_opportunity.prochaine_action is not null
          and v_opportunity.prochaine_action_source = 'manual'
        then null
        else v_followup_at
      end,

    'delay_days',
      v_delay_days
  );
end;
$$;

create or replace function public.process_crm_followup_no_answer(
  p_opportunity_id bigint,
  p_expected_next_action text,
  p_expected_next_action_at timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_opportunity public.crm_opportunites%rowtype;
  v_interaction_id bigint;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Authentification requise';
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
   * Une relance sans réponse ne peut être enregistrée
   * que s'il existe réellement une prochaine action à traiter.
   *
   * Cela bloque les replays après qu'une première relance
   * a déjà clôturé la prochaine action.
   */
  if v_opportunity.prochaine_action is null then
    return jsonb_build_object(
      'applied', false,
      'reason', 'no_active_followup',
      'opportunity_id', v_opportunity.id
    );
  end if;

  /*
   * Une action active ne suffit pas :
   * "Pas de réponse" appartient exclusivement au workflow
   * structuré de relance de devis.
   */
  if v_opportunity.prochaine_action_type
       is distinct from 'quote_followup'
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'not_quote_followup',
      'opportunity_id', v_opportunity.id
    );
  end if;

  /*
   * Protection stale state :
   * le navigateur doit traiter exactement l'action
   * actuellement stockée en base.
   */
  if
    v_opportunity.prochaine_action
      is distinct from p_expected_next_action
    or
    v_opportunity.prochaine_action_at
      is distinct from p_expected_next_action_at
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'stale_next_action',
      'opportunity_id', v_opportunity.id
    );
  end if;

  update public.crm_opportunites
  set
    qualification = 'devis',
    prochaine_action = null,
    prochaine_action_at = null,
    prochaine_action_source = null,
    prochaine_action_has_time = null,
    prochaine_action_type = null,
    updated_at = now()
  where id = v_opportunity.id
    and utilisateur_id = v_user_id;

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
    'relance',
    'crm',
    'Relance devis effectuée · pas de réponse.',
    now()
  )
  returning id
  into v_interaction_id;

  return jsonb_build_object(
    'applied', true,
    'reason', 'no_answer_recorded',
    'opportunity_id', v_opportunity.id,
    'interaction_id', v_interaction_id
  );
end;
$$;

create or replace function public.reschedule_crm_followup(
  p_opportunity_id bigint,
  p_next_at timestamptz,
  p_expected_next_action text,
  p_expected_next_action_at timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid;
  v_opportunity public.crm_opportunites%rowtype;
  v_interaction_id bigint;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'Authentification requise';
  end if;

  if p_next_at is null then
    raise exception 'La date de prochaine relance est obligatoire';
  end if;

  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = v_user_id
  for update;

  if not found then
    raise exception 'Opportunité CRM introuvable ou non autorisée';
  end if;

  /*
   * Ne jamais transformer silencieusement une autre prochaine
   * action métier en relance de devis.
   *
   * On autorise :
   * - aucune action active ;
   * - une relance de devis déjà structurée.
   */
  if
    v_opportunity.prochaine_action is not null
    and v_opportunity.prochaine_action_type
          is distinct from 'quote_followup'
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'active_non_followup_action',
      'opportunity_id', v_opportunity.id
    );
  end if;

  /*
   * Même garde-fou :
   * on ne remplace jamais silencieusement une prochaine action
   * ayant changé depuis l'affichage du dossier.
   */
  if
    v_opportunity.prochaine_action
      is distinct from p_expected_next_action
    or
    v_opportunity.prochaine_action_at
      is distinct from p_expected_next_action_at
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'stale_next_action',
      'opportunity_id', v_opportunity.id
    );
  end if;

  update public.crm_opportunites
  set
    qualification = 'devis',
    prochaine_action = 'Relancer le devis',
    prochaine_action_at = p_next_at,
    prochaine_action_source = 'manual',
    prochaine_action_has_time = true,
    prochaine_action_type = 'quote_followup',
    updated_at = now()
  where id = v_opportunity.id
    and utilisateur_id = v_user_id;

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
    'relance',
    'crm',
    format(
      'Relance reprogrammée · %s.',
      to_char(
        p_next_at at time zone 'UTC',
        'YYYY-MM-DD HH24:MI UTC'
      )
    ),
    now()
  )
  returning id
  into v_interaction_id;

  return jsonb_build_object(
    'applied', true,
    'reason', 'followup_rescheduled',
    'opportunity_id', v_opportunity.id,
    'interaction_id', v_interaction_id,
    'next_action', 'Relancer le devis',
    'next_action_at', p_next_at,
    'next_action_source', 'manual',
    'next_action_has_time', true
  );
end;
$$;


/*
 * Brain ne produit actuellement aucun type métier structuré.
 *
 * Invariant :
 * - action supprimée => aucun type ;
 * - provenance Brain => action non typée.
 *
 * Cela protège également les RPC Brain existants sans modifier
 * leurs signatures ni réécrire leur logique d'autorité.
 */
create or replace function public.guard_crm_next_action_type()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.prochaine_action is null then
    new.prochaine_action_type := null;

  elsif new.prochaine_action_source = 'brain' then
    new.prochaine_action_type := null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_crm_next_action_type
on public.crm_opportunites;

create trigger trg_guard_crm_next_action_type
before insert or update
on public.crm_opportunites
for each row
execute function public.guard_crm_next_action_type();


/*
 * Renforcement de cohérence :
 * quote_followup doit toujours correspondre à une action existante
 * portée par une règle HB+ ou une décision manuelle.
 */
alter table public.crm_opportunites
  drop constraint if exists
    crm_opportunites_prochaine_action_type_check;

alter table public.crm_opportunites
  add constraint crm_opportunites_prochaine_action_type_check
  check (
    prochaine_action_type is null
    or (
      prochaine_action_type = 'quote_followup'
      and prochaine_action is not null
      and prochaine_action_source in ('rule', 'manual')
    )
  );


commit;
