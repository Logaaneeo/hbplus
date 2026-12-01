import { supabase } from '../supabase/client.js'
import { dateLocaleKey } from '../../utils/dateLocal.js'
import {
  computeInvoicePaymentState,
} from '../../features/crm/invoicePaymentService.js'

function sameId(a, b) {
  return (
    a != null &&
    b != null &&
    String(a) === String(b)
  )
}

export function construireDossierBrainCRM(
  crm,
  opportunityId,
  event = null
) {
  const opportunity =
    (crm?.commercialRecords || []).find(
      item =>
        sameId(item.id, opportunityId)
    )

  if (!opportunity) {
    throw new Error(
      'Opportunité CRM introuvable pour Brain.'
    )
  }

  const relationId =
    opportunity.relationId || null

  const contact =
    (crm?.contacts || []).find(
      item =>
        sameId(
          item.id,
          opportunity.contactId
        )
    ) || null

  const missions =
    (crm?.missionLines || [])
      .filter(item =>
        sameId(
          item.opportunityId,
          opportunityId
        )
      )
      .map(item => ({
        reference:
          item.reference || null,
        nom:
          item.name || null,
        description:
          item.description || null,
        quantite:
          Number(item.quantity || 1),
      }))

  const interactions =
    (crm?.interactions || [])
      .filter(item =>
        sameId(
          item.opportunityId,
          opportunityId
        )
      )
      .map(item => ({
        date:
          item.date || null,
        type:
          item.type || null,
        canal:
          item.channel || null,
        contenu:
          item.summary || null,
      }))

  const devis =
    (crm?.quotes || [])
      .filter(item =>
        sameId(
          item.opportunityId,
          opportunityId
        )
      )
      .map(item => ({
        numero:
          item.number || null,
        libelle:
          item.label || null,
        montant_ht:
          Number(item.amountHt || 0),
        montant_ttc:
          Number(item.totalTtc || 0),
        statut:
          item.status || null,
        date_emission:
          item.issuedAt || null,
        date_echeance:
          item.dueAt || null,
        envoye_at:
          item.sentAt || null,
        accepte_at:
          item.acceptedAt || null,
      }))

  const factures =
    (crm?.invoices || [])
      .filter(item =>
        sameId(
          item.opportunityId,
          opportunityId
        )
      )
      .map(item => {
        const payments =
          (crm?.invoicePayments || [])
            .filter(payment =>
              sameId(
                payment.invoiceId,
                item.id
              )
            )

        const refunds =
          (crm?.invoiceRefunds || [])
            .filter(refund =>
              sameId(
                refund.invoiceId,
                item.id
              )
            )

        const creditNotes =
          (crm?.creditNotes || [])
            .filter(creditNote =>
              sameId(
                creditNote.invoiceId,
                item.id
              )
            )

        const financialState =
          computeInvoicePaymentState(
            item,
            payments.map(payment => ({
              montant:
                payment.amount,
            })),
            creditNotes,
            refunds.map(refund => ({
              montant:
                refund.amount,
            }))
          )

        return {
          numero:
            item.number || null,

          libelle:
            item.label || null,

          montant_ht:
            Number(item.amountHt || 0),

          montant_ttc:
            Number(item.totalTtc || 0),

          statut_document:
            item.status || null,

          date_emission:
            item.issuedAt || null,

          date_echeance:
            item.dueAt || null,

          envoye_at:
            item.sentAt || null,

          paye_at:
            item.paidAt || null,

          paiements:
            payments.map(payment => ({
              montant:
                Number(payment.amount || 0),
              date:
                payment.date || null,
              mode:
                payment.method || null,
              reference:
                payment.reference || null,
            })),

          remboursements:
            refunds.map(refund => ({
              montant:
                Number(refund.amount || 0),
              date:
                refund.date || null,
              mode:
                refund.method || null,
              reference:
                refund.reference || null,
            })),

          etat_financier: {
            statut:
              financialState.status,

            libelle:
              financialState.label,

            montant_ttc:
              financialState.totalTtc,

            montant_avoirs:
              financialState.creditedAmount,

            creance_nette:
              financialState.netAmount,

            montant_paye:
              financialState.paidAmount,

            montant_rembourse:
              financialState.refundedAmount,

            montant_paye_net:
              financialState.netPaidAmount,

            reste_a_payer:
              financialState.remainingAmount,

            trop_percu:
              financialState.overpaidAmount,

            en_retard:
              financialState.overdue,

            jours_avant_echeance:
              financialState.daysUntilDue,

            echeance_libelle:
              financialState.dueLabel,
          },
        }
      })

  const avoirs =
    (crm?.creditNotes || [])
      .filter(item =>
        sameId(
          item.opportunityId,
          opportunityId
        )
      )
      .map(item => ({
        numero:
          item.number || null,
        motif:
          item.reason || null,
        montant_ht:
          Number(item.amountHt || 0),
        montant_ttc:
          Number(item.totalTtc || 0),
        statut:
          item.status || null,
        date_emission:
          item.issuedAt || null,
        envoye_at:
          item.sentAt || null,
        rembourse_at:
          item.refundedAt || null,
      }))

  const rendezVous =
    (crm?.meetings || [])
      .filter(item =>
        sameId(
          item.opportunityId,
          opportunityId
        )
      )
      .map(item => ({
        titre:
          item.title || null,
        date:
          item.date || null,
        heure:
          item.time || null,
        duree_minutes:
          Number(
            item.durationMinutes || 60
          ),
        notes:
          item.notes || null,
      }))

  return {
    aujourd_hui:
      dateLocaleKey(),

    evenement:
      event || null,

    contact: contact
      ? {
          prenom:
            contact.firstName || null,
          nom:
            contact.lastName || null,
          entreprise:
            contact.company || null,
          categorie:
            contact.category || null,
        }
      : null,

    relation: {
      id:
        relationId,
      statut:
        opportunity.statusRelation ||
        null,
      entreprise:
        opportunity.company ||
        contact?.company ||
        null,
    },

    opportunite: {
      id:
        opportunity.id,
      qualification:
        opportunity.qualification ||
        null,
      prestation:
        opportunity.serviceName ||
        null,
      montant:
        Number(
          opportunity.amount || 0
        ),
      prochaine_action:
        opportunity.nextAction ||
        null,
      prochaine_action_at:
        opportunity.nextActionAt ||
        null,
      updated_at:
        opportunity.updatedAt ||
        null,
    },

    missions,
    devis,
    factures,
    avoirs,
    rendez_vous:
      rendezVous,
    historique:
      interactions,
  }
}

