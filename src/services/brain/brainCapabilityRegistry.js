import { supabase } from '../supabase/client.js'
import {
  getEvenements,
  getProjets,
} from '../../db.js'
import { loadActiveCatalogue } from '../catalogueService.js'
import { construireContexteCommercialDecharge } from '../commercialIntelligenceService.js'
import { loadCRM } from '../../features/crm/crmService.js'
import { getCommercialAttention } from '../commercialAttentionService.js'

export const BRAIN_CAPABILITY_DOMAINS = Object.freeze({
  COMMERCIAL: 'commercial',
  CATALOGUE: 'catalogue',
  PLANNING: 'planning',
  PROJETS_CLIENTS: 'projets_clients',
})


async function getCurrentUserId() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error) throw error

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté'
    )
  }

  return user.id
}


function compactCatalogue(items = []) {
  return (items || []).map(item => ({
    id: item.id,
    reference: item.reference || null,
    nom: item.nom || null,
    description: item.description || null,
    prix_ht: item.prix_ht ?? null,
    taux_tva: item.taux_tva ?? null,
  }))
}


function compactPlanning(items = []) {
  return (items || []).map(item => ({
    id: item.id,
    crm_opportunite_id:
      item.crm_opportunite_id ?? null,
    titre: item.titre || null,
    date: item.date || null,
    heure: item.heure || null,
    duree_minutes:
      item.duree_minutes ?? null,
    tag: item.tag || null,
    notes: item.notes || null,
    source: item.source || null,
    sphere: item.sphere || null,
    meet_link: item.meet_link || null,
    participants:
      item.participants || null,
  }))
}


function compactProject(item) {
  if (!item) return null

  return {
    id: item.id,
    nom: item.nom || null,
    statut: item.statut || null,
    archive: item.archive === true,
    crm_opportunite_id:
      item.crm_opportunite_id ?? null,
    created_at: item.created_at || null,
    updated_at: item.updated_at || null,
  }
}


function localDateKey(value) {
  if (!value) return null

  const date =
    value instanceof Date
      ? value
      : new Date(value)

  if (Number.isNaN(date.getTime())) {
    return null
  }

  const year = date.getFullYear()
  const month =
    String(date.getMonth() + 1).padStart(2, '0')
  const day =
    String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}


function currentWeekBounds(now = new Date()) {
  const current = new Date(now)

  current.setHours(12, 0, 0, 0)

  const day =
    current.getDay() === 0
      ? 7
      : current.getDay()

  const start = new Date(current)
  start.setDate(
    current.getDate() - day + 1
  )

  const end = new Date(start)
  end.setDate(start.getDate() + 6)

  return {
    start: localDateKey(start),
    end: localDateKey(end),
  }
}


function isDateKeyInCurrentWeek(
  value,
  now = new Date()
) {
  const key =
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? value
      : localDateKey(value)

  if (!key) return false

  const { start, end } =
    currentWeekBounds(now)

  return (
    key >= start &&
    key <= end
  )
}


