import {
  createCatalogueItem,
  loadActiveCatalogue,
} from '../catalogueService.js'

import {
  attachBrainMission,
} from './brainCRMMissionService.js'

import {
  updateCRMOpportunity,
  updateCRMQualification,
  updateCRMContact,
  addCRMInteraction,
  registerCRMCommercialCall,
  applyCRMBrainMeeting,
  getCalendarConflicts,
  ensureCRMRelationForContact,
  createCRMOpportunityWithMissions,
} from '../../features/crm/crmService.js'

import {
  creerContact,
} from '../contactService.js'

import { supabase } from '../supabase/client.js'
import { creerEvenement } from '../../db.js'


function normalizeText(value = '') {
  return String(value || '')
    .trim()
    .toLocaleLowerCase('fr-FR')
}


function validateCreateCataloguePlan(plan) {
  if (
    !plan ||
    plan.actionType !== 'create_catalogue_item' ||
    plan.status !== 'ready_for_confirmation' ||
    plan.ready !== true ||
    plan.confirmationRequired !== true
  ) {
    throw new Error(
      "Le plan Brain n'est pas prêt pour l'exécution."
    )
  }

  const nom =
    String(plan.payload?.nom || '').trim()

  const reference =
    String(plan.payload?.reference || '').trim()

  const description =
    String(plan.payload?.description || '').trim()

  const prixHt =
    Number(plan.payload?.prixHt)

  const tauxTva =
    Number(plan.payload?.tauxTva)

  if (!nom) {
    throw new Error(
      'Nom de prestation manquant.'
    )
  }

  if (
    !Number.isFinite(prixHt) ||
    prixHt < 0
  ) {
    throw new Error(
      'Prix HT invalide.'
    )
  }

  if (
    !Number.isFinite(tauxTva) ||
    tauxTva < 0
  ) {
    throw new Error(
      'Taux de TVA invalide.'
    )
  }

  return {
    nom,
    reference,
    description,
    prixHt,
    tauxTva,
  }
}


function findEquivalentCatalogueItem(
  catalogue,
  payload
) {
  const wantedName =
    normalizeText(payload.nom)

  const wantedReference =
    normalizeText(payload.reference)

  return (
    (catalogue || []).find(item => {
      if (
        normalizeText(item?.nom) !==
        wantedName
      ) {
        return false
      }

      if (wantedReference) {
        return (
          normalizeText(item?.reference) ===
          wantedReference
        )
      }

      return true
    }) || null
  )
}


function validateAttachCataloguePlan(plan) {
  if (
    !plan ||
    plan.actionType !==
      'attach_catalogue_item_to_opportunity' ||
    plan.status !== 'ready_for_confirmation' ||
    plan.ready !== true ||
    plan.confirmationRequired !== true
  ) {
    throw new Error(
      "Le plan Brain n'est pas prêt pour l'association CRM."
    )
  }

  const opportunityId =
    Number(plan.target?.opportunityId)

  const catalogueItemId =
    Number(plan.target?.catalogueItemId)

  if (
    !Number.isFinite(opportunityId) ||
    opportunityId <= 0
  ) {
    throw new Error(
      'Opportunité CRM non identifiée.'
    )
  }

  if (
    !Number.isFinite(catalogueItemId) ||
    catalogueItemId <= 0
  ) {
    throw new Error(
      'Prestation catalogue non identifiée.'
    )
  }

  return {
    opportunityId,
    catalogueItemId,
  }
}


async function loadVerifiedOpportunityMission(
  opportunityId,
  catalogueItemId
) {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError) throw userError

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté'
    )
  }

  const { data, error } = await supabase
    .from('crm_opportunite_lignes')
    .select(
      [
        'id',
        'opportunite_id',
        'catalogue_id',
        'reference',
        'nom',
        'description',
        'quantite',
        'unite',
        'prix_unitaire_ht',
        'taux_tva',
      ].join(', ')
    )
    .eq('utilisateur_id', user.id)
    .eq(
      'opportunite_id',
      opportunityId
    )
    .eq(
      'catalogue_id',
      catalogueItemId
    )
    .order(
      'position',
      { ascending: true }
    )
    .limit(1)
    .maybeSingle()

  if (error) throw error

  return data || null
}


async function executeAttachCatalogueItem(
  plan
) {
  const {
    opportunityId,
    catalogueItemId,
  } = validateAttachCataloguePlan(plan)

  const catalogue =
    await loadActiveCatalogue()

  const item =
    (catalogue || []).find(
      candidate =>
        Number(candidate?.id) ===
        catalogueItemId
    ) || null

  if (!item) {
    throw new Error(
      'La prestation catalogue ciblée est introuvable ou inactive.'
    )
  }

  const existing =
    await loadVerifiedOpportunityMission(
      opportunityId,
      catalogueItemId
    )

  if (existing) {
    return {
      actionType:
        'attach_catalogue_item_to_opportunity',
      status: 'already_attached',
      verified: true,
      item,
      mission: existing,
      opportunityId,
    }
  }

  await attachBrainMission({
    opportunityId,
    item,
    opportunityPriceHt: null,
  })

  const verified =
    await loadVerifiedOpportunityMission(
      opportunityId,
      catalogueItemId
    )

  if (!verified?.id) {
    throw new Error(
      "L'association de la prestation à l'opportunité n'a pas pu être vérifiée."
    )
  }

  if (
    normalizeText(verified.nom) !==
      normalizeText(item.nom) ||
    Number(verified.prix_unitaire_ht) !==
      Number(item.prix_ht) ||
    Number(verified.taux_tva) !==
      Number(item.taux_tva)
  ) {
    throw new Error(
      'La mission enregistrée ne correspond pas exactement à la prestation confirmée.'
    )
  }

  return {
    actionType:
      'attach_catalogue_item_to_opportunity',
    status: 'executed',
    verified: true,
    item,
    mission: verified,
    opportunityId,
  }
}


