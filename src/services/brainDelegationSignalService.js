/*
 * HB+ - Brain Delegation Signal Service
 *
 * NIVEAU 3 : BRAIN INFORME
 *
 * Ce service ne réalise aucune mutation.
 * Il observe uniquement des faits déjà présents dans HB+
 * et les transforme en signaux intelligibles.
 *
 * RÈGLE ABSOLUE :
 * Brain ne doit jamais présenter comme vrai
 * un fait qui n'est pas soutenu par les données reçues.
 */

const ACTIVE_QUALIFICATIONS_EXCLUDED =
  new Set(['archive', 'termine'])

function validDate(value) {
  if (!value) return null

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? null
    : date
}

function contactLabel(contact) {
  if (!contact) return 'Ce dossier'

  const fullName = [
    contact.firstName,
    contact.lastName,
  ]
    .filter(Boolean)
    .join(' ')
    .trim()

  return (
    fullName ||
    contact.company ||
    'Ce dossier'
  )
}

function compareSignals(a, b) {
  if (a.priority !== b.priority) {
    return a.priority - b.priority
  }

  const aDate =
    validDate(a.dueAt)?.getTime() ??
    Number.MAX_SAFE_INTEGER

  const bDate =
    validDate(b.dueAt)?.getTime() ??
    Number.MAX_SAFE_INTEGER

  return aDate - bDate
}

