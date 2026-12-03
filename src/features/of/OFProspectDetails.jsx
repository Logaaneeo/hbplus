import { useEffect, useMemo, useState } from 'react'
import { loadOFProspectDetails, saveOFProspectDetails, loadOFLearnerDossier, uploadOFDossierDocument, getOFDossierDocumentUrl, createOFInscription } from './ofService.js'

const EMPTY = {
  origine_contact: 'manual', type_client: 'particulier', date_naissance: '',
  adresse: '', code_postal: '', ville: '', pays: 'France', raison_sociale: '',
  siret: '', payeur_nom: '', payeur_email: '', payeur_adresse: '',
  date_demande: new Date().toISOString().slice(0, 10), formation_souhaitee: '',
  objectifs: '', statut_professionnel: '', fonction: '', employeur: '',
  niveau_initial: '', prerequis_notes: '', modalite_souhaitee: 'indifferent',
  periode_souhaitee: '', financement_type: 'a_definir', financeur: '',
  financement_statut: 'a_etudier', session_id: '', notes: '',
}
const ORIGINS = [['internet','Site internet'],['email','E-mail'],['telephone','Téléphone'],['recommandation','Recommandation'],['reseau','Réseau'],['manual','Saisie manuelle']]
const FINANCING = { a_definir:'À définir', personnel:'Autofinancement', employeur:'Employeur', opco:'OPCO', cpf:'CPF', france_travail:'France Travail', autre:'Autre' }
const FINANCING_STATUS = { a_etudier:'À étudier', a_demander:'À demander', en_attente:'En attente', accepte:'Accepté', refuse:'Refusé', sans_objet:'Sans objet' }

function Field({ label, hint, wide = false, children }) {
  return <label className={wide ? 'of-prospect-field is-wide' : 'of-prospect-field'}>
    <span className="of-prospect-field-label">{label}</span>{children}
    {hint && <small className="of-prospect-field-hint">{hint}</small>}
  </label>
}
function SectionHeading({ number, title, description, status }) {
  return <div className="of-prospect-section-heading">
    <span className="of-prospect-section-number">{number}</span>
    <div className="of-prospect-section-copy"><h3>{title}</h3><p>{description}</p></div>
    {status && <span className="of-prospect-section-status">{status}</span>}
  </div>
}

