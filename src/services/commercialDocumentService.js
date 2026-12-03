import { supabase } from './supabase/client.js'
import { loadActivitySettings } from './activitySettingsService.js'

import {
  buildSellerSnapshot,
  buildClientSnapshot,
} from './documentSnapshotService.js'

import {
  renderCommercialDocumentTemplate,
} from './commercialDocumentRenderer.js'


export const COMMERCIAL_DOCUMENT_BUSINESS_STATUS =
  Object.freeze({
    PENDING:
      'pending',

    ACCEPTED:
      'accepted',

    REFUSED:
      'refused',

    EXPIRED:
      'expired',
  })


export const COMMERCIAL_DOCUMENT_TYPES =
  Object.freeze({
    QUOTE:
      'quote',

    CONTRACT:
      'contract',

    MISSION_LETTER:
      'mission_letter',

    COMMERCIAL_PROPOSAL:
      'commercial_proposal',

    PURCHASE_ORDER:
      'purchase_order',

    CUSTOM:
      'custom',

    TRAINING_CONVENTION:
      'training_convention',

    TRAINING_CONTRACT:
      'training_contract',

    TRAINING_PROGRAM:
      'training_program',
  })


export async function updateCommercialDocumentBusinessStatus(
  documentId,
  commercialStatus
) {
  const user =
    await getCommercialDocumentUser()

  const allowed =
    Object.values(
      COMMERCIAL_DOCUMENT_BUSINESS_STATUS
    )

  if (!allowed.includes(commercialStatus)) {
    throw new Error(
      'Statut commercial du document invalide'
    )
  }

  const { data, error } =
    await supabase
      .from('commercial_documents')
      .update({
        commercial_status:
          commercialStatus,
      })
      .eq(
        'id',
        documentId
      )
      .eq(
        'utilisateur_id',
        user.id
      )
      .select('*')
      .single()

  if (error) {
    throw error
  }

  return data
}


async function getCommercialDocumentUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error) {
    throw error
  }

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté'
    )
  }

  return user
}


function cleanText(value) {
  return String(value ?? '').trim()
}


function buildCommercialSnapshot(
  opportunity,
  relation
) {
  return {
    opportunity_id:
      opportunity.id,

    relation_id:
      opportunity.relation_id,

    entreprise:
      cleanText(
        relation?.entreprise
      ),

    ville:
      cleanText(
        relation?.ville
      ),

    departement:
      cleanText(
        relation?.departement
      ),

    secteur:
      cleanText(
        relation?.secteur
      ),

    prestation:
      cleanText(
        opportunity.prestation
      ),

    montant:
      opportunity.montant == null
        ? null
        : Number(
            opportunity.montant
          ),

    qualification:
      cleanText(
        opportunity.qualification
      ),
  }
}


function buildProjectSnapshot(project) {
  if (!project) {
    return null
  }

  return {
    project_id:
      project.id,

    nom:
      cleanText(
        project.nom
      ),

    description:
      cleanText(
        project.description
      ),

    date_debut:
      project.date_debut ||
      null,

    deadline:
      project.deadline ||
      null,

    statut:
      cleanText(
        project.statut
      ),
  }
}


export async function loadDocumentTemplates({
  activeOnly = true,
  documentType = null,
} = {}) {
  const user =
    await getCommercialDocumentUser()

  let query =
    supabase
      .from('document_templates')
      .select('*')
      .eq(
        'utilisateur_id',
        user.id
      )
      .order(
        'created_at',
        {
          ascending: false,
        }
      )

  if (activeOnly) {
    query =
      query.eq(
        'actif',
        true
      )
  }

  if (documentType) {
    query =
      query.eq(
        'document_type',
        documentType
      )
  }

  const {
    data,
    error,
  } = await query

  if (error) {
    throw error
  }

  return data || []
}