export function construireContexteTempsLocalCRM() {
  const maintenant =
    new Date()

  const timezone =
    Intl.DateTimeFormat()
      .resolvedOptions()
      .timeZone || null

  const calendrier = []

  /*
   * 14 jours suffisent pour résoudre sans ambiguïté
   * les prochains jours de semaine cités naturellement.
   */
  for (let offset = 0; offset < 14; offset += 1) {
    const date =
      new Date(
        maintenant.getFullYear(),
        maintenant.getMonth(),
        maintenant.getDate() + offset
      )

    const yyyy =
      String(date.getFullYear())

    const mm =
      String(
        date.getMonth() + 1
      ).padStart(2, '0')

    const dd =
      String(
        date.getDate()
      ).padStart(2, '0')

    calendrier.push({
      date:
        `${yyyy}-${mm}-${dd}`,

      libelle:
        date.toLocaleDateString(
          'fr-FR',
          {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }
        ),
    })
  }

  return {
    timezone,

    maintenant_local:
      maintenant.toLocaleString(
        'fr-FR',
        {
          dateStyle: 'full',
          timeStyle: 'long',
        }
      ),

    aujourd_hui:
      calendrier[0]?.date || null,

    calendrier,
  }
}


export function construireDateLocaleCRM(
  dateCivil,
  heureLocale = null
) {
  if (
    typeof dateCivil !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(
      dateCivil
    )
  ) {
    return null
  }

  const [
    year,
    month,
    day,
  ] =
    dateCivil
      .split('-')
      .map(Number)

  let hour = 0
  let minute = 0

  if (
    typeof heureLocale === 'string' &&
    /^\d{2}:\d{2}$/.test(
      heureLocale
    )
  ) {
    const parts =
      heureLocale
        .split(':')
        .map(Number)

    hour = parts[0]
    minute = parts[1]
  }

  const localDate =
    new Date(
      year,
      month - 1,
      day,
      hour,
      minute,
      0,
      0
    )

  /*
   * Validation stricte : évite qu'une date impossible
   * soit silencieusement normalisée par JavaScript.
   */
  if (
    localDate.getFullYear() !== year ||
    localDate.getMonth() !== month - 1 ||
    localDate.getDate() !== day ||
    localDate.getHours() !== hour ||
    localDate.getMinutes() !== minute
  ) {
    return null
  }

  return localDate.toISOString()
}


