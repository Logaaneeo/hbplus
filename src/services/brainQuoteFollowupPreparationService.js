import { supabase } from './supabase/client.js'

import {
  loadDefaultEmailTemplate,
} from './emailTemplateService.js'

import {
  renderEmailTemplate,
} from './emailTemplateRenderer.js'

import {
  createCRMPreparedAction,
  BRAIN_PREPARED_ACTION_TYPES,
} from './brainPreparedActionService.js'


function buildQuoteFollowupTriggerKey({
  opportunityId,
  quoteId,
  dueAt,
}) {
  return [
    'quote_followup',
    `opportunity:${opportunityId}`,
    `quote:${quoteId}`,
    `due:${dueAt}`,
  ].join(':')
}


export async function prepareDueCRMQuoteFollowup({
  opportunityId,
  now = new Date(),
}) {
  if (opportunityId == null) {
    throw new Error(
      'Opportunité CRM manquante.'
    )
  }

  const {
    data: opportunity,
    error: opportunityError,
  } =
    await supabase
      .from('crm_opportunites')
      .select(`
        id,
        utilisateur_id,
        relation_id,
        prestation,
        prochaine_action,
        prochaine_action_at,
        prochaine_action_source,
        prochaine_action_type
      `)
      .eq(
        'id',
        opportunityId
      )
      .single()

  if (opportunityError) {
    throw opportunityError
  }

  if (
    opportunity?.prochaine_action_type !==
    'quote_followup'
  ) {
    return {
      applied: false,
      reason: 'not_quote_followup',
      action: null,
    }
  }

  if (!opportunity.prochaine_action_at) {
    return {
      applied: false,
      reason: 'missing_due_at',
      action: null,
    }
  }

  const dueAt =
    new Date(
      opportunity.prochaine_action_at
    )

  const currentNow =
    now instanceof Date
      ? now
      : new Date(now)

  if (
    Number.isNaN(
      dueAt.getTime()
    ) ||
    Number.isNaN(
      currentNow.getTime()
    )
  ) {
    throw new Error(
      'Date de relance CRM invalide.'
    )
  }

  if (
    dueAt.getTime() >
    currentNow.getTime()
  ) {
    return {
      applied: false,
      reason: 'not_due',
      action: null,
    }
  }

  const {
    data: quotes,
    error: quotesError,
  } =
    await supabase
      .from('crm_devis')
      .select(`
        id,
        numero,
        libelle,
        montant_ttc,
        statut,
        date_emission,
        date_echeance,
        sent_at,
        accepted_at,
        relation_id,
        opportunite_id
      `)
      .eq(
        'opportunite_id',
        opportunity.id
      )
      .eq(
        'statut',
        'sent'
      )
      .not(
        'sent_at',
        'is',
        null
      )
      .order(
        'sent_at',
        {
          ascending: false,
        }
      )
      .limit(1)

  if (quotesError) {
    throw quotesError
  }

  const quote =
    quotes?.[0] || null

  if (!quote) {
    return {
      applied: false,
      reason: 'no_sent_quote',
      action: null,
    }
  }

  const {
    data: relation,
    error: relationError,
  } =
    await supabase
      .from('crm_relations')
      .select(`
        id,
        entreprise,
        contact_id
      `)
      .eq(
        'id',
        opportunity.relation_id
      )
      .single()

  if (relationError) {
    throw relationError
  }

  const {
    data: contact,
    error: contactError,
  } =
    await supabase
      .from('contacts')
      .select(`
        id,
        prenom,
        nom,
        email
      `)
      .eq(
        'id',
        relation.contact_id
      )
      .single()

  if (contactError) {
    throw contactError
  }

  const recipient =
    String(
      contact?.email || ''
    ).trim()

  if (!recipient) {
    return {
      applied: false,
      reason: 'missing_recipient_email',
      action: null,
    }
  }

  const template =
    await loadDefaultEmailTemplate({
      usage: 'quote_followup',
    })

  if (!template) {
    return {
      applied: false,
      reason: 'missing_default_template',
      action: null,
    }
  }

  const rendered =
    renderEmailTemplate(
      template,
      {
        firstName:
          contact?.prenom || '',
        lastName:
          contact?.nom || '',
        company:
          relation?.entreprise || '',
        email:
          recipient,
        quoteNumber:
          quote?.numero || '',
      }
    )

  const subject =
    String(
      rendered?.subject || ''
    ).trim()

  const body =
    String(
      rendered?.body || ''
    ).trim()

  if (!subject || !body) {
    return {
      applied: false,
      reason: 'empty_rendered_email',
      action: null,
    }
  }

  const triggerKey =
    buildQuoteFollowupTriggerKey({
      opportunityId:
        opportunity.id,
      quoteId:
        quote.id,
      dueAt:
        opportunity.prochaine_action_at,
    })

  return createCRMPreparedAction({
    opportunityId:
      opportunity.id,

    actionType:
      BRAIN_PREPARED_ACTION_TYPES.EMAIL,

    title:
      `Relance devis à valider · ${
        quote.numero ||
        opportunity.prestation ||
        'Devis'
      }`,

    rationale:
      'La relance du devis est arrivée à échéance. Brain a préparé un email en attente de validation.',

    payload: {
      to:
        recipient,
      subject,
      body,
    },

    context: {
      source:
        'brain_level_2',
      triggerKind:
        'quote_followup_due',
      opportunityId:
        opportunity.id,
      relationId:
        opportunity.relation_id,
      quoteId:
        quote.id,
      quoteNumber:
        quote.numero || null,
      quoteStatus:
        quote.statut || null,
      quoteSentAt:
        quote.sent_at || null,
      dueAt:
        opportunity.prochaine_action_at,
      nextActionSource:
        opportunity.prochaine_action_source ||
        null,
      nextActionType:
        opportunity.prochaine_action_type ||
        null,
      templateId:
        template.id,
      templateUsage:
        template.usage,
      contactId:
        contact?.id || null,
      contactFirstName:
        contact?.prenom || '',
      contactLastName:
        contact?.nom || '',
      contactCompany:
        relation?.entreprise || '',
    },

    triggerKey,
  })
}
