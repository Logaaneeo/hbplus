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
  await getOFUser()
  const result = await supabase.rpc('of_get_or_create_organisation')
  if (result.error) throw result.error
  if (!result.data?.id) {
    throw new Error('Impossible de récupérer votre organisme de formation.')
  }
  return result.data
}

export async function loadOFWorkspace() {
  const organisation = await getOFOrganisation()
  const organisationId = organisation.id

  const [formations, sessions, apprenants, inscriptions, dossiers, contacts, auditEvents, relations, invoices, payments, dossierDocuments, dossierBeneficiaries] = await Promise.all([
    supabase.from('of_formations').select('*')
      .eq('organisation_id', organisationId)
      .order('created_at', { ascending: false }),
    supabase.from('of_sessions').select('*')
      .eq('organisation_id', organisationId)
      .order('date_debut', { ascending: true, nullsFirst: false }),
    supabase.from('of_apprenants').select('*, contact:contacts(id, prenom, nom, email, telephone)')
      .eq('organisation_id', organisationId)
      .order('nom', { ascending: true }),
    supabase.from('of_inscriptions').select('*')
      .eq('organisation_id', organisationId)
      .order('date_inscription', { ascending: false }),
    supabase.from('of_dossiers').select('*')
      .eq('organisation_id', organisationId)
      .order('accepte_at', { ascending: false }),
    supabase.from('contacts').select('id, prenom, nom, email, telephone, categorie')
      .eq('utilisateur_id', (await getOFUser()).id)
      .order('nom', { ascending: true }),
    supabase.from('of_audit_events').select('id, entity_table, entity_id, action, actor_user_id, occurred_at')
      .eq('organisation_id', organisationId)
      .order('occurred_at', { ascending: false })
      .limit(100),
    supabase.from('crm_relations').select('id, contact_id, entreprise').eq('utilisateur_id', (await getOFUser()).id),
    supabase.from('crm_factures').select('*').eq('utilisateur_id', (await getOFUser()).id).order('created_at', { ascending: false }),
    supabase.from('crm_facture_paiements').select('*').eq('utilisateur_id', (await getOFUser()).id).order('date_paiement', { ascending: false }),
    supabase.from('of_dossier_documents').select('*').eq('organisation_id', organisationId).order('created_at', { ascending: false }),
    supabase.from('of_dossier_beneficiaires').select('*').eq('organisation_id', organisationId),
  ])

  const firstError = [formations, sessions, apprenants, inscriptions, dossiers, contacts, auditEvents, relations, invoices, payments, dossierDocuments, dossierBeneficiaries]
    .find(result => result.error)?.error
  if (firstError) throw firstError

  return {
    organisation,
    formations: formations.data || [],
    sessions: sessions.data || [],
    apprenants: (apprenants.data || []).map(item => ({ ...item, prenom: (item.contact && item.contact.prenom) || item.prenom, nom: (item.contact && item.contact.nom) || item.nom, email: (item.contact && item.contact.email) || item.email, telephone: (item.contact && item.contact.telephone) || item.telephone })),
    contacts: contacts.data || [],
    auditEvents: auditEvents.data || [],
    inscriptions: inscriptions.data || [],
    dossiers: dossiers.data || [],
    invoices: invoices.data || [],
    invoicePayments: payments.data || [],
    dossierDocuments: dossierDocuments.data || [],
    dossierBeneficiaries: dossierBeneficiaries.data || [],
    relationByContactId: Object.fromEntries((relations.data || []).map(item => [String(item.contact_id), item])),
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
  const user = await getOFUser()
  let contactId = values.contact_id || null
  let person = null

  if (contactId) {
    const lookup = await supabase.from('contacts')
      .select('id, prenom, nom, email, telephone')
      .eq('id', contactId)
      .eq('utilisateur_id', user.id)
      .single()
    person = throwIfError(lookup)
  } else {
    const createdContact = await supabase.from('contacts').insert({
      utilisateur_id: user.id,
      prenom: values.prenom.trim(),
      nom: values.nom.trim(),
      categorie: 'Professionnel',
      email: values.email || '',
      telephone: values.telephone || '',
      notes: 'Contact créé depuis le répertoire des apprenants OF.',
    }).select('id, prenom, nom, email, telephone').single()
    person = throwIfError(createdContact)
    contactId = person.id
  }

  const existing = await supabase.from('of_apprenants').select('id')
    .eq('organisation_id', organisationId)
    .eq('contact_id', contactId)
    .maybeSingle()
  if (existing.error) throw existing.error
  if (existing.data) throw new Error('Ce contact est déjà enregistré comme apprenant dans votre organisme.')

  const result = await supabase.from('of_apprenants').insert({
    organisation_id: organisationId,
    contact_id: contactId,
    prenom: person.prenom,
    nom: person.nom,
    email: person.email || null,
    telephone: person.telephone || null,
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


export async function uploadOFDossierDocument(organisationId, apprenantId, file, categorie = 'autre') {
  const user = await getOFUser()
  if (!file) throw new Error('Sélectionne un fichier.')
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = user.id + '/of/' + apprenantId + '/' + crypto.randomUUID() + '-' + safeName
  const uploaded = await supabase.storage.from('documents-projets').upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false })
  if (uploaded.error) throw uploaded.error
  const saved = await supabase.from('of_dossier_documents').insert({ organisation_id: organisationId, apprenant_id: apprenantId, categorie, nom_fichier: file.name, chemin_stockage: path, type_mime: file.type || null, taille_octets: file.size || null, ajoute_par: user.id }).select('*').single()
  if (saved.error) { await supabase.storage.from('documents-projets').remove([path]); throw saved.error }
  return saved.data
}

export async function getOFDossierDocumentUrl(path) {
  const result = await supabase.storage.from('documents-projets').createSignedUrl(path, 300)
  if (result.error) throw result.error
  return result.data.signedUrl
}


export async function linkOFDossierToLearner(organisationId, dossierId, apprenantId) {
  const existing = await supabase.from('of_dossier_beneficiaires').select('id').eq('organisation_id', organisationId).eq('dossier_id', dossierId).eq('apprenant_id', apprenantId).maybeSingle()
  if (existing.error) throw existing.error
  if (existing.data) return existing.data
  const result = await supabase.from('of_dossier_beneficiaires').insert({ organisation_id: organisationId, dossier_id: dossierId, apprenant_id: apprenantId, statut: 'a_valider' }).select('*').single()
  return throwIfError(result)
}

export { OF_ROLES }