export async function interpreterNoteCRM({
  note,
} = {}) {
  const texte =
    typeof note === 'string'
      ? note.trim()
      : ''

  if (!texte) {
    return {
      decision: 'information',
      prochaineAction: null,
      prochaineActionAt: null,
    }
  }

  try {
    const { data, error } =
      await supabase.functions.invoke(
        'brain',
        {
          body: {
            mode:
              'crm_note_instruction',

            note:
              texte,

            contexte_temps:
              construireContexteTempsLocalCRM(),
          },
        }
      )

    if (error) {
      console.error(
        '[HB+] Brain note CRM indisponible :',
        error
      )

      return null
    }

    const resultat =
      data?.data || data

    const decision =
      String(
        resultat?.decision || ''
      )
        .trim()
        .toLowerCase()

    if (
      ![
        'information',
        'instruction_action',
        'instruction_autre',
      ].includes(decision)
    ) {
      console.warn(
        '[HB+] Brain note CRM : décision inattendue',
        resultat
      )

      return null
    }

    const prochaineAction =
      resultat?.prochaine_action != null
        ? String(
            resultat.prochaine_action
          ).trim() || null
        : null

    const prochaineActionDate =
      typeof resultat?.prochaine_action_date ===
        'string'
        ? resultat.prochaine_action_date.trim() ||
          null
        : null

    const prochaineActionTime =
      typeof resultat?.prochaine_action_time ===
        'string'
        ? resultat.prochaine_action_time.trim() ||
          null
        : null

    const prochaineActionHasTime =
      resultat?.prochaine_action_has_time === true

    const prochaineActionAt =
      prochaineActionDate
        ? construireDateLocaleCRM(
            prochaineActionDate,
            prochaineActionHasTime
              ? prochaineActionTime
              : null
          )
        : null

    /*
     * Une instruction_action sans action exploitable
     * est considérée comme invalide.
     *
     * Brain interprète ici une intention MANUELLE :
     * il ne doit jamais inventer l'action.
     */
    if (
      decision === 'instruction_action' &&
      !prochaineAction
    ) {
      console.warn(
        '[HB+] Brain note CRM : instruction sans action',
        resultat
      )

      return null
    }

    return {
      decision,
      prochaineAction,
      prochaineActionAt,
      prochaineActionHasTime,
    }
  } catch (error) {
    console.error(
      '[HB+] Brain note CRM erreur :',
      error
    )

    return null
  }
}



