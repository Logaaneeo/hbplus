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
  const [formations, sessions] = await Promise.all([
    supabase.from('of_formations').select('*')
      .eq('organisation_id', organisationId)
      .order('created_at', { ascending: false }),
    supabase.from('of_sessions').select('*')
      .eq('organisation_id', organisationId)
      .order('date_debut', { ascending: true, nullsFirst: false }),
  ])
  const error = [formations, sessions].find(result => result.error)?.error
  if (error) throw error
  return {
    organisation,
    formations: formations.data || [],
    sessions: sessions.data || [],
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


export async function loadOFProspectDetails(opportuniteId) {
  const [organisation, user] = await Promise.all([getOFOrganisation(), getOFUser()])
  const [details, sessions, interactions, inscriptions, assignedProspects] = await Promise.all([
    supabase.from('of_opportunite_details').select('*')
      .eq('organisation_id', organisation.id)
      .eq('opportunite_id', opportuniteId)
      .maybeSingle(),
    supabase.from('of_sessions').select('id, reference, formation_id, date_debut, date_fin, modalite, lieu, capacite, statut, formation:of_formations!of_sessions_formation_id_fkey(intitule)')
      .eq('organisation_id', organisation.id)
      .in('statut', ['planifiee', 'ouverte', 'en_cours'])
      .order('date_debut', { ascending: true, nullsFirst: false }),
    supabase.from('crm_interactions').select('canal, interaction_at')
      .eq('utilisateur_id', user.id)
      .eq('opportunite_id', opportuniteId)
      .eq('type', 'creation')
      .order('interaction_at', { ascending: false })
      .limit(1),
    supabase.from('of_inscriptions').select('session_id, statut')
      .eq('organisation_id', organisation.id)
      .neq('statut', 'annulee'),
    supabase.from('of_opportunite_details').select('session_id, opportunite_id, opportunity:crm_opportunites(qualification)')
      .eq('organisation_id', organisation.id)
      .not('session_id', 'is', null),
  ])
  const error = [details, sessions, interactions, inscriptions, assignedProspects].find(item => item.error)?.error
  if (error) throw error
  const allowedOrigins = ['internet', 'email', 'telephone', 'recommandation', 'reseau', 'manual']
  const fallbackOrigin = allowedOrigins.includes(interactions.data?.[0]?.canal) ? interactions.data[0].canal : 'manual'
  return {
    organisation,
    details: details.data || {
      opportunite_id: opportuniteId,
      contact_id: null,
      origine_contact: fallbackOrigin,
      financement_type: 'a_definir',
      financement_statut: 'a_etudier',
      modalite_souhaitee: 'indifferent',
    },
    sessions: (sessions.data || []).map(session => {
      const enrolled = (inscriptions.data || []).filter(item => item.session_id === session.id).length
      const prospects = (assignedProspects.data || []).filter(item => item.session_id === session.id && item.opportunite_id !== opportuniteId && item.opportunity?.qualification !== 'archive').length
      const placesPrises = enrolled + prospects
      return { ...session, places_prises: placesPrises, places_restantes: session.capacite == null ? null : Math.max(0, session.capacite - placesPrises) }
    }),
  }
}

export async function saveOFProspectDetails(values) {
  const [organisation, user] = await Promise.all([getOFOrganisation(), getOFUser()])
  const payload = {
    organisation_id: organisation.id,
    utilisateur_id: user.id,
    opportunite_id: values.opportunite_id,
    contact_id: values.contact_id,
    origine_contact: values.origine_contact || 'manual',
    date_demande: values.date_demande || new Date().toISOString().slice(0, 10),
    prenom: values.prenom?.trim() || null,
    nom: values.nom?.trim() || null,
    type_client: values.type_client || null,
    date_naissance: values.date_naissance || null,
    adresse: values.adresse || null,
    code_postal: values.code_postal || null,
    ville: values.ville || null,
    pays: values.pays || null,
    raison_sociale: values.raison_sociale || null,
    siret: values.siret || null,
    payeur_nom: values.payeur_nom || null,
    payeur_email: values.payeur_email || null,
    payeur_adresse: values.payeur_adresse || null,
    formation_souhaitee: values.formation_souhaitee || null,
    objectifs: values.objectifs || null,
    statut_professionnel: values.statut_professionnel || null,
    fonction: values.fonction || null,
    employeur: values.employeur || null,
    niveau_initial: values.niveau_initial || null,
    prerequis_notes: values.prerequis_notes || null,
    modalite_souhaitee: values.modalite_souhaitee || 'indifferent',
    periode_souhaitee: values.periode_souhaitee || null,
    financement_type: values.financement_type || 'a_definir',
    financeur: values.financeur || null,
    financement_statut: values.financement_statut || 'a_etudier',
    payeur_snapshot: values.payeur_snapshot || {},
    session_id: values.session_id || null,
    notes: values.notes || null,
  }
  const result = await supabase.from('of_opportunite_details')
    .upsert(payload, { onConflict: 'opportunite_id' })
    .select('*')
    .single()
  return throwIfError(result)
}


/**
 * Charge le dossier administratif créé par le trigger à l'acceptation du devis.
 * La fiche apprenant réutilise le contact CRM d'origine : aucune seconde identité.
 */
export async function loadOFLearnerDossier(opportuniteId, contactId, entreprise = null) {
  const organisation = await getOFOrganisation()
  const organisationId = organisation.id
  const dossierResult = await supabase.from('of_dossiers')
    .select('id, numero_devis, accepte_at, statut, payeur_snapshot, devis_snapshot, created_at')
    .eq('organisation_id', organisationId)
    .eq('opportunite_id', opportuniteId)
    .order('accepte_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (dossierResult.error) throw dossierResult.error
  if (!dossierResult.data) return null

  const dossier = dossierResult.data
  const [linesResult, linksResult] = await Promise.all([
    supabase.from('of_dossier_lignes').select('id, position, description, quantite, unite, montant_ht, montant_ttc')
      .eq('organisation_id', organisationId).eq('dossier_id', dossier.id).order('position'),
    supabase.from('of_dossier_beneficiaires').select('id, apprenant_id, statut')
      .eq('organisation_id', organisationId).eq('dossier_id', dossier.id),
  ])
  if (linesResult.error) throw linesResult.error
  if (linksResult.error) throw linksResult.error

  let learnerId = linksResult.data?.find(item => item.apprenant_id)?.apprenant_id || null
  if (!learnerId && contactId) {
    const existingLearner = await supabase.from('of_apprenants').select('id')
      .eq('organisation_id', organisationId).eq('contact_id', contactId).maybeSingle()
    if (existingLearner.error) throw existingLearner.error
    if (existingLearner.data?.id) {
      learnerId = existingLearner.data.id
    } else {
      const learner = await createOFApprenant(organisationId, {
        contact_id: contactId,
        entreprise,
      })
      learnerId = learner.id
    }
    await linkOFDossierToLearner(organisationId, dossier.id, learnerId)
  }

  let learner = null
  let documents = []
  let inscriptions = []
  if (learnerId) {
    const [learnerResult, docsResult, enrolmentsResult] = await Promise.all([
      supabase.from('of_apprenants').select('id, contact_id, prenom, nom, email, telephone, entreprise')
        .eq('organisation_id', organisationId).eq('id', learnerId).single(),
      supabase.from('of_dossier_documents').select('id, categorie, nom_fichier, chemin_stockage, type_mime, taille_octets, created_at')
        .eq('organisation_id', organisationId).eq('apprenant_id', learnerId).order('created_at', { ascending: false }),
      supabase.from('of_inscriptions').select('id, session_id, statut, prix_ht, financeur, date_inscription')
        .eq('organisation_id', organisationId).eq('apprenant_id', learnerId).order('date_inscription', { ascending: false }),
    ])
    const loadError = [learnerResult, docsResult, enrolmentsResult].find(item => item.error)?.error
    if (loadError) throw loadError
    learner = learnerResult.data
    documents = docsResult.data || []
    const enrolmentRows = enrolmentsResult.data || []
    if (enrolmentRows.length) {
      const sessionIds = [...new Set(enrolmentRows.map(item => item.session_id))]
      const sessionsResult = await supabase.from('of_sessions')
        .select('id, reference, formation_id, date_debut, date_fin, statut, formation:of_formations!of_sessions_formation_id_fkey(intitule)')
        .eq('organisation_id', organisationId).in('id', sessionIds)
      if (sessionsResult.error) throw sessionsResult.error
      const sessionsById = new Map((sessionsResult.data || []).map(item => [item.id, item]))
      inscriptions = enrolmentRows.map(item => ({ ...item, session: sessionsById.get(item.session_id) || null }))
    }
  }

  return {
    organisationId,
    dossier,
    lines: linesResult.data || [],
    learner,
    documents,
    inscriptions,
    beneficiaryLinks: linksResult.data || [],
  }
}
