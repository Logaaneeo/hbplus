import {
  computeInvoicePaymentState,
} from '../features/crm/invoiceFinancialStateService.js'

/**
 * HB+ - Commercial Attention Service
 *
 * Couche métier dérivée du CRM.
 *
 * Mission :
 * transformer l'état CRM normalisé en signaux commerciaux
 * nécessitant l'attention de l'utilisatrice.
 *
 * INVARIANTS
 * ----------
 * - aucune lecture Supabase ;
 * - aucune mutation ;
 * - aucune décision Brain ;
 * - aucune dépendance React ;
 * - même entrée + même `now` = même résultat.
 */

const CLOSED_QUALIFICATIONS =
  new Set([
    'termine',
    'archive',
  ])

function isActiveRecord(record) {
  return Boolean(
    record &&
    !CLOSED_QUALIFICATIONS.has(
      record.qualification
    )
  )
}

/*
 * ==========================================================
 * ACTIONS COMMERCIALES - SOURCE CANONIQUE + COMPATIBILITÉ
 * ==========================================================
 *
 * crm_actions est désormais la source canonique du travail
 * commercial restant à faire.
 *
 * Le legacy record.nextAction reste temporairement disponible
 * comme fallback pour les opportunités qui n'ont encore aucune
 * action dans le nouveau registre.
 *
 * IMPORTANT :
 * dès qu'un record possède des crm_actions, même toutes terminées
 * ou annulées, on ne ressuscite jamais l'ancien nextAction.
 */
function getRecordActions(record) {
  return Array.isArray(record?.actions)
    ? record.actions
    : null
}

function getPendingActions(record) {
  const actions = getRecordActions(record)

  if (actions == null) {
    return []
  }

  return actions.filter(
    action =>
      action?.status === 'pending' &&
      String(action?.title || '').trim()
  )
}

function hasCanonicalActionRegistry(record) {
  return getRecordActions(record) != null
}

function hasLegacyNextAction(record) {
  return Boolean(
    String(
      record?.nextAction || ''
    ).trim()
  )
}

function hasNextAction(record) {
  if (hasCanonicalActionRegistry(record)) {
    return getPendingActions(record).length > 0
  }

  return hasLegacyNextAction(record)
}

function getLegacyAction(record) {
  if (!hasLegacyNextAction(record)) {
    return null
  }

  return {
    id: null,
    title: String(
      record?.nextAction || ''
    ).trim(),
    dueAt:
      record?.nextActionAt || null,
    hasTime:
      record?.nextActionHasTime === true,
    source:
      record?.nextActionSource || 'legacy',
    actionType:
      record?.nextActionType || null,
    legacy: true,
  }
}

function getAttentionActions(record) {
  if (hasCanonicalActionRegistry(record)) {
    return getPendingActions(record).map(
      action => ({
        id: action.id ?? null,
        title:
          String(action.title || '').trim(),
        dueAt:
          action.dueAt ??
          action.due_at ??
          null,
        hasTime:
          action.hasTime === true ||
          action.has_time === true,
        source:
          action.source || 'crm',
        actionType:
          action.actionType ??
          action.action_type ??
          null,
        legacy: false,
      })
    )
  }

  const legacyAction =
    getLegacyAction(record)

  return legacyAction
    ? [legacyAction]
    : []
}

function localDayKey(value) {
  const date =
    value instanceof Date
      ? value
      : new Date(value)

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return null
  }

  const year =
    date.getFullYear()

  const month =
    String(
      date.getMonth() + 1
    ).padStart(2, '0')

  const day =
    String(
      date.getDate()
    ).padStart(2, '0')

  return `${year}-${month}-${day}`
}

const ATTENTION_TYPE_PRIORITY = {
  invoice_overdue: 10,
  accepted_quote_without_continuation: 20,
  commercial_action_overdue: 30,
  commercial_action_today: 50,
  sent_quote_without_followup: 60,
  commercial_missing_next_step: 70,
}

function attentionSeverityRank(item) {
  return item?.severity === 'critical'
    ? 0
    : item?.severity === 'important'
      ? 1
      : 2
}