export default function OFProspectDetails({ opportunityId, contactId, invoices = [], history = [] }) {
  const [form, setForm] = useState(EMPTY)
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [hasSaved, setHasSaved] = useState(false)
  const [learnerDossier, setLearnerDossier] = useState(null)
  const [dossierError, setDossierError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [documentCategory, setDocumentCategory] = useState('autre')
  const [enrolling, setEnrolling] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    loadOFProspectDetails(opportunityId)
      .then(async ({ details, sessions: availableSessions }) => {
        if (!active) return
        setForm({ ...EMPTY, ...details, session_id: details.session_id || '' })
        setSessions(availableSessions)
        setHasSaved(Boolean(details.id))
        const acceptedDossier = await loadOFLearnerDossier(opportunityId, contactId, details.raison_sociale || details.employeur || null)
        if (active) setLearnerDossier(acceptedDossier)
      })
      .catch(err => { if (active) setError(err.message || 'Impossible de charger le dossier prospect.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [opportunityId])

  function update(name, value) {
    setForm(current => ({ ...current, [name]: value }))
    setNotice('')
  }


  async function refreshLearnerDossier() {
    setLearnerDossier(await loadOFLearnerDossier(opportunityId, contactId, form.raison_sociale || form.employeur || null))
  }

  async function handleDocumentUpload(event) {
    const file = event.target.files?.[0]
    if (!file || !learnerDossier?.learner?.id) return
    setUploading(true)
    setDossierError('')
    try {
      await uploadOFDossierDocument(learnerDossier.organisationId, learnerDossier.learner.id, file, documentCategory)
      await refreshLearnerDossier()
      event.target.value = ''
    } catch (err) {
      setDossierError(err.message || 'Impossible d’ajouter ce document.')
    } finally {
      setUploading(false)
    }
  }

  async function openDossierDocument(path) {
    try {
      const url = await getOFDossierDocumentUrl(path)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setDossierError(err.message || 'Impossible d’ouvrir ce document.')
    }
  }

  async function createPreEnrollment() {
    if (!learnerDossier?.learner?.id || !form.session_id) return
    setEnrolling(true)
    setDossierError('')
    try {
      await createOFInscription(learnerDossier.organisationId, {
        session_id: form.session_id,
        apprenant_id: learnerDossier.learner.id,
        financeur: form.financeur || form.payeur_nom || null,
        statut: 'preinscrit',
      })
      await refreshLearnerDossier()
    } catch (err) {
      setDossierError(err.message || 'Impossible de créer la préinscription.')
    } finally {
      setEnrolling(false)
    }
  }

  const selectedSession = sessions.find(item => item.id === form.session_id)
  const completion = useMemo(() => {
    const groups = [
      ['Demande', Boolean(form.date_demande && form.formation_souhaitee)],
      ['Profil', Boolean(form.statut_professionnel || form.fonction || form.niveau_initial)],
      ['Organisation', Boolean(form.modalite_souhaitee !== 'indifferent' || form.periode_souhaitee || form.session_id)],
      ['Financement', Boolean(form.financement_type !== 'a_definir' || form.financeur || form.payeur_nom)],
    ]
    const done = groups.filter(([, complete]) => complete).length
    return { groups, done, percent: Math.round(done / groups.length * 100) }
  }, [form])

  async function handleSubmit(event) {
    event.preventDefault()
    if (!contactId) {
      setError('Cette opportunité doit être rattachée à une fiche contact avant de compléter son dossier prospect OF.')
      return
    }
    setSaving(true); setError(''); setNotice('')
    try {
      const saved = await saveOFProspectDetails({ ...form, opportunite_id: opportunityId, contact_id: contactId })
      setForm({ ...EMPTY, ...saved, session_id: saved.session_id || '' })
      setHasSaved(true)
      setNotice('Dossier prospect enregistré. Les informations restent rattachées à cette opportunité.')
    } catch (err) {
      setError(err.message || 'Enregistrement impossible. Vérifiez vos droits et les informations saisies.')
    } finally { setSaving(false) }
  }

  if (loading) return <section className="of-prospect-details"><div className="of-prospect-loading">Chargement du dossier prospect…</div></section>

  return <section className="of-prospect-details">
    <header className="of-prospect-topbar">
      <div className="of-prospect-heading">
        <span className="of-eyebrow">ESPACE ORGANISME DE FORMATION</span>
        <h2>Dossier prospect</h2>
        <p>La fiche prospect conserve toutes les informations commerciales. Le suivi apprenant vient s’y rattacher après acceptation du devis.</p>
      </div>
      <div className="of-prospect-topbar-meta">
        <span className={hasSaved ? 'of-prospect-record-state is-saved' : 'of-prospect-record-state'}><i />{hasSaved ? 'Informations enregistrées' : 'Brouillon à compléter'}</span>
        <span className="of-prospect-record-caption">Opportunité CRM #{opportunityId}</span>
      </div>
    </header>

    <div className="of-prospect-overview">
      <div className="of-prospect-progress-card">
        <div className="of-prospect-progress-head"><div><span className="of-prospect-overline">NIVEAU DE QUALIFICATION</span><strong>{completion.percent}%</strong></div><span>{completion.done} étape(s) renseignée(s) sur 4</span></div>
        <div className="of-prospect-progress-track"><span style={{ width: completion.percent + '%' }} /></div>
        <div className="of-prospect-progress-steps">{completion.groups.map(([label, complete]) => <span key={label} className={complete ? 'is-complete' : ''}><i />{label}</span>)}</div>
      </div>
      <div className="of-prospect-callout"><span className="of-prospect-callout-icon">i</span><p><strong>{learnerDossier ? 'Le devis est accepté : le dossier apprenant est ouvert.' : 'À cette étape, la personne reste un prospect.'}</strong> {learnerDossier ? 'La fiche conserve la qualification initiale et centralise désormais le suivi administratif, les documents et les formations du bénéficiaire.' : 'L’affectation à une session est indicative. L’acceptation du devis déclenchera le dossier apprenant dans cette même fiche.'}</p></div>
    </div>

    {error && <div className="of-alert of-alert-error" role="alert">{error}</div>}
    {dossierError && <div className="of-alert of-alert-error" role="alert">{dossierError}</div>}
    {notice && <div className="of-alert of-alert-success" role="status">{notice}</div>}

import { useEffect, useMemo, useState } from 'react'
import { loadOFProspectDetails, saveOFProspectDetails, loadOFLearnerDossier, uploadOFDossierDocument, getOFDossierDocumentUrl, createOFInscription } from './ofService.js'

const EMPTY = {
  origine_contact: 'manual', type_client: 'particulier', date_naissance: '',
  adresse: '', code_postal: '', ville: '', pays: 'France', raison_sociale: '',
  siret: '', payeur_nom: '', payeur_email: '', payeur_adresse: '',
  date_demande: new Date().toISOString().slice(0, 10), formation_souhaitee: '',
  objectifs: '', statut_professionnel: '', fonction: '', employeur: '',
  niveau_initial: '', prerequis_notes: '', modalite_souhaitee: 'indifferent',
  periode_souhaitee: '', financement_type: 'a_definir', financeur: '',
  financement_statut: 'a_etudier', session_id: '', notes: '',
}
const ORIGINS = [['internet','Site internet'],['email','E-mail'],['telephone','Téléphone'],['recommandation','Recommandation'],['reseau','Réseau'],['manual','Saisie manuelle']]
const FINANCING = { a_definir:'À définir', personnel:'Autofinancement', employeur:'Employeur', opco:'OPCO', cpf:'CPF', france_travail:'France Travail', autre:'Autre' }
const FINANCING_STATUS = { a_etudier:'À étudier', a_demander:'À demander', en_attente:'En attente', accepte:'Accepté', refuse:'Refusé', sans_objet:'Sans objet' }

function Field({ label, hint, wide = false, children }) {
  return <label className={wide ? 'of-prospect-field is-wide' : 'of-prospect-field'}>
    <span className="of-prospect-field-label">{label}</span>{children}
    {hint && <small className="of-prospect-field-hint">{hint}</small>}
  </label>
}
function SectionHeading({ number, title, description, status }) {
  return <div className="of-prospect-section-heading">
    <span className="of-prospect-section-number">{number}</span>
    <div className="of-prospect-section-copy"><h3>{title}</h3><p>{description}</p></div>
    {status && <span className="of-prospect-section-status">{status}</span>}
  </div>
}

export default function OFProspectDetails({ opportunityId, contactId, invoices = [], history = [] }) {
  const [form, setForm] = useState(EMPTY)
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [hasSaved, setHasSaved] = useState(false)
  const [learnerDossier, setLearnerDossier] = useState(null)
  const [dossierError, setDossierError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [documentCategory, setDocumentCategory] = useState('autre')
  const [enrolling, setEnrolling] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    loadOFProspectDetails(opportunityId)
      .then(async ({ details, sessions: availableSessions }) => {
        if (!active) return
        setForm({ ...EMPTY, ...details, session_id: details.session_id || '' })
        setSessions(availableSessions)
        setHasSaved(Boolean(details.id))
        const acceptedDossier = await loadOFLearnerDossier(opportunityId, contactId, details.raison_sociale || details.employeur || null)
        if (active) setLearnerDossier(acceptedDossier)
      })
      .catch(err => { if (active) setError(err.message || 'Impossible de charger le dossier prospect.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [opportunityId])

  function update(name, value) {
    setForm(current => ({ ...current, [name]: value }))
    setNotice('')
  }


  async function refreshLearnerDossier() {
    setLearnerDossier(await loadOFLearnerDossier(opportunityId, contactId, form.raison_sociale || form.employeur || null))
  }

  async function handleDocumentUpload(event) {
    const file = event.target.files?.[0]
    if (!file || !learnerDossier?.learner?.id) return
    setUploading(true)
    setDossierError('')
    try {
      await uploadOFDossierDocument(learnerDossier.organisationId, learnerDossier.learner.id, file, documentCategory)
      await refreshLearnerDossier()
      event.target.value = ''
    } catch (err) {
      setDossierError(err.message || 'Impossible d’ajouter ce document.')
    } finally {
      setUploading(false)
    }
  }

  async function openDossierDocument(path) {
    try {
      const url = await getOFDossierDocumentUrl(path)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setDossierError(err.message || 'Impossible d’ouvrir ce document.')
    }
  }

  async function createPreEnrollment() {
    if (!learnerDossier?.learner?.id || !form.session_id) return
    setEnrolling(true)
    setDossierError('')
    try {
      await createOFInscription(learnerDossier.organisationId, {
        session_id: form.session_id,
        apprenant_id: learnerDossier.learner.id,
        financeur: form.financeur || form.payeur_nom || null,
        statut: 'preinscrit',
      })
      await refreshLearnerDossier()
    } catch (err) {
      setDossierError(err.message || 'Impossible de créer la préinscription.')
    } finally {
      setEnrolling(false)
    }
  }

  const selectedSession = sessions.find(item => item.id === form.session_id)
  const completion = useMemo(() => {
    const groups = [
      ['Demande', Boolean(form.date_demande && form.formation_souhaitee)],
      ['Profil', Boolean(form.statut_professionnel || form.fonction || form.niveau_initial)],
      ['Organisation', Boolean(form.modalite_souhaitee !== 'indifferent' || form.periode_souhaitee || form.session_id)],
      ['Financement', Boolean(form.financement_type !== 'a_definir' || form.financeur || form.payeur_nom)],
    ]
    const done = groups.filter(([, complete]) => complete).length
    return { groups, done, percent: Math.round(done / groups.length * 100) }
  }, [form])

  async function handleSubmit(event) {
    event.preventDefault()
    if (!contactId) {
      setError('Cette opportunité doit être rattachée à une fiche contact avant de compléter son dossier prospect OF.')
      return
    }
    setSaving(true); setError(''); setNotice('')
    try {
      const saved = await saveOFProspectDetails({ ...form, opportunite_id: opportunityId, contact_id: contactId })
      setForm({ ...EMPTY, ...saved, session_id: saved.session_id || '' })
      setHasSaved(true)
      setNotice('Dossier prospect enregistré. Les informations restent rattachées à cette opportunité.')
    } catch (err) {
      setError(err.message || 'Enregistrement impossible. Vérifiez vos droits et les informations saisies.')
    } finally { setSaving(false) }
  }

  if (loading) return <section className="of-prospect-details"><div className="of-prospect-loading">Chargement du dossier prospect…</div></section>

  return <section className="of-prospect-details">
    <header className="of-prospect-topbar">
      <div className="of-prospect-heading">
        <span className="of-eyebrow">ESPACE ORGANISME DE FORMATION</span>
        <h2>{learnerDossier ? 'Dossier apprenant' : 'Dossier prospect'}</h2>
        <p>{learnerDossier ? 'La demande acceptée devient le dossier de suivi administratif et pédagogique du bénéficiaire.' : 'Qualifier la demande avant de confirmer une formation ou de constituer le dossier apprenant.'}</p>
      </div>
      <div className="of-prospect-topbar-meta">
        <span className={hasSaved ? 'of-prospect-record-state is-saved' : 'of-prospect-record-state'}><i />{hasSaved ? 'Informations enregistrées' : 'Brouillon à compléter'}</span>
        <span className="of-prospect-record-caption">Opportunité CRM #{opportunityId}</span>
      </div>
    </header>

    <div className="of-prospect-overview">
      <div className="of-prospect-progress-card">
        <div className="of-prospect-progress-head"><div><span className="of-prospect-overline">NIVEAU DE QUALIFICATION</span><strong>{completion.percent}%</strong></div><span>{completion.done} étape(s) renseignée(s) sur 4</span></div>
        <div className="of-prospect-progress-track"><span style={{ width: completion.percent + '%' }} /></div>
        <div className="of-prospect-progress-steps">{completion.groups.map(([label, complete]) => <span key={label} className={complete ? 'is-complete' : ''}><i />{label}</span>)}</div>
      </div>
      <div className="of-prospect-callout"><span className="of-prospect-callout-icon">i</span><p><strong>{learnerDossier ? 'Le devis est accepté : le dossier apprenant est ouvert.' : 'À cette étape, la personne reste un prospect.'}</strong> {learnerDossier ? 'La fiche conserve la qualification initiale et centralise désormais le suivi administratif, les documents et les formations du bénéficiaire.' : 'L’affectation à une session est indicative. L’acceptation du devis déclenchera le dossier apprenant dans cette même fiche.'}</p></div>
    </div>

    {error && <div className="of-alert of-alert-error" role="alert">{error}</div>}
    {dossierError && <div className="of-alert of-alert-error" role="alert">{dossierError}</div>}
    {notice && <div className="of-alert of-alert-success" role="status">{notice}</div>}

    {learnerDossier ? (
      <div className="of-learner-dossier">
        <section className="of-learner-dossier-banner">
          <div>
            <span className="of-prospect-overline">DEVIS ACCEPTÉ · {learnerDossier.dossier.numero_devis || 'Référence non renseignée'}</span>
            <h3>{learnerDossier.learner ? [learnerDossier.learner.prenom, learnerDossier.learner.nom].filter(Boolean).join(' ') : 'Bénéficiaire à identifier'}</h3>
            <p>Ouvert le {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date(learnerDossier.dossier.accepte_at))} · {learnerDossier.dossier.statut.replaceAll('_', ' ')}</p>
          </div>
          <div className="of-learner-dossier-total"><span>Montant du devis accepté</span><strong>{new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(learnerDossier.dossier.devis_snapshot?.montant_ttc || 0))}</strong></div>
        </section>

        <div className="of-learner-dossier-grid">
          <section className="of-prospect-card">
            <SectionHeading number="01" title="Bénéficiaire" description="Identité reliée au contact CRM d’origine." status={learnerDossier.learner ? 'Fiche créée' : 'À identifier'} />
            {learnerDossier.learner ? <div className="of-learner-identity"><strong>{learnerDossier.learner.prenom} {learnerDossier.learner.nom}</strong><span>{learnerDossier.learner.email || 'E-mail non renseigné'}</span><span>{learnerDossier.learner.telephone || 'Téléphone non renseigné'}</span>{learnerDossier.learner.entreprise && <span>{learnerDossier.learner.entreprise}</span>}</div> : <p>Le contact doit être rattaché à un bénéficiaire pour ouvrir son suivi pédagogique.</p>}
          </section>

          <section className="of-prospect-card">
            <SectionHeading number="02" title="Formation confirmée" description="Contenu repris du devis accepté." />
            <div className="of-learner-lines">{learnerDossier.lines.length ? learnerDossier.lines.map(line => <div key={line.id}><strong>{line.description}</strong><span>{line.quantite} {line.unite || ''} · {new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(line.montant_ttc || 0))} TTC</span></div>) : <p>Aucune ligne de devis disponible.</p>}</div>
          </section>

          <section className="of-prospect-card of-learner-wide">
            <SectionHeading number="03" title="Suivi des formations" description="Préinscriptions, sessions en cours et formations terminées." status={learnerDossier.inscriptions.length ? learnerDossier.inscriptions.length + ' inscription(s)' : 'Aucune inscription'} />
            {learnerDossier.inscriptions.length ? <div className="of-learner-lines">{learnerDossier.inscriptions.map(item => <div key={item.id}><strong>{item.session?.formation?.intitule || 'Formation'} · {item.session?.reference || 'Session'}</strong><span>{item.session?.date_debut || 'Dates à définir'}{item.session?.date_fin ? ' au ' + item.session.date_fin : ''} · {item.statut.replaceAll('_', ' ')}</span></div>)}</div> : <p className="of-learner-empty">Aucune inscription pédagogique n’a encore été créée.</p>}
            {form.session_id && learnerDossier.learner && !learnerDossier.inscriptions.some(item => String(item.session_id) === String(form.session_id)) && <div className="of-learner-enrollment"><p>Une session est envisagée dans la qualification commerciale. Confirme sa préinscription pour l’ajouter au suivi pédagogique.</p><button type="button" className="of-button of-button-primary" disabled={enrolling} onClick={createPreEnrollment}>{enrolling ? 'Création…' : 'Créer la préinscription à la session sélectionnée'}</button></div>}
          </section>

          <section className="of-prospect-card of-learner-wide">
            <SectionHeading number="04" title="Documents et preuves" description="Centraliser les pièces administratives et pédagogiques du bénéficiaire." status={learnerDossier.documents.length + ' document(s)'} />
            <div className="of-learner-upload">
              <select aria-label="Catégorie du document" value={documentCategory} onChange={event => setDocumentCategory(event.target.value)}><option value="convention">Convention</option><option value="contrat">Contrat</option><option value="programme">Programme</option><option value="justificatif">Justificatif</option><option value="evaluation">Évaluation</option><option value="emargement">Émargement</option><option value="attestation">Attestation</option><option value="autre">Autre document</option></select>
              <label className="of-button of-button-secondary">{uploading ? 'Ajout en cours…' : '+ Ajouter un document'}<input type="file" hidden disabled={uploading || !learnerDossier.learner} onChange={handleDocumentUpload} /></label>
            </div>
            {learnerDossier.documents.length ? <div className="of-learner-documents">{learnerDossier.documents.map(doc => <button type="button" key={doc.id} onClick={() => openDossierDocument(doc.chemin_stockage)}><span><strong>{doc.nom_fichier}</strong><small>{doc.categorie.replaceAll('_', ' ')} · {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(doc.created_at))}</small></span><span>Ouvrir ↗</span></button>)}</div> : <p className="of-learner-empty">Aucun document ajouté pour le moment.</p>}
          </section>

          <section className="of-prospect-card of-learner-wide">
            <SectionHeading number="05" title="Suivi administratif et financier" description="Le devis accepté constitue la pièce commerciale de référence." />
            <div className="of-learner-finance"><span>Devis accepté</span><strong>{learnerDossier.dossier.numero_devis || 'Sans numéro'}</strong><span>Montant TTC</span><strong>{new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(learnerDossier.dossier.devis_snapshot?.montant_ttc || 0))}</strong><span>Payeur</span><strong>{learnerDossier.dossier.payeur_snapshot?.entreprise || learnerDossier.dossier.devis_snapshot?.client_snapshot?.nom || 'À préciser'}</strong></div>
            {invoices.length ? (
              <div className="of-learner-invoices">
                {invoices.map(invoice => (
                  <article key={invoice.id}>
                    <div><strong>{invoice.number || 'Facture en brouillon'}</strong><small>{invoice.status === 'draft' ? 'Brouillon' : invoice.status === 'sent' ? 'Émise' : invoice.status === 'paid' ? 'Réglée' : invoice.status === 'late' ? 'En retard' : invoice.status || 'Statut non renseigné'}</small></div>
                    <div><strong>{new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(invoice.totalTtc || invoice.montant_ttc || 0))}</strong><small>{invoice.paymentState?.label || 'Non acquittée'}{invoice.paymentState?.remainingAmount > 0 ? ' · Reste ' + new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(invoice.paymentState.remainingAmount) : ''}</small>{invoice.paymentState?.dueLabel && <small>{invoice.paymentState.dueLabel}</small>}</div>
                  </article>
                ))}
              </div>
            ) : <p className="of-learner-empty">Aucune facture émise ou en brouillon pour cette opportunité.</p>}
          </section>

          <section className="of-prospect-card of-learner-wide">
            <SectionHeading number="06" title="Notes et historique" description="Conserver la chronologie commerciale et les éléments utiles au suivi du bénéficiaire." status={history.length + ' événement(s)'} />
            {form.notes && <div className="of-learner-internal-note"><strong>Note de qualification</strong><p>{form.notes}</p></div>}
            {history.length ? <div className="of-learner-history">{history.map(item => <article key={item.id}><time>{item.date ? new Date(item.date).toLocaleString('fr-FR') : 'Date non renseignée'}</time><strong>{item.title || 'Activité commerciale'}</strong>{item.detail && <p>{item.detail}</p>}</article>)}</div> : <p className="of-learner-empty">Aucune interaction commerciale enregistrée.</p>}
          </section>
        </div>
      </div>
    ) : (
    <form className="of-prospect-form" onSubmit={handleSubmit}>
      <div className="of-prospect-form-layout">
        <div className="of-prospect-main">
          <section className="of-prospect-card">
            <SectionHeading number="01" title="La demande" description="Identifier le demandeur, l’origine de la prise de contact et le besoin exprimé." status={completion.groups[0][1] ? 'Renseigné' : 'À renseigner'} />
            <div className="of-prospect-fields">
              <Field label="Nature du demandeur"><select value={form.type_client || 'particulier'} onChange={e => update('type_client', e.target.value)}><option value="particulier">Particulier</option><option value="entreprise">Entreprise / organisation</option></select></Field>
              <Field label="Origine de la demande"><select value={form.origine_contact || 'manual'} onChange={e => update('origine_contact', e.target.value)}>{ORIGINS.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Date de réception"><input type="date" value={form.date_demande || ''} onChange={e => update('date_demande', e.target.value)} /></Field>
              <Field label="Formation ou besoin identifié"><input value={form.formation_souhaitee || ''} onChange={e => update('formation_souhaitee', e.target.value)} placeholder="Ex. Créer et gérer un organisme de formation" /></Field>
              {form.type_client === 'entreprise' && <><Field label="Raison sociale"><input value={form.raison_sociale || ''} onChange={e => update('raison_sociale', e.target.value)} placeholder="Nom de l'entreprise" /></Field><Field label="SIRET"><input value={form.siret || ''} onChange={e => update('siret', e.target.value)} placeholder="14 chiffres" inputMode="numeric" /></Field></>}
              <Field label="Adresse (si nécessaire)" wide><input value={form.adresse || ''} onChange={e => update('adresse', e.target.value)} placeholder="Adresse postale" /></Field>
              <Field label="Code postal"><input value={form.code_postal || ''} onChange={e => update('code_postal', e.target.value)} /></Field>
              <Field label="Ville"><input value={form.ville || ''} onChange={e => update('ville', e.target.value)} /></Field>
              <Field label="Pays"><input value={form.pays || ''} onChange={e => update('pays', e.target.value)} /></Field>
              <Field label="Date de naissance" hint="À compléter uniquement si utile au dossier."><input type="date" value={form.date_naissance || ''} onChange={e => update('date_naissance', e.target.value)} /></Field>
              <Field label="Objectifs exprimés" wide><textarea rows="4" value={form.objectifs || ''} onChange={e => update('objectifs', e.target.value)} placeholder="Quel résultat la personne souhaite-t-elle obtenir ? Quel besoin ou quelle difficulté a-t-elle exprimé ?" /></Field>
            </div>
          </section>

          <section className="of-prospect-card">
            <SectionHeading number="02" title="Le bénéficiaire et son profil" description="Comprendre qui suivra la formation et vérifier l’adéquation avec le programme." status={completion.groups[1][1] ? 'Renseigné' : 'À renseigner'} />
            <div className="of-prospect-fields">
              <Field label="Situation professionnelle"><input value={form.statut_professionnel || ''} onChange={e => update('statut_professionnel', e.target.value)} placeholder="Salarié, indépendant, demandeur d’emploi…" /></Field>
              <Field label="Fonction / métier"><input value={form.fonction || ''} onChange={e => update('fonction', e.target.value)} placeholder="Poste ou activité exercée" /></Field>
              <Field label="Employeur / structure"><input value={form.employeur || ''} onChange={e => update('employeur', e.target.value)} placeholder="Le cas échéant" /></Field>
              <Field label="Niveau ou expérience de départ"><input value={form.niveau_initial || ''} onChange={e => update('niveau_initial', e.target.value)} placeholder="Débutant, intermédiaire, expérience…" /></Field>
              <Field label="Prérequis et points de vigilance" wide><textarea rows="3" value={form.prerequis_notes || ''} onChange={e => update('prerequis_notes', e.target.value)} placeholder="Prérequis identifiés, besoins d’adaptation, points à vérifier avant l’entrée en formation…" /></Field>
            </div>
          </section>

          <section className="of-prospect-card">
            <SectionHeading number="03" title="Organisation de la formation" description="Définir les préférences et préparer une session, sans créer d’inscription à ce stade." status={completion.groups[2][1] ? 'Renseigné' : 'À renseigner'} />
            <div className="of-prospect-fields">
              <Field label="Modalité souhaitée"><select value={form.modalite_souhaitee || 'indifferent'} onChange={e => update('modalite_souhaitee', e.target.value)}><option value="indifferent">À définir</option><option value="presentiel">Présentiel</option><option value="distanciel">À distance</option><option value="hybride">Hybride</option><option value="elearning">E-learning</option></select></Field>
              <Field label="Période ou disponibilités"><input value={form.periode_souhaitee || ''} onChange={e => update('periode_souhaitee', e.target.value)} placeholder="Ex. janvier 2027, en semaine…" /></Field>
              <Field label="Session envisagée" wide><select value={form.session_id || ''} onChange={e => update('session_id', e.target.value)}><option value="">Aucune session sélectionnée</option>{sessions.map(session => <option key={session.id} value={session.id} disabled={session.places_restantes === 0 && session.id !== form.session_id}>{session.formation?.intitule || 'Formation'} · {session.reference || 'Session'} · {session.date_debut || 'Date à définir'} · {session.statut}{session.places_restantes == null ? '' : ' · ' + session.places_restantes + ' place(s) restante(s)'}</option>)}</select></Field>
              {selectedSession && <div className="of-prospect-session-summary"><span className="of-prospect-session-dot" /><div><strong>{selectedSession.formation?.intitule || 'Formation'}</strong><p>{selectedSession.reference || 'Session'} · {selectedSession.date_debut || 'Date à définir'}{selectedSession.date_fin ? ' au ' + selectedSession.date_fin : ''}</p><small>{selectedSession.places_restantes == null ? 'Capacité non limitée' : selectedSession.places_restantes + ' place(s) restante(s)'} · Affectation prévisionnelle uniquement</small></div></div>}
            </div>
          </section>

          <section className="of-prospect-card">
            <SectionHeading number="04" title="Financement et facturation" description="Distinguer le bénéficiaire de la personne ou de l’organisme qui prendra en charge le coût." status={completion.groups[3][1] ? 'Renseigné' : 'À renseigner'} />
            <div className="of-prospect-fields">
              <Field label="Mode de financement"><select value={form.financement_type || 'a_definir'} onChange={e => update('financement_type', e.target.value)}>{Object.entries(FINANCING).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <Field label="Organisme financeur"><input value={form.financeur || ''} onChange={e => update('financeur', e.target.value)} placeholder="OPCO, France Travail, autre organisme…" /></Field>
              <Field label="État de la prise en charge"><select value={form.financement_statut || 'a_etudier'} onChange={e => update('financement_statut', e.target.value)}>{Object.entries(FINANCING_STATUS).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
              <div className="of-prospect-finance-note"><strong>Qui règle la formation ?</strong><span>Renseigner le payeur uniquement s’il est différent du bénéficiaire.</span></div>
              <Field label="Nom du payeur"><input value={form.payeur_nom || ''} onChange={e => update('payeur_nom', e.target.value)} placeholder="Entreprise ou personne" /></Field>
              <Field label="E-mail de facturation"><input type="email" value={form.payeur_email || ''} onChange={e => update('payeur_email', e.target.value)} placeholder="comptabilite@entreprise.fr" /></Field>
              <Field label="Adresse de facturation" wide><input value={form.payeur_adresse || ''} onChange={e => update('payeur_adresse', e.target.value)} placeholder="Adresse complète du payeur" /></Field>
            </div>
          </section>

          <section className="of-prospect-card">
            <SectionHeading number="05" title="Notes et suivi interne" description="Conserver les éléments utiles à la décision et à la continuité du suivi." />
            <Field label="Compte rendu / notes internes" wide><textarea rows="4" value={form.notes || ''} onChange={e => update('notes', e.target.value)} placeholder="Échange téléphonique, attentes particulières, objections, documents à demander, prochaine étape…" /></Field>
          </section>
        </div>

        <aside className="of-prospect-aside">
          <div className="of-prospect-aside-card">
            <span className="of-prospect-overline">REPÈRES DU DOSSIER</span><h3>Avant de valider</h3>
            <ul>
              <li className={form.formation_souhaitee ? 'is-done' : ''}><i />Besoin de formation identifié</li>
              <li className={form.statut_professionnel || form.fonction ? 'is-done' : ''}><i />Profil du bénéficiaire qualifié</li>
              <li className={form.session_id ? 'is-done' : ''}><i />Session envisagée</li>
              <li className={form.financement_type !== 'a_definir' ? 'is-done' : ''}><i />Financement clarifié</li>
            </ul>
            <p>Cette liste est un aide-mémoire de qualification, pas une condition bloquante à l’enregistrement.</p>
          </div>
          <div className="of-prospect-aside-card of-prospect-aside-note">
            <span className="of-prospect-overline">TRAÇABILITÉ</span><h3>Une seule fiche, un historique continu.</h3>
            <p>Le dossier prospect complète l’opportunité CRM existante. Il ne crée ni doublon de contact, ni inscription pédagogique, ni facture.</p>
          </div>
        </aside>
      </div>

      <footer className="of-prospect-form-footer">
        <div><strong>{hasSaved ? 'Dossier sauvegardé' : 'Dossier non enregistré'}</strong><span>Les champs non obligatoires peuvent être complétés au fil des échanges.</span></div>
        <button type="submit" className="of-button of-button-primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer le dossier prospect'}</button>
      </footer>
    </form>

    {learnerDossier && (
      <div className="of-learner-dossier">
        <section className="of-learner-dossier-banner">
          <div>
            <span className="of-prospect-overline">DEVIS ACCEPTÉ · {learnerDossier.dossier.numero_devis || 'Référence non renseignée'}</span>
            <h3>{learnerDossier.learner ? [learnerDossier.learner.prenom, learnerDossier.learner.nom].filter(Boolean).join(' ') : 'Bénéficiaire à identifier'}</h3>
            <p>Ouvert le {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date(learnerDossier.dossier.accepte_at))} · {learnerDossier.dossier.statut.replaceAll('_', ' ')}</p>
          </div>
          <div className="of-learner-dossier-total"><span>Montant du devis accepté</span><strong>{new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(learnerDossier.dossier.devis_snapshot?.montant_ttc || 0))}</strong></div>
        </section>

        <div className="of-learner-dossier-grid">
          <section className="of-prospect-card">
            <SectionHeading number="01" title="Bénéficiaire" description="Identité reliée au contact CRM d’origine." status={learnerDossier.learner ? 'Fiche créée' : 'À identifier'} />
            {learnerDossier.learner ? <div className="of-learner-identity"><strong>{learnerDossier.learner.prenom} {learnerDossier.learner.nom}</strong><span>{learnerDossier.learner.email || 'E-mail non renseigné'}</span><span>{learnerDossier.learner.telephone || 'Téléphone non renseigné'}</span>{learnerDossier.learner.entreprise && <span>{learnerDossier.learner.entreprise}</span>}</div> : <p>Le contact doit être rattaché à un bénéficiaire pour ouvrir son suivi pédagogique.</p>}
          </section>

          <section className="of-prospect-card">
            <SectionHeading number="02" title="Formation confirmée" description="Contenu repris du devis accepté." />
            <div className="of-learner-lines">{learnerDossier.lines.length ? learnerDossier.lines.map(line => <div key={line.id}><strong>{line.description}</strong><span>{line.quantite} {line.unite || ''} · {new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(line.montant_ttc || 0))} TTC</span></div>) : <p>Aucune ligne de devis disponible.</p>}</div>
          </section>

          <section className="of-prospect-card of-learner-wide">
            <SectionHeading number="03" title="Suivi des formations" description="Préinscriptions, sessions en cours et formations terminées." status={learnerDossier.inscriptions.length ? learnerDossier.inscriptions.length + ' inscription(s)' : 'Aucune inscription'} />
            {learnerDossier.inscriptions.length ? <div className="of-learner-lines">{learnerDossier.inscriptions.map(item => <div key={item.id}><strong>{item.session?.formation?.intitule || 'Formation'} · {item.session?.reference || 'Session'}</strong><span>{item.session?.date_debut || 'Dates à définir'}{item.session?.date_fin ? ' au ' + item.session.date_fin : ''} · {item.statut.replaceAll('_', ' ')}</span></div>)}</div> : <p className="of-learner-empty">Aucune inscription pédagogique n’a encore été créée.</p>}
            {form.session_id && learnerDossier.learner && !learnerDossier.inscriptions.some(item => String(item.session_id) === String(form.session_id)) && <div className="of-learner-enrollment"><p>Une session est envisagée dans la qualification commerciale. Confirme sa préinscription pour l’ajouter au suivi pédagogique.</p><button type="button" className="of-button of-button-primary" disabled={enrolling} onClick={createPreEnrollment}>{enrolling ? 'Création…' : 'Créer la préinscription à la session sélectionnée'}</button></div>}
          </section>

          <section className="of-prospect-card of-learner-wide">
            <SectionHeading number="04" title="Documents et preuves" description="Centraliser les pièces administratives et pédagogiques du bénéficiaire." status={learnerDossier.documents.length + ' document(s)'} />
            <div className="of-learner-upload">
              <select aria-label="Catégorie du document" value={documentCategory} onChange={event => setDocumentCategory(event.target.value)}><option value="convention">Convention</option><option value="contrat">Contrat</option><option value="programme">Programme</option><option value="justificatif">Justificatif</option><option value="evaluation">Évaluation</option><option value="emargement">Émargement</option><option value="attestation">Attestation</option><option value="autre">Autre document</option></select>
              <label className="of-button of-button-secondary">{uploading ? 'Ajout en cours…' : '+ Ajouter un document'}<input type="file" hidden disabled={uploading || !learnerDossier.learner} onChange={handleDocumentUpload} /></label>
            </div>
            {learnerDossier.documents.length ? <div className="of-learner-documents">{learnerDossier.documents.map(doc => <button type="button" key={doc.id} onClick={() => openDossierDocument(doc.chemin_stockage)}><span><strong>{doc.nom_fichier}</strong><small>{doc.categorie.replaceAll('_', ' ')} · {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(doc.created_at))}</small></span><span>Ouvrir ↗</span></button>)}</div> : <p className="of-learner-empty">Aucun document ajouté pour le moment.</p>}
          </section>

          <section className="of-prospect-card of-learner-wide">
            <SectionHeading number="05" title="Suivi administratif et financier" description="Le devis accepté constitue la pièce commerciale de référence." />
            <div className="of-learner-finance"><span>Devis accepté</span><strong>{learnerDossier.dossier.numero_devis || 'Sans numéro'}</strong><span>Montant TTC</span><strong>{new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(learnerDossier.dossier.devis_snapshot?.montant_ttc || 0))}</strong><span>Payeur</span><strong>{learnerDossier.dossier.payeur_snapshot?.entreprise || learnerDossier.dossier.devis_snapshot?.client_snapshot?.nom || 'À préciser'}</strong></div>
            {invoices.length ? (
              <div className="of-learner-invoices">
                {invoices.map(invoice => (
                  <article key={invoice.id}>
                    <div><strong>{invoice.number || 'Facture en brouillon'}</strong><small>{invoice.status === 'draft' ? 'Brouillon' : invoice.status === 'sent' ? 'Émise' : invoice.status === 'paid' ? 'Réglée' : invoice.status === 'late' ? 'En retard' : invoice.status || 'Statut non renseigné'}</small></div>
                    <div><strong>{new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(invoice.totalTtc || invoice.montant_ttc || 0))}</strong><small>{invoice.paymentState?.label || 'Non acquittée'}{invoice.paymentState?.remainingAmount > 0 ? ' · Reste ' + new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(invoice.paymentState.remainingAmount) : ''}</small>{invoice.paymentState?.dueLabel && <small>{invoice.paymentState.dueLabel}</small>}</div>
                  </article>
                ))}
              </div>
            ) : <p className="of-learner-empty">Aucune facture émise ou en brouillon pour cette opportunité.</p>}
          </section>

          <section className="of-prospect-card of-learner-wide">
            <SectionHeading number="06" title="Notes et historique" description="Conserver la chronologie commerciale et les éléments utiles au suivi du bénéficiaire." status={history.length + ' événement(s)'} />
            {form.notes && <div className="of-learner-internal-note"><strong>Note de qualification</strong><p>{form.notes}</p></div>}
            {history.length ? <div className="of-learner-history">{history.map(item => <article key={item.id}><time>{item.date ? new Date(item.date).toLocaleString('fr-FR') : 'Date non renseignée'}</time><strong>{item.title || 'Activité commerciale'}</strong>{item.detail && <p>{item.detail}</p>}</article>)}</div> : <p className="of-learner-empty">Aucune interaction commerciale enregistrée.</p>}
          </section>
        </div>
      </div>

    )}

  </section>
}