function validateSetCRMNextActionPlan(plan) {
  if (
    !plan ||
    plan.actionType !== 'set_crm_next_action' ||
    plan.status !== 'ready_for_confirmation' ||
    plan.ready !== true ||
    plan.confirmationRequired !== true
  ) {
    throw new Error(
      "Le plan Brain n'est pas prêt pour la prochaine action CRM."
    )
  }

  const opportunityId =
    Number(plan.target?.opportunityId)

  const nextAction =
    String(
      plan.payload?.nextAction || ''
    ).trim()

  const nextActionAt =
    plan.payload?.nextActionAt
      ? String(plan.payload.nextActionAt)
      : null

  const nextActionHasTime =
    nextActionAt
      ? plan.payload?.nextActionHasTime === true
      : null

  if (
    !Number.isFinite(opportunityId) ||
    opportunityId <= 0
  ) {
    throw new Error(
      'Opportunité CRM non identifiée.'
    )
  }

  if (!nextAction) {
    throw new Error(
      'Prochaine action CRM manquante.'
    )
  }

  if (
    nextActionAt &&
    Number.isNaN(
      new Date(nextActionAt).getTime()
    )
  ) {
    throw new Error(
      'Date de prochaine action CRM invalide.'
    )
  }

  return {
    opportunityId,
    nextAction,
    nextActionAt,
    nextActionHasTime,
  }
}


async function loadVerifiedCRMNextAction(
  opportunityId
) {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError) throw userError

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté'
    )
  }

  const { data, error } =
    await supabase
      .from('crm_opportunites')
      .select(
        [
          'id',
          'prochaine_action',
          'prochaine_action_at',
          'prochaine_action_has_time',
          'prochaine_action_source',
          'prochaine_action_type',
        ].join(', ')
      )
      .eq('id', opportunityId)
      .eq('utilisateur_id', user.id)
      .maybeSingle()

  if (error) throw error

  return data || null
}


async function executeSetCRMNextAction(
  plan
) {
  const payload =
    validateSetCRMNextActionPlan(plan)

  const before =
    await loadVerifiedCRMNextAction(
      payload.opportunityId
    )

  if (!before?.id) {
    throw new Error(
      "L'opportunité CRM ciblée est introuvable."
    )
  }

  await updateCRMOpportunity(
    payload.opportunityId,
    {
      nextAction:
        payload.nextAction,

      nextActionAt:
        payload.nextActionAt,

      nextActionHasTime:
        payload.nextActionHasTime,

      /*
       * Cette mutation provient d'une instruction
       * explicitement donnée puis confirmée
       * par l'utilisatrice dans Brain.
       *
       * Brain exécute ici une décision humaine.
       */
      nextActionSource:
        'manual',
    }
  )

  const verified =
    await loadVerifiedCRMNextAction(
      payload.opportunityId
    )

  if (!verified?.id) {
    throw new Error(
      "La prochaine action CRM n'a pas pu être vérifiée."
    )
  }

  const expectedAt =
    payload.nextActionAt
      ? new Date(
          payload.nextActionAt
        ).toISOString()
      : null

  const actualAt =
    verified.prochaine_action_at
      ? new Date(
          verified.prochaine_action_at
        ).toISOString()
      : null

  const expectedHasTime =
    payload.nextActionAt
      ? payload.nextActionHasTime === true
      : null

  const actualHasTime =
    verified.prochaine_action_has_time == null
      ? null
      : verified.prochaine_action_has_time === true

  if (
    String(
      verified.prochaine_action || ''
    ).trim() !== payload.nextAction ||
    actualAt !== expectedAt ||
    actualHasTime !== expectedHasTime ||
    verified.prochaine_action_source !==
      'manual'
  ) {
    throw new Error(
      'La prochaine action CRM enregistrée ne correspond pas exactement au plan confirmé.'
    )
  }

  return {
    actionType:
      'set_crm_next_action',
    status: 'executed',
    verified: true,
    opportunityId:
      payload.opportunityId,
    nextAction:
      verified.prochaine_action,
    nextActionAt:
      verified.prochaine_action_at,
    nextActionHasTime:
      actualHasTime,
    nextActionSource:
      verified.prochaine_action_source,
  }
}



function validateCreatePlanningEventPlan(plan) {
  if (
    !plan ||
    plan.actionType !== 'create_planning_event' ||
    plan.status !== 'ready_for_confirmation' ||
    plan.ready !== true ||
    plan.confirmationRequired !== true
  ) {
    throw new Error(
      "Le plan Brain n'est pas prêt pour la création Planning."
    )
  }

  const opportunityId =
    plan.target?.opportunityId == null
      ? null
      : Number(plan.target.opportunityId)

  const title =
    String(
      plan.payload?.eventTitle || ''
    ).trim()

  const date =
    String(
      plan.payload?.eventDate || ''
    ).trim()

  const time =
    String(
      plan.payload?.eventTime || ''
    ).trim()

  const durationMinutes =
    Number(
      plan.payload?.eventDurationMinutes
    )

  if (!title) {
    throw new Error(
      "Titre de l'événement manquant."
    )
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    throw new Error(
      "Date de l'événement invalide."
    )
  }

  if (
    !/^\d{2}:\d{2}$/.test(time)
  ) {
    throw new Error(
      "Heure de l'événement invalide."
    )
  }

  const [year, month, day] =
    date.split('-').map(Number)

  const [hour, minute] =
    time.split(':').map(Number)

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

  if (
    localDate.getFullYear() !== year ||
    localDate.getMonth() !== month - 1 ||
    localDate.getDate() !== day ||
    localDate.getHours() !== hour ||
    localDate.getMinutes() !== minute
  ) {
    throw new Error(
      "Date ou heure de l'événement invalide."
    )
  }

  if (
    !Number.isInteger(durationMinutes) ||
    durationMinutes <= 0
  ) {
    throw new Error(
      "Durée de l'événement invalide."
    )
  }

  if (
    opportunityId !== null &&
    (
      !Number.isFinite(opportunityId) ||
      opportunityId <= 0
    )
  ) {
    throw new Error(
      'Opportunité CRM invalide.'
    )
  }

  return {
    opportunityId,
    title,
    date,
    time,
    durationMinutes,
  }
}


async function loadVerifiedPlanningEvent(
  eventId,
  userId
) {
  const { data, error } =
    await supabase
      .from('evenements')
      .select(
        [
          'id',
          'utilisateur_id',
          'titre',
          'date',
          'heure',
          'duree_minutes',
          'tag',
          'sphere',
          'source',
          'crm_opportunite_id',
        ].join(', ')
      )
      .eq('id', eventId)
      .eq('utilisateur_id', userId)
      .maybeSingle()

  if (error) throw error

  return data || null
}


function normalizePlanningTime(value) {
  if (value == null) return null

  const match =
    String(value)
      .trim()
      .match(/^(\d{2}):(\d{2})/)

  return match
    ? `${match[1]}:${match[2]}`
    : null
}