function attentionTypeRank(item) {
  /*
   * Cas particulier :
   * un dossier déjà planifié mais sans rendez-vous
   * actuel/futur est critique. Sa sévérité suffit
   * à le faire remonter avant les IMPORTANT.
   */
  return (
    ATTENTION_TYPE_PRIORITY[
      item?.type
    ] ?? 999
  )
}

function attentionTemporalRank(item) {
  /*
   * Les factures en retard les plus anciennes
   * remontent d'abord.
   */
  if (
    item?.type ===
    'invoice_overdue'
  ) {
    return -Number(
      item?.daysLate || 0
    )
  }

  /*
   * Pour les actions datées :
   * - plus ancienne échéance en premier
   *   lorsqu'elles sont en retard ;
   * - heure la plus proche en premier
   *   pour les actions du jour.
   */
  if (item?.dueAt) {
    const timestamp =
      new Date(
        item.dueAt
      ).getTime()

    if (
      !Number.isNaN(timestamp)
    ) {
      return timestamp
    }
  }

  return Number.MAX_SAFE_INTEGER
}

function sortCommercialAttention(
  items
) {
  return items
    .slice()
    .sort((a, b) => {
      const severityDifference =
        attentionSeverityRank(a) -
        attentionSeverityRank(b)

      if (severityDifference !== 0) {
        return severityDifference
      }

      const typeDifference =
        attentionTypeRank(a) -
        attentionTypeRank(b)

      if (typeDifference !== 0) {
        return typeDifference
      }

      const temporalDifference =
        attentionTemporalRank(a) -
        attentionTemporalRank(b)

      if (temporalDifference !== 0) {
        return temporalDifference
      }

      return String(
        a?.id || ''
      ).localeCompare(
        String(
          b?.id || ''
        )
      )
    })
}

function createActionAttention({
  record,
  action,
  type,
  severity,
}) {
  const actionIdentity =
    action?.id != null
      ? `action:${action.id}`
      : `opportunity:${record.id}:legacy`

  return {
    id:
      `${type}:${actionIdentity}`,

    type,
    severity,

    recordId:
      record.id,

    opportunityId:
      record.id,

    contactId:
      record.contactId ?? null,

    relationId:
      record.relationId ?? null,

    actionId:
      action?.id ?? null,

    actionType:
      action?.actionType ?? null,

    title:
      action?.title || '',

    reason:
      type ===
      'commercial_action_overdue'
        ? 'Action commerciale en retard'
        : 'Action commerciale à faire aujourd’hui',

    dueAt:
      action?.dueAt || null,

    hasTime:
      action?.hasTime === true,

    source:
      'crm',
  }
}

/**
 * Calcule les signaux commerciaux nécessitant
 * une attention maintenant.
 *
 * Cette fonction est volontairement pure.
 */
