import {
  supabase,
} from './supabase/client.js'


const BUCKET =
  'document-template-assets'

const MAX_FILE_SIZE =
  5 * 1024 * 1024

const ALLOWED_TYPES =
  new Set([
    'image/png',
    'image/jpeg',
    'image/webp',
  ])


async function getCurrentUser() {
  const {
    data: {
      user,
    },
    error,
  } =
    await supabase.auth
      .getUser()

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


function sanitizeFileName(
  value
) {
  return String(
    value || 'image'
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
    )
}


function validateImage(
  file
) {
  if (!file) {
    throw new Error(
      'Aucun fichier sélectionné'
    )
  }

  if (
    !ALLOWED_TYPES.has(
      file.type
    )
  ) {
    throw new Error(
      'Format non accepté. Utilise une image PNG, JPEG ou WebP.'
    )
  }

  if (
    Number(file.size || 0) >
    MAX_FILE_SIZE
  ) {
    throw new Error(
      'Cette image dépasse la limite de 5 Mo.'
    )
  }
}


function buildPath({
  userId,
  scope,
  scopeId,
  file,
}) {
  const safeName =
    sanitizeFileName(
      file.name
    ) || 'image'

  const safeScope =
    sanitizeFileName(
      scope
    ) || 'general'

  const safeScopeId =
    sanitizeFileName(
      scopeId
    ) || 'shared'

  return [
    userId,
    safeScope,
    safeScopeId,
    `${Date.now()}-${safeName}`,
  ].join('/')
}


export async function uploadDocumentTemplateImage({
  file,
  templateId = null,
} = {}) {
  validateImage(
    file
  )

  const user =
    await getCurrentUser()

  const path =
    buildPath({
      userId:
        user.id,

      scope:
        'templates',

      scopeId:
        templateId ||
        'draft',

      file,
    })

  const {
    error,
  } =
    await supabase.storage
      .from(
        BUCKET
      )
      .upload(
        path,
        file,
        {
          cacheControl:
            '3600',

          upsert:
            false,

          contentType:
            file.type,
        }
      )

  if (error) {
    throw error
  }

  return {
    path,
    name:
      file.name,

    mimeType:
      file.type,

    size:
      file.size,
  }
}


export async function createDocumentAssetSignedUrl(
  path,
  expiresIn = 3600
) {
  if (!path) {
    return null
  }

  const {
    data,
    error,
  } =
    await supabase.storage
      .from(
        BUCKET
      )
      .createSignedUrl(
        path,
        expiresIn
      )

  if (error) {
    throw error
  }

  return (
    data?.signedUrl ||
    null
  )
}


export async function deleteDocumentTemplateAsset(
  path
) {
  if (!path) {
    return
  }

  const {
    error,
  } =
    await supabase.storage
      .from(
        BUCKET
      )
      .remove([
        path,
      ])

  if (error) {
    throw error
  }
}


export async function uploadActivityLogo(
  file
) {
  validateImage(
    file
  )

  const user =
    await getCurrentUser()

  const path =
    buildPath({
      userId:
        user.id,

      scope:
        'activity',

      scopeId:
        'logo',

      file,
    })

  const {
    error:
      uploadError,
  } =
    await supabase.storage
      .from(
        BUCKET
      )
      .upload(
        path,
        file,
        {
          cacheControl:
            '3600',

          upsert:
            false,

          contentType:
            file.type,
        }
      )

  if (uploadError) {
    throw uploadError
  }

  /*
   * On lit l'ancien logo avant la mise à jour.
   * Il ne sera supprimé qu'après succès SQL.
   */
  const {
    data:
      currentSettings,
    error:
      currentError,
  } =
    await supabase
      .from(
        'parametres_activite'
      )
      .select(
        'logo_path'
      )
      .eq(
        'utilisateur_id',
        user.id
      )
      .maybeSingle()

  if (currentError) {
    await supabase.storage
      .from(
        BUCKET
      )
      .remove([
        path,
      ])

    throw currentError
  }

  const previousPath =
    currentSettings?.logo_path ||
    null

  const {
    error:
      saveError,
  } =
    await supabase
      .from(
        'parametres_activite'
      )
      .update({
        logo_path:
          path,

        updated_at:
          new Date()
            .toISOString(),
      })
      .eq(
        'utilisateur_id',
        user.id
      )

  if (saveError) {
    /*
     * Rollback du nouveau fichier :
     * la DB continue de pointer vers
     * l'ancien logo.
     */
    await supabase.storage
      .from(
        BUCKET
      )
      .remove([
        path,
      ])

    throw saveError
  }

  /*
   * L'ancien logo n'est plus référencé.
   * Sa suppression Storage peut donc
   * être tentée sans compromettre
   * le nouveau réglage.
   */
  if (
    previousPath &&
    previousPath !== path
  ) {
    const {
      error:
        cleanupError,
    } =
      await supabase.storage
        .from(
          BUCKET
        )
        .remove([
          previousPath,
        ])

    if (cleanupError) {
      console.warn(
        'Ancien logo non supprimé :',
        cleanupError
      )
    }
  }

  return {
    path,
    signedUrl:
      await createDocumentAssetSignedUrl(
        path
      ),
  }
}


export async function loadActivityLogo() {
  const user =
    await getCurrentUser()

  const {
    data,
    error,
  } =
    await supabase
      .from(
        'parametres_activite'
      )
      .select(
        'logo_path'
      )
      .eq(
        'utilisateur_id',
        user.id
      )
      .maybeSingle()

  if (error) {
    throw error
  }

  const path =
    data?.logo_path ||
    null

  if (!path) {
    return {
      path: null,
      signedUrl: null,
    }
  }

  return {
    path,

    signedUrl:
      await createDocumentAssetSignedUrl(
        path
      ),
  }
}


export async function removeActivityLogo() {
  const user =
    await getCurrentUser()

  const {
    data,
    error:
      readError,
  } =
    await supabase
      .from(
        'parametres_activite'
      )
      .select(
        'logo_path'
      )
      .eq(
        'utilisateur_id',
        user.id
      )
      .maybeSingle()

  if (readError) {
    throw readError
  }

  const path =
    data?.logo_path ||
    null

  if (!path) {
    return
  }

  /*
   * On retire d'abord la référence DB.
   * Ainsi l'application ne conservera
   * jamais un chemin vers un fichier
   * déjà supprimé.
   */
  const {
    error:
      updateError,
  } =
    await supabase
      .from(
        'parametres_activite'
      )
      .update({
        logo_path:
          null,

        updated_at:
          new Date()
            .toISOString(),
      })
      .eq(
        'utilisateur_id',
        user.id
      )

  if (updateError) {
    throw updateError
  }

  const {
    error:
      storageError,
  } =
    await supabase.storage
      .from(
        BUCKET
      )
      .remove([
        path,
      ])

  if (storageError) {
    console.warn(
      'Logo détaché mais fichier Storage non supprimé :',
      storageError
    )
  }
}

/**
 * Upload de l'image utilisée comme signature e-mail.
 *
 * Stockage privé :
 * userId/activity/email-signature/<timestamp>-fichier
 */
export async function uploadEmailSignatureImage(
  file
) {
  validateImage(
    file
  )

  const user =
    await getCurrentUser()

  const path =
    buildPath({
      userId:
        user.id,

      scope:
        'activity',

      scopeId:
        'email-signature',

      file,
    })

  const {
    error:
      uploadError,
  } =
    await supabase.storage
      .from(
        BUCKET
      )
      .upload(
        path,
        file,
        {
          cacheControl:
            '3600',

          upsert:
            false,

          contentType:
            file.type,
        }
      )

  if (uploadError) {
    throw uploadError
  }

  return {
    path,

    name:
      file.name,

    mimeType:
      file.type,

    size:
      file.size,
  }
}


/**
 * URL temporaire permettant l'aperçu privé
 * de la signature dans HB+.
 */
export async function createEmailSignatureSignedUrl(
  path,
  expiresIn = 3600
) {
  return createDocumentAssetSignedUrl(
    path,
    expiresIn
  )
}


/**
 * Suppression du fichier de signature.
 */
export async function deleteEmailSignatureImage(
  path
) {
  return deleteDocumentTemplateAsset(
    path
  )
}

