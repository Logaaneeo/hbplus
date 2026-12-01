import { supabase } from './supabase/client.js'


export const BRAIN_PREPARED_ACTION_TYPES =
  Object.freeze({
    EMAIL: 'email',
    MEETING: 'meeting',
    CRM_UPDATE: 'crm_update',
    DOCUMENT: 'document',
    PROJECT_ACTION: 'project_action',
    WEB_RESEARCH: 'web_research',
  })


export const BRAIN_PREPARED_ACTION_STATUSES =
  Object.freeze({
    PREPARED: 'prepared',
    APPROVED: 'approved',
    EXECUTING: 'executing',
    EXECUTED: 'executed',
    CANCELLED: 'cancelled',
    OBSOLETE: 'obsolete',
    FAILED: 'failed',
  })


const ALLOWED_ACTION_TYPES =
  new Set(
    Object.values(
      BRAIN_PREPARED_ACTION_TYPES
    )
  )


function normalizePreparedActionRow(row) {
  if (!row) return null

  return {
    id: row.id,
    userId: row.utilisateur_id,
    relationId:
      row.relation_id ?? null,
    opportunityId:
      row.opportunite_id ?? null,
    projectId:
      row.projet_id ?? null,
    actionType:
      row.action_type,
    title:
      row.title || '',
    rationale:
      row.rationale || '',
    payload:
      row.payload || {},
    context:
      row.context || {},
    status:
      row.status,
    preparedAt:
      row.prepared_at || null,
    approvedAt:
      row.approved_at || null,
    executedAt:
      row.executed_at || null,
    cancelledAt:
      row.cancelled_at || null,
    failedAt:
      row.failed_at || null,
    executionProof:
      row.execution_proof || null,
    result:
      row.result || null,
    errorMessage:
      row.error_message || null,
    createdAt:
      row.created_at || null,
    updatedAt:
      row.updated_at || null,
  }
}


function normalizeActionType(value) {
  const actionType =
    String(value || '')
      .trim()

  if (
    !ALLOWED_ACTION_TYPES.has(
      actionType
    )
  ) {
    throw new Error(
      `Type d’action Brain invalide : ${
        actionType || '(vide)'
      }`
    )
  }

  return actionType
}


export async function createCRMPreparedAction({
  opportunityId,
  actionType,
  title,
  rationale = '',
  payload = {},
  context = {},
  triggerKey = null,
}) {
  if (opportunityId == null) {
    throw new Error(
      'Opportunité CRM manquante pour préparer l’action Brain.'
    )
  }

  const normalizedTitle =
    String(title || '')
      .trim()

  if (!normalizedTitle) {
    throw new Error(
      'Titre manquant pour préparer l’action Brain.'
    )
  }

  const normalizedActionType =
    normalizeActionType(
      actionType
    )

  if (
    payload == null ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw new Error(
      'Payload Brain invalide.'
    )
  }

  if (
    context == null ||
    typeof context !== 'object' ||
    Array.isArray(context)
  ) {
    throw new Error(
      'Contexte Brain invalide.'
    )
  }

  const {
    data,
    error,
  } = await supabase.rpc(
    'create_crm_brain_prepared_action',
    {
      p_opportunity_id:
        opportunityId,
      p_action_type:
        normalizedActionType,
      p_title:
        normalizedTitle,
      p_rationale:
        String(
          rationale || ''
        ).trim() || null,
      p_payload:
        payload,
      p_context:
        context,
      p_trigger_key:
        String(
          triggerKey || ''
        ).trim() || null,
    }
  )

  if (error) {
    console.error(
      '[HB+] Préparation action Brain CRM impossible :',
      error
    )

    throw error
  }

  if (!data?.action?.id) {
    throw new Error(
      'L’action préparée par Brain n’a pas été retournée par le serveur.'
    )
  }

  return {
    action:
      normalizePreparedActionRow(
        data.action
      ),
    applied:
      data.applied === true,
    reason:
      data.reason || null,
  }
}