async function executeCreatePlanningEvent(
  plan
) {
  const payload =
    validateCreatePlanningEventPlan(plan)

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError) throw userError

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté'
    )
  }

  /*
   * Si Brain rattache le rendez-vous à une opportunité,
   * on vérifie d'abord que cette opportunité appartient
   * réellement à l'utilisatrice connectée.
   */
  if (payload.opportunityId !== null) {
    const {
      data: opportunity,
      error: opportunityError,
    } = await supabase
      .from('crm_opportunites')
      .select('id')
      .eq('id', payload.opportunityId)
      .eq('utilisateur_id', user.id)
      .maybeSingle()

    if (opportunityError) {
      throw opportunityError
    }

    if (!opportunity?.id) {
      throw new Error(
        "L'opportunité CRM ciblée est introuvable."
      )
    }
  }

  const created =
    await creerEvenement({
      utilisateur_id: user.id,
      titre: payload.title,
      date: payload.date,
      heure: payload.time,
      duree_minutes:
        payload.durationMinutes,
      tag: 'Pro',
      sphere: 'pro',
      source: 'hbplus',
      recurrence: 'none',
      crm_opportunite_id:
        payload.opportunityId,
    })

  if (!created?.id) {
    throw new Error(
      "La création du rendez-vous n'a retourné aucun identifiant."
    )
  }

  const verified =
    await loadVerifiedPlanningEvent(
      contact.id,
      user.id
    )

  if (!verified?.id) {
    throw new Error(
      "Le rendez-vous a été créé mais sa vérification a échoué."
    )
  }

  const actualOpportunityId =
    verified.crm_opportunite_id == null
      ? null
      : Number(
          verified.crm_opportunite_id
        )

  if (
    String(
      verified.titre || ''
    ).trim() !== payload.title ||
    String(
      verified.date || ''
    ).slice(0, 10) !== payload.date ||
    normalizePlanningTime(
      verified.heure
    ) !== payload.time ||
    Number(
      verified.duree_minutes
    ) !== payload.durationMinutes ||
    verified.sphere !== 'pro' ||
    verified.source !== 'hbplus' ||
    actualOpportunityId !==
      payload.opportunityId
  ) {
    throw new Error(
      "Le rendez-vous enregistré ne correspond pas exactement au plan confirmé."
    )
  }

  return {
    actionType:
      'create_planning_event',
    status: 'executed',
    verified: true,
    eventId: verified.id,
    opportunityId:
      actualOpportunityId,
    eventTitle:
      verified.titre,
    eventDate:
      String(
        verified.date || ''
      ).slice(0, 10),
    eventTime:
      normalizePlanningTime(
        verified.heure
      ),
    eventDurationMinutes:
      Number(
        verified.duree_minutes
      ),
  }
}



function normalizeContactIdentity(value = '') {
  return String(value || '')
    .trim()
    .toLocaleLowerCase('fr-FR')
}


function validateCreateCRMContactPlan(plan) {
  if (
    !plan ||
    plan.actionType !== 'create_crm_contact' ||
    plan.status !== 'ready_for_confirmation' ||
    plan.ready !== true ||
    plan.confirmationRequired !== true
  ) {
    throw new Error(
      "Le plan Brain n'est pas prêt pour la création du contact."
    )
  }

  const firstName =
    String(
      plan.payload?.contactFirstName || ''
    ).trim()

  const lastName =
    String(
      plan.payload?.contactLastName || ''
    ).trim()

  const email =
    String(
      plan.payload?.contactEmail || ''
    ).trim()

  const phone =
    String(
      plan.payload?.contactPhone || ''
    ).trim()

  if (!firstName) {
    throw new Error(
      'Prénom du contact manquant.'
    )
  }

  return {
    firstName,
    lastName,
    email,
    phone,
  }
}


function isEquivalentCRMContact(
  contact,
  payload
) {
  const sameFirstName =
    normalizeContactIdentity(
      contact?.prenom
    ) ===
    normalizeContactIdentity(
      payload.firstName
    )

  if (!sameFirstName) {
    return false
  }

  const wantedLastName =
    normalizeContactIdentity(
      payload.lastName
    )

  const existingLastName =
    normalizeContactIdentity(
      contact?.nom
    )

  if (
    wantedLastName &&
    existingLastName !== wantedLastName
  ) {
    return false
  }

  const wantedEmail =
    normalizeContactIdentity(
      payload.email
    )

  const existingEmail =
    normalizeContactIdentity(
      contact?.email
    )

  if (
    wantedEmail &&
    existingEmail &&
    existingEmail !== wantedEmail
  ) {
    return false
  }

  const wantedPhone =
    String(payload.phone || '')
      .replace(/\D/g, '')

  const existingPhone =
    String(contact?.telephone || '')
      .replace(/\D/g, '')

  if (
    wantedPhone &&
    existingPhone &&
    existingPhone !== wantedPhone
  ) {
    return false
  }

  return true
}


async function loadCurrentCRMContacts(
  userId
) {
  const {
    data,
    error,
  } = await supabase
    .from('contacts')
    .select(
      'id, utilisateur_id, prenom, nom, categorie, email, telephone'
    )
    .eq('utilisateur_id', userId)

  if (error) throw error

  return data || []
}


async function loadVerifiedCRMContact(
  contactId,
  userId
) {
  const {
    data,
    error,
  } = await supabase
    .from('contacts')
    .select(
      'id, utilisateur_id, prenom, nom, categorie, email, telephone, notes'
    )
    .eq('id', contactId)
    .eq('utilisateur_id', userId)
    .maybeSingle()

  if (error) throw error

  return data || null
}


async function loadVerifiedCRMRelation(
  relationId,
  contactId,
  userId
) {
  const {
    data,
    error,
  } = await supabase
    .from('crm_relations')
    .select(
      'id, utilisateur_id, contact_id, statut_relation, entreprise'
    )
    .eq('id', relationId)
    .eq('contact_id', contactId)
    .eq('utilisateur_id', userId)
    .maybeSingle()

  if (error) throw error

  return data || null
}


