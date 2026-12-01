import { supabase } from './supabase/client.js'


export const EMAIL_TEMPLATE_USAGES = Object.freeze({
  GENERIC: 'generic',
  QUOTE_SEND: 'quote_send',
  QUOTE_FOLLOWUP: 'quote_followup',
  INVOICE_SEND: 'invoice_send',
  CREDIT_NOTE_SEND: 'credit_note_send',
})


const ALLOWED_USAGES =
  new Set(
    Object.values(
      EMAIL_TEMPLATE_USAGES
    )
  )


function normalizeUsage(value) {
  const usage =
    String(value || '')
      .trim()

  if (!ALLOWED_USAGES.has(usage)) {
    throw new Error(
      `Usage de modèle email invalide : ${usage || '(vide)'}`
    )
  }

  return usage
}


function normalizeTemplateRow(row) {
  if (!row) return null

  return {
    id: row.id,
    userId: row.utilisateur_id,
    name: row.nom || '',
    usage: row.usage || 'generic',
    subjectTemplate:
      row.subject_template || '',
    bodyTemplate:
      row.body_template || '',
    active:
      row.actif !== false,
    isDefault:
      row.is_default === true,
    createdAt:
      row.created_at || null,
    updatedAt:
      row.updated_at || null,
  }
}


export async function loadEmailTemplates({
  usage = null,
  activeOnly = true,
} = {}) {
  let query =
    supabase
      .from('email_templates')
      .select(`
        id,
        utilisateur_id,
        nom,
        usage,
        subject_template,
        body_template,
        actif,
        is_default,
        created_at,
        updated_at
      `)
      .order('nom', {
        ascending: true,
      })

  if (usage) {
    query =
      query.eq(
        'usage',
        normalizeUsage(usage)
      )
  }

  if (activeOnly) {
    query =
      query.eq(
        'actif',
        true
      )
  }

  const {
    data,
    error,
  } = await query

  if (error) {
    throw error
  }

  return (data || [])
    .map(normalizeTemplateRow)
}



export async function loadDefaultEmailTemplate({
  usage,
} = {}) {
  const cleanUsage =
    normalizeUsage(usage)

  const {
    data,
    error,
  } =
    await supabase
      .from('email_templates')
      .select(`
        id,
        utilisateur_id,
        nom,
        usage,
        subject_template,
        body_template,
        actif,
        is_default,
        created_at,
        updated_at
      `)
      .eq(
        'usage',
        cleanUsage
      )
      .eq(
        'actif',
        true
      )
      .eq(
        'is_default',
        true
      )
      .maybeSingle()

  if (error) {
    throw error
  }

  return normalizeTemplateRow(data)
}


export async function createEmailTemplate({
  userId,
  name,
  usage,
  subjectTemplate = '',
  bodyTemplate = '',
  active = true,
}) {
  const cleanName =
    String(name || '')
      .trim()

  if (!userId) {
    throw new Error(
      'Utilisateur requis.'
    )
  }

  if (!cleanName) {
    throw new Error(
      'Le nom du modèle est requis.'
    )
  }

  const cleanUsage =
    normalizeUsage(usage)

  const {
    data,
    error,
  } =
    await supabase
      .from('email_templates')
      .insert({
        utilisateur_id: userId,
        nom: cleanName,
        usage: cleanUsage,
        subject_template:
          String(
            subjectTemplate || ''
          ),
        body_template:
          String(
            bodyTemplate || ''
          ),
        actif:
          Boolean(active),
      })
      .select()
      .single()

  if (error) {
    throw error
  }

  return normalizeTemplateRow(data)
}


export async function updateEmailTemplate(
  templateId,
  changes = {}
) {
  if (!templateId) {
    throw new Error(
      'Modèle email requis.'
    )
  }

  const payload = {}

  if ('name' in changes) {
    const cleanName =
      String(changes.name || '')
        .trim()

    if (!cleanName) {
      throw new Error(
        'Le nom du modèle est requis.'
      )
    }

    payload.nom =
      cleanName
  }

  if ('usage' in changes) {
    payload.usage =
      normalizeUsage(
        changes.usage
      )
  }

  if ('subjectTemplate' in changes) {
    payload.subject_template =
      String(
        changes.subjectTemplate || ''
      )
  }

  if ('bodyTemplate' in changes) {
    payload.body_template =
      String(
        changes.bodyTemplate || ''
      )
  }

  if ('active' in changes) {
    payload.actif =
      Boolean(
        changes.active
      )
  }

  payload.updated_at =
    new Date().toISOString()

  const {
    data,
    error,
  } =
    await supabase
      .from('email_templates')
      .update(payload)
      .eq('id', templateId)
      .select()
      .single()

  if (error) {
    throw error
  }

  return normalizeTemplateRow(data)
}


export async function setEmailTemplateDefault(
  templateId
) {
  if (!templateId) {
    throw new Error(
      'Modèle email requis.'
    )
  }

  const {
    data,
    error,
  } =
    await supabase.rpc(
      'set_email_template_default',
      {
        p_template_id:
          templateId,
      }
    )

  if (error) {
    throw error
  }

  return normalizeTemplateRow(
    data
  )
}


export async function deleteEmailTemplate(
  templateId
) {
  if (!templateId) {
    throw new Error(
      'Modèle email requis.'
    )
  }

  const {
    error,
  } =
    await supabase
      .from('email_templates')
      .delete()
      .eq('id', templateId)

  if (error) {
    throw error
  }

  return {
    ok: true,
  }
}


export {
  renderEmailTemplate,
} from './emailTemplateRenderer.js'