export async function createDocumentTemplate({
  name,
  documentType =
    COMMERCIAL_DOCUMENT_TYPES.CUSTOM,
  contentTemplate = '',
  contentRich = null,
  pageSettings = null,
  headerRich = null,
  footerRich = null,
  active = true,
  parentTemplateId = null,
}) {
  const user =
    await getCommercialDocumentUser()

  const cleanedName =
    cleanText(name)

  if (!cleanedName) {
    throw new Error(
      'Le nom du modèle est obligatoire'
    )
  }

  const {
    data,
    error,
  } = await supabase
    .from('document_templates')
    .insert({
      utilisateur_id:
        user.id,

      nom:
        cleanedName,

      document_type:
        documentType,

      content_template:
        String(
          contentTemplate ?? ''
        ),

      content_rich:
        contentRich ?? null,

      ...(pageSettings != null
        ? {
            page_settings:
              pageSettings,
          }
        : {}),

      header_rich:
        headerRich ?? null,

      footer_rich:
        footerRich ?? null,

      actif:
        Boolean(active),

      parent_template_id:
        parentTemplateId || null,
    })
    .select('*')
    .single()

  if (error) {
    throw error
  }

  return data
}


export async function duplicateDocumentTemplate(
  template
) {
  if (!template?.id) {
    throw new Error(
      'Modèle à dupliquer introuvable'
    )
  }

  /*
   * Une copie reste rattachée au modèle racine.
   * Si on duplique déjà une copie, on ne crée donc
   * pas une arborescence infinie copie -> copie.
   */
  const rootTemplateId =
    template.parent_template_id ||
    template.id

  return createDocumentTemplate({
    name:
      `${cleanText(template.nom) || 'Modèle'} - copie`,

    documentType:
      template.document_type ||
      COMMERCIAL_DOCUMENT_TYPES.CUSTOM,

    contentTemplate:
      template.content_template ||
      '',

    contentRich:
      template.content_rich ??
      null,

    pageSettings:
      template.page_settings ??
      null,

    headerRich:
      template.header_rich ??
      null,

    footerRich:
      template.footer_rich ??
      null,

    active:
      template.actif !== false,

    parentTemplateId:
      rootTemplateId,
  })
}