function validateUpdateCRMContactPlan(plan) {
  if (
    !plan ||
    plan.actionType !== 'update_crm_contact' ||
    plan.status !== 'ready_for_confirmation' ||
    plan.ready !== true ||
    plan.confirmationRequired !== true
  ) {
    throw new Error(
      "Le plan Brain n'est pas prêt pour la modification du contact."
    )
  }

  const contactId =
    Number(plan.target?.contactId)

  if (
    !Number.isInteger(contactId) ||
    contactId <= 0
  ) {
    throw new Error(
      'Contact CRM cible manquant.'
    )
  }

  const source =
    plan.payload || {}

  const fieldDefinitions = [
    [
      'contactUpdateFirstName',
      'firstName',
    ],
    [
      'contactUpdateLastName',
      'lastName',
    ],
    [
      'contactUpdateEmail',
      'email',
    ],
    [
      'contactUpdatePhone',
      'phone',
    ],
    [
      'contactUpdateNotes',
      'notes',
    ],
  ]

  const changes = {}

  for (
    const [payloadKey, serviceKey]
    of fieldDefinitions
  ) {
    if (
      Object.prototype.hasOwnProperty.call(
        source,
        payloadKey
      ) &&
      source[payloadKey] !== null &&
      source[payloadKey] !== undefined
    ) {
      changes[serviceKey] =
        String(
          source[payloadKey]
        ).trim()
    }
  }

  if (
    Object.keys(changes).length === 0
  ) {
    throw new Error(
      'Aucune modification de contact explicite.'
    )
  }

  return {
    contactId,
    changes,
  }
}


function normalizeCRMContactPhone(
  value = ''
) {
  return String(value || '')
    .replace(/\D/g, '')
}


function isVerifiedCRMContactChange(
  contact,
  field,
  expected
) {
  const actualByField = {
    firstName:
      contact?.prenom ?? '',
    lastName:
      contact?.nom ?? '',
    email:
      contact?.email ?? '',
    phone:
      contact?.telephone ?? '',
    notes:
      contact?.notes ?? '',
  }

  const actual =
    actualByField[field]

  if (field === 'phone') {
    return (
      normalizeCRMContactPhone(actual) ===
      normalizeCRMContactPhone(expected)
    )
  }

  if (field === 'email') {
    return (
      normalizeContactIdentity(actual) ===
      normalizeContactIdentity(expected)
    )
  }

  return (
    String(actual ?? '').trim() ===
    String(expected ?? '').trim()
  )
}


async function executeUpdateCRMContact(
  plan
) {
  const {
    contactId,
    changes,
  } =
    validateUpdateCRMContactPlan(plan)

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError) throw authError

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté.'
    )
  }

  const before =
    await loadVerifiedCRMContact(
      contactId,
      user.id
    )

  if (!before?.id) {
    throw new Error(
      'Contact CRM introuvable.'
    )
  }

  const alreadyApplied =
    Object.entries(changes)
      .every(
        ([field, expected]) =>
          isVerifiedCRMContactChange(
            before,
            field,
            expected
          )
      )

  if (alreadyApplied) {
    return {
      actionType:
        'update_crm_contact',
      status:
        'already_set',
      verified: true,
      contactId,
      changes,
      contact: before,
      contactBefore: before,
    }
  }

  await updateCRMContact(
    contactId,
    changes
  )

  const after =
    await loadVerifiedCRMContact(
      contactId,
      user.id
    )

  if (!after?.id) {
    throw new Error(
      "Le contact a été modifié mais sa vérification a échoué."
    )
  }

  for (
    const [field, expected]
    of Object.entries(changes)
  ) {
    if (
      !isVerifiedCRMContactChange(
        after,
        field,
        expected
      )
    ) {
      throw new Error(
        `La modification du champ ${field} n'a pas pu être vérifiée.`
      )
    }
  }

  if (
    Number(after.id) !== contactId ||
    String(
      after.utilisateur_id || ''
    ) !== String(user.id)
  ) {
    throw new Error(
      "Le contact vérifié ne correspond pas à la cible confirmée."
    )
  }

  return {
    actionType:
      'update_crm_contact',
    status:
      'executed',
    verified: true,
    contactId,
    changes,
    contact: after,
    contactBefore: before,
  }
}


async function executeCreateCRMContact(
  plan
) {
  const payload =
    validateCreateCRMContactPlan(plan)

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError) throw authError

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté.'
    )
  }

  /*
   * Dernier contrôle anti-doublon immédiatement
   * avant l'écriture.
   */
  const before =
    await loadCurrentCRMContacts(
      user.id
    )

  const equivalents =
    before.filter(contact =>
      isEquivalentCRMContact(
        contact,
        payload
      )
    )

  if (equivalents.length > 1) {
    throw new Error(
      'Plusieurs contacts correspondent à cette identité. Aucune écriture effectuée.'
    )
  }

  let contact =
    equivalents[0] || null

  if (!contact) {
    contact =
      await creerContact({
        prenom: payload.firstName,
        nom: payload.lastName,
        categorie: 'Professionnel',
        email: payload.email,
        telephone: payload.phone,
        notes: '',
      })

    if (!contact?.id) {
      throw new Error(
        "La création du contact n'a retourné aucun identifiant."
      )
    }
  }

  /*
   * Création ou récupération de la relation CRM durable.
   * Si le contact existait déjà, il est réutilisé.
   */
  const relationResult =
    await ensureCRMRelationForContact(
      contact.id
    )

  const relation =
    relationResult?.relation

  if (!relation?.id) {
    throw new Error(
      'Le contact a été créé mais sa relation CRM est introuvable.'
    )
  }

  /*
   * 3. Vérification des deux écritures.
   */
  const [
    verifiedContact,
    verifiedRelation,
  ] = await Promise.all([
    loadVerifiedCRMContact(
      contact.id,
      user.id
    ),

    loadVerifiedCRMRelation(
      relation.id,
      contact.id,
      user.id
    ),
  ])

  if (!verifiedContact) {
    throw new Error(
      'Le contact a été créé mais sa vérification a échoué.'
    )
  }

  if (!verifiedRelation) {
    throw new Error(
      'La relation CRM a été créée mais sa vérification a échoué.'
    )
  }

  if (
    normalizeContactIdentity(
      verifiedContact.prenom
    ) !==
      normalizeContactIdentity(
        payload.firstName
      ) ||
    normalizeContactIdentity(
      verifiedContact.nom
    ) !==
      normalizeContactIdentity(
        payload.lastName
      ) ||
    normalizeContactIdentity(
      verifiedContact.email
    ) !==
      normalizeContactIdentity(
        payload.email
      ) ||
    String(
      verifiedContact.telephone || ''
    ).replace(/\D/g, '') !==
      String(
        payload.phone || ''
      ).replace(/\D/g, '')
  ) {
    throw new Error(
      'Le contact vérifié ne correspond pas au plan confirmé.'
    )
  }

  if (
    Number(
      verifiedRelation.contact_id
    ) !== Number(
      verifiedContact.id
    )
  ) {
    throw new Error(
      'La relation CRM vérifiée ne correspond pas au contact créé.'
    )
  }

  return {
    actionType:
      'create_crm_contact',
    status: 'executed',
    verified: true,
    contact: verifiedContact,
    relation: verifiedRelation,
  }
}