async function readCommercial() {
  const [
    contexteCommercial,
    crm,
  ] = await Promise.all([
    construireContexteCommercialDecharge(),

    loadCRM({
      processDueQuoteFollowups: false,
    }),
  ])

  const attentionCommerciale =
    getCommercialAttention({
      ...crm,
      now: new Date(),
    })

  /*
   * Vue fermée de l'attention immédiate.
   *
   * Les identifiants viennent exclusivement du moteur métier
   * déterministe getCommercialAttention().
   *
   * Le contexte commercial complet reste disponible pour
   * les autres questions de Brain, mais cette vue constitue
   * la liste autorisée des dossiers lorsqu'une question porte
   * sur l'attention commerciale immédiate.
   */
  const attentionOpportunityIds =
    new Set(
      attentionCommerciale
        .map(signal =>
          signal?.opportunityId ??
          signal?.recordId ??
          null
        )
        .filter(id => id != null)
        .map(id => String(id))
    )

  const attentionOpportunites =
    Array.isArray(
      contexteCommercial?.opportunites
    )
      ? contexteCommercial.opportunites.filter(
          opportunity =>
            attentionOpportunityIds.has(
              String(opportunity?.id)
            )
        )
      : []

  const attentionOpportunityById =
    new Map(
      attentionOpportunites.map(
        opportunity => [
          String(opportunity.id),
          opportunity,
        ]
      )
    )

  /*
   * Contrat factuel minimal envoyé à Brain pour
   * l'attention commerciale immédiate.
   *
   * On enrichit chaque signal uniquement avec
   * l'identité et les données descriptives nécessaires.
   * Les anciennes actions, interactions, qualifications
   * et états documentaires ne servent pas à recalculer
   * ou extrapoler une action.
   */
  const attentionElements =
    attentionCommerciale.map(signal => {
      const opportunity =
        attentionOpportunityById.get(
          String(
            signal?.opportunityId ??
            signal?.recordId ??
            ''
          )
        ) || null

      return {
        id:
          signal?.id || null,

        type:
          signal?.type || null,

        severity:
          signal?.severity || null,

        opportunityId:
          signal?.opportunityId ??
          signal?.recordId ??
          null,

        contact_nom:
          opportunity?.contact_nom ||
          null,

        prestation:
          opportunity?.prestation ||
          null,

        montant:
          opportunity?.montant ??
          null,

        title:
          signal?.title || null,

        reason:
          signal?.reason || null,

        dueAt:
          signal?.dueAt || null,

        actionType:
          signal?.actionType || null,

        remainingAmount:
          signal?.remainingAmount ??
          null,

        daysLate:
          signal?.daysLate ??
          null,
      }
    })

  const opportunityByRecordId =
    new Map(
      (
        contexteCommercial?.opportunites || []
      ).map(opportunity => [
        String(opportunity?.id),
        opportunity,
      ])
    )

  const semaineActionElements = []

  for (
    const record
    of crm?.commercialRecords || []
  ) {
    const opportunity =
      opportunityByRecordId.get(
        String(record?.id)
      ) || null

    const canonicalActions =
      Array.isArray(record?.actions)
        ? record.actions.filter(
            action =>
              action?.status === 'pending' &&
              action?.dueAt &&
              isDateKeyInCurrentWeek(
                action.dueAt
              )
          )
        : null

    if (canonicalActions !== null) {
      for (const action of canonicalActions) {
        semaineActionElements.push({
          kind: 'commercial_action',
          id:
            action?.id != null
              ? `action:${action.id}`
              : `opportunity:${record.id}`,
          opportunityId:
            record?.id ?? null,
          contact_nom:
            opportunity?.contact_nom || null,
          title:
            action?.title || 'Action commerciale',
          date:
            localDateKey(action?.dueAt),
          dueAt:
            action?.dueAt || null,
          hasTime:
            action?.hasTime === true,
          actionType:
            action?.actionType || null,
        })
      }

      continue
    }

    if (
      record?.nextAction &&
      record?.nextActionAt &&
      isDateKeyInCurrentWeek(
        record.nextActionAt
      )
    ) {
      semaineActionElements.push({
        kind: 'commercial_action',
        id:
          `opportunity:${record.id}:legacy`,
        opportunityId:
          record?.id ?? null,
        contact_nom:
          opportunity?.contact_nom || null,
        title:
          record.nextAction,
        date:
          localDateKey(
            record.nextActionAt
          ),
        dueAt:
          record.nextActionAt,
        hasTime:
          record?.nextActionHasTime === true,
        actionType:
          record?.nextActionType || null,
      })
    }
  }

  const relanceElements =
    attentionElements.filter(element =>
      element?.type ===
        'sent_quote_without_followup' ||
      (
        (
          element?.type ===
            'commercial_action_overdue' ||
          element?.type ===
            'commercial_action_today'
        ) &&
        element?.actionType ===
          'quote_followup'
      )
    )

  const conseilElements =
    attentionElements.slice(0, 3)

  return {
    ...contexteCommercial,

    relance_immediate: {
      elements: relanceElements,
    },

    semaine_commerciale: {
      actions: semaineActionElements,
    },

    conseil_immediat: {
      elements: conseilElements,
    },

    attention_commerciale:
      attentionCommerciale,

    attention_immediate: {
      signaux:
        attentionCommerciale,

      opportunity_ids:
        Array.from(
          attentionOpportunityIds
        ),

      opportunites:
        attentionOpportunites,

      elements:
        attentionElements,
    },
  }
}


