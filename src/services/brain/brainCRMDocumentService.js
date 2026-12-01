import {
  loadCommercialDocumentsForOpportunity,
  updateCommercialDocumentBusinessStatus,
} from '../commercialDocumentService.js'

import {
  supabase,
} from '../supabase/client.js'


const DOCUMENT_TYPES =
  new Set([
    'quote',
    'contract',
    'mission_letter',
    'commercial_proposal',
    'purchase_order',
    'custom',
  ])


const DOCUMENT_STATUSES =
  new Set([
    'accepted',
    'refused',
    'expired',
  ])


export async function resolveBrainDocumentOpportunity({
  relationId,
  documentType,
}) {
  const normalizedType =
    String(documentType || '').trim()

  if (!relationId) {
    return {
      status: 'missing',
      reason: 'relation_document_manquante',
      opportunityId: null,
      matches: [],
    }
  }

  if (!DOCUMENT_TYPES.has(normalizedType)) {
    return {
      status: 'missing',
      reason: 'type_document_manquant',
      opportunityId: null,
      matches: [],
    }
  }

  const {
    data: opportunities,
    error: opportunitiesError,
  } = await supabase
    .from('crm_opportunites')
    .select('id')
    .eq('relation_id', relationId)

  if (opportunitiesError) {
    throw opportunitiesError
  }

  const opportunityIds =
    (opportunities || [])
      .map(item => Number(item.id))
      .filter(Number.isFinite)

  if (!opportunityIds.length) {
    return {
      status: 'missing',
      reason: 'aucune_opportunite_relation',
      opportunityId: null,
      matches: [],
    }
  }

  const {
    data: documents,
    error: documentsError,
  } = await supabase
    .from('commercial_documents')
    .select(
      [
        'id',
        'opportunite_id',
        'document_type',
        'titre',
        'file_name',
        'commercial_status',
        'statut',
        'created_at',
      ].join(',')
    )
    .in(
      'opportunite_id',
      opportunityIds
    )
    .eq(
      'document_type',
      normalizedType
    )
    .neq(
      'statut',
      'cancelled'
    )

  if (documentsError) {
    throw documentsError
  }

  const matchingOpportunityIds =
    [
      ...new Set(
        (documents || [])
          .map(
            document =>
              Number(document.opportunite_id)
          )
          .filter(Number.isFinite)
      ),
    ]

  if (!matchingOpportunityIds.length) {
    return {
      status: 'missing',
      reason:
        'aucune_opportunite_avec_document_compatible',
      opportunityId: null,
      matches: [],
    }
  }

  if (matchingOpportunityIds.length > 1) {
    return {
      status: 'ambiguous',
      reason:
        'plusieurs_opportunites_avec_document_compatible',
      opportunityId: null,
      matches: matchingOpportunityIds,
    }
  }

  return {
    status: 'resolved',
    reason: null,
    opportunityId:
      matchingOpportunityIds[0],
    matches:
      matchingOpportunityIds,
  }
}


export async function resolveBrainCommercialDocument({
  opportunityId,
  documentType,
}) {
  if (!opportunityId) {
    return {
      status: 'missing',
      reason: 'opportunite_document_manquante',
      matches: [],
    }
  }

  const normalizedType =
    String(documentType || '').trim()

  if (!DOCUMENT_TYPES.has(normalizedType)) {
    return {
      status: 'missing',
      reason: 'type_document_manquant',
      matches: [],
    }
  }

  const documents =
    await loadCommercialDocumentsForOpportunity(
      opportunityId
    )


  const matches =
    documents.filter(
      document =>
        document.document_type === normalizedType &&
        document.statut !== 'cancelled'
    )


  if (matches.length === 0) {
    return {
      status: 'missing',
      reason: 'document_introuvable',
      matches: [],
    }
  }

  if (matches.length > 1) {
    return {
      status: 'ambiguous',
      reason: 'plusieurs_documents_compatibles',
      matches: matches.map(
        document => ({
          id: document.id,
          title:
            document.titre ||
            document.file_name ||
            'Document',
          createdAt:
            document.created_at ||
            null,
          commercialStatus:
            document.commercial_status ||
            'pending',
        })
      ),
    }
  }

  return {
    status: 'resolved',
    reason: null,
    document: matches[0],
    matches: [matches[0]],
  }
}


export async function applyBrainCommercialDocumentStatus({
  document,
  commercialStatus,
}) {
  const normalizedStatus =
    String(commercialStatus || '').trim()

  if (!document?.id) {
    throw new Error(
      'Document commercial requis'
    )
  }

  if (!DOCUMENT_STATUSES.has(normalizedStatus)) {
    throw new Error(
      'Statut commercial documentaire invalide'
    )
  }

  if (
    document.commercial_status ===
    normalizedStatus
  ) {
    return {
      applied: false,
      reason: 'document_status_already_applied',
      document,
    }
  }

  const updated =
    await updateCommercialDocumentBusinessStatus(
      document.id,
      normalizedStatus
    )

  return {
    applied: true,
    reason: null,
    document: updated,
  }
}
