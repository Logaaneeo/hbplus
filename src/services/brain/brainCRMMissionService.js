import {
  loadActiveCatalogue,
  createCatalogueItem,
} from '../catalogueService.js'

import {
  replaceCRMOpportunityMissions,
} from '../../features/crm/crmService.js'

import { supabase } from '../supabase/client.js'


function normalize(value = '') {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}


function words(value = '') {
  return normalize(value)
    .split(/\s+/)
    .filter(Boolean)
}


function catalogueLabel(item) {
  return (
    String(item?.nom || '').trim() ||
    String(item?.reference || '').trim() ||
    'Prestation'
  )
}


function missionSnapshot(item, priceHt = null) {
  return {
    catalogId: item.id,
    reference:
      String(item.reference || '')
        .trim()
        .toUpperCase(),

    name:
      String(item.nom || '').trim(),

    description:
      String(item.description || '').trim(),

    quantity: 1,
    unit: '',

    priceHt:
      priceHt != null &&
      Number.isFinite(Number(priceHt))
        ? Number(priceHt)
        : Number(item.prix_ht || 0),

    vatRate:
      Number(item.taux_tva || 0),
  }
}


async function loadExistingMissions(opportunityId) {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError) throw userError

  if (!user?.id) {
    throw new Error('Utilisateur non connecté')
  }

  const { data, error } = await supabase
    .from('crm_opportunite_lignes')
    .select('*')
    .eq('utilisateur_id', user.id)
    .eq('opportunite_id', opportunityId)
    .order('position', { ascending: true })
    .order('id', { ascending: true })

  if (error) throw error

  return (data || []).map(line => ({
    catalogId: line.catalogue_id,
    reference: line.reference || '',
    name: line.nom || '',
    description: line.description || '',
    quantity: Number(line.quantite || 1),
    unit: line.unite || '',
    priceHt: Number(line.prix_unitaire_ht || 0),
    vatRate: Number(line.taux_tva || 0),
  }))
}


export async function resolveBrainMission(
  requestedName
) {
  const requested =
    normalize(requestedName)

  if (!requested) {
    return {
      status: 'none',
      requestedName: null,
      matches: [],
    }
  }

  const catalogue =
    await loadActiveCatalogue()

  const exact =
    catalogue.filter(item => {
      const name =
        normalize(item.nom)

      const reference =
        normalize(item.reference)

      return (
        name === requested ||
        (
          reference &&
          reference === requested
        )
      )
    })

  if (exact.length === 1) {
    return {
      status: 'resolved',
      requestedName,
      item: exact[0],
      matches: exact,
    }
  }

  if (exact.length > 1) {
    return {
      status: 'ambiguous',
      requestedName,
      matches: exact,
    }
  }

  const requestedWords =
    words(requestedName)

  const plausible =
    catalogue.filter(item => {
      const candidateWords =
        words(
          `${item.reference || ''} ${item.nom || ''}`
        )

      if (
        !requestedWords.length ||
        !candidateWords.length
      ) {
        return false
      }

      return requestedWords.every(word =>
        candidateWords.includes(word)
      )
    })

  if (plausible.length === 1) {
    return {
      status: 'ambiguous',
      requestedName,
      matches: plausible,
    }
  }

  if (plausible.length > 1) {
    return {
      status: 'ambiguous',
      requestedName,
      matches: plausible,
    }
  }

  return {
    status: 'missing',
    requestedName,
    matches: [],
  }
}


export async function attachBrainMission({
  opportunityId,
  item,
  opportunityPriceHt = null,
}) {
  if (!opportunityId || !item?.id) {
    throw new Error(
      'Mission ou opportunité introuvable.'
    )
  }

  const existing =
    await loadExistingMissions(opportunityId)

  const alreadyExists =
    existing.some(
      line =>
        Number(line.catalogId) ===
        Number(item.id)
    )

  const nextMission =
    missionSnapshot(
      item,
      opportunityPriceHt
    )

  const next =
    alreadyExists
      ? existing.map(line =>
          Number(line.catalogId) ===
          Number(item.id)
            ? {
                ...line,
                ...nextMission,
                quantity:
                  Number(line.quantity || 1),
              }
            : line
        )
      : [
          ...existing,
          nextMission,
        ]

  await replaceCRMOpportunityMissions(
    opportunityId,
    next
  )

  return {
    item,
    mission: nextMission,
    alreadyExists,
  }
}


export async function createAndAttachBrainMission({
  opportunityId,
  requestedName,
  opportunityPriceHt = null,
}) {
  const item =
    await createCatalogueItem({
      reference: '',
      nom: requestedName,
      description: '',
      prix_ht: 0,
      taux_tva: 20,
    })

  await attachBrainMission({
    opportunityId,
    item,
    opportunityPriceHt,
  })

  return item
}


export function describeMissionChoices(matches = []) {
  return matches
    .map(
      (item, index) =>
        `${index + 1}. ${catalogueLabel(item)}${
          item.reference
            ? ` (${item.reference})`
            : ''
        }`
    )
    .join('\n')
}