export function getCommercialAttention({
  commercialRecords = [],
  quotes = [],
  invoices = [],
  creditNotes = [],
  invoicePayments = [],
  invoiceRefunds = [],
  meetings = [],
  interactions = [],
  rules = {},
  now = new Date(),
} = {}) {
  /*
   * Les paramètres non encore exploités font partie
   * du contrat V1 afin que Dashboard, Briefing et
   * Notifications puissent partager le même moteur
   * lorsque les signaux suivants seront ajoutés.
   */
  void interactions
  void rules

  const referenceNow =
    now instanceof Date
      ? now
      : new Date(now)

  if (
    Number.isNaN(
      referenceNow.getTime()
    )
  ) {
    throw new Error(
      '[HB+ Commercial Attention] now invalide'
    )
  }

  const todayKey =
    localDayKey(referenceNow)

  const attention = []

  for (
    const record
    of commercialRecords
  ) {
    if (!isActiveRecord(record)) {
      continue
    }

    const actions =
      getAttentionActions(record)

    for (const action of actions) {
      const dueAt =
        action?.dueAt || null

      if (!dueAt) {
        continue
      }

      const dueDate =
        new Date(dueAt)

      if (
        Number.isNaN(
          dueDate.getTime()
        )
      ) {
        continue
      }

      const dueDayKey =
        localDayKey(dueDate)

      /*
       * Une action appartenant à un jour antérieur
       * est en retard.
       *
       * Une action du jour reste "à faire aujourd'hui",
       * même si son heure éventuelle est déjà dépassée.
       */
      if (
        dueDayKey &&
        dueDayKey < todayKey
      ) {
        attention.push(
          createActionAttention({
            record,
            action,
            type:
              'commercial_action_overdue',
            severity:
              'critical',
          })
        )

        continue
      }

      if (
        dueDayKey === todayKey
      ) {
        attention.push(
          createActionAttention({
            record,
            action,
            type:
              'commercial_action_today',
            severity:
              'important',
          })
        )
      }
    }
  }


  const latestQuoteByOpportunity =
    new Map()

  for (const quote of quotes) {
    const opportunityId =
      quote?.opportunityId

    if (opportunityId == null) {
      continue
    }

    const current =
      latestQuoteByOpportunity.get(
        opportunityId
      )

    if (
      !current ||
      Number(quote.id) >
        Number(current.id)
    ) {
      latestQuoteByOpportunity.set(
        opportunityId,
        quote
      )
    }
  }

  /*
   * ==========================================================
   * DEVIS ACCEPTÉ SANS SUITE ORGANISÉE
   * ==========================================================
   *
   * Un devis accepté n'est pas, à lui seul,
   * un signal d'attention.
   *
   * Le signal apparaît uniquement si la vente
   * est gagnée mais qu'aucune continuation
   * opérationnelle n'est organisée :
   *
   * - aucune prochaine action ;
   * - aucun rendez-vous aujourd'hui ou futur.
   *
   * Le devis accepté constitue ici la preuve
   * métier principale. On ne dépend donc pas
   * uniquement de la qualification du dossier.
   */
  const acceptedQuoteGapRecordIds =
    new Set()

  for (
    const record
    of commercialRecords
  ) {
    if (
      !isActiveRecord(record) ||
      hasNextAction(record)
    ) {
      continue
    }

    const acceptedQuotes =
      quotes.filter(
        quote =>
          Number(
            quote?.recordId ??
            quote?.opportunityId
          ) === Number(record.id) &&
          quote?.status ===
            'accepted'
      )

    if (!acceptedQuotes.length) {
      continue
    }

    const hasCurrentOrFutureMeeting =
      meetings.some(meeting => {
        if (
          Number(
            meeting?.opportunityId ??
            meeting?.recordId
          ) !==
          Number(record.id)
        ) {
          return false
        }

        const meetingDayKey =
          localDayKey(
            meeting?.date
          )

        return Boolean(
          meetingDayKey &&
          meetingDayKey >=
            todayKey
        )
      })

    if (hasCurrentOrFutureMeeting) {
      continue
    }

    const latestAcceptedQuote =
      acceptedQuotes
        .slice()
        .sort((a, b) => {
          const aDate =
            new Date(
              a?.acceptedAt ||
              a?.sentAt ||
              a?.issuedAt ||
              0
            ).getTime()

          const bDate =
            new Date(
              b?.acceptedAt ||
              b?.sentAt ||
              b?.issuedAt ||
              0
            ).getTime()

          if (aDate !== bDate) {
            return bDate - aDate
          }

          return (
            Number(b?.id || 0) -
            Number(a?.id || 0)
          )
        })[0]

    acceptedQuoteGapRecordIds.add(
      Number(record.id)
    )

    attention.push({
      id:
        `accepted_quote_without_continuation:opportunity:${record.id}`,

      type:
        'accepted_quote_without_continuation',

      severity:
        'critical',

      recordId:
        record.id,

      opportunityId:
        record.id,

      contactId:
        record.contactId ?? null,

      relationId:
        record.relationId ?? null,

      quoteId:
        latestAcceptedQuote?.id ??
        null,

      title:
        'Devis accepté sans suite planifiée',

      reason:
        'Le devis est accepté mais aucune prochaine étape n’est organisée',

      dueAt:
        null,

      hasTime:
        false,

      source:
        'crm',
    })
  }

  /*
   * ==========================================================
   * DOSSIER ACTIF SANS PROCHAINE ÉTAPE
   * ==========================================================
   *
   * Principe :
   * une opportunité commerciale active doit avoir soit :
   *
   * - une prochaine action ;
   * - soit, lorsqu'elle est déjà planifiée,
   *   un rendez-vous aujourd'hui ou dans le futur.
   *
   * Un ancien rendez-vous ne suffit pas à considérer
   * le dossier comme encore sous contrôle.
   */
  for (
    const record
    of commercialRecords
  ) {
    if (
      !isActiveRecord(record) ||
      hasNextAction(record) ||
      acceptedQuoteGapRecordIds.has(
        Number(record.id)
      )
    ) {
      continue
    }

    /*
     * Un rendez-vous CRM actuel ou futur constitue déjà
     * une prochaine étape organisée, quelle que soit
     * la qualification actuelle de l'opportunité.
     *
     * On ne doit donc jamais produire un signal
     * "sans prochaine étape" pour ce dossier.
     */
    const hasCurrentOrFutureMeeting =
      meetings.some(meeting => {
        if (
          Number(
            meeting?.opportunityId ??
              meeting?.recordId
          ) !==
          Number(record.id)
        ) {
          return false
        }

        const meetingDayKey =
          localDayKey(
            meeting?.date
          )

        return Boolean(
          meetingDayKey &&
          meetingDayKey >=
            todayKey
        )
      })

    if (
      hasCurrentOrFutureMeeting
    ) {
      continue
    }

    const latestQuote =
      latestQuoteByOpportunity.get(
        record.id
      )

    const sentQuoteWithoutFollowup =
      latestQuote?.status === 'sent'

    const signalType =
      sentQuoteWithoutFollowup
        ? 'sent_quote_without_followup'
        : 'commercial_missing_next_step'

    attention.push({
      id:
        `${signalType}:opportunity:${record.id}`,

      type:
        signalType,

      severity:
        record.qualification ===
        'planifie'
          ? 'critical'
          : 'important',

      recordId:
        record.id,

      opportunityId:
        record.id,

      contactId:
        record.contactId ?? null,

      relationId:
        record.relationId ?? null,

      quoteId:
        sentQuoteWithoutFollowup
          ? latestQuote.id
          : null,

      title:
        sentQuoteWithoutFollowup
          ? 'Devis envoyé sans relance prévue'
          : record.qualification ===
            'planifie'
            ? 'Dossier planifié sans prochaine étape'
            : 'Dossier commercial sans prochaine étape',

      reason:
        sentQuoteWithoutFollowup
          ? 'Le devis est envoyé mais aucune prochaine action n’est programmée'
          : record.qualification ===
            'planifie'
            ? 'Aucun rendez-vous actuel ou futur et aucune prochaine action'
            : 'Aucune prochaine action définie',

      dueAt:
        null,

      hasTime:
        false,

      source:
        'crm',
    })
  }

  for (const invoice of invoices) {
    const invoiceId =
      invoice?.id

    if (!invoiceId) {
      continue
    }

    const payments =
      invoicePayments.filter(
        payment =>
          Number(payment?.invoiceId) ===
          Number(invoiceId)
      )

    const relatedCreditNotes =
      creditNotes.filter(
        creditNote =>
          Number(creditNote?.invoiceId) ===
          Number(invoiceId)
      )

    const refunds =
      invoiceRefunds.filter(
        refund =>
          Number(refund?.invoiceId) ===
          Number(invoiceId)
      )

    const financialState =
      computeInvoicePaymentState(
        invoice,
        payments,
        relatedCreditNotes,
        refunds,
        referenceNow
      )

    if (!financialState.overdue) {
      continue
    }

    attention.push({
      id:
        `invoice_overdue:invoice:${invoice.id}`,

      type:
        'invoice_overdue',

      severity:
        'critical',

      recordId:
        invoice.recordId ?? null,

      opportunityId:
        invoice.opportunityId ?? null,

      relationId:
        invoice.relationId ?? null,

      invoiceId:
        invoice.id,

      title:
        invoice.number
          ? `Facture ${invoice.number} en retard`
          : 'Facture en retard',

      reason:
        financialState.dueLabel ||
        'Paiement en retard',

      dueAt:
        financialState.dueAt,

      remainingAmount:
        financialState.remainingAmount,

      daysLate:
        financialState.daysUntilDue != null
          ? Math.abs(
              Math.min(
                financialState.daysUntilDue,
                0
              )
            )
          : null,

      source:
        'crm',
    })
  }

  return sortCommercialAttention(
    attention
  )
}