export function buildBrainLevel3Signals({
  commercialRecords = [],
  contacts = [],
  quotes = [],
  invoices = [],
  meetings = [],
  now = new Date(),
} = {}) {
  const signals = []

  const nowDate =
    validDate(now) || new Date()

  const contactById =
    new Map(
      contacts.map(contact => [
        contact.id,
        contact,
      ])
    )

  const opportunityById =
    new Map(
      commercialRecords.map(record => [
        record.id,
        record,
      ])
    )

  /*
   * 1. OPPORTUNITÉS / PROCHAINES ACTIONS
   */
  for (const record of commercialRecords) {
    if (
      ACTIVE_QUALIFICATIONS_EXCLUDED.has(
        record.qualification
      )
    ) {
      continue
    }

    const contact =
      contactById.get(record.contactId)

    const label =
      contactLabel(contact)

    if (record.isNew) {
      signals.push({
        id: `opportunity-new-${record.id}`,
        kind: 'new_opportunity',
        group: 'attention',
        priority: 30,
        title: `${label} · nouveau dossier`,
        message:
          'Une nouvelle opportunité commerciale est enregistrée.',
        opportunityId: record.id,
        entityType: 'opportunity',
        entityId: record.id,
        dueAt: record.newAt || null,
        proof: {
          source: 'crm_opportunites.est_nouveau',
          value: true,
        },
      })
    }

    if (
      record.nextAction &&
      record.nextActionAt
    ) {
      const dueAt =
        validDate(record.nextActionAt)

      if (dueAt) {
        const overdue =
          dueAt.getTime() <=
          nowDate.getTime()

        signals.push({
          id: `next-action-${record.id}`,
          kind: overdue
            ? 'next_action_due'
            : 'next_action_upcoming',
          group: overdue
            ? 'attention'
            : 'upcoming',
          priority: overdue ? 10 : 60,
          title: label,
          message: overdue
            ? `${record.nextAction} · l'échéance est arrivée.`
            : `${record.nextAction} · prévu prochainement.`,
          opportunityId: record.id,
          entityType: 'opportunity',
          entityId: record.id,
          dueAt:
            record.nextActionAt,
          proof: {
            source:
              record.nextActionSource ||
              'crm_opportunites.prochaine_action',
            type:
              record.nextActionType ||
              null,
          },
        })
      }
    }
  }

  /*
   * 2. DEVIS
   *
   * On ne déduit pas qu'un client
   * "n'a pas répondu".
   *
   * Sans messagerie connectée et analysée,
   * HB+ sait seulement qu'un devis est envoyé
   * et qu'il reste dans cet état.
   */
  for (const quote of quotes) {
    if (!quote?.id) continue

    const opportunity =
      opportunityById.get(
        quote.opportunityId ||
          quote.recordId
      )

    if (!opportunity) continue

    const contact =
      contactById.get(
        opportunity.contactId
      )

    const label =
      contactLabel(contact)

    if (quote.status === 'sent') {
      signals.push({
        id: `quote-sent-${quote.id}`,
        kind: 'quote_waiting',
        group: 'watching',
        priority: 70,
        title:
          `${label} · devis ${quote.number || ''}`.trim(),
        message:
          'Le devis est enregistré comme envoyé et reste en attente dans HB+.',
        opportunityId:
          opportunity.id,
        entityType: 'quote',
        entityId: quote.id,
        dueAt:
          quote.dueAt ||
          null,
        proof: {
          source:
            'crm_devis.statut',
          value: 'sent',
          sentAt:
            quote.sentAt || null,
        },
      })
    }

    if (
      quote.status === 'refused' ||
      quote.status === 'expired'
    ) {
      signals.push({
        id: `quote-state-${quote.id}`,
        kind:
          quote.status === 'refused'
            ? 'quote_refused'
            : 'quote_expired',
        group: 'attention',
        priority: 20,
        title:
          `${label} · devis ${quote.number || ''}`.trim(),
        message:
          quote.status === 'refused'
            ? 'Le devis est enregistré comme refusé.'
            : 'Le devis est enregistré comme expiré.',
        opportunityId:
          opportunity.id,
        entityType: 'quote',
        entityId: quote.id,
        dueAt:
          quote.dueAt || null,
        proof: {
          source:
            'crm_devis.statut',
          value:
            quote.status,
        },
      })
    }
  }

  /*
   * 3. FACTURES
   */
  for (const invoice of invoices) {
    if (!invoice?.id) continue

    const opportunity =
      opportunityById.get(
        invoice.opportunityId ||
          invoice.recordId
      )

    if (!opportunity) continue

    const contact =
      contactById.get(
        opportunity.contactId
      )

    const label =
      contactLabel(contact)

    if (invoice.status === 'late') {
      signals.push({
        id: `invoice-late-${invoice.id}`,
        kind: 'invoice_late',
        group: 'attention',
        priority: 5,
        title:
          `${label} · facture ${invoice.number || ''}`.trim(),
        message:
          'La facture est enregistrée comme en retard de paiement.',
        opportunityId:
          opportunity.id,
        entityType: 'invoice',
        entityId: invoice.id,
        dueAt:
          invoice.dueAt || null,
        proof: {
          source:
            'crm_factures.statut',
          value: 'late',
        },
      })

      continue
    }

    if (invoice.status === 'sent') {
      signals.push({
        id: `invoice-sent-${invoice.id}`,
        kind: 'invoice_waiting',
        group: 'watching',
        priority: 80,
        title:
          `${label} · facture ${invoice.number || ''}`.trim(),
        message:
          'La facture est enregistrée comme envoyée et reste en attente de paiement.',
        opportunityId:
          opportunity.id,
        entityType: 'invoice',
        entityId: invoice.id,
        dueAt:
          invoice.dueAt || null,
        proof: {
          source:
            'crm_factures.statut',
          value: 'sent',
          sentAt:
            invoice.sentAt || null,
        },
      })
    }
  }

  /*
   * 4. RENDEZ-VOUS À VENIR
   *
   * Les meetings proviennent du Planning HB+
   * et sont déjà reliés aux opportunités CRM.
   */
  for (const meeting of meetings) {
    if (
      !meeting?.id ||
      !meeting?.date
    ) {
      continue
    }

    const opportunity =
      opportunityById.get(
        meeting.opportunityId ||
          meeting.recordId
      )

    if (!opportunity) continue

    const meetingDate =
      validDate(
        `${meeting.date}T${
          String(
            meeting.time || '23:59'
          ).slice(0, 8)
        }`
      )

    if (
      !meetingDate ||
      meetingDate.getTime() <
        nowDate.getTime()
    ) {
      continue
    }

    const contact =
      contactById.get(
        opportunity.contactId
      )

    const label =
      contactLabel(contact)

    signals.push({
      id: `meeting-${meeting.id}`,
      kind: 'meeting_upcoming',
      group: 'upcoming',
      priority: 50,
      title: label,
      message:
        meeting.title
          ? `Rendez-vous prévu : ${meeting.title}.`
          : 'Un rendez-vous est prévu.',
      opportunityId:
        opportunity.id,
      entityType: 'meeting',
      entityId: meeting.id,
      dueAt:
        meetingDate.toISOString(),
      proof: {
        source: 'evenements',
        date: meeting.date,
        time:
          meeting.time || null,
      },
    })
  }

  return signals.sort(compareSignals)
}

export function groupBrainLevel3Signals(
  signals = []
) {
  return {
    attention:
      signals.filter(
        signal =>
          signal.group === 'attention'
      ),

    watching:
      signals.filter(
        signal =>
          signal.group === 'watching'
      ),

    upcoming:
      signals.filter(
        signal =>
          signal.group === 'upcoming'
      ),
  }
}
