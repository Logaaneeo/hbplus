import {
  loadCRM,
  applyCRMBrainNextAction,
} from '../../features/crm/crmService.js'

import {
  demanderProchaineActionCRM,
} from './crmNextActionService.js'

function sameId(a, b) {
  return (
    a != null &&
    b != null &&
    String(a) === String(b)
  )
}

/**
 * Centralisateur de continuité commerciale HB+.
 *
 * Invariant :
 *
 * MANUEL > RÈGLE HB+ > BRAIN
 *
 * Brain ne peut donc jamais écraser spontanément
 * une prochaine action définie manuellement ou
 * déterminée par une règle métier.
 *
 * Un événement métier peut cependant déclarer
 * explicitement que l'action actuellement protégée
 * vient d'être accomplie / invalidée.
 */
export async function reevaluerProchaineActionCRM({
  opportunityId,
  event = null,

  /*
   * Ces permissions restent false par défaut.
   *
   * invalidateManual :
   * uniquement lorsqu'une action explicite de
   * l'utilisatrice clôt l'action active.
   *
   * invalidateRuleAction :
   * une règle HB+ n'est invalidée que si l'action
   * actuellement protégée correspond exactement
   * à celle rendue caduque par l'événement.
   */
  invalidateManual = false,
  invalidateRule = false,
  invalidateRuleAction = null,
} = {}) {
  if (opportunityId == null) {
    throw new Error(
      'Opportunité CRM requise pour réévaluer la prochaine action.'
    )
  }

  /*
   * Toujours relire Supabase APRÈS la mutation métier.
   *
   * Brain ne raisonne donc pas sur un ancien snapshot React.
   */
  const crm =
    await loadCRM()

  const opportunity =
    (crm?.commercialRecords || []).find(
      item =>
        sameId(
          item.id,
          opportunityId
        )
    )

  if (!opportunity) {
    throw new Error(
      'Opportunité CRM introuvable après rechargement.'
    )
  }

  const currentAction =
    opportunity.nextAction || null

  const currentSource =
    opportunity.nextActionSource || null

  const normalizeAction = value =>
    String(value || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')

  const targetedRuleInvalidation =
    Boolean(
      currentAction &&
      invalidateRuleAction &&
      normalizeAction(currentAction) ===
        normalizeAction(invalidateRuleAction)
    )

  const ruleInvalidated =
    invalidateRule === true ||
    targetedRuleInvalidation

  /*
   * ========================================================
   * PROTECTION DES DÉCISIONS HUMAINES
   * ========================================================
   */
  if (
    currentAction &&
    currentSource === 'manual' &&
    !invalidateManual
  ) {
    return {
      applied: false,
      reason: 'manual_protected',
      opportunity,
      decision: null,
    }
  }

  /*
   * ========================================================
   * PROTECTION DES RÈGLES HB+
   * ========================================================
   */
  if (
    currentAction &&
    currentSource === 'rule' &&
    !ruleInvalidated
  ) {
    return {
      applied: false,
      reason: 'rule_protected',
      opportunity,
      decision: null,
    }
  }

  /*
   * Brain reçoit le dossier fraîchement rechargé
   * ainsi que l'événement qui vient de se produire.
   */
  const decision =
    await demanderProchaineActionCRM({
      crm,
      opportunityId,
      event,
    })

  if (!decision) {
    return {
      applied: false,
      reason: 'brain_unavailable',
      opportunity,
      decision: null,
    }
  }

  let nextAction = null
  let nextActionAt = null

  if (
    decision.decision === 'action'
  ) {
    nextAction =
      decision.prochaineAction ||
      null

    nextActionAt =
      decision.prochaineActionAt ||
      null
  }

  /*
   * ========================================================
   * ACTION_DONE - ANTI-BOUCLE
   * ========================================================
   *
   * Une action explicitement déclarée réalisée ne peut pas
   * être recréée immédiatement par Brain sous la forme de
   * la même action simplement enrichie d'un complément.
   *
   * Exemple interdit :
   *   "Planifier la prestation"
   *   -> "Planifier la prestation avec Sophia"
   *
   * Pas de similarité floue :
   *   "Envoyer le devis"
   *   -> "Relancer le devis"
   * reste une continuité métier distincte.
   */
  if (
    event?.type === 'action_done' &&
    decision.decision === 'action' &&
    decision.actionKind === 'generic' &&
    nextAction
  ) {
    const completedAction =
      event?.action_precedente ||
      event?.details?.action_precedente ||
      null

    const normalizedCompletedAction =
      normalizeAction(completedAction)

    const normalizedNextAction =
      normalizeAction(nextAction)

    if (
      normalizedCompletedAction &&
      normalizedNextAction &&
      (
        normalizedNextAction ===
          normalizedCompletedAction ||
        normalizedNextAction.startsWith(
          `${normalizedCompletedAction} `
        )
      )
    ) {
      nextAction = null
      nextActionAt = null

      decision.decision = 'aucune'
      decision.prochaineAction = null
      decision.prochaineActionAt = null
      decision.actionKind = null
      decision.documentNumber = null
      decision.raison =
        'L’action précédente vient d’être déclarée réalisée ; elle ne peut pas être recréée immédiatement sous une simple reformulation.'
    }
  }

  /*
   * "attente" et "aucune" sont également des décisions
   * valides : aucune action active n'est alors conservée.
   */

  const eventType =
    event?.type ||
    event?.statut ||
    'reevaluation'

  const details = [
    `Brain CRM après : ${eventType}`,

    decision.decision === 'action'
      ? `Prochaine action : ${decision.prochaineAction || '-'}`
      : decision.decision === 'attente'
      ? 'Décision : attente'
      : 'Décision : aucune prochaine action',

    decision.prochaineActionAt
      ? `Échéance : ${decision.prochaineActionAt}`
      : null,

    decision.raison
      ? `Raison : ${decision.raison}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ')

  /*
   * Mutation + historique sont désormais atomiques.
   *
   * PostgreSQL garantit que Brain ne peut pas modifier
   * le dossier si l'historisation échoue.
   */
  const atomicResult =
    await applyCRMBrainNextAction(
      opportunityId,
      {
        nextAction,
        nextActionAt,

        nextActionHasTime:
          nextActionAt
            ? decision
                ?.prochaineActionHasTime === true
            : false,

        summary: details,

        /*
         * Le centralisateur n'obtient ce droit que si
         * l'événement a explicitement invalidé la source
         * actuellement protégée.
         */
        forceOverride:
          (
            currentSource === 'manual' &&
            invalidateManual
          ) ||
          (
            currentSource === 'rule' &&
            ruleInvalidated
          ),
      }
    )

  if (atomicResult?.applied !== true) {
    return {
      applied: false,

      reason:
        atomicResult?.reason ||
        'brain_not_applied',

      opportunity,
      decision,
    }
  }

  return {
    applied: true,
    reason: 'brain_applied',

    opportunity:
      atomicResult?.opportunity ||
      opportunity,

    decision,
  }
}


/*
 * ============================================================
 * POLITIQUE CENTRALISÉE DES ÉVÉNEMENTS CRM
 * ============================================================
 *
 * Les call-sites décrivent uniquement CE QUI S'EST PASSÉ.
 *
 * Ils ne décident jamais eux-mêmes si Brain peut écraser
 * une décision humaine ou une règle HB+.
 */
const CRM_BRAIN_EVENT_POLICIES = Object.freeze({
  /*
   * L'utilisatrice vient explicitement de clôturer
   * l'action actuellement affichée.
   */
  action_done: {
    invalidateManual: true,
    invalidateRule: true,
  },

  action_cancelled: {
    invalidateManual: true,
    invalidateRule: true,
  },

  action_replaced_without_manual_value: {
    invalidateManual: true,
    invalidateRule: true,
  },

  /*
   * Un événement métier peut rendre caduque UNE règle
   * précise, mais jamais toutes les règles HB+.
   */
  prestation_planned: {
    invalidateRuleAction:
      'Planifier la prestation',
  },

  /*
   * Les événements suivants enrichissent le dossier.
   * Brain peut compléter une zone libre, mais une action
   * manual/rule existante reste protégée.
   */
  quote_draft: {},
  quote_issued: {},
  quote_sent: {},
  quote_accepted: {},

  invoice_draft: {},
  invoice_issued: {},
  invoice_sent: {},
  invoice_paid: {},
  invoice_late: {},
  invoice_cancelled: {},

  credit_note_issued: {},
  credit_note_sent: {},

  payment_added: {},
  payment_removed: {},

  refund_added: {},
  refund_removed: {},

  meeting_created: {},
  meeting_updated: {},
  meeting_cancelled: {},

  /*
   * Une relance de devis vient réellement d'être envoyée.
   *
   * Cet événement décrit uniquement le fait d'envoi.
   * Il ne signifie PAS qu'aucune réponse n'a été reçue.
   *
   * La règle de relance exécutée a déjà été invalidée
   * côté serveur par l'exécution Brain.
   */
  quote_followup_sent: {},

  followup_no_answer: {},

  prestation_completed: {
    /*
     * Une prestation réellement terminée rend uniquement
     * caduque la règle HB+ qui demandait encore de la planifier.
     *
     * Une action manuelle reste protégée.
     * Une autre règle métier (ex. facturation) reste protégée.
     */
    invalidateRuleAction:
      'Planifier la prestation',
  },
})


export async function reevaluerApresEvenementCRM({
  opportunityId,
  type,
  details = null,
} = {}) {
  if (!type) {
    throw new Error(
      'Type d’événement CRM requis.'
    )
  }

  if (
    !Object.prototype.hasOwnProperty.call(
      CRM_BRAIN_EVENT_POLICIES,
      type
    )
  ) {
    throw new Error(
      `Événement Brain CRM non autorisé : ${type}`
    )
  }

  const policy =
    CRM_BRAIN_EVENT_POLICIES[type]

  return reevaluerProchaineActionCRM({
    opportunityId,

    event: {
      type,
      details:
        details || null,
    },

    invalidateManual:
      policy.invalidateManual === true,

    invalidateRule:
      policy.invalidateRule === true,

    invalidateRuleAction:
      policy.invalidateRuleAction ||
      null,
  })
}


/**
 * Réévalue la continuité Brain après une mutation métier
 * déjà persistée, sans transformer une panne Brain en
 * faux échec de l'opération principale.
 *
 * À utiliser uniquement APRÈS une mutation métier réussie.
 */
export async function reevaluerApresEvenementCRMSansBloquer(
  params = {}
) {
  try {
    return await reevaluerApresEvenementCRM(
      params
    )
  } catch (error) {
    console.error(
      '[HB+ CRM] Continuité Brain indisponible après mutation persistée :',
      error
    )

    return {
      applied: false,
      reason: 'brain_unavailable',
      error,
    }
  }
}
