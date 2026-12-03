import { useEffect, useMemo, useState } from 'react'
import {
  createOFApprenant,
  createOFFormation,
  createOFInscription,
  createOFSession,
  loadOFWorkspace,
  uploadOFDossierDocument,
  getOFDossierDocumentUrl,
  linkOFDossierToLearner,
} from './ofService.js'
import '../../styles/pages/of.css'

const TABS = [
  ['formations', 'Catalogue de formations'],
  ['sessions', 'Sessions'],
  ['apprenants', 'Apprenants'],
]

const MODALITES = [
  ['presentiel', 'Présentiel'],
  ['distanciel', 'À distance'],
  ['hybride', 'Hybride'],
  ['elearning', 'E-learning'],
]

function formatDate(value) {
  if (!value) return 'Dates à définir'
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00`))
}

function formatPrice(value) {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(Number(value || 0))
}

function EmptyState({ title, text, action, onAction }) {
  return (
    <div className="of-empty">
      <span className="of-empty-mark">+</span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action && <button className="of-button of-button-primary" onClick={onAction}>{action}</button>}
    </div>
  )
}

export default function OFPage({ user }) {
  const [workspace, setWorkspace] = useState({
    organisation: null,
    formations: [],
    sessions: [],
    apprenants: [],
    contacts: [],
    auditEvents: [],
    inscriptions: [],
    dossiers: [],
  })
  const [tab, setTab] = useState('formations')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState(null)
  const [selectedSession, setSelectedSession] = useState(null)
  const [selectedLearner, setSelectedLearner] = useState(null)
  const [learnerTab, setLearnerTab] = useState('synthese')
  const [documentCategory, setDocumentCategory] = useState('preuve')
  const [uploadingDocument, setUploadingDocument] = useState(false)
  const [dossierToLink, setDossierToLink] = useState('')
  const [form, setForm] = useState({})

  async function refresh() {
    setError('')
    try {
      const data = await loadOFWorkspace()
      setWorkspace(data)
    } catch (loadError) {
      setError(loadError.message || 'Impossible de charger l’espace organisme de formation.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [user?.id])

  const { organisation, formations, sessions, apprenants, contacts, inscriptions, dossiers } = workspace
  const activeFormations = formations.filter(item => item.actif)
  const upcomingSessions = sessions.filter(item =>
    item.date_debut && item.date_debut >= new Date().toISOString().slice(0, 10)
      && !['annulee', 'terminee'].includes(item.statut)
  )
  const filteredFormations = useMemo(() => formations.filter(item =>
    `${item.intitule} ${item.reference || ''}`.toLowerCase().includes(search.toLowerCase())
  ), [formations, search])
  const filteredApprenants = useMemo(() => apprenants.filter(item =>
    `${item.prenom} ${item.nom} ${item.email || ''} ${item.entreprise || ''}`.toLowerCase().includes(search.toLowerCase())
  ), [apprenants, search])

  function openModal(type, initial = {}) {
    setError('')
    setNotice('')
    setForm(initial)
    setModal(type)
  }

  function updateField(event) {
    const { name, value } = event.target
    setForm(current => ({ ...current, [name]: value }))
  }

  async function handleSave(event) {
    event.preventDefault()
    if (!organisation?.id) {
      setError('Votre organisme de formation n’est pas encore chargé. Actualisez la page puis réessayez.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (modal === 'formation') {
        if (!form.intitule?.trim()) throw new Error('Le nom de la formation est obligatoire.')
        await createOFFormation(organisation.id, form)
        setNotice('Formation ajoutée au catalogue.')
      }
      if (modal === 'session') {
        if (!form.formation_id) throw new Error('Sélectionne une formation.')
        await createOFSession(organisation.id, form)
        setNotice('Session créée.')
      }
      if (modal === 'apprenant') {
        if (!form.contact_id && (!form.prenom?.trim() || !form.nom?.trim())) throw new Error('Le prénom et le nom sont obligatoires.')
        await createOFApprenant(organisation.id, form)
        setNotice('Apprenant ajouté.')
      }
      if (modal === 'inscription') {
        if (!form.apprenant_id) throw new Error('Sélectionne un apprenant.')
        await createOFInscription(organisation.id, {
          ...form,
          session_id: selectedSession,
        })
        setNotice('Inscription enregistrée.')
      }
      setModal(null)
      setForm({})
      await refresh()
    } catch (saveError) {
      console.error('[HB+ OF] Échec de l’enregistrement :', saveError)
      setError(saveError.message || saveError.details || saveError.hint || 'Enregistrement impossible. Vérifiez les champs et vos droits, puis réessayez.')
    } finally {
      setSaving(false)
    }
  }

  function formationForSession(session) {
    return formations.find(item => item.id === session.formation_id)
  }

  function countInscrits(sessionId) {
    return inscriptions.filter(item =>
      item.session_id === sessionId && item.statut !== 'annulee'
    ).length
  }

  return (
    <main className="of-page">
      <div className="of-shell">
        <header className="of-header">
          <div>
            <span className="of-eyebrow">ESPACE ORGANISME DE FORMATION</span>
            <h1>{organisation?.nom || 'Mon organisme de formation'}</h1>
            <p>Le pilotage commercial, administratif et pédagogique de votre activité de formation.</p>
          </div>
          <div className="of-header-actions">
            <span className="of-role">{organisation?.role?.replaceAll('_', ' ') || 'Chargement'}</span>
          </div>
        </header>

        {error && <div className="of-alert of-alert-error" role="alert">{error}</div>}
        {notice && <div className="of-alert of-alert-success" role="status">{notice}</div>}

        <section className="of-kpis">
          <article><span>Formations actives</span><strong>{activeFormations.length}</strong><small>Dans votre catalogue</small></article>
          <article><span>Sessions à venir</span><strong>{upcomingSessions.length}</strong><small>Programmées ou ouvertes</small></article>
          <article><span>Apprenants</span><strong>{apprenants.length}</strong><small>Dans votre répertoire</small></article>
          <article><span>Inscriptions</span><strong>{inscriptions.filter(item => item.statut !== 'annulee').length}</strong><small>Hors inscriptions annulées</small></article>
        </section>

        <nav className="of-tabs" aria-label="Gestion de l’organisme">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" className={tab === id ? 'is-active' : ''} onClick={() => { setTab(id); setSearch('') }}>
              {label}
            </button>
          ))}
        </nav>

        {loading ? (
          <div className="of-loading">Chargement de votre espace…</div>
        ) : (
          <>
            {tab === 'formations' && (
              <section className="of-panel">
                <div className="of-panel-head">
                  <div><span className="of-eyebrow">OFFRE PÉDAGOGIQUE</span><h2>Catalogue de formations</h2><p>Centralisez vos programmes et les informations commerciales associées.</p></div>
                  <button className="of-button of-button-primary" onClick={() => openModal('formation')}>+ Nouvelle formation</button>
                </div>
                <div className="of-toolbar"><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Rechercher une formation…" /><span>{filteredFormations.length} résultat(s)</span></div>
                {filteredFormations.length === 0 ? (
                  <EmptyState title="Votre catalogue est vide" text="Ajoutez votre première formation pour commencer à organiser votre offre." action="Créer une formation" onAction={() => openModal('formation')} />
                ) : (
                  <div className="of-card-grid">
                    {filteredFormations.map(item => (
                      <article className="of-training-card" key={item.id}>
                        <div className="of-card-top"><span className={item.actif ? 'of-status is-active' : 'of-status'}>{item.actif ? 'Active' : 'Inactive'}</span><small>{item.reference || 'Sans référence'}</small></div>
                        <h3>{item.intitule}</h3>
                        <p>{item.description || 'Aucune description renseignée.'}</p>
                        <div className="of-card-meta"><span>{item.duree_heures} h</span><span>{MODALITES.find(([key]) => key === item.modalite)?.[1] || item.modalite}</span><strong>{formatPrice(item.prix_ht)} HT</strong></div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === 'sessions' && (
              <section className="of-panel">
                <div className="of-panel-head">
                  <div><span className="of-eyebrow">PLANIFICATION</span><h2>Sessions de formation</h2><p>Planifiez vos prochaines sessions, indépendamment de vos opportunités commerciales.</p></div>
                  <button className="of-button of-button-primary" onClick={() => openModal('session', { modalite: 'presentiel', statut: 'planifiee' })} disabled={!formations.length}>+ Nouvelle session</button>
                </div>
                {sessions.length === 0 ? (
                  <EmptyState title="Aucune session planifiée" text="Créez une session à partir d'une formation de votre catalogue." action={formations.length ? 'Planifier une session' : 'Créer d’abord une formation'} onAction={() => formations.length ? openModal('session') : setTab('formations')} />
                ) : (
                  <div className="of-session-list">
                    {sessions.map(session => {
                      const formation = formationForSession(session)
                      return (
                        <article className="of-session-row" key={session.id}>
                          <div className="of-session-date"><strong>{session.date_debut ? new Date(`${session.date_debut}T12:00:00`).getDate() : '—'}</strong><span>{session.date_debut ? new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(new Date(`${session.date_debut}T12:00:00`)) : 'Date à définir'}</span></div>
                          <div className="of-session-main"><span className="of-eyebrow">{session.reference || 'SESSION'}</span><h3>{formation?.intitule || 'Formation indisponible'}</h3><p>{formatDate(session.date_debut)}{session.date_fin ? ` – ${formatDate(session.date_fin)}` : ''} · {session.lieu || 'Lieu à définir'}</p><small>{session.formateur_nom || 'Formateur à désigner'} · {session.capacite ? `${countInscrits(session.id)} / ${session.capacite} places` : `${countInscrits(session.id)} inscrit(s)`}</small></div>
                          <div className="of-session-actions"><span className="of-status">{session.statut.replaceAll('_', ' ')}</span><button className="of-button of-button-soft" onClick={() => { setSelectedSession(session.id); openModal('inscription') }}>Gérer les inscriptions</button></div>
                        </article>
                      )
                    })}
                  </div>
                )}
              </section>
            )}

            {tab === 'apprenants' && (
              <section className="of-panel">
                <div className="of-panel-head">
                  <div><span className="of-eyebrow">RÉPERTOIRE</span><h2>Apprenants</h2><p>Les personnes formées, indépendamment du client ou du financeur.</p></div>
                  <button className="of-button of-button-primary" onClick={() => openModal('apprenant')}>+ Ajouter un apprenant</button>
                </div>
                <div className="of-toolbar"><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Rechercher un apprenant, une entreprise…" /><span>{filteredApprenants.length} résultat(s)</span></div>
                {filteredApprenants.length === 0 ? (
                  <EmptyState title="Aucun apprenant enregistré" text="Ajoutez vos premiers apprenants pour pouvoir les inscrire à une session." action="Ajouter un apprenant" onAction={() => openModal('apprenant')} />
                ) : (
                  <div className="of-table-wrap"><table className="of-table"><thead><tr><th>Apprenant</th><th>Entreprise</th><th>Email</th><th>Téléphone</th><th>Inscriptions</th></tr></thead><tbody>
                    {filteredApprenants.map(item => <tr key={item.id} className="of-clickable-row" onClick={() => setSelectedLearner(item); setLearnerTab('synthese')}><td><strong>{item.prenom} {item.nom}</strong><small className="of-row-hint">Ouvrir le dossier complet</small></td><td>{item.entreprise || '—'}</td><td>{item.email || '—'}</td><td>{item.telephone || '—'}</td><td>{inscriptions.filter(entry => entry.apprenant_id === item.id && entry.statut !== 'annulee').length}</td></tr>)}
                  </tbody></table></div>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {selectedLearner && (
        <div className="of-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedLearner(null) }}>
          <section className="of-modal of-learner-file" role="dialog" aria-modal="true" aria-labelledby="of-learner-title">
            <button type="button" className="of-file-back" onClick={() => setSelectedLearner(null)}>← Retour au répertoire des apprenants</button>
            <header className="of-file-header"><div><span className="of-eyebrow">FICHE PERSONNE · DOSSIER APPRENANT</span><h2 id="of-learner-title">{selectedLearner.prenom} {selectedLearner.nom}</h2><p>{selectedLearner.entreprise || 'Particulier'} · {selectedLearner.email || 'Email non renseigné'}</p></div><div className="of-file-header-actions"><span className="of-status is-active">Apprenant</span><button type="button" className="of-close" onClick={() => setSelectedLearner(null)} aria-label="Fermer">×</button></div></header>
            <div className="of-person-strip"><div><small>TÉLÉPHONE</small><strong>{selectedLearner.telephone || 'Non renseigné'}</strong></div><div><small>ENTREPRISE</small><strong>{selectedLearner.entreprise || 'Particulier'}</strong></div><div><small>EMAIL</small><strong>{selectedLearner.email || 'Non renseigné'}</strong></div><div><small>RÉFÉRENCE CRM</small><strong>{selectedLearner.contact_id ? 'Contact #' + selectedLearner.contact_id : 'Non relié'}</strong></div></div>
            <nav className="of-file-tabs" aria-label="Sections du dossier apprenant">{[['synthese','Synthèse'],['formations','Formations'],['documents','Documents et preuves'],['facturation','Facturation'],['historique','Historique']].map(([key,label]) => <button key={key} type="button" className={learnerTab === key ? 'active' : ''} onClick={() => setLearnerTab(key)}>{label}</button>)}</nav>
            {learnerTab === 'synthese' && (
            <div className="of-file-kpis">
              <article><span>Formations</span><strong>{inscriptions.filter(item => item.apprenant_id === selectedLearner.id && item.statut !== 'annulee').length}</strong></article>
              <article><span>Pièces justificatives</span><strong>{(workspace.dossierDocuments || []).filter(item => item.apprenant_id === selectedLearner.id).length}</strong></article>
              <article><span>Factures</span><strong>{(workspace.invoices || []).filter(invoice => { const rel = workspace.relationByContactId?.[String(selectedLearner.contact_id)]; return rel && invoice.relation_id === rel.id }).length}</strong></article>
            </div>
            )}

            {learnerTab === 'formations' && (
            <section className="of-file-section">
              <div className="of-file-section-head"><div><h3>Parcours de formation</h3><p>Formations à venir, en cours et terminées.</p></div></div>
              {inscriptions.filter(item => item.apprenant_id === selectedLearner.id).length === 0 ? <p className="of-form-hint">Aucune inscription enregistrée.</p> : <div className="of-session-list">{inscriptions.filter(item => item.apprenant_id === selectedLearner.id).map(item => { const session = sessions.find(row => row.id === item.session_id); const formation = session && formations.find(row => row.id === session.formation_id); return <article className="of-session-row" key={item.id}><div className="of-session-date"><strong>{session?.date_debut ? new Date(session.date_debut + 'T12:00:00').getDate() : '—'}</strong><span>{session?.date_debut ? new Intl.DateTimeFormat('fr-FR',{month:'short'}).format(new Date(session.date_debut + 'T12:00:00')) : 'Session'}</span></div><div className="of-session-main"><h3>{formation?.intitule || 'Formation'}</h3><p>{session ? formatDate(session.date_debut) + (session.date_fin ? ' – ' + formatDate(session.date_fin) : '') : 'Dates à définir'} · {item.financeur || 'Financement non précisé'}</p></div><div className="of-session-actions"><span className="of-status">{item.statut.replaceAll('_',' ')}</span></div></article>})}</div>}
            </section>
            )}
            {learnerTab === 'synthese' && (
            <section className="of-file-section">
              <div className="of-file-section-head"><div><h3>Dossiers issus des devis acceptés</h3><p>Rattache les dossiers commerciaux à cette personne lorsqu’elle est bien bénéficiaire de la formation.</p></div></div>
              {(() => { const linkedIds = (workspace.dossierBeneficiaries || []).filter(item => item.apprenant_id === selectedLearner.id).map(item => item.dossier_id); const linked = dossiers.filter(item => linkedIds.includes(item.id)); const available = dossiers.filter(item => !linkedIds.includes(item.id)); return <><div className="of-document-list">{linked.map(item => <div className="of-document-row" key={item.id}><div><strong>{item.numero_devis || 'Devis accepté'}</strong><small>Accepté le {item.accepte_at ? new Intl.DateTimeFormat('fr-FR',{dateStyle:'long'}).format(new Date(item.accepte_at)) : '—'} · {formatPrice(item.devis_snapshot?.montant_ttc)} TTC</small></div><span className="of-status">{item.statut.replaceAll('_',' ')}</span></div>)}</div>{available.length > 0 && <div className="of-document-upload"><select value={dossierToLink} onChange={event => setDossierToLink(event.target.value)}><option value="">Sélectionner un devis accepté</option>{available.map(item => <option key={item.id} value={item.id}>{item.numero_devis || item.id.slice(0,8)} · {item.payeur_snapshot?.entreprise || item.devis_snapshot?.client_snapshot?.nom || 'Client'} · {formatPrice(item.devis_snapshot?.montant_ttc)}</option>)}</select><button type="button" className="of-button of-button-primary" disabled={!dossierToLink} onClick={async () => { try { await linkOFDossierToLearner(organisation.id, dossierToLink, selectedLearner.id); setDossierToLink(''); await refresh() } catch (linkError) { setError(linkError.message || 'Impossible de rattacher le dossier.') } }}>Rattacher au dossier apprenant</button></div>}</> })()}
            </section>
            )}
            {learnerTab === 'facturation' && (
            <section className="of-file-section">
              <div className="of-file-section-head"><div><h3>Facturation et règlements</h3><p>Documents financiers issus du CRM, sans duplication.</p></div></div>
              {(() => { const relation = workspace.relationByContactId?.[String(selectedLearner.contact_id)]; const rows = (workspace.invoices || []).filter(invoice => relation && invoice.relation_id === relation.id); return rows.length ? <div className="of-table-wrap"><table className="of-table"><thead><tr><th>Facture</th><th>Émise le</th><th>Échéance</th><th>Montant TTC</th><th>Réglé</th><th>Reste dû</th><th>Statut</th></tr></thead><tbody>{rows.map(invoice => { const paid = (workspace.invoicePayments || []).filter(payment => payment.facture_id === invoice.id).reduce((sum,payment)=>sum+Number(payment.montant||0),0); return <tr key={invoice.id}><td><strong>{invoice.numero || invoice.libelle || 'Brouillon'}</strong></td><td>{invoice.date_emission || '—'}</td><td>{invoice.date_echeance || '—'}</td><td>{formatPrice(invoice.montant_ttc)}</td><td>{formatPrice(paid)}</td><td>{formatPrice(Math.max(0, Number(invoice.montant_ttc || 0) - paid))}</td><td>{invoice.statut === 'paid' ? 'Réglée' : invoice.statut === 'late' ? 'En retard' : paid > 0 ? 'Paiement partiel' : invoice.statut === 'sent' ? 'Émise · en attente' : invoice.statut === 'draft' ? 'Brouillon' : invoice.statut}</td></tr>})}</tbody></table></div> : <p className="of-form-hint">Aucune facture CRM rattachée à la relation de cette personne.</p> })()}
            </section>
            )}
            {learnerTab === 'documents' && (
            <section className="of-file-section">
              <div className="of-file-section-head"><div><h3>Documents et preuves</h3><p>Dépose les pièces justificatives dans le dossier sécurisé de l’apprenant.</p></div></div>
              <div className="of-document-upload"><select value={documentCategory} onChange={event => setDocumentCategory(event.target.value)}><option value="preuve">Preuve / justificatif</option><option value="convention">Convention</option><option value="contrat">Contrat</option><option value="programme">Programme</option><option value="convocation">Convocation</option><option value="emargement">Émargement</option><option value="evaluation">Évaluation</option><option value="attestation">Attestation / certificat</option><option value="autre">Autre document</option></select><label className="of-button of-button-primary">{uploadingDocument ? 'Téléversement…' : 'Ajouter un document'}<input type="file" hidden disabled={uploadingDocument} onChange={async event => { const file = event.target.files?.[0]; if (!file) return; setUploadingDocument(true); setError(''); try { await uploadOFDossierDocument(organisation.id, selectedLearner.id, file, documentCategory); await refresh() } catch (uploadError) { setError(uploadError.message || 'Impossible de déposer ce document.') } finally { setUploadingDocument(false); event.target.value = '' } }} /></label></div>
              {(workspace.dossierDocuments || []).filter(item => item.apprenant_id === selectedLearner.id).length ? <div className="of-document-list">{workspace.dossierDocuments.filter(item => item.apprenant_id === selectedLearner.id).map(doc => <div className="of-document-row" key={doc.id}><div><strong>{doc.nom_fichier}</strong><small>{doc.categorie.replaceAll('_',' ')} · {new Intl.DateTimeFormat('fr-FR',{dateStyle:'short'}).format(new Date(doc.created_at))}</small></div><button type="button" className="of-button of-button-soft" onClick={async () => { try { const url = await getOFDossierDocumentUrl(doc.chemin_stockage); window.open(url, '_blank', 'noopener,noreferrer') } catch (openError) { setError(openError.message || 'Ouverture impossible.') } }}>Ouvrir</button></div>)}</div> : <p className="of-form-hint">Aucune pièce jointe pour le moment.</p>}
            </section>
            )}
            {learnerTab === 'historique' && (
            <section className="of-file-section">
              <div className="of-file-section-head"><div><h3>Traçabilité</h3><p>Événements enregistrés sur les éléments du dossier.</p></div></div>
              {(workspace.auditEvents || []).filter(event => event.entity_table === 'of_apprenants' && event.entity_id === selectedLearner.id || event.entity_table === 'of_inscriptions' && inscriptions.some(item => item.id === event.entity_id && item.apprenant_id === selectedLearner.id) || event.entity_table === 'of_dossier_documents' && (workspace.dossierDocuments || []).some(item => item.id === event.entity_id && item.apprenant_id === selectedLearner.id) || event.entity_table === 'of_dossier_beneficiaires' && (workspace.dossierBeneficiaries || []).some(item => item.id === event.entity_id && item.apprenant_id === selectedLearner.id)).map(event => <div className="of-audit-row" key={event.id}><strong>{event.entity_table.replaceAll('_',' ')}</strong><span>{event.action === 'INSERT' ? 'Création' : event.action === 'UPDATE' ? 'Modification' : 'Suppression'}</span><small>{new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short'}).format(new Date(event.occurred_at))}</small></div>)}
            </section>
            )}
          </section>
        </div>
      )}

      {modal && (
        <div className="of-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setModal(null) }}>
          <section className="of-modal" role="dialog" aria-modal="true" aria-labelledby="of-modal-title">
            <header><div><span className="of-eyebrow">ORGANISME DE FORMATION</span><h2 id="of-modal-title">{modal === 'formation' ? 'Nouvelle formation' : modal === 'session' ? 'Nouvelle session' : modal === 'apprenant' ? 'Nouvel apprenant' : 'Inscrire un apprenant'}</h2></div><button type="button" className="of-close" onClick={() => setModal(null)} aria-label="Fermer">×</button></header>
            <form onSubmit={handleSave}>
              {modal === 'formation' && (
                <>
                  <label>Intitulé de la formation<input name="intitule" value={form.intitule || ''} onChange={updateField} required placeholder="Ex. Créer et gérer son organisme de formation" /></label>
                  <div className="of-form-grid"><label>Référence<input name="reference" value={form.reference || ''} onChange={updateField} placeholder="OF-001" /></label><label>Durée (heures)<input name="duree_heures" type="number" min="0" step="0.5" value={form.duree_heures || ''} onChange={updateField} /></label></div>
                  <div className="of-form-grid"><label>Prix HT (€)<input name="prix_ht" type="number" min="0" step="0.01" value={form.prix_ht || ''} onChange={updateField} /></label><label>Modalité<select name="modalite" value={form.modalite || 'presentiel'} onChange={updateField}>{MODALITES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label></div>
                  <label>Description<textarea name="description" rows="3" value={form.description || ''} onChange={updateField} placeholder="Présentez les objectifs et le contenu de la formation…" /></label>
                </>
              )}
              {modal === 'session' && (
                <>
                  <label>Formation<select name="formation_id" value={form.formation_id || ''} onChange={updateField} required><option value="">Sélectionner une formation</option>{formations.filter(item => item.actif).map(item => <option key={item.id} value={item.id}>{item.intitule}</option>)}</select></label>
                  <div className="of-form-grid"><label>Date de début<input name="date_debut" type="date" value={form.date_debut || ''} onChange={updateField} /></label><label>Date de fin<input name="date_fin" type="date" value={form.date_fin || ''} onChange={updateField} /></label></div>
                  <div className="of-form-grid"><label>Modalité<select name="modalite" value={form.modalite || 'presentiel'} onChange={updateField}>{MODALITES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label>Capacité<input name="capacite" type="number" min="1" value={form.capacite || ''} onChange={updateField} /></label></div>
                  <div className="of-form-grid"><label>Lieu / lien<input name="lieu" value={form.lieu || ''} onChange={updateField} /></label><label>Formateur<input name="formateur_nom" value={form.formateur_nom || ''} onChange={updateField} /></label></div>
                </>
              )}
              {modal === 'apprenant' && (
                <>
                  <label>Rattacher à un contact CRM existant
                    <select name="contact_id" value={form.contact_id || ''} onChange={updateField}>
                      <option value="">Créer une nouvelle fiche personne</option>
                      {contacts.map(contact => <option key={contact.id} value={contact.id}>{contact.prenom} {contact.nom}{contact.email ? ' — ' + contact.email : ''}</option>)}
                    </select>
                  </label>
                  {!form.contact_id && <>
                    <div className="of-form-grid"><label>Prénom<input name="prenom" value={form.prenom || ''} onChange={updateField} required /></label><label>Nom<input name="nom" value={form.nom || ''} onChange={updateField} required /></label></div>
                    <label>Email<input name="email" type="email" value={form.email || ''} onChange={updateField} /></label>
                    <label>Téléphone<input name="telephone" value={form.telephone || ''} onChange={updateField} /></label>
                  </>}
                  {form.contact_id && <p className="of-form-hint">La fiche personne existante sera réutilisée. Aucune nouvelle identité ne sera créée.</p>}
                  <label>Entreprise<input name="entreprise" value={form.entreprise || ''} onChange={updateField} /></label>
                </>
              )}
              {modal === 'inscription' && (
                <>
                  <label>Apprenant<select name="apprenant_id" value={form.apprenant_id || ''} onChange={updateField} required><option value="">Sélectionner un apprenant</option>{apprenants.map(item => <option key={item.id} value={item.id}>{item.prenom} {item.nom}{item.entreprise ? ` — ${item.entreprise}` : ''}</option>)}</select></label>
                  <div className="of-form-grid"><label>Prix HT (€)<input name="prix_ht" type="number" min="0" step="0.01" value={form.prix_ht || ''} onChange={updateField} /></label><label>Financeur<input name="financeur" value={form.financeur || ''} onChange={updateField} placeholder="Entreprise, OPCO, CPF…" /></label></div>
                  {apprenants.length === 0 && <p className="of-form-hint">Ajoutez d’abord un apprenant dans le répertoire.</p>}
                </>
              )}
              {error && <div className="of-alert of-alert-error">{error}</div>}
              <footer><button type="button" className="of-button of-button-soft" onClick={() => setModal(null)}>Annuler</button><button type="submit" className="of-button of-button-primary" disabled={saving || (modal === 'inscription' && !apprenants.length)}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button></footer>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}
