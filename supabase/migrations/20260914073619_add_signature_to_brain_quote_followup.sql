begin;

create or replace function public.prepare_due_crm_quote_followup(
  p_utilisateur_id uuid,
  p_opportunity_id bigint,
  p_now timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_opportunity public.crm_opportunites%rowtype;
  v_relation public.crm_relations%rowtype;
  v_contact public.contacts%rowtype;
  v_quote public.crm_devis%rowtype;
  v_template public.email_templates%rowtype;

  v_signature_enabled boolean := false;
  v_signature text;
  v_signature_clean text;

  v_trigger_key text;
  v_subject text;
  v_body text;
  v_action public.brain_prepared_actions%rowtype;
begin
  if p_utilisateur_id is null then
    raise exception 'utilisateur_id requis';
  end if;

  if p_opportunity_id is null then
    raise exception 'opportunity_id requis';
  end if;

  /*
   * Verrouille le dossier.
   *
   * Le couple id + utilisateur_id garantit qu'un worker
   * ne peut jamais préparer une action pour le mauvais compte.
   */
  select *
  into v_opportunity
  from public.crm_opportunites
  where id = p_opportunity_id
    and utilisateur_id = p_utilisateur_id
  for update;

  if not found then
    return jsonb_build_object(
      'applied', false,
      'reason', 'opportunity_not_found'
    );
  end if;

  /*
   * Contrat strict :
   * Brain ne prépare ici QUE les relances devis typées.
   */
  if v_opportunity.prochaine_action_type
       is distinct from 'quote_followup'
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'not_quote_followup'
    );
  end if;

  if v_opportunity.prochaine_action_at is null then
    return jsonb_build_object(
      'applied', false,
      'reason', 'missing_due_at'
    );
  end if;

  if v_opportunity.prochaine_action_at > p_now then
    return jsonb_build_object(
      'applied', false,
      'reason', 'not_due'
    );
  end if;

  /*
   * Dernier devis du dossier.
   *
   * Il doit être réellement envoyé au moment de la préparation.
   */
  select d.*
  into v_quote
  from public.crm_devis d
  where d.utilisateur_id = p_utilisateur_id
    and d.opportunite_id = p_opportunity_id
  order by
    d.created_at desc,
    d.id desc
  limit 1;

  if not found then
    return jsonb_build_object(
      'applied', false,
      'reason', 'quote_not_found'
    );
  end if;

  if v_quote.statut is distinct from 'sent'
     or v_quote.sent_at is null
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'latest_quote_not_sent'
    );
  end if;

  /*
   * Relation + contact du dossier.
   */
  select *
  into v_relation
  from public.crm_relations
  where id = v_opportunity.relation_id
    and utilisateur_id = p_utilisateur_id;

  if not found then
    return jsonb_build_object(
      'applied', false,
      'reason', 'relation_not_found'
    );
  end if;

  select *
  into v_contact
  from public.contacts
  where id = v_relation.contact_id
    and utilisateur_id = p_utilisateur_id;

  if not found then
    return jsonb_build_object(
      'applied', false,
      'reason', 'contact_not_found'
    );
  end if;

  if nullif(trim(coalesce(v_contact.email, '')), '') is null then
    return jsonb_build_object(
      'applied', false,
      'reason', 'missing_recipient_email'
    );
  end if;

  /*
   * Template propre à l'utilisatrice.
   */
  select *
  into v_template
  from public.email_templates
  where utilisateur_id = p_utilisateur_id
    and usage = 'quote_followup'
    and actif = true
    and is_default = true
  order by id
  limit 1;

  if not found then
    return jsonb_build_object(
      'applied', false,
      'reason', 'missing_default_template'
    );
  end if;

  /*
   * Rendu déterministe des variables actuellement supportées
   * par le contrat quote_followup.
   */
  v_subject :=
    replace(
      replace(
        replace(
          replace(
            v_template.subject_template,
            '{{prenom}}',
            coalesce(v_contact.prenom, '')
          ),
          '{{nom}}',
          coalesce(v_contact.nom, '')
        ),
        '{{entreprise}}',
        coalesce(v_relation.entreprise, '')
      ),
      '{{numero_devis}}',
      coalesce(v_quote.numero, '')
    );

  v_body :=
    replace(
      replace(
        replace(
          replace(
            v_template.body_template,
            '{{prenom}}',
            coalesce(v_contact.prenom, '')
          ),
          '{{nom}}',
          coalesce(v_contact.nom, '')
        ),
        '{{entreprise}}',
        coalesce(v_relation.entreprise, '')
      ),
      '{{numero_devis}}',
      coalesce(v_quote.numero, '')
    );

  /*
   * Snapshot de la signature au moment où Brain prépare
   * réellement l'email.
   *
   * Ainsi :
   * email préparé = email présenté = email validé = email envoyé.
   *
   * Une absence de ligne parametres_activite équivaut
   * à une signature désactivée.
   */
  select
    p.email_signature_enabled,
    p.email_signature
  into
    v_signature_enabled,
    v_signature
  from public.parametres_activite p
  where p.utilisateur_id = p_utilisateur_id;

  if not found then
    v_signature_enabled := false;
    v_signature := null;
  end if;

  v_signature_clean :=
    trim(coalesce(v_signature, ''));

  if coalesce(v_signature_enabled, false) = true
     and v_signature_clean <> ''
  then
    v_body := rtrim(coalesce(v_body, ''));

    /*
     * Même protection que le composeur CRM :
     * ne jamais ajouter deux fois exactement la même signature
     * si le template la contient déjà en fin de message.
     */
    if length(v_body) < length(v_signature_clean)
       or right(
         v_body,
         length(v_signature_clean)
       ) is distinct from v_signature_clean
    then
      if v_body = '' then
        v_body := v_signature_clean;
      else
        v_body :=
          v_body
          || E'\n\n'
          || v_signature_clean;
      end if;
    end if;
  end if;

  if nullif(trim(v_subject), '') is null
     or nullif(trim(v_body), '') is null
  then
    return jsonb_build_object(
      'applied', false,
      'reason', 'empty_rendered_email'
    );
  end if;

  /*
   * Une échéance précise = un trigger immuable.
   */
  v_trigger_key :=
    'quote_followup:opportunity:'
    || v_opportunity.id
    || ':quote:'
    || v_quote.id
    || ':due:'
    || v_opportunity.prochaine_action_at::text;

  /*
   * Idempotence explicite avant INSERT.
   */
  select *
  into v_action
  from public.brain_prepared_actions
  where utilisateur_id = p_utilisateur_id
    and trigger_key = v_trigger_key
  limit 1;

  if found then
    return jsonb_build_object(
      'applied', false,
      'reason', 'already_prepared',
      'action', to_jsonb(v_action)
    );
  end if;

  begin
    insert into public.brain_prepared_actions (
      utilisateur_id,
      relation_id,
      opportunite_id,
      action_type,
      title,
      rationale,
      payload,
      context,
      status,
      trigger_key
    )
    values (
      p_utilisateur_id,
      v_relation.id,
      v_opportunity.id,
      'email',
      'Relance devis à valider · '
        || coalesce(
          nullif(trim(v_quote.numero), ''),
          '#' || v_quote.id
        ),
      'La relance du devis est arrivée à échéance. Brain a préparé un email en attente de validation.',
      jsonb_build_object(
        'to', trim(v_contact.email),
        'subject', v_subject,
        'body', v_body
      ),
      jsonb_build_object(
        'source', 'brain_level_2',
        'triggerKind', 'quote_followup_due',
        'opportunityId', v_opportunity.id,
        'relationId', v_relation.id,
        'contactId', v_contact.id,
        'contactFirstName', v_contact.prenom,
        'contactLastName', v_contact.nom,
        'contactCompany', v_relation.entreprise,
        'quoteId', v_quote.id,
        'quoteNumber', v_quote.numero,
        'quoteStatus', v_quote.statut,
        'quoteSentAt', v_quote.sent_at,
        'dueAt', v_opportunity.prochaine_action_at,
        'nextActionSource',
          v_opportunity.prochaine_action_source,
        'nextActionType',
          v_opportunity.prochaine_action_type,
        'templateId', v_template.id,
        'templateUsage', v_template.usage,
        'emailSignatureApplied',
          (
            coalesce(v_signature_enabled, false) = true
            and v_signature_clean <> ''
          )
      ),
      'prepared',
      v_trigger_key
    )
    returning *
    into v_action;

  exception
    when unique_violation then
      select *
      into v_action
      from public.brain_prepared_actions
      where utilisateur_id = p_utilisateur_id
        and trigger_key = v_trigger_key
      limit 1;

      return jsonb_build_object(
        'applied', false,
        'reason', 'already_prepared',
        'action', to_jsonb(v_action)
      );
  end;

  return jsonb_build_object(
    'applied', true,
    'reason', 'prepared',
    'action', to_jsonb(v_action)
  );
end;
$$;

revoke all
on function public.prepare_due_crm_quote_followup(
  uuid,
  bigint,
  timestamptz
)
from public;

grant execute
on function public.prepare_due_crm_quote_followup(
  uuid,
  bigint,
  timestamptz
)
to service_role;

comment on function public.prepare_due_crm_quote_followup(
  uuid,
  bigint,
  timestamptz
)
is
'Primitive serveur Brain Niveau 2 : vérifie une échéance quote_followup réelle, prépare de manière idempotente l''email avec snapshot de la signature texte active, puis attend validation. N''envoie aucun email.';

commit;