function validateCreateCRMOpportunityPlan(plan) {
  if (
    !plan ||
    plan.actionType !==
      'create_crm_opportunity' ||
    plan.status !==
      'ready_for_confirmation' ||
    plan.ready !== true ||
    plan.confirmationRequired !== true
  ) {
    throw new Error(
      "Le plan Brain n'est pas prêt pour la création de l'opportunité."
    )
  }

  const contactId =
    Number(plan.target?.contactId)

  const relationId =
    Number(plan.target?.relationId)

  const catalogueItemId =
    Number(
      plan.target?.catalogueItemId ??
      plan.payload?.missionCatalogueId
    )

  if (
    !Number.isFinite(contactId) ||
    contactId <= 0
  ) {
    throw new Error(
      'Contact CRM non identifié.'
    )
  }

  if (
    !Number.isFinite(relationId) ||
    relationId <= 0
  ) {
    throw new Error(
      'Relation CRM non identifiée.'
    )
  }

  if (
    !Number.isFinite(catalogueItemId) ||
    catalogueItemId <= 0
  ) {
    throw new Error(
      'Prestation catalogue non identifiée.'
    )
  }

  if (
    plan.target?.opportunityId != null
  ) {
    throw new Error(
      "Une création d'opportunité ne peut pas cibler une opportunité existante."
    )
  }

  return {
    contactId,
    relationId,
    catalogueItemId,
  }
}


async function loadVerifiedCreatedCRMOpportunity(
  opportunityId,
  relationId,
  userId
) {
  const {
    data,
    error,
  } = await supabase
    .from('crm_opportunites')
    .select(
      [
        'id',
        'utilisateur_id',
        'relation_id',
        'qualification',
        'prestation',
        'montant',
        'catalogue_id',
      ].join(', ')
    )
    .eq('id', opportunityId)
    .eq('relation_id', relationId)
    .eq('utilisateur_id', userId)
    .maybeSingle()

  if (error) throw error

  return data || null
}


async function executeCreateCRMOpportunity(
  plan
) {
  const {
    contactId,
    relationId,
    catalogueItemId,
  } =
    validateCreateCRMOpportunityPlan(
      plan
    )

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError) throw authError

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté.'
    )
  }

  /*
   * Dernière vérification de propriété de la
   * cible CRM juste avant mutation.
   */
  const [
    contact,
    relation,
    catalogue,
  ] = await Promise.all([
    loadVerifiedCRMContact(
      contactId,
      user.id
    ),

    loadVerifiedCRMRelation(
      relationId,
      contactId,
      user.id
    ),

    loadActiveCatalogue(),
  ])

  if (!contact?.id) {
    throw new Error(
      'Le contact CRM ciblé est introuvable.'
    )
  }

  if (!relation?.id) {
    throw new Error(
      'La relation CRM ciblée est introuvable.'
    )
  }

  /*
   * Le snapshot mission est reconstruit ici
   * depuis le catalogue réel au moment exact
   * de l'écriture.
   *
   * Les prix, TVA, nom et référence du plan LLM
   * ne sont donc jamais utilisés comme autorité.
   */
  const item =
    (catalogue || []).find(
      candidate =>
        Number(candidate?.id) ===
        catalogueItemId
    ) || null

  if (!item) {
    throw new Error(
      'La prestation catalogue ciblée est introuvable ou inactive.'
    )
  }

  const missionName =
    String(item.nom || '').trim()

  const missionReference =
    String(
      item.reference || ''
    ).trim()

  const missionDescription =
    String(
      item.description || ''
    ).trim()

  const missionPriceHt =
    Number(item.prix_ht)

  const missionVatRate =
    Number(item.taux_tva)

  if (!missionName) {
    throw new Error(
      'Nom de prestation catalogue invalide.'
    )
  }

  if (
    !Number.isFinite(missionPriceHt) ||
    missionPriceHt < 0
  ) {
    throw new Error(
      'Prix HT catalogue invalide.'
    )
  }

  if (
    !Number.isFinite(missionVatRate) ||
    missionVatRate < 0
  ) {
    throw new Error(
      'TVA catalogue invalide.'
    )
  }

  const mission = {
    catalogId:
      catalogueItemId,

    reference:
      missionReference,

    name:
      missionName,

    description:
      missionDescription,

    quantity:
      1,

    unit:
      '',

    priceHt:
      missionPriceHt,

    vatRate:
      missionVatRate,
  }

  /*
   * Mutation atomique officielle du CRM.
   * Aucune création séparée de relation,
   * contact ou mission.
   */
  const created =
    await createCRMOpportunityWithMissions(
      relationId,
      [mission],
      {
        qualification:
          'prospecter',

        nextAction:
          null,

        nextActionAt:
          null,

        nextActionSource:
          null,

        markAsNew:
          false,
      }
    )

  /*
   * La RPC peut retourner un objet ou un tableau
   * selon la représentation Postgres/Supabase.
   */
  const createdResult =
    Array.isArray(created)
      ? created[0]
      : created

  const opportunityId =
    Number(
      createdResult?.opportunity_id ??
      createdResult?.opportunite_id ??
      createdResult?.id
    )

  if (
    !Number.isFinite(opportunityId) ||
    opportunityId <= 0
  ) {
    throw new Error(
      "La création de l'opportunité n'a retourné aucun identifiant exploitable."
    )
  }

  /*
   * Vérification indépendante de l'opportunité
   * et de sa mission réellement persistées.
   */
  const [
    verifiedOpportunity,
    verifiedMission,
  ] = await Promise.all([
    loadVerifiedCreatedCRMOpportunity(
      opportunityId,
      relationId,
      user.id
    ),

    loadVerifiedOpportunityMission(
      opportunityId,
      catalogueItemId
    ),
  ])

  if (!verifiedOpportunity?.id) {
    throw new Error(
      "L'opportunité a été créée mais sa vérification a échoué."
    )
  }

  if (!verifiedMission?.id) {
    throw new Error(
      "L'opportunité a été créée mais sa mission n'a pas pu être vérifiée."
    )
  }

  if (
    Number(
      verifiedOpportunity.relation_id
    ) !== relationId ||
    verifiedOpportunity.qualification !==
      'prospecter'
  ) {
    throw new Error(
      "L'opportunité vérifiée ne correspond pas à la cible confirmée."
    )
  }

  if (
    Number(
      verifiedMission.catalogue_id
    ) !== catalogueItemId ||
    normalizeText(
      verifiedMission.nom
    ) !== normalizeText(
      missionName
    ) ||
    normalizeText(
      verifiedMission.reference
    ) !== normalizeText(
      missionReference
    ) ||
    Number(
      verifiedMission.quantite
    ) !== 1 ||
    String(
      verifiedMission.unite || ''
    ) !== '' ||
    Number(
      verifiedMission.prix_unitaire_ht
    ) !== missionPriceHt ||
    Number(
      verifiedMission.taux_tva
    ) !== missionVatRate
  ) {
    throw new Error(
      "La mission vérifiée ne correspond pas exactement à la prestation confirmée."
    )
  }

  return {
    actionType:
      'create_crm_opportunity',

    status:
      'executed',

    verified:
      true,

    opportunityId,

    opportunity:
      verifiedOpportunity,

    mission:
      verifiedMission,

    item,

    contact,

    relation,
  }
}



