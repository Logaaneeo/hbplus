import { useEffect, useState } from 'react'
import { loadOFProspectDetails, saveOFProspectDetails } from './ofService.js'

const EMPTY = {
  origine_contact: 'manual',
  type_client: 'particulier',
  date_naissance: '',
  adresse: '',
  code_postal: '',
  ville: '',
  pays: 'France',
  raison_sociale: '',
  siret: '',
  payeur_nom: '',
  payeur_email: '',
  payeur_adresse: '',
  date_demande: new Date().toISOString().slice(0, 10),
  formation_souhaitee: '',
  objectifs: '',
  statut_professionnel: '',
  fonction: '',
  employeur: '',
  niveau_initial: '',
  prerequis_notes: '',
  modalite_souhaitee: 'indifferent',
  periode_souhaitee: '',
  financement_type: 'a_definir',
  financeur: '',
  financement_statut: 'a_etudier',
  session_id: '',
  notes: '',
}

const ORIGINS = [
  ['internet', 'Site internet'],
  ['email', 'E-mail'],
  ['telephone', 'Téléphone'],
  ['recommandation', 'Recommandation'],
  ['reseau', 'Réseau'],
  ['manual', 'Saisie manuelle'],
]

export default function OFProspectDetails({ opportunityId, contactId }) {
  const [form, setForm] = useState(EMPTY)
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [hasSaved, setHasSaved] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    loadOFProspectDetails(opportunityId)
      .then(({ details, sessions: availableSessions }) => {
        if (!active) return
        setForm({ ...EMPTY, ...details, session_id: details.session_id || '' })
        setSessions(availableSessions)
        setHasSaved(Boolean(details.id))
      })
      .catch(loadError => {
        if (active) setError(loadError.message || 'Impossible de charger les informations OF du prospect.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [opportunityId])

  function update(name, value) {
    setForm(current => ({ ...current, [name]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!contactId) {
      setError('Cette opportunité doit être rattachée à une fiche contact avant de compléter son dossier prospect OF.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const saved = await saveOFProspectDetails({
        ...form,
        opportunite_id: opportunityId,
        contact_id: contactId,
      })
      setForm({ ...EMPTY, ...saved, session_id: saved.session_id || '' })
      setHasSaved(true)
      setNotice('Les informations du prospect OF ont été enregistrées.')
    } catch (saveError) {
      setError(saveError.message || 'Enregistrement impossible. Vérifiez vos droits et les informations saisies.')
    } finally {
      setSaving(false)
    }
  }

  const selectedSession = sessions.find(item => item.id === form.session_id)

  return (
    <section className="of-prospect-details">
      <header className="of-prospect-details-header">
        <div>
          <span className="of-eyebrow">DOSSIER PROSPECT · ORGANISME DE FORMATION</span>
          <h2>Qualification et préparation de la formation</h2>
          <p>Les informations propres au parcours OF sont rattachées à cette opportunité CRM, sans créer une seconde fiche personne.</p>
        </div>
        <span className={hasSaved ? 'of-prospect-save-state is-saved' : 'of-prospect-save-state'}>
          {hasSaved ? 'Dossier OF enregistré' : 'À compléter'}
        </span>
      </header>

      {loading ? <div className="of-loading">Chargement des informations du prospect…</div> : (
        <form className="of-prospect-form" onSubmit={handleSubmit}>
          {error && <div className="of-alert of-alert-error" role="alert">{error}</div>}
          {notice && <div className="of-alert of-alert-success" role="status">{notice}</div>}

          <section className="of-prospect-section">
            <div className="of-prospect-section-title"><span>01</span><div><h3>Identité, coordonnées et demande</h3><p>Les données d’identité complémentaires restent facultatives et sont collectées selon le contexte de contractualisation.</p></div></div>
            <div className="of-prospect-grid">
              <label>Type de prospect<select value={form.type_client || 'particulier'} onChange={event => update('type_client', event.target.value)}><option value="particulier">Particulier</option><option value="entreprise">Entreprise</option></select></label>
              <label>Origine du contact<select value={form.origine_contact || 'manual'} onChange={event => update('origine_contact', event.target.value)}>{ORIGINS.map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label>Date de la demande<input type="date" value={form.date_demande || ''} onChange={event => update('date_demande', event.target.value)} /></label>
              <label>Nom / raison sociale<input value={form.raison_sociale || ''} onChange={event => update('raison_sociale', event.target.value)} placeholder="Si entreprise ou structure" /></label>
              <label>SIRET<input value={form.siret || ''} onChange={event => update('siret', event.target.value)} placeholder="Si nécessaire" /></label>
              <label>Date de naissance<input type="date" value={form.date_naissance || ''} onChange={event => update('date_naissance', event.target.value)} /></label>
              <label>Adresse<input value={form.adresse || ''} onChange={event => update('adresse', event.target.value)} /></label>
              <label>Code postal<input value={form.code_postal || ''} onChange={event => update('code_postal', event.target.value)} /></label>
              <label>Ville<input value={form.ville || ''} onChange={event => update('ville', event.target.value)} /></label>
              <label>Pays<input value={form.pays || ''} onChange={event => update('pays', event.target.value)} /></label>
              <label className="is-wide">Formation souhaitée<input value={form.formation_souhaitee || ''} onChange={event => update('formation_souhaitee', event.target.value)} placeholder="Intitulé ou besoin exprimé" /></label>
              <label className="is-wide">Objectifs exprimés<textarea rows="3" value={form.objectifs || ''} onChange={event => update('objectifs', event.target.value)} placeholder="Qu'attend le prospect de cette formation ?" /></label>
            </div>
          </section>

          <section className="of-prospect-section">
            <div className="of-prospect-section-title"><span>02</span><div><h3>Profil et qualification</h3><p>Recueillir les éléments utiles pour vérifier l’adéquation avec la formation.</p></div></div>
            <div className="of-prospect-grid">
              <label>Situation professionnelle<input value={form.statut_professionnel || ''} onChange={event => update('statut_professionnel', event.target.value)} placeholder="Salarié, indépendant, demandeur d'emploi…" /></label>
              <label>Fonction<input value={form.fonction || ''} onChange={event => update('fonction', event.target.value)} /></label>
              <label>Employeur<input value={form.employeur || ''} onChange={event => update('employeur', event.target.value)} /></label>
              <label>Niveau / expérience initiale<input value={form.niveau_initial || ''} onChange={event => update('niveau_initial', event.target.value)} /></label>
              <label className="is-wide">Prérequis et points à vérifier<textarea rows="3" value={form.prerequis_notes || ''} onChange={event => update('prerequis_notes', event.target.value)} /></label>
            </div>
          </section>

          <section className="of-prospect-section">
            <div className="of-prospect-section-title"><span>03</span><div><h3>Organisation souhaitée</h3><p>Préparer une affectation cohérente sans confirmer prématurément l’inscription.</p></div></div>
            <div className="of-prospect-grid">
              <label>Modalité souhaitée<select value={form.modalite_souhaitee || 'indifferent'} onChange={event => update('modalite_souhaitee', event.target.value)}><option value="indifferent">À définir</option><option value="presentiel">Présentiel</option><option value="distanciel">À distance</option><option value="hybride">Hybride</option><option value="elearning">E-learning</option></select></label>
              <label>Période / disponibilités<input value={form.periode_souhaitee || ''} onChange={event => update('periode_souhaitee', event.target.value)} placeholder="Ex. janvier 2027, mercredis…" /></label>
              <label className="is-wide">Session envisagée<select value={form.session_id || ''} onChange={event => update('session_id', event.target.value)}><option value="">Aucune session affectée</option>{sessions.map(session => <option key={session.id} value={session.id} disabled={session.places_restantes === 0 && session.id !== form.session_id}>{session.formation?.intitule || 'Formation'} · {session.reference || 'Session'} · {session.date_debut || 'Date à définir'} · {session.statut}{session.places_restantes == null ? '' : ' · ' + session.places_restantes + ' place(s) restante(s)'}</option>)}</select></label>
              {selectedSession && <p className="of-prospect-session-note">Session sélectionnée : {selectedSession.formation?.intitule || 'Formation'} — {selectedSession.date_debut || 'Date à définir'}{selectedSession.date_fin ? ' au ' + selectedSession.date_fin : ''}. {selectedSession.places_restantes == null ? 'Capacité non limitée.' : selectedSession.places_restantes + ' place(s) restante(s).'} Cette affectation reste une intention commerciale, elle ne crée pas une inscription.</p>}
            </div>
          </section>

          <section className="of-prospect-section">
            <div className="of-prospect-section-title"><span>04</span><div><h3>Financement</h3><p>Suivre le financeur envisagé et l’avancement de la prise en charge.</p></div></div>
            <div className="of-prospect-grid">
              <label>Mode de financement<select value={form.financement_type || 'a_definir'} onChange={event => update('financement_type', event.target.value)}><option value="a_definir">À définir</option><option value="personnel">Autofinancement</option><option value="employeur">Employeur</option><option value="opco">OPCO</option><option value="cpf">CPF</option><option value="france_travail">France Travail</option><option value="autre">Autre</option></select></label>
              <label>Organisme financeur<input value={form.financeur || ''} onChange={event => update('financeur', event.target.value)} placeholder="Nom de l'OPCO ou de l'organisme" /></label>
              <label>Nom du payeur<input value={form.payeur_nom || ''} onChange={event => update('payeur_nom', event.target.value)} /></label>
              <label>E-mail du payeur<input type="email" value={form.payeur_email || ''} onChange={event => update('payeur_email', event.target.value)} /></label>
              <label className="is-wide">Adresse de facturation du payeur<input value={form.payeur_adresse || ''} onChange={event => update('payeur_adresse', event.target.value)} /></label>
              <label>État du financement<select value={form.financement_statut || 'a_etudier'} onChange={event => update('financement_statut', event.target.value)}><option value="a_etudier">À étudier</option><option value="a_demander">À demander</option><option value="en_attente">En attente</option><option value="accepte">Accepté</option><option value="refuse">Refusé</option><option value="sans_objet">Sans objet</option></select></label>
            </div>
          </section>

          <section className="of-prospect-section">
            <div className="of-prospect-section-title"><span>05</span><div><h3>Notes internes</h3><p>Informations complémentaires utiles au suivi commercial et administratif.</p></div></div>
            <label className="of-prospect-full-label">Notes<textarea rows="4" value={form.notes || ''} onChange={event => update('notes', event.target.value)} placeholder="Éléments à conserver dans le dossier prospect…" /></label>
          </section>

          <footer className="of-prospect-form-footer">
            <span>Les informations sont conservées sur l’opportunité existante.</span>
            <button type="submit" className="of-button of-button-primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer le dossier prospect'}</button>
          </footer>
        </form>
      )}
    </section>
  )
}