async function readCatalogue() {
  const catalogue =
    await loadActiveCatalogue()

  return compactCatalogue(catalogue)
}


async function readPlanning({
  utilisateurId,
}) {
  const events =
    await getEvenements(utilisateurId)

  return compactPlanning(events)
}


async function readClientProjects({
  utilisateurId,
} = {}) {
  const projets =
    await getProjets(utilisateurId)

  const actifs =
    (projets || []).filter(
      projet => projet?.archive !== true
    )

  const linked =
    actifs
      .filter(
        projet =>
          projet?.crm_opportunite_id != null
      )
      .map(compactProject)
      .filter(Boolean)

  const available =
    actifs
      .filter(
        projet =>
          projet?.crm_opportunite_id == null
      )
      .map(compactProject)
      .filter(Boolean)

  return {
    linked,
    available,
  }
}


const READERS = Object.freeze({
  [BRAIN_CAPABILITY_DOMAINS.COMMERCIAL]:
    readCommercial,

  [BRAIN_CAPABILITY_DOMAINS.CATALOGUE]:
    readCatalogue,

  [BRAIN_CAPABILITY_DOMAINS.PLANNING]:
    readPlanning,

  [BRAIN_CAPABILITY_DOMAINS.PROJETS_CLIENTS]:
    readClientProjects,
})


export function listBrainReadCapabilities() {
  return Object.keys(READERS)
}


/*
 * Détection locale et déterministe d'une demande portant
 * spécifiquement sur l'attention commerciale immédiate.
 *
 * Ce garde-fou ne décide pas quels dossiers sont importants :
 * cette décision reste exclusivement dans
 * getCommercialAttention().
 */
export function getCommercialDiagnosticIntent(
  question = ''
) {
  const value =
    String(question || '')
      .trim()
      .toLocaleLowerCase('fr-FR')

  if (!value) return null

  if (
    /cette semaine|de la semaine|dans la semaine|semaine à venir|semaine a venir/.test(
      value
    )
  ) {
    return 'semaine'
  }

  if (
    /qui.*relanc|quell.*relanc|à relancer|a relancer|dois.*relanc/.test(
      value
    )
  ) {
    return 'relance'
  }

  if (
    /que.*conseill|quoi faire maintenant|que faire maintenant|par quoi commencer|commencer par quoi/.test(
      value
    )
  ) {
    return 'conseil'
  }

  if (
    /risque d'oublier|risque d’oublier|risque d'être oublié|risque d’être oublié|risque de passer inaperçu|risque de passer inaperçue|qui.*oublier/.test(
      value
    )
  ) {
    return 'oubli'
  }

  if (
    /où.*bloqu|ou.*bloqu|ça bloque|ca bloque|ce qui bloque|qu'est-ce qui bloque|qu’est-ce qui bloque/.test(
      value
    )
  ) {
    return 'blocage'
  }

  const commercial =
    /commercial|commercialement|crm|vente|client|prospect/.test(
      value
    )

  const attention =
    /aujourd'hui|aujourd’hui|maintenant|du jour|immédiat|immediat|urgent|urgence|priorit|mérite mon attention|merite mon attention|à traiter|a traiter/.test(
      value
    )

  if (commercial && attention) {
    return 'attention'
  }

  return null
}