const BRAIN_CRM_QUALIFICATIONS = new Set([
  'prospecter',
  'devis',
  'a_relancer',
  'a_planifier',
  'planifie',
  'termine',
  'archive',
])


function validateSetCRMQualificationPlan(plan) {
  if (
    !plan ||
    plan.actionType !==
      'set_crm_qualification' ||
    plan.status !==
      'ready_for_confirmation' ||
    plan.ready !== true ||
    plan.confirmationRequired !== true
  ) {
    throw new Error(
      "Le plan Brain n'est pas prêt pour modifier la qualification CRM."
    )
  }

  const opportunityId =
    Number(plan.target?.opportunityId)

  const qualification =
    String(
      plan.payload?.crmQualification || ''
    ).trim()

  if (
    !Number.isFinite(opportunityId) ||
    opportunityId <= 0
  ) {
    throw new Error(
      'Opportunité CRM non identifiée.'
    )
  }

  if (
    !BRAIN_CRM_QUALIFICATIONS.has(
      qualification
    )
  ) {
    throw new Error(
      'Qualification CRM invalide.'
    )
  }

  return {
    opportunityId,
    qualification,
  }
}


async function loadBrainCRMQualificationOpportunity(
  opportunityId,
  userId
) {
  const {
    data,
    error,
  } = await supabase
    .from('crm_opportunites')
    .select(
      [
        'id',
        'utilisateur_id',
        'relation_id',
        'qualification',
      ].join(', ')
    )
    .eq('id', opportunityId)
    .eq('utilisateur_id', userId)
    .maybeSingle()

  if (error) throw error

  return data || null
}


async function executeSetCRMQualification(
  plan
) {
  const {
    opportunityId,
    qualification,
  } =
    validateSetCRMQualificationPlan(
      plan
    )

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError) throw authError

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté.'
    )
  }

  /*
   * Vérification de propriété avant mutation.
   */
  const before =
    await loadBrainCRMQualificationOpportunity(
      opportunityId,
      user.id
    )

  if (!before?.id) {
    throw new Error(
      "L'opportunité CRM ciblée est introuvable."
    )
  }

  /*
   * Idempotence.
   */
  if (
    String(
      before.qualification || ''
    ) === qualification
  ) {
    return {
      actionType:
        'set_crm_qualification',
      status:
        'already_set',
      verified:
        true,
      opportunityId,
      previousQualification:
        before.qualification || null,
      qualification,
      opportunity:
        before,
    }
  }

  /*
   * Primitive métier officielle.
   *
   * Pas d'UPDATE Supabase direct :
   * updateCRMQualification conserve
   * les invariants métier du CRM.
   */
  await updateCRMQualification(
    opportunityId,
    qualification
  )

  /*
   * Relecture indépendante après mutation.
   */
  const verified =
    await loadBrainCRMQualificationOpportunity(
      opportunityId,
      user.id
    )

  if (!verified?.id) {
    throw new Error(
      "L'opportunité modifiée n'a pas pu être relue."
    )
  }

  if (
    String(
      verified.qualification || ''
    ) !== qualification
  ) {
    throw new Error(
      "La qualification CRM enregistrée ne correspond pas au plan confirmé."
    )
  }

  return {
    actionType:
      'set_crm_qualification',
    status:
      'executed',
    verified:
      true,
    opportunityId,
    previousQualification:
      before.qualification || null,
    qualification,
    opportunity:
      verified,
  }
}



const BRAIN_CRM_INTERACTION_TYPES = new Set([
  'call',
  'note',
])


function validateAddCRMInteractionPlan(plan) {
  if (
    !plan ||
    plan.actionType !==
      'add_crm_interaction' ||
    plan.status !==
      'ready_for_confirmation' ||
    plan.ready !== true ||
    plan.confirmationRequired !== true
  ) {
    throw new Error(
      "Le plan Brain n'est pas prêt pour enregistrer l'interaction CRM."
    )
  }

  const opportunityId =
    Number(plan.target?.opportunityId)

  const interactionType =
    String(
      plan.payload?.crmInteractionType || ''
    ).trim()

  const summary =
    String(
      plan.payload?.crmInteractionSummary || ''
    ).trim()

  if (
    !Number.isFinite(opportunityId) ||
    opportunityId <= 0
  ) {
    throw new Error(
      'Opportunité CRM non identifiée.'
    )
  }

  if (
    !BRAIN_CRM_INTERACTION_TYPES.has(
      interactionType
    )
  ) {
    throw new Error(
      "Type d'interaction CRM invalide."
    )
  }

  if (!summary) {
    throw new Error(
      "Le contenu de l'interaction CRM est vide."
    )
  }

  return {
    opportunityId,
    interactionType,
    summary,
  }
}


async function loadBrainCRMInteractionOpportunity(
  opportunityId,
  userId
) {
  const {
    data,
    error,
  } = await supabase
    .from('crm_opportunites')
    .select(
      [
        'id',
        'utilisateur_id',
        'relation_id',
        'qualification',
        'est_nouveau',
      ].join(', ')
    )
    .eq('id', opportunityId)
    .eq('utilisateur_id', userId)
    .maybeSingle()

  if (error) throw error

  return data || null
}


async function loadBrainCRMInteraction(
  interactionId,
  opportunityId,
  userId
) {
  const {
    data,
    error,
  } = await supabase
    .from('crm_interactions')
    .select(
      [
        'id',
        'utilisateur_id',
        'relation_id',
        'opportunite_id',
        'type',
        'canal',
        'contenu',
        'interaction_at',
      ].join(', ')
    )
    .eq('id', interactionId)
    .eq('opportunite_id', opportunityId)
    .eq('utilisateur_id', userId)
    .maybeSingle()

  if (error) throw error

  return data || null
}