export async function updateDocumentTemplate(
  templateId,
  changes = {}
) {
  const user =
    await getCommercialDocumentUser()

  const payload = {
    updated_at:
      new Date()
        .toISOString(),
  }

  if (
    Object.prototype.hasOwnProperty.call(
      changes,
      'name'
    )
  ) {
    const cleanedName =
      cleanText(
        changes.name
      )

    if (!cleanedName) {
      throw new Error(
        'Le nom du modèle est obligatoire'
      )
    }

    payload.nom =
      cleanedName
  }

  if (
    Object.prototype.hasOwnProperty.call(
      changes,
      'documentType'
    )
  ) {
    payload.document_type =
      changes.documentType
  }

  if (
    Object.prototype.hasOwnProperty.call(
      changes,
      'contentTemplate'
    )
  ) {
    payload.content_template =
      String(
        changes.contentTemplate ?? ''
      )
  }

  if (
    Object.prototype.hasOwnProperty.call(
      changes,
      'contentRich'
    )
  ) {
    payload.content_rich =
      changes.contentRich ?? null
  }

  if (
    Object.prototype.hasOwnProperty.call(
      changes,
      'pageSettings'
    )
  ) {
    payload.page_settings =
      changes.pageSettings
  }


  if (
    Object.prototype.hasOwnProperty.call(
      changes,
      'headerRich'
    )
  ) {
    payload.header_rich =
      changes.headerRich ?? null
  }


  if (
    Object.prototype.hasOwnProperty.call(
      changes,
      'footerRich'
    )
  ) {
    payload.footer_rich =
      changes.footerRich ?? null
  }


  if (
    Object.prototype.hasOwnProperty.call(
      changes,
      'active'
    )
  ) {
    payload.actif =
      Boolean(
        changes.active
      )
  }

  const {
    data,
    error,
  } = await supabase
    .from('document_templates')
    .update(
      payload
    )
    .eq(
      'id',
      templateId
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .select('*')
    .single()

  if (error) {
    throw error
  }

  return data
}


export async function deleteDocumentTemplate(
  templateId
) {
  const user =
    await getCommercialDocumentUser()

  const {
    error,
  } = await supabase
    .from('document_templates')
    .delete()
    .eq(
      'id',
      templateId
    )
    .eq(
      'utilisateur_id',
      user.id
    )

  if (error) {
    throw error
  }

  return true
}


export async function loadCommercialDocumentsForOpportunity(
  opportunityId
) {
  const user =
    await getCommercialDocumentUser()

  const {
    data,
    error,
  } = await supabase
    .from('commercial_documents')
    .select('*')
    .eq(
      'utilisateur_id',
      user.id
    )
    .eq(
      'opportunite_id',
      opportunityId
    )
    .order(
      'created_at',
      {
        ascending: false,
      }
    )

  if (error) {
    throw error
  }

  return data || []
}


export async function createCommercialDocumentFromTemplate({
  opportunityId,
  templateId,
  projectId = null,
  title = null,
}) {
  const user =
    await getCommercialDocumentUser()

  const {
    data: opportunity,
    error: opportunityError,
  } = await supabase
    .from('crm_opportunites')
    .select(
      [
        'id',
        'utilisateur_id',
        'relation_id',
        'prestation',
        'montant',
        'qualification',
      ].join(',')
    )
    .eq(
      'id',
      opportunityId
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (opportunityError) {
    throw opportunityError
  }

  const {
    data: relation,
    error: relationError,
  } = await supabase
    .from('crm_relations')
    .select(
      [
        'id',
        'utilisateur_id',
        'contact_id',
        'entreprise',
        'ville',
        'departement',
        'secteur',
      ].join(',')
    )
    .eq(
      'id',
      opportunity.relation_id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (relationError) {
    throw relationError
  }

  if (!relation?.contact_id) {
    throw new Error(
      'Cette opportunité ne possède aucun contact'
    )
  }

  const {
    data: contact,
    error: contactError,
  } = await supabase
    .from('contacts')
    .select(
      [
        'id',
        'prenom',
        'nom',
        'categorie',
        'email',
        'telephone',
      ].join(',')
    )
    .eq(
      'id',
      relation.contact_id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (contactError) {
    throw contactError
  }

  const {
    data: template,
    error: templateError,
  } = await supabase
    .from('document_templates')
    .select('*')
    .eq(
      'id',
      templateId
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (templateError) {
    throw templateError
  }

  let project = null

  if (projectId != null) {
    const {
      data,
      error,
    } = await supabase
      .from('projets')
      .select(
        [
          'id',
          'utilisateur_id',
          'nom',
          'description',
          'date_debut',
          'deadline',
          'statut',
          'crm_opportunite_id',
        ].join(',')
      )
      .eq(
        'id',
        projectId
      )
      .eq(
        'utilisateur_id',
        user.id
      )
      .single()

    if (error) {
      throw error
    }

    if (
      data.crm_opportunite_id == null
    ) {
      throw new Error(
        'Ce projet n’est pas rattaché à ce dossier CRM'
      )
    }

    if (
      Number(
        data.crm_opportunite_id
      ) !== Number(
        opportunity.id
      )
    ) {
      throw new Error(
        'Ce projet appartient à un autre dossier CRM'
      )
    }

    project =
      data
  }

  const { data: ofProspectDetails, error: ofProspectDetailsError } =
    await supabase.from('of_opportunite_details').select('*')
      .eq('opportunite_id', opportunity.id)
      .eq('utilisateur_id', user.id)
      .maybeSingle()

  if (ofProspectDetailsError) throw ofProspectDetailsError

  let ofSessionSnapshot = null
  if (ofProspectDetails?.session_id) {
    const { data: session, error: sessionError } = await supabase
      .from('of_sessions')
      .select('reference, date_debut, date_fin, modalite, lieu, formation:of_formations(intitule)')
      .eq('id', ofProspectDetails.session_id)
      .single()
    if (sessionError) throw sessionError
    ofSessionSnapshot = session
  }

  const settings =
    await loadActivitySettings()

  const sellerSnapshot =
    buildSellerSnapshot(
      settings
    )

  const clientSnapshot =
    buildClientSnapshot(
      contact
    )

  const commercialSnapshot = {
    ...buildCommercialSnapshot(opportunity, relation),
    of_prospect: ofProspectDetails || null,
    of_session: ofSessionSnapshot,
  }

  const projectSnapshot =
    buildProjectSnapshot(
      project
    )

  const contentSnapshot =
    renderCommercialDocumentTemplate(
      template.content_template,
      {
        seller:
          sellerSnapshot,

        client:
          clientSnapshot,

        commercial:
          commercialSnapshot,

        project:
          projectSnapshot,

        ofProspect:
          ofProspectDetails || {},

        ofSession:
          ofSessionSnapshot || {},
      }
    )

  const effectiveTitle =
    cleanText(title) ||
    cleanText(template.nom)

  if (!effectiveTitle) {
    throw new Error(
      'Le titre du document est obligatoire'
    )
  }

  const now =
    new Date()
      .toISOString()

  const {
    data,
    error,
  } = await supabase
    .from('commercial_documents')
    .insert({
      utilisateur_id:
        user.id,

      opportunite_id:
        opportunity.id,

      projet_id:
        project?.id ||
        null,

      template_id:
        template.id,

      document_type:
        template.document_type,

      titre:
        effectiveTitle,

      statut:
        'draft',

      seller_snapshot:
        sellerSnapshot,

      client_snapshot:
        clientSnapshot,

      commercial_snapshot:
        commercialSnapshot,

      project_snapshot:
        projectSnapshot,

      content_snapshot:
        contentSnapshot,

      metadata: {
        source:
          'document_template',

        template_name:
          template.nom,
      },

      generated_at:
        now,

      updated_at:
        now,
    })
    .select('*')
    .single()

  if (error) {
    throw error
  }

  return data
}


// ============================================================
// DOCUMENTS CRM IMPORTES
// ============================================================

const COMMERCIAL_DOCUMENT_BUCKET =
  'documents-projets'

const COMMERCIAL_DOCUMENT_SIGNED_URL_DURATION =
  60 * 60

const COMMERCIAL_DOCUMENT_MAX_FILE_SIZE =
  20 * 1024 * 1024

const COMMERCIAL_DOCUMENT_ALLOWED_MIME_TYPES =
  new Set([
    'application/pdf',

    'application/msword',

    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',

    'image/png',
    'image/jpeg',
    'image/webp',
  ])


function sanitizeCommercialDocumentFileName(
  value
) {
  return String(
    value || 'document'
  )
    .normalize('NFD')
    .replace(
      /[\u0300-\u036f]/g,
      ''
    )
    .replace(
      /[^a-zA-Z0-9._-]+/g,
      '-'
    )
    .replace(
      /-+/g,
      '-'
    )
    .replace(
      /^-|-$/g,
      ''
    ) || 'document'
}


function validateCommercialDocumentFile(
  file
) {
  if (!file) {
    throw new Error(
      'Sélectionne un fichier'
    )
  }

  if (
    Number(file.size || 0) <= 0
  ) {
    throw new Error(
      'Le fichier est vide'
    )
  }

  if (
    Number(file.size) >
    COMMERCIAL_DOCUMENT_MAX_FILE_SIZE
  ) {
    throw new Error(
      'Le fichier dépasse la limite de 20 Mo'
    )
  }

  const mimeType =
    cleanText(file.type)

  if (
    mimeType &&
    !COMMERCIAL_DOCUMENT_ALLOWED_MIME_TYPES.has(
      mimeType
    )
  ) {
    throw new Error(
      'Format non pris en charge. Utilise un PDF, Word ou une image.'
    )
  }
}


async function assertOwnedCommercialOpportunity({
  opportunityId,
  userId,
}) {
  const {
    data,
    error,
  } = await supabase
    .from('crm_opportunites')
    .select(
      [
        'id',
        'utilisateur_id',
      ].join(',')
    )
    .eq(
      'id',
      opportunityId
    )
    .eq(
      'utilisateur_id',
      userId
    )
    .single()

  if (error) {
    throw error
  }

  return data
}


export async function uploadCommercialDocument({
  opportunityId,
  file,
  title = null,
  documentType =
    COMMERCIAL_DOCUMENT_TYPES.CONTRACT,
}) {
  const user =
    await getCommercialDocumentUser()

  if (opportunityId == null) {
    throw new Error(
      'Dossier CRM manquant'
    )
  }

  validateCommercialDocumentFile(
    file
  )

  await assertOwnedCommercialOpportunity({
    opportunityId,
    userId: user.id,
  })

  const originalFileName =
    cleanText(file.name) ||
    'document'

  const safeFileName =
    sanitizeCommercialDocumentFileName(
      originalFileName
    )

  const storagePath =
    `${user.id}/crm/${opportunityId}/${Date.now()}-${safeFileName}`

  const {
    error: uploadError,
  } = await supabase.storage
    .from(
      COMMERCIAL_DOCUMENT_BUCKET
    )
    .upload(
      storagePath,
      file,
      {
        cacheControl: '3600',
        upsert: false,
        contentType:
          cleanText(file.type) ||
          undefined,
      }
    )

  if (uploadError) {
    throw uploadError
  }

  const cleanedTitle =
    cleanText(title) ||
    originalFileName

  const mimeType =
    cleanText(file.type) ||
    null

  try {
    const {
      data,
      error,
    } = await supabase
      .from(
        'commercial_documents'
      )
      .insert({
        utilisateur_id:
          user.id,

        opportunite_id:
          opportunityId,

        template_id:
          null,

        document_type:
          documentType,

        titre:
          cleanedTitle,

        statut:
          'finalized',

        source_type:
          'uploaded',

        storage_path:
          storagePath,

        file_name:
          originalFileName,

        mime_type:
          mimeType,

        file_size:
          Number(file.size),

        seller_snapshot:
          {},

        client_snapshot:
          {},

        commercial_snapshot:
          {
            opportunity_id:
              opportunityId,
          },

        project_snapshot:
          null,

        content_snapshot:
          '',

        metadata:
          {
            uploaded_at:
              new Date()
                .toISOString(),
          },
      })
      .select('*')
      .single()

    if (error) {
      throw error
    }

    return data
  } catch (error) {
    const {
      error:
        rollbackError,
    } = await supabase.storage
      .from(
        COMMERCIAL_DOCUMENT_BUCKET
      )
      .remove([
        storagePath,
      ])

    if (rollbackError) {
      console.error(
        'Impossible de rollback le fichier CRM après échec SQL:',
        rollbackError
      )
    }

    throw error
  }
}


export async function createCommercialDocumentSignedUrl(
  documentOrPath
) {
  const user =
    await getCommercialDocumentUser()

  let storagePath = null

  if (
    typeof documentOrPath ===
    'string'
  ) {
    storagePath =
      cleanText(
        documentOrPath
      )
  } else {
    const document =
      documentOrPath

    if (
      document?.source_type !==
      'uploaded'
    ) {
      throw new Error(
        'Ce document ne possède pas de fichier importé'
      )
    }

    if (
      document?.utilisateur_id &&
      document.utilisateur_id !==
        user.id
    ) {
      throw new Error(
        'Document non autorisé'
      )
    }

    storagePath =
      cleanText(
        document?.storage_path
      )
  }

  if (!storagePath) {
    throw new Error(
      'Fichier du document introuvable'
    )
  }

  const expectedPrefix =
    `${user.id}/`

  if (
    !storagePath.startsWith(
      expectedPrefix
    )
  ) {
    throw new Error(
      'Document non autorisé'
    )
  }

  const {
    data,
    error,
  } = await supabase.storage
    .from(
      COMMERCIAL_DOCUMENT_BUCKET
    )
    .createSignedUrl(
      storagePath,
      COMMERCIAL_DOCUMENT_SIGNED_URL_DURATION
    )

  if (error) {
    throw error
  }

  if (!data?.signedUrl) {
    throw new Error(
      'Impossible de générer le lien du document'
    )
  }

  return data.signedUrl
}



export async function downloadUploadedCommercialDocumentFile(
  documentId
) {
  const user =
    await getCommercialDocumentUser()

  const {
    data: document,
    error: readError,
  } = await supabase
    .from('commercial_documents')
    .select(
      [
        'id',
        'utilisateur_id',
        'source_type',
        'storage_path',
        'file_name',
        'titre',
        'mime_type',
      ].join(',')
    )
    .eq(
      'id',
      documentId
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .maybeSingle()

  if (readError) {
    throw readError
  }

  if (!document) {
    throw new Error(
      'Document introuvable'
    )
  }

  if (
    document.source_type !==
    'uploaded'
  ) {
    throw new Error(
      'Ce document ne possède pas de fichier importé'
    )
  }

  const storagePath =
    cleanText(
      document.storage_path
    )

  if (!storagePath) {
    throw new Error(
      'Fichier du document introuvable'
    )
  }

  const expectedPrefix =
    `${user.id}/`

  if (
    !storagePath.startsWith(
      expectedPrefix
    )
  ) {
    throw new Error(
      'Document non autorisé'
    )
  }

  const {
    data: blob,
    error: downloadError,
  } = await supabase.storage
    .from(
      COMMERCIAL_DOCUMENT_BUCKET
    )
    .download(
      storagePath
    )

  if (downloadError) {
    throw downloadError
  }

  if (!blob) {
    throw new Error(
      'Téléchargement du fichier impossible'
    )
  }

  return {
    blob,
    fileName:
      cleanText(
        document.file_name
      ) ||
      cleanText(
        document.titre
      ) ||
      'document',
  }
}


export async function sendUploadedCommercialDocumentEmail(
  documentId,
  {
    subject,
    message,
  } = {}
) {
  if (!documentId) {
    throw new Error(
      'Identifiant du document manquant'
    )
  }

  const cleanMessage =
    String(
      message || ''
    ).trim()

  if (!cleanMessage) {
    throw new Error(
      'Le message de l’email est vide.'
    )
  }

  const {
    data,
    error,
  } =
    await supabase.functions
      .invoke(
        'send-crm-document-email',
        {
          body: {
            document_id:
              Number(
                documentId
              ),

            subject:
              String(
                subject || ''
              ).trim(),

            message:
              cleanMessage,
          },
        }
      )

  if (error) {
    let finalMessage =
      error?.message ||
      'Le document n’a pas pu être envoyé.'

    try {
      const context =
        error?.context

      if (
        context &&
        typeof context.json ===
          'function'
      ) {
        const payload =
          await context.json()

        finalMessage =
          payload?.error ||
          payload?.message ||
          finalMessage
      }
    } catch {}

    throw new Error(
      finalMessage
    )
  }

  if (!data?.success) {
    throw new Error(
      data?.error ||
      'Le document n’a pas pu être envoyé.'
    )
  }

  return data
}


export async function deleteUploadedCommercialDocument(
  documentId
) {
  const user =
    await getCommercialDocumentUser()

  const {
    data: document,
    error: readError,
  } = await supabase
    .from(
      'commercial_documents'
    )
    .select(
      [
        'id',
        'utilisateur_id',
        'source_type',
        'storage_path',
      ].join(',')
    )
    .eq(
      'id',
      documentId
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .maybeSingle()

  if (readError) {
    throw readError
  }

  if (!document) {
    throw new Error(
      'Document introuvable'
    )
  }

  if (
    document.source_type !==
    'uploaded'
  ) {
    throw new Error(
      'Seuls les documents importés peuvent être supprimés ici'
    )
  }

  const storagePath =
    cleanText(
      document.storage_path
    )

  /*
   * On supprime d'abord la ligne métier.
   *
   * Si Storage échoue ensuite, le fichier devient
   * éventuellement orphelin mais aucune fiche CRM
   * ne pointe vers un fichier inexistant.
   *
   * C'est préférable à l'inverse pour l'intégrité
   * visible du dossier.
   */
  const {
    error: deleteError,
  } = await supabase
    .from(
      'commercial_documents'
    )
    .delete()
    .eq(
      'id',
      document.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )

  if (deleteError) {
    throw deleteError
  }

  if (storagePath) {
    const {
      error: storageError,
    } = await supabase.storage
      .from(
        COMMERCIAL_DOCUMENT_BUCKET
      )
      .remove([
        storagePath,
      ])

    if (storageError) {
      console.error(
        'Document CRM supprimé mais fichier Storage orphelin:',
        storageError
      )

      return {
        deleted: true,
        storageDeleted: false,
      }
    }
  }

  return {
    deleted: true,
    storageDeleted: true,
  }
}