export function isImmediateCommercialAttentionQuestion(
  question = ''
) {
  return Boolean(
    getCommercialDiagnosticIntent(question)
  )
}


export function lockImmediateCommercialAttentionContext(
  contexte = {}
) {
  const commercial =
    contexte?.commercial || {}

  return {
    commercial: {
      attention_immediate: {
        elements:
          Array.isArray(
            commercial?.attention_immediate?.elements
          )
            ? commercial.attention_immediate.elements
            : [],
      },

      relance_immediate: {
        elements:
          Array.isArray(
            commercial?.relance_immediate?.elements
          )
            ? commercial.relance_immediate.elements
            : [],
      },

      conseil_immediat: {
        elements:
          Array.isArray(
            commercial?.conseil_immediat?.elements
          )
            ? commercial.conseil_immediat.elements
            : [],
      },

      semaine_commerciale: {
        actions:
          Array.isArray(
            commercial?.semaine_commerciale?.actions
          )
            ? commercial.semaine_commerciale.actions
            : [],
      },
    },

    planning:
      Array.isArray(contexte?.planning)
        ? contexte.planning.filter(event =>
            isDateKeyInCurrentWeek(
              event?.date
            )
          )
        : [],
  }
}


function renderCommercialAdvice(
  contexte = {}
) {
  const elements =
    contexte?.commercial
      ?.conseil_immediat
      ?.elements || []

  if (!Array.isArray(elements) || !elements.length) {
    return (
      "HB+ ne détecte actuellement aucune priorité commerciale immédiate."
    )
  }

  return elements
    .map((element, index) => {
      const contact =
        element?.contact_nom
          ? ` · ${element.contact_nom}`
          : ''

      const priority =
        index === 0
          ? 'Commence par'
          : `Puis ${index + 1}`

      const title =
        element?.title ||
        'Signal commercial'

      const reason =
        element?.reason || null

      return [
        `**${priority}${contact}**`,
        title,
        reason,
      ]
        .filter(Boolean)
        .join('\n')
    })
    .join('\n\n')
}


function renderCommercialWeek(
  contexte = {}
) {
  const actions =
    contexte?.commercial
      ?.semaine_commerciale
      ?.actions || []

  const planning =
    Array.isArray(contexte?.planning)
      ? contexte.planning
      : []

  const items = [
    ...actions.map(action => ({
      kind: 'action',
      date: action?.date || null,
      time:
        action?.hasTime &&
        action?.dueAt
          ? new Date(
              action.dueAt
            ).toLocaleTimeString(
              'fr-FR',
              {
                hour: '2-digit',
                minute: '2-digit',
              }
            )
          : null,
      contact:
        action?.contact_nom || null,
      title:
        action?.title ||
        'Action commerciale',
    })),

    ...planning.map(event => ({
      kind: 'planning',
      date:
        event?.date || null,
      time:
        event?.heure
          ? String(event.heure)
              .match(/^\d{2}:\d{2}/)?.[0] ||
            String(event.heure)
          : null,
      contact: null,
      title:
        event?.titre ||
        'Événement',
    })),
  ]
    .filter(item => item.date)
    .sort((a, b) => {
      const dateCompare =
        String(a.date).localeCompare(
          String(b.date)
        )

      if (dateCompare !== 0) {
        return dateCompare
      }

      return String(
        a.time || ''
      ).localeCompare(
        String(b.time || '')
      )
    })

  if (!items.length) {
    return (
      "HB+ ne détecte actuellement aucune action commerciale ni aucun rendez-vous planifié cette semaine."
    )
  }

  return items
    .map(item => {
      const date =
        new Date(
          `${item.date}T12:00:00`
        ).toLocaleDateString(
          'fr-FR',
          {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          }
        )

      const time =
        item.time
          ? ` à ${item.time}`
          : ''

      const contact =
        item.contact
          ? ` · ${item.contact}`
          : ''

      const type =
        item.kind === 'planning'
          ? 'Rendez-vous'
          : 'Action'

      return (
        `**${date}${time}${contact}**\n` +
        `${type} : ${item.title}`
      )
    })
    .join('\n\n')
}