async function executeAddCRMInteraction(plan) {
  const {
    opportunityId,
    interactionType,
    summary,
  } =
    validateAddCRMInteractionPlan(plan)

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError) throw authError

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté.'
    )
  }

  const opportunityBefore =
    await loadBrainCRMInteractionOpportunity(
      opportunityId,
      user.id
    )

  if (!opportunityBefore?.id) {
    throw new Error(
      "L'opportunité CRM ciblée est introuvable."
    )
  }

  let interaction = null
  let callResult = null

  if (interactionType === 'call') {
    callResult =
      await registerCRMCommercialCall(
        opportunityId,
        summary
      )

    if (
      callResult?.applied !== true ||
      !callResult?.interaction?.id
    ) {
      throw new Error(
        "L'appel n'a pas été enregistré correctement par le CRM."
      )
    }

    interaction =
      callResult.interaction
  } else {
    interaction =
      await addCRMInteraction(
        opportunityId,
        {
          type: 'note',
          channel: 'crm',
          summary,
        }
      )

    if (!interaction?.id) {
      throw new Error(
        "La note CRM n'a retourné aucun identifiant."
      )
    }
  }

  /*
   * Vérification indépendante de la ligne réellement persistée.
   */
  const verifiedInteraction =
    await loadBrainCRMInteraction(
      interaction.id,
      opportunityId,
      user.id
    )

  if (!verifiedInteraction?.id) {
    throw new Error(
      "L'interaction a été enregistrée mais sa vérification a échoué."
    )
  }

  const expectedType =
    interactionType === 'call'
      ? 'appel'
      : 'note'

  const expectedChannel =
    interactionType === 'call'
      ? 'telephone'
      : 'crm'

  if (
    String(
      verifiedInteraction.type || ''
    ) !== expectedType ||
    String(
      verifiedInteraction.canal || ''
    ) !== expectedChannel ||
    String(
      verifiedInteraction.contenu || ''
    ).trim() !== summary ||
    Number(
      verifiedInteraction.opportunite_id
    ) !== opportunityId ||
    Number(
      verifiedInteraction.relation_id
    ) !== Number(
      opportunityBefore.relation_id
    )
  ) {
    throw new Error(
      "L'interaction CRM vérifiée ne correspond pas au plan confirmé."
    )
  }

  const opportunityAfter =
    await loadBrainCRMInteractionOpportunity(
      opportunityId,
      user.id
    )

  if (!opportunityAfter?.id) {
    throw new Error(
      "L'opportunité n'a pas pu être relue après l'interaction."
    )
  }

  return {
    actionType:
      'add_crm_interaction',

    status:
      'executed',

    verified:
      true,

    opportunityId,

    interactionType,

    summary,

    interaction:
      verifiedInteraction,

    opportunityBefore,

    opportunityAfter,

    callResult,
  }
}



function validateCreateCRMMeetingPlan(plan) {
  if (
    !plan ||
    plan.actionType !== 'create_crm_meeting' ||
    plan.status !== 'ready_for_confirmation' ||
    plan.ready !== true ||
    plan.confirmationRequired !== true
  ) {
    throw new Error(
      "Le plan Brain n'est pas prêt pour le rendez-vous CRM."
    )
  }

  const opportunityId =
    Number(plan.target?.opportunityId)

  const date =
    String(
      plan.payload?.crmMeetingDate || ''
    ).trim()

  const timeRaw =
    String(
      plan.payload?.crmMeetingTime || ''
    ).trim()

  const time =
    timeRaw || null

  const titleRaw =
    String(
      plan.payload?.crmMeetingTitle || ''
    ).trim()

  const notesRaw =
    String(
      plan.payload?.crmMeetingNotes || ''
    ).trim()

  if (
    !Number.isFinite(opportunityId) ||
    opportunityId <= 0
  ) {
    throw new Error(
      'Opportunité CRM non identifiée pour le rendez-vous.'
    )
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    throw new Error(
      'Date du rendez-vous CRM invalide.'
    )
  }

  if (
    time &&
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
  ) {
    throw new Error(
      'Heure du rendez-vous CRM invalide.'
    )
  }

  return {
    opportunityId,
    date,
    time,
    title:
      titleRaw || null,
    notes:
      notesRaw || null,
  }
}


async function loadBrainCRMMeetingOpportunity(
  opportunityId,
  userId
) {
  const {
    data,
    error,
  } = await supabase
    .from('crm_opportunites')
    .select(
      [
        'id',
        'utilisateur_id',
        'relation_id',
        'qualification',
        'prochaine_action',
        'prochaine_action_at',
      ].join(', ')
    )
    .eq('id', opportunityId)
    .eq('utilisateur_id', userId)
    .maybeSingle()

  if (error) throw error

  return data || null
}


async function loadBrainCRMMeetingEvent(
  opportunityId,
  userId
) {
  const {
    data,
    error,
  } = await supabase
    .from('evenements')
    .select(
      [
        'id',
        'utilisateur_id',
        'crm_opportunite_id',
        'titre',
        'date',
        'heure',
        'duree_minutes',
        'tag',
        'sphere',
        'source',
        'notes',
      ].join(', ')
    )
    .eq('utilisateur_id', userId)
    .eq(
      'crm_opportunite_id',
      opportunityId
    )
    .order('date', {
      ascending: true,
    })
    .order('heure', {
      ascending: true,
    })
    .limit(1)
    .maybeSingle()

  if (error) throw error

  return data || null
}