function validerDecisionDocumentaireCRM({
  dossier,
  decision,
  actionKind,
  documentNumber,
  prochaineAction,
} = {}) {
  if (decision !== 'action') {
    return {
      valid: true,
      reason: null,
    }
  }

  if (
    ![
      'generic',
      'quote_send',
      'invoice_send',
      'invoice_followup',
    ].includes(actionKind)
  ) {
    return {
      valid: false,
      reason: 'unknown_action_kind',
    }
  }

  if (actionKind === 'generic') {
    const actionLabel =
      String(prochaineAction || '')

    const knownDocumentNumbers = [
      ...(dossier?.devis || []).map(
        item =>
          String(item?.numero || '').trim()
      ),
      ...(dossier?.factures || []).map(
        item =>
          String(item?.numero || '').trim()
      ),
    ].filter(Boolean)

    if (
      documentNumber != null ||
      knownDocumentNumbers.some(
        numero =>
          actionLabel.includes(numero)
      )
    ) {
      return {
        valid: false,
        reason: 'generic_document_reference',
      }
    }

    return {
      valid: true,
      reason: null,
    }
  }

  const numero =
    String(documentNumber || '').trim()

  if (!numero) {
    return {
      valid: false,
      reason: 'missing_document_number',
    }
  }

  if (
    !String(prochaineAction || '')
      .includes(numero)
  ) {
    return {
      valid: false,
      reason: 'document_label_mismatch',
    }
  }

  if (actionKind === 'quote_send') {
    const quote =
      (dossier?.devis || []).find(
        item =>
          String(item?.numero || '').trim() ===
          numero
      )

    if (!quote) {
      return {
        valid: false,
        reason: 'quote_not_found',
      }
    }

    if (
      quote.envoye_at ||
      [
        'sent',
        'accepted',
        'refused',
        'expired',
      ].includes(
        String(
          quote.statut || ''
        ).toLowerCase()
      )
    ) {
      return {
        valid: false,
        reason: 'quote_not_sendable',
      }
    }

    return {
      valid: true,
      reason: null,
    }
  }

  const invoice =
    (dossier?.factures || []).find(
      item =>
        String(item?.numero || '').trim() ===
        numero
    )

  if (!invoice) {
    return {
      valid: false,
      reason: 'invoice_not_found',
    }
  }

  if (actionKind === 'invoice_followup') {
    const documentStatus =
      String(
        invoice.statut_document || ''
      ).toLowerCase()

    const financialStatus =
      String(
        invoice?.etat_financier?.status || ''
      ).toLowerCase()

    const remainingAmount =
      Number(
        invoice?.etat_financier?.remainingAmount ??
        invoice?.etat_financier?.reste_a_payer ??
        0
      )

    if (
      documentStatus === 'cancelled' ||
      financialStatus === 'paid' ||
      !Number.isFinite(remainingAmount) ||
      remainingAmount <= 0.005
    ) {
      return {
        valid: false,
        reason: 'invoice_not_followupable',
      }
    }

    return {
      valid: true,
      reason: null,
    }
  }

  if (
    invoice.envoye_at ||
    invoice.paye_at ||
    [
      'sent',
      'paid',
      'late',
      'cancelled',
    ].includes(
      String(
        invoice.statut_document || ''
      ).toLowerCase()
    )
  ) {
    return {
      valid: false,
      reason: 'invoice_not_sendable',
    }
  }

  return {
    valid: true,
    reason: null,
  }
}

export async function demanderProchaineActionCRM({
  crm,
  opportunityId,
  event,
}) {
  const dossier =
    construireDossierBrainCRM(
      crm,
      opportunityId,
      event
    )

  try {
    const { data, error } =
      await supabase.functions.invoke(
        'brain',
        {
          body: {
            mode:
              'crm_next_action',
            dossier,
          },
        }
      )

    if (error) {
      console.error(
        '[HB+] Brain CRM indisponible :',
        error
      )
      return null
    }

    const resultat =
      data?.data || data

    const decision =
      String(
        resultat?.decision || ''
      )
        .trim()
        .toLowerCase()

    if (
      ![
        'action',
        'attente',
        'aucune',
      ].includes(decision)
    ) {
      console.warn(
        '[HB+] Brain CRM : décision inattendue',
        resultat
      )
      return null
    }

    const prochaineAction =
      resultat?.prochaine_action != null
        ? String(
            resultat.prochaine_action
          ).trim() || null
        : null

    const actionKind =
      resultat?.action_kind != null
        ? String(
            resultat.action_kind
          ).trim().toLowerCase() || null
        : null

    const documentNumber =
      resultat?.document_number != null
        ? String(
            resultat.document_number
          ).trim() || null
        : null

    if (
      decision === 'action' &&
      !prochaineAction
    ) {
      console.warn(
        '[HB+] Brain CRM : action sans libellé',
        resultat
      )

      return null
    }

    const validation =
      validerDecisionDocumentaireCRM({
        dossier,
        decision,
        actionKind,
        documentNumber,
        prochaineAction,
      })

    if (!validation.valid) {
      console.warn(
        '[HB+] Brain CRM : décision documentaire refusée',
        {
          reason: validation.reason,
          actionKind,
          documentNumber,
          prochaineAction,
        }
      )

      return null
    }

    return {
      decision,
      prochaineAction,

      prochaineActionAt:
        resultat
          ?.prochaine_action_at ||
        null,

      raison:
        resultat?.raison != null
          ? String(
              resultat.raison
            ).trim() || null
          : null,

      actionKind,
      documentNumber,
    }
  } catch (error) {
    console.error(
      '[HB+] Brain CRM erreur :',
      error
    )

    return null
  }
}