export function renderCommercialDiagnostic(
  contexte = {},
  intent = 'attention'
) {
  if (intent === 'semaine') {
    return renderCommercialWeek(
      contexte
    )
  }

  if (intent === 'conseil') {
    return renderCommercialAdvice(
      contexte
    )
  }

  const commercial =
    contexte?.commercial || {}

  const source =
    intent === 'relance'
      ? commercial?.relance_immediate?.elements || []
      : intent === 'conseil'
        ? commercial?.conseil_immediat?.elements || []
        : commercial?.attention_immediate?.elements || []

  if (!Array.isArray(source)) {
    return (
      "HB+ ne détecte actuellement aucun signal commercial."
    )
  }

  const allowedTypesByIntent = {
    attention: null,

    oubli: new Set([
      'commercial_missing_next_step',
      'sent_quote_without_followup',
      'accepted_quote_without_continuation',
    ]),

    blocage: new Set([
      'invoice_overdue',
      'commercial_action_overdue',
      'sent_quote_without_followup',
      'commercial_missing_next_step',
      'accepted_quote_without_continuation',
    ]),

    relance: null,
    conseil: null,
  }

  const allowed =
    allowedTypesByIntent[intent] ?? null

  const elements =
    allowed
      ? source.filter(element =>
          allowed.has(element?.type)
        )
      : source

  const emptyText = {
    attention:
      "HB+ ne détecte actuellement aucun signal commercial nécessitant ton attention immédiate.",

    oubli:
      "HB+ ne détecte actuellement aucun dossier commercial présentant un risque d'oubli.",

    blocage:
      "HB+ ne détecte actuellement aucun blocage commercial dans ses signaux d'attention.",

    relance:
      "HB+ ne détecte actuellement aucune relance commerciale à effectuer maintenant.",

    conseil:
      "HB+ ne détecte actuellement aucune priorité commerciale immédiate.",
  }

  if (!elements.length) {
    return (
      emptyText[intent] ||
      emptyText.attention
    )
  }

  const severityLabel = {
    critical: 'Critique',
    important: 'Important',
  }

  return elements
    .map(element => {
      const contact =
        element?.contact_nom
          ? ` · ${element.contact_nom}`
          : ''

      const severity =
        severityLabel[element?.severity] ||
        'À surveiller'

      const title =
        element?.title ||
        'Signal commercial'

      const reason =
        element?.reason ||
        null

      const amount =
        element?.remainingAmount ??
        element?.montant ??
        null

      const amountText =
        Number.isFinite(Number(amount))
          ? ` · ${Number(amount).toLocaleString(
              'fr-FR'
            )} €`
          : ''

      return [
        `**${severity}${contact}**`,
        `${title}${amountText}`,
        reason,
      ]
        .filter(Boolean)
        .join('\n')
    })
    .join('\n\n')
}


export function renderImmediateCommercialAttention(
  contexte = {}
) {
  return renderCommercialDiagnostic(
    contexte,
    'attention'
  )
}


export async function readBrainCapabilities({
  domains = [],
  opportunityId = null,
} = {}) {
  const requested =
    [...new Set(
      (domains || [])
        .map(domain =>
          String(domain || '').trim()
        )
        .filter(Boolean)
    )]

  if (!requested.length) {
    return {}
  }

  const unknown =
    requested.filter(
      domain => !READERS[domain]
    )

  if (unknown.length) {
    throw new Error(
      `Capacité Brain inconnue : ${unknown.join(', ')}`
    )
  }

  const utilisateurId =
    await getCurrentUserId()

  const entries =
    await Promise.all(
      requested.map(async domain => {
        const reader = READERS[domain]

        const data =
          await reader({
            utilisateurId,
            opportunityId,
          })

        return [
          domain,
          data,
        ]
      })
    )

  return Object.fromEntries(entries)
}
