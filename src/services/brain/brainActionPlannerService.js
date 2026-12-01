import { supabase } from '../supabase/client.js'
import {
  construireContexteTempsLocalCRM,
  construireDateLocaleCRM,
} from './crmNextActionService.js'

const ACTION_TYPES = new Set([
  'create_catalogue_item',
  'attach_catalogue_item_to_opportunity',
  'set_crm_next_action',
  'create_planning_event',
  'create_crm_contact',
  'create_crm_opportunity',
  'set_crm_qualification',
  'add_crm_interaction',
  'create_crm_meeting',
  'update_crm_contact',
  'unsupported',
])

const ACTION_STATUSES = new Set([
  'needs_information',
  'ready_for_confirmation',
  'unsupported',
])

export async function planBrainAction({
  question,
  contexte = {},
  historique = [],
  pendingAction = null,
}) {
  const texte =
    String(question || '').trim()

  if (!texte) return null

  const { data, error } =
    await supabase.functions.invoke(
      'brain',
      {
        body: {
          mode: 'action_plan',
          question: texte,
          contexte,
          contexte_temps:
            construireContexteTempsLocalCRM(),
          pendingAction,
          historique:
            historique
              .slice(-8)
              .map(item => ({
                role:
                  item.role === 'brain'
                    ? 'assistant'
                    : 'user',

                texte:
                  String(
                    item.texte || ''
                  ).slice(0, 1600),
              })),
        },
      }
    )

  if (error) {
    console.error(
      '[HB+] Action Planner Brain indisponible :',
      error
    )

    return null
  }

  const result =
    data?.data || data

  if (
    !result ||
    !ACTION_TYPES.has(result.action_type) ||
    !ACTION_STATUSES.has(result.status) ||
    typeof result.ready !== 'boolean' ||
    typeof result.confirmation_required !== 'boolean' ||
    (
      result.status ===
        'ready_for_confirmation' &&
      result.confirmation_required !== true
    ) ||
    (
      result.status !==
        'ready_for_confirmation' &&
      result.confirmation_required !== false
    ) ||
    typeof result.question !== 'string'
  ) {
    console.warn(
      '[HB+] Action plan Brain invalide JSON :',
      JSON.stringify(result, null, 2)
    )

    return null
  }

  const payload =
    result.payload &&
    typeof result.payload === 'object' &&
    !Array.isArray(result.payload)
      ? result.payload
      : {}

  const nextActionDate =
    typeof payload.next_action_date === 'string'
      ? payload.next_action_date.trim() || null
      : null

  const nextActionTime =
    typeof payload.next_action_time === 'string'
      ? payload.next_action_time.trim() || null
      : null

  const nextActionHasTime =
    payload.next_action_has_time === true

  const nextActionAt =
    nextActionDate
      ? construireDateLocaleCRM(
          nextActionDate,
          nextActionHasTime
            ? nextActionTime
            : null
        )
      : null

  const target =
    result.target &&
    typeof result.target === 'object' &&
    !Array.isArray(result.target)
      ? result.target
      : {}

  /*
   * CONTINUITÉ TRANSACTIONNELLE
   *
   * Une cible déjà résolue dans un plan en cours est
   * immuable tant que l'utilisatrice ne passe pas par
   * un mécanisme explicite de correction de cible.
   *
   * Le LLM peut compléter le plan mais ne peut pas
   * substituer silencieusement une autre cible CRM.
   */
  const lockedActionType =
    pendingAction?.actionType || null

  const lockedTarget =
    pendingAction?.target &&
    typeof pendingAction.target === 'object'
      ? pendingAction.target
      : {}

  const resolvedActionType =
    lockedActionType ||
    result.action_type

  const resolvedTarget = {
    opportunityId:
      resolvedActionType ===
        'create_crm_opportunity'
        ? null
        : (
            lockedTarget.opportunityId ??
            target.opportunity_id ??
            null
          ),

    catalogueItemId:
      lockedTarget.catalogueItemId ??
      target.catalogue_item_id ??
      null,

    contactId:
      lockedTarget.contactId ??
      target.contact_id ??
      null,

    relationId:
      lockedTarget.relationId ??
      target.relation_id ??
      null,
  }

  /*
   * GROUNDING CREATE CRM OPPORTUNITY
   *
   * Le modèle choisit la prestation.
   * HB+ reconstruit ensuite le payload métier exclusivement
   * depuis ses données réelles.
   */
  let groundedOpportunity = null

  if (
    resolvedActionType ===
      'create_crm_opportunity' &&
    result.status ===
      'ready_for_confirmation'
  ) {
    const commercial =
      contexte?.commercial &&
      typeof contexte.commercial === 'object'
        ? contexte.commercial
        : {}

    const contacts =
      Array.isArray(commercial.contacts)
        ? commercial.contacts
        : []

    const relations =
      Array.isArray(commercial.relations)
        ? commercial.relations
        : []

    const catalogue =
      Array.isArray(contexte?.catalogue)
        ? contexte.catalogue
        : []

    const contact =
      contacts.find(
        item =>
          String(item?.id) ===
          String(resolvedTarget.contactId)
      ) || null

    const relation =
      relations.find(
        item =>
          String(item?.id) ===
            String(resolvedTarget.relationId) &&
          String(item?.contact_id) ===
            String(resolvedTarget.contactId)
      ) || null

    const selectedCatalogueId =
      resolvedTarget.catalogueItemId ??
      payload.mission_catalogue_id ??
      null

    const catalogueItem =
      catalogue.find(
        item =>
          String(item?.id) ===
          String(selectedCatalogueId)
      ) || null

    if (!contact) {
      throw new Error(
        'Brain : contact CRM verrouillé introuvable.'
      )
    }

    if (!relation) {
      throw new Error(
        'Brain : relation CRM verrouillée introuvable.'
      )
    }

    if (!catalogueItem) {
      throw new Error(
        'Brain : prestation active verrouillée introuvable.'
      )
    }

    const missionReference =
      String(
        catalogueItem.reference || ''
      ).trim() || null

    const missionName =
      String(
        catalogueItem.nom || ''
      ).trim()

    const missionPriceHt =
      Number(catalogueItem.prix_ht)

    const missionVatRate =
      Number(catalogueItem.taux_tva)

    if (!missionName) {
      throw new Error(
        'Brain : nom de prestation invalide.'
      )
    }

    if (
      !Number.isFinite(missionPriceHt) ||
      missionPriceHt < 0
    ) {
      throw new Error(
        'Brain : prix HT de prestation invalide.'
      )
    }

    if (
      !Number.isFinite(missionVatRate) ||
      missionVatRate < 0
    ) {
      throw new Error(
        'Brain : taux de TVA de prestation invalide.'
      )
    }

    const contactName =
      String(
        contact.nom ||
        relation.contact_nom ||
        ''
      ).trim()

    if (!contactName) {
      throw new Error(
        'Brain : nom du contact CRM introuvable.'
      )
    }

    groundedOpportunity = {
      contactName,

      catalogueItemId:
        catalogueItem.id,

      qualification:
        'prospecter',

      missionReference,

      missionName,

      missionDescription:
        String(
          catalogueItem.description || ''
        ).trim(),

      missionQuantity:
        1,

      missionUnit:
        '',

      missionPriceHt,

      missionVatRate,
    }

    resolvedTarget.catalogueItemId =
      catalogueItem.id
  }

  const groundedQuestion =
    groundedOpportunity
      ? (
          `Créer une nouvelle opportunité pour ` +
          `${groundedOpportunity.contactName} avec la prestation ` +
          `« ${groundedOpportunity.missionName} » ` +
          `(${groundedOpportunity.missionPriceHt} € HT) ?`
        )
      : result.question.trim()

  return {
    actionType: resolvedActionType,
    status: result.status,
    ready: result.ready,
    confirmationRequired:
      result.confirmation_required,

    target: resolvedTarget,

    payload: {
      nom:
        payload.nom ?? null,

      reference:
        payload.reference ?? null,

      description:
        payload.description ?? null,

      prixHt:
        payload.prix_ht ?? null,

      tauxTva:
        payload.taux_tva ?? null,

      nextAction:
        payload.next_action ?? null,

      nextActionAt,

      nextActionHasTime:
        nextActionDate
          ? nextActionHasTime
          : null,

      eventTitle:
        payload.event_title ?? null,

      eventDate:
        payload.event_date ?? null,

      eventTime:
        payload.event_time ?? null,

      eventDurationMinutes:
        payload.event_duration_minutes ?? null,

      contactFirstName:
        payload.contact_first_name ?? null,

      contactLastName:
        payload.contact_last_name ?? null,

      contactEmail:
        payload.contact_email ?? null,

      contactPhone:
        payload.contact_phone ?? null,

      opportunityQualification:
        groundedOpportunity
          ? groundedOpportunity.qualification
          : payload.opportunity_qualification ?? null,

      crmQualification:
        payload.crm_qualification ?? null,

      crmInteractionType:
        payload.crm_interaction_type ?? null,

      crmInteractionSummary:
        payload.crm_interaction_summary ?? null,

      crmMeetingDate:
        payload.crm_meeting_date ?? null,

      crmMeetingTime:
        payload.crm_meeting_time ?? null,

      crmMeetingTitle:
        payload.crm_meeting_title ?? null,

      crmMeetingNotes:
        payload.crm_meeting_notes ?? null,

      contactUpdateFirstName:
        payload.contact_update_first_name ?? null,

      contactUpdateLastName:
        payload.contact_update_last_name ?? null,

      contactUpdateEmail:
        payload.contact_update_email ?? null,

      contactUpdatePhone:
        payload.contact_update_phone ?? null,

      contactUpdateNotes:
        payload.contact_update_notes ?? null,

      missionCatalogueId:
        groundedOpportunity
          ? groundedOpportunity.catalogueItemId
          : payload.mission_catalogue_id ?? null,

      missionReference:
        groundedOpportunity
          ? groundedOpportunity.missionReference
          : payload.mission_reference ?? null,

      missionName:
        groundedOpportunity
          ? groundedOpportunity.missionName
          : payload.mission_name ?? null,

      missionDescription:
        groundedOpportunity
          ? groundedOpportunity.missionDescription
          : payload.mission_description ?? null,

      missionQuantity:
        groundedOpportunity
          ? groundedOpportunity.missionQuantity
          : payload.mission_quantity ?? null,

      missionUnit:
        groundedOpportunity
          ? groundedOpportunity.missionUnit
          : payload.mission_unit ?? null,

      missionPriceHt:
        groundedOpportunity
          ? groundedOpportunity.missionPriceHt
          : payload.mission_price_ht ?? null,

      missionVatRate:
        groundedOpportunity
          ? groundedOpportunity.missionVatRate
          : payload.mission_vat_rate ?? null,
    },

    missingFields:
      Array.isArray(result.missing_fields)
        ? result.missing_fields
        : [],

    question:
      groundedQuestion,
  }
}
