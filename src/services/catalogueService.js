import { supabase } from './supabase/client.js'


async function getCatalogueUser() {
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

  return user
}


export async function loadCatalogue() {
  const user =
    await getCatalogueUser()

  const {
    data,
    error,
  } = await supabase
    .from('crm_catalogue')
    .select('*')
    .eq(
      'utilisateur_id',
      user.id
    )
    .eq(
      'archive',
      false
    )
    .order(
      'created_at',
      { ascending: true }
    )

  if (error) throw error

  return data || []
}


/**
 * Catalogue réellement proposé dans HB+.
 *
 * Contrat :
 * - actif = true
 * - archive = false
 *
 * À utiliser dans les sélecteurs de prestations,
 * missions, devis, factures, etc.
 */
export async function loadActiveCatalogue() {
  const user =
    await getCatalogueUser()

  const {
    data,
    error,
  } = await supabase
    .from('crm_catalogue')
    .select('*')
    .eq(
      'utilisateur_id',
      user.id
    )
    .eq(
      'actif',
      true
    )
    .eq(
      'archive',
      false
    )
    .order(
      'created_at',
      { ascending: true }
    )

  if (error) throw error

  return data || []
}


/**
 * Produits archivés.
 *
 * Ils restent en base pour préserver tout l'historique
 * commercial et documentaire.
 */
export async function loadArchivedCatalogue() {
  const user =
    await getCatalogueUser()

  const {
    data,
    error,
  } = await supabase
    .from('crm_catalogue')
    .select('*')
    .eq(
      'utilisateur_id',
      user.id
    )
    .eq(
      'archive',
      true
    )
    .order(
      'updated_at',
      { ascending: false }
    )

  if (error) throw error

  return data || []
}


export async function createCatalogueItem({
  reference = '',
  nom,
  description = '',
  prix_ht = 0,
  taux_tva = 20,
}) {
  const user =
    await getCatalogueUser()

  const cleanName =
    String(nom || '').trim()

  if (!cleanName) {
    throw new Error(
      'Le nom de la prestation est obligatoire.'
    )
  }

  const price =
    Number(prix_ht)

  const vat =
    Number(taux_tva)

  if (
    !Number.isFinite(price) ||
    price < 0
  ) {
    throw new Error(
      'Le prix HT est invalide.'
    )
  }

  if (
    !Number.isFinite(vat) ||
    vat < 0
  ) {
    throw new Error(
      'Le taux de TVA est invalide.'
    )
  }

  const {
    data,
    error,
  } = await supabase
    .from('crm_catalogue')
    .insert({
      utilisateur_id:
        user.id,

      reference:
        String(reference || '')
          .trim()
          .toUpperCase() || null,

      nom:
        cleanName,

      description:
        String(
          description || ''
        ).trim() || null,

      prix_ht:
        price,

      taux_tva:
        vat,

      actif:
        true,
    })
    .select()
    .single()

  if (error) throw error

  return data
}


export async function updateCatalogueItem(
  id,
  changes = {}
) {
  const user =
    await getCatalogueUser()

  if (!id) {
    throw new Error(
      'Prestation introuvable.'
    )
  }

  const payload = {}

  if (
    Object.prototype
      .hasOwnProperty.call(
        changes,
        'reference'
      )
  ) {
    payload.reference =
      String(
        changes.reference || ''
      )
        .trim()
        .toUpperCase() || null
  }

  if (
    Object.prototype
      .hasOwnProperty.call(
        changes,
        'nom'
      )
  ) {
    const cleanName =
      String(
        changes.nom || ''
      ).trim()

    if (!cleanName) {
      throw new Error(
        'Le nom de la prestation est obligatoire.'
      )
    }

    payload.nom =
      cleanName
  }

  if (
    Object.prototype
      .hasOwnProperty.call(
        changes,
        'description'
      )
  ) {
    payload.description =
      String(
        changes.description ||
        ''
      ).trim() || null
  }

  if (
    Object.prototype
      .hasOwnProperty.call(
        changes,
        'prix_ht'
      )
  ) {
    const price =
      Number(
        changes.prix_ht
      )

    if (
      !Number.isFinite(price) ||
      price < 0
    ) {
      throw new Error(
        'Le prix HT est invalide.'
      )
    }

    payload.prix_ht =
      price
  }

  if (
    Object.prototype
      .hasOwnProperty.call(
        changes,
        'taux_tva'
      )
  ) {
    const vat =
      Number(
        changes.taux_tva
      )

    if (
      !Number.isFinite(vat) ||
      vat < 0
    ) {
      throw new Error(
        'Le taux de TVA est invalide.'
      )
    }

    payload.taux_tva =
      vat
  }

  if (
    Object.prototype
      .hasOwnProperty.call(
        changes,
        'actif'
      )
  ) {
    payload.actif =
      Boolean(
        changes.actif
      )
  }

  if (
    Object.prototype
      .hasOwnProperty.call(
        changes,
        'archive'
      )
  ) {
    payload.archive =
      Boolean(
        changes.archive
      )
  }

  const {
    data,
    error,
  } = await supabase
    .from('crm_catalogue')
    .update(payload)
    .eq(
      'id',
      id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .select()
    .single()

  if (error) throw error

  return data
}
