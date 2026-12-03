import { supabase } from '../../services/supabase/client.js'

const OF_ROLES = [
  'administrateur',
  'gestionnaire_administratif',
  'responsable_pedagogique',
  'formateur',
]

function throwIfError(result) {
  if (result.error) throw result.error
  return result.data
}

export async function getOFUser() {
  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  if (!data.user || data.user.is_anonymous) {
    throw new Error('Connecte-toi avec un compte pour accéder à ton organisme de formation.')
  }
  return data.user
}

export async function getOFOrganisation() {
  const user = await getOFUser()
  const membershipsResult = await supabase
    .from('of_organisation_membres')
    .select('organisation_id, role')
    .eq('user_id', user.id)
    .eq('statut', 'actif')
    .order('created_at', { ascending: true })
    .limit(1)

  if (membershipsResult.error) throw membershipsResult.error

  if (membershipsResult.data?.[0]) {
    const membership = membershipsResult.data[0]
    const organisationResult = await supabase
      .from('of_organisations')
      .select('*')
      .eq('id', membership.organisation_id)
      .single()

    if (organisationResult.error) throw organisationResult.error
    return { ...organisationResult.data, role: membership.role }
  }

  const organisationResult = await supabase
    .from('of_organisations')
    .insert({
      owner_id: user.id,
      nom: user.user_metadata?.organisation ||
        user.user_metadata?.full_name ||
        'Mon organisme de formation',
    })
    .select('*')
    .single()

  if (organisationResult.error) throw organisationResult.error
  return { ...organisationResult.data, role: 'administrateur' }
}

export async function loadOFWorkspace() {
  const organisation = await getOFOrganisation()
  const organisationId = organisation.id

  const [formations, sessions, apprenants, inscriptions, dossiers] = await Promise.all([
    supabase.from('of_formations').select('*')
      .eq('organisation_id', organisationId)
      .order('created_at', { ascending: false }),
    supabase.from('of_sessions').select('*')
      .eq('organisation_id', organisationId)
      .order('date_debut', { ascending: true, nullsFirst: false }),
    supabase.from('of_apprenants').select('*')
      .eq('organisation_id', organisationId)
      .order('nom', { ascending: true }),
    supabase.from('of_inscriptions').select('*')
      .eq('organisation_id', organisationId)
      .order('date_inscription', { ascending: false }),
    supabase.from('of_dossiers').select('*')
      .eq('organisation_id', organisationId)
      .order('accepte_at', { ascending: false }),
  ])

  const firstError = [formations, sessions, apprenants, inscriptions, dossiers]
    .find(result => result.error)?.error
  if (firstError) throw firstError

  return {
    organisation,
    formations: formations.data || [],
    sessions: sessions.data || [],
    apprenants: apprenants.data || [],
    inscriptions: inscriptions.data || [],
    dossiers: dossiers.data || [],
  }
}

export async function createOFFormation(organisationId, values) {
  const user = await getOFUser()
  const result = await supabase.from('of_formations').insert({
    organisation_id: organisationId,
    created_by: user.id,
    reference: values.reference || null,
    intitule: values.intitule.trim(),
    description: values.description || null,
    objectifs: values.objectifs || null,
    prerequis: values.prerequis || null,
    public_vise: values.public_vise || null,
    duree_heures: Number(values.duree_heures || 0),
    modalite: values.modalite || 'presentiel',
    prix_ht: Number(values.prix_ht || 0),
    taux_tva: Number(values.taux_tva || 0),
    actif: true,
  }).select('*').single()
  return throwIfError(result)
}

export async function createOFSession(organisationId, values) {
  const user = await getOFUser()
  const result = await supabase.from('of_sessions').insert({
    organisation_id: organisationId,
    created_by: user.id,
    formation_id: values.formation_id,
    reference: values.reference || null,
    date_debut: values.date_debut || null,
    date_fin: values.date_fin || null,
    modalite: values.modalite || 'presentiel',
    lieu: values.lieu || null,
    capacite: values.capacite ? Number(values.capacite) : null,
    formateur_nom: values.formateur_nom || null,
    statut: values.statut || 'planifiee',
  }).select('*').single()
  return throwIfError(result)
}

export async function createOFApprenant(organisationId, values) {
  const result = await supabase.from('of_apprenants').insert({
    organisation_id: organisationId,
    prenom: values.prenom.trim(),
    nom: values.nom.trim(),
    email: values.email || null,
    telephone: values.telephone || null,
    entreprise: values.entreprise || null,
  }).select('*').single()
  return throwIfError(result)
}

export async function createOFInscription(organisationId, values) {
  const result = await supabase.from('of_inscriptions').insert({
    organisation_id: organisationId,
    session_id: values.session_id,
    apprenant_id: values.apprenant_id,
    statut: values.statut || 'preinscrit',
    prix_ht: values.prix_ht === '' ? null : Number(values.prix_ht),
    financeur: values.financeur || null,
  }).select('*').single()
  return throwIfError(result)
}

export { OF_ROLES }