async function executeCreateCRMMeeting(plan) {
  const {
    opportunityId,
    date,
    time,
    title,
    notes,
  } =
    validateCreateCRMMeetingPlan(plan)

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError) throw authError

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté.'
    )
  }

  const opportunityBefore =
    await loadBrainCRMMeetingOpportunity(
      opportunityId,
      user.id
    )

  if (!opportunityBefore?.id) {
    throw new Error(
      "L'opportunité CRM ciblée est introuvable."
    )
  }

  const eventBefore =
    await loadBrainCRMMeetingEvent(
      opportunityId,
      user.id
    )

  /*
   * Un conflit n'a de sens que si une heure précise
   * a été confirmée.
   *
   * Le rendez-vous CRM de cette même opportunité
   * est exclu afin de permettre sa modification.
   */
  let conflicts = []

  if (time) {
    conflicts =
      await getCalendarConflicts({
        date,
        time,
        durationMinutes: 60,
        excludeOpportunityId:
          opportunityId,
      })

    if (conflicts.length > 0) {
      return {
        actionType:
          'create_crm_meeting',

        status:
          'calendar_conflict',

        verified:
          false,

        opportunityId,

        date,
        time,

        conflicts,

        eventBefore,

        opportunityBefore,
      }
    }
  }

  const effectiveTitle =
    title ||
    'Rendez-vous commercial'

  const summary = [
    eventBefore?.id
      ? 'Rendez-vous commercial mis à jour par Brain.'
      : 'Rendez-vous commercial créé par Brain.',
    `Date : ${date}.`,
    time
      ? `Heure : ${time}.`
      : null,
    `Titre : ${effectiveTitle}.`,
  ]
    .filter(Boolean)
    .join(' ')

  const result =
    await applyCRMBrainMeeting(
      opportunityId,
      {
        date,
        time,
        title,
        notes,
        summary,
      }
    )

  if (
    result?.applied !== true ||
    !result?.event?.id
  ) {
    throw new Error(
      "Le rendez-vous CRM n'a pas été appliqué correctement."
    )
  }

  /*
   * Vérification indépendante de l'événement
   * réellement persisté.
   */
  const verifiedEvent =
    await loadBrainCRMMeetingEvent(
      opportunityId,
      user.id
    )

  if (!verifiedEvent?.id) {
    throw new Error(
      "Le rendez-vous CRM a été appliqué mais sa vérification a échoué."
    )
  }

  const verifiedTime =
    verifiedEvent.heure
      ? String(
          verifiedEvent.heure
        ).slice(0, 5)
      : null

  if (
    Number(
      verifiedEvent.crm_opportunite_id
    ) !== opportunityId ||
    String(
      verifiedEvent.date || ''
    ) !== date ||
    verifiedTime !== time ||
    Number(
      verifiedEvent.duree_minutes
    ) !== 60 ||
    String(
      verifiedEvent.tag || ''
    ) !== 'Rendez-vous' ||
    String(
      verifiedEvent.sphere || ''
    ) !== 'pro' ||
    String(
      verifiedEvent.source || ''
    ) !== 'crm'
  ) {
    throw new Error(
      "Le rendez-vous CRM vérifié ne correspond pas au plan confirmé."
    )
  }

  /*
   * Vérifie aussi qu'aucune donnée de pilotage CRM
   * n'a été modifiée par cette capacité.
   */
  const opportunityAfter =
    await loadBrainCRMMeetingOpportunity(
      opportunityId,
      user.id
    )

  if (!opportunityAfter?.id) {
    throw new Error(
      "L'opportunité CRM n'a pas pu être relue après le rendez-vous."
    )
  }

  if (
    String(
      opportunityAfter.qualification || ''
    ) !==
      String(
        opportunityBefore.qualification || ''
      ) ||
    String(
      opportunityAfter.prochaine_action || ''
    ) !==
      String(
        opportunityBefore.prochaine_action || ''
      ) ||
    String(
      opportunityAfter.prochaine_action_at || ''
    ) !==
      String(
        opportunityBefore.prochaine_action_at || ''
      )
  ) {
    throw new Error(
      "Le rendez-vous CRM a modifié une donnée CRM qu'il ne devait pas modifier."
    )
  }

  return {
    actionType:
      'create_crm_meeting',

    status:
      'executed',

    verified:
      true,

    opportunityId,

    created:
      result.created === true,

    date,
    time,

    event:
      verifiedEvent,

    eventBefore,

    opportunityBefore,

    opportunityAfter,

    result,
  }
}


export async function executeBrainAction({
  plan,
  confirmed = false,
}) {
  if (confirmed !== true) {
    throw new Error(
      "L'action Brain n'a pas été confirmée."
    )
  }

  if (
    plan?.actionType ===
    'attach_catalogue_item_to_opportunity'
  ) {
    return executeAttachCatalogueItem(
      plan
    )
  }

  if (
    plan?.actionType ===
    'set_crm_next_action'
  ) {
    return executeSetCRMNextAction(
      plan
    )
  }

  if (
    plan?.actionType ===
    'create_planning_event'
  ) {
    return executeCreatePlanningEvent(
      plan
    )
  }

  if (
    plan?.actionType ===
    'create_crm_contact'
  ) {
    return executeCreateCRMContact(
      plan
    )
  }

  if (
    plan?.actionType ===
    'update_crm_contact'
  ) {
    return executeUpdateCRMContact(
      plan
    )
  }

  if (
    plan?.actionType ===
    'create_crm_opportunity'
  ) {
    return executeCreateCRMOpportunity(
      plan
    )
  }

  if (
    plan?.actionType ===
    'set_crm_qualification'
  ) {
    return executeSetCRMQualification(
      plan
    )
  }

  if (
    plan?.actionType ===
    'add_crm_interaction'
  ) {
    return executeAddCRMInteraction(
      plan
    )
  }

  if (
    plan?.actionType ===
    'create_crm_meeting'
  ) {
    return executeCreateCRMMeeting(
      plan
    )
  }

  if (
    plan?.actionType !==
    'create_catalogue_item'
  ) {
    throw new Error(
      `Action Brain non exécutable : ${
        plan?.actionType || 'inconnue'
      }`
    )
  }

  const payload =
    validateCreateCataloguePlan(plan)

  const before =
    await loadActiveCatalogue()

  const equivalent =
    findEquivalentCatalogueItem(
      before,
      payload
    )

  if (equivalent) {
    return {
      actionType:
        'create_catalogue_item',
      status: 'already_exists',
      verified: true,
      item: equivalent,
    }
  }

  const created =
    await createCatalogueItem({
      reference: payload.reference,
      nom: payload.nom,
      description: payload.description,
      prix_ht: payload.prixHt,
      taux_tva: payload.tauxTva,
    })

  if (!created?.id) {
    throw new Error(
      "La création n'a retourné aucun identifiant."
    )
  }

  const after =
    await loadActiveCatalogue()

  const verified =
    after.find(
      item =>
        String(item?.id) ===
        String(created.id)
    )

  if (!verified) {
    throw new Error(
      'La prestation a été créée mais sa vérification a échoué.'
    )
  }

  if (
    normalizeText(verified.nom) !==
      normalizeText(payload.nom) ||
    Number(verified.prix_ht) !==
      payload.prixHt ||
    Number(verified.taux_tva) !==
      payload.tauxTva
  ) {
    throw new Error(
      'La prestation vérifiée ne correspond pas au plan confirmé.'
    )
  }

  return {
    actionType:
      'create_catalogue_item',
    status: 'executed',
    verified: true,
    item: verified,
  }
}