export async function createPreparedAction({
  utilisateurId,
  relationId = null,
  opportunityId = null,
  projectId = null,
  actionType,
  title,
  rationale = '',
  payload = {},
  context = {},
}) {
  if (!utilisateurId) {
    throw new Error(
      'Utilisateur manquant pour préparer l’action Brain.'
    )
  }

  const normalizedTitle =
    String(title || '')
      .trim()

  if (!normalizedTitle) {
    throw new Error(
      'Titre manquant pour préparer l’action Brain.'
    )
  }

  const normalizedActionType =
    normalizeActionType(
      actionType
    )

  if (
    payload == null ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  ) {
    throw new Error(
      'Payload Brain invalide.'
    )
  }

  if (
    context == null ||
    typeof context !== 'object' ||
    Array.isArray(context)
  ) {
    throw new Error(
      'Contexte Brain invalide.'
    )
  }

  const {
    data,
    error,
  } = await supabase
    .from(
      'brain_prepared_actions'
    )
    .insert({
      utilisateur_id:
        utilisateurId,
      relation_id:
        relationId,
      opportunite_id:
        opportunityId,
      projet_id:
        projectId,
      action_type:
        normalizedActionType,
      title:
        normalizedTitle,
      rationale:
        String(
          rationale || ''
        ).trim() || null,
      payload,
      context,
    })
    .select('*')
    .single()

  if (error) {
    console.error(
      '[HB+] Préparation action Brain impossible :',
      error
    )

    throw error
  }

  const action =
    normalizePreparedActionRow(
      data
    )

  if (!action?.id) {
    throw new Error(
      'L’action préparée par Brain n’a pas été retournée par le serveur.'
    )
  }

  return action
}


export async function getPreparedActions({
  utilisateurId,
  statuses = [
    BRAIN_PREPARED_ACTION_STATUSES
      .PREPARED,
    BRAIN_PREPARED_ACTION_STATUSES
      .APPROVED,
  ],
  source = null,
} = {}) {
  if (!utilisateurId) {
    return []
  }

  let query =
    supabase
      .from(
        'brain_prepared_actions'
      )
      .select('*')
      .eq(
        'utilisateur_id',
        utilisateurId
      )
      .order(
        'prepared_at',
        {
          ascending: false,
        }
      )

  if (
    Array.isArray(statuses) &&
    statuses.length > 0
  ) {
    query =
      query.in(
        'status',
        statuses
      )
  }

  const normalizedSource =
    String(
      source || ''
    ).trim()

  if (normalizedSource) {
    query =
      query.eq(
        'context->>source',
        normalizedSource
      )
  }

  const {
    data,
    error,
  } = await query

  if (error) {
    console.error(
      '[HB+] Chargement actions préparées Brain impossible :',
      error
    )

    throw error
  }

  return (data || [])
    .map(
      normalizePreparedActionRow
    )
    .filter(Boolean)
}


export async function approvePreparedAction(
  actionId
) {
  if (!actionId) {
    throw new Error(
      'Action Brain manquante pour validation.'
    )
  }

  const {
    data,
    error,
  } = await supabase.rpc(
    'approve_brain_prepared_action',
    {
      p_action_id:
        actionId,
    }
  )

  if (error) {
    console.error(
      '[HB+] Validation action Brain impossible :',
      error
    )

    throw error
  }

  if (!data?.action?.id) {
    throw new Error(
      'L’action Brain validée n’a pas été retournée par le serveur.'
    )
  }

  return {
    action:
      normalizePreparedActionRow(
        data.action
      ),
    applied:
      data.applied === true,
    reason:
      data.reason || null,
  }
}


export async function executePreparedEmail(
  actionId
) {
  if (!actionId) {
    throw new Error(
      'Action Brain manquante pour exécution.'
    )
  }

  const {
    data,
    error,
  } =
    await supabase.functions.invoke(
      'execute-brain-prepared-email',
      {
        body: {
          action_id:
            actionId,
        },
      }
    )

  if (error) {
    console.error(
      '[HB+] Exécution email Brain impossible :',
      error
    )

    throw error
  }

  if (
    data?.success === true &&
    data.executionState === 'uncertain'
  ) {
    return {
      success: true,
      stateUpdated: false,
      executionState: 'uncertain',
      provider:
        data.provider || null,
      messageId:
        data.messageId || null,
      recipient:
        data.recipient || null,
      actionId:
        data.actionId || actionId,
      opportunityId:
        data.opportunityId ?? null,
      warning:
        data.warning ||
        'L’envoi a peut-être été effectué, mais son état n’a pas pu être confirmé. Ne pas renvoyer automatiquement.',
    }
  }

  if (
    !data?.success ||
    data.executionState !==
      BRAIN_PREPARED_ACTION_STATUSES.EXECUTED ||
    data.stateUpdated !== true
  ) {
    throw new Error(
      data?.error ||
      'L’email Brain n’a pas été exécuté.'
    )
  }

  return {
    success: true,
    stateUpdated: true,
    executionState:
      data.executionState,
    crmStateUpdated:
      data.crmStateUpdated === true,
    crmSync:
      data.crmSync || null,
    provider:
      data.provider || null,
    messageId:
      data.messageId || null,
    recipient:
      data.recipient || null,
    actionId:
      data.actionId || actionId,
    opportunityId:
      data.opportunityId ?? null,
    warning:
      data.warning || null,
  }
}
