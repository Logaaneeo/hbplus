import { useState, useEffect, useRef } from 'react'
import {
  creerProjet,
  getProjets,
  mettreAJourProjet,
  getElementsProjet,
  mettreAJourIdee,
  getContacts,
  getDocumentsProjet,
  uploadDocumentProjet,
  ajouterLienProjet,
  supprimerDocumentProjet,
  getNotesProjet,
  ajouterNoteProjet,
  supprimerNoteProjet,
  getContactsProjet,
  setContactsProjet,
  setObjectifsProjet,
  getIdeesLieesProjets,
} from '../../db.js'
import FolderSketch from '../../components/sketches/Folder.jsx'
import { Button, Card, EmptyState } from '../../components/ui/index.js'
import MonEntreprisePage from '../entreprise/MonEntreprisePage.jsx'

// ──────────────────────────────────────────────────────────────
// HB+ · Page Projets
// Design : podium (TOP 3) posé sur un panneau effet verre + classement
// transparent, puis la liste horizontale de tous les autres projets.
// Un clic sur une carte ouvre la fiche projet (cockpit) via onNavigate.
// ──────────────────────────────────────────────────────────────

const VIOLET = '#AA3BFF'

// Le score utilise un champ `impact` (1-5) sur `projets`. Tant que la
// colonne n'existe pas côté Supabase, on retombe sur cette valeur médiane
// (ni sous- ni sur-évalué) — voir creerNouveauProjet() pour le filet de
// sécurité côté écriture.
const IMPACT_PAR_DEFAUT = 3

const ETATS_PROJET = [
  { id: 'naissante', label: 'Idée naissante', min: 0 },
  { id: 'forme', label: 'Prend forme', min: 20 },
  { id: 'construction', label: 'En construction', min: 45 },
  { id: 'lancement', label: 'Prêt au lancement', min: 75 },
  { id: 'lance', label: 'Lancé', min: 95 },
]

const ROADMAP = [
  { id: 'idee', label: 'Idée', icon: '🌱', min: 0 },
  { id: 'reflexions', label: 'Premières réflexions', icon: '🧠', min: 15 },
  { id: 'maquette', label: 'Maquette', icon: '📐', min: 35 },
  { id: 'developpement', label: 'Développement', icon: '⚒️', min: 55 },
  { id: 'lancement', label: 'Lancement', icon: '🚀', min: 80 },
  { id: 'evolution', label: 'Évolution', icon: '✨', min: 95 },
]

const ROADMAP_SOUS_TITRES = {
  idee: 'Tout a commencé par une intuition.',
  reflexions: 'Le problème devient limpide.',
  maquette: "L'idée prend forme.",
  developpement: "L'idée devient réelle.",
  lancement: 'Le grand jour approche.',
  evolution: "L'histoire ne fait que commencer.",
}

const STATUTS_TACHE = ['À faire', 'En cours', 'Bloqué', 'Terminé']

const COULEUR_STATUT = {
  'En cours':     { fg: '#7A1FD6', bg: '#F3EBFF' },
  'Presque fini': { fg: '#1F8A74', bg: '#E4F5F0' },
  'En réflexion': { fg: '#B26A12', bg: '#FBEFDD' },
  'En pause':     { fg: '#8A8397', bg: '#F0EEF4' },
}

const TRIS = [
  { id: 'priorite',   label: 'Priorité' },
  { id: 'deadline',   label: 'Échéance' },
  { id: 'avancement', label: 'Avancement' },
  { id: 'idees',      label: 'Idées' },
  { id: 'recents',    label: 'Récents' },
]

function joursRestants(deadline) {
  if (!deadline) return null

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const d = new Date(deadline)
  d.setHours(0, 0, 0, 0)

  return Math.ceil((d - today) / (1000 * 60 * 60 * 24))
}

function badgeDeadline(deadline) {
  const j = joursRestants(deadline)

  if (j === null) return null
  if (j < 0) return { label: 'En retard', tone: 'danger' }
  if (j === 0) return { label: "Aujourd’hui", tone: 'danger' }
  if (j <= 7) return { label: `${j}j`, tone: 'warning' }

  return {
    label: new Date(deadline).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }),
    tone: 'neutral',
  }
}

function etatProjet(projet) {
  const progression = Number(projet.progression || 0)
  return [...ETATS_PROJET].reverse().find((etat) => progression >= etat.min) || ETATS_PROJET[0]
}

function couleurEtat(projet) {
  const progression = Number(projet.progression || 0)
  const jours = joursRestants(projet.deadline)

  if (jours !== null && jours <= 7 && progression < 80) return 'is-urgent'
  if (progression >= 95) return 'is-launched'
  if (progression >= 75) return 'is-launch'
  if (progression >= 45) return 'is-build'
  if (progression >= 20) return 'is-shaping'
  return 'is-seed'
}

function joursDeVie(projet) {
  if (!projet?.created_at) return null

  const debut = new Date(projet.created_at)
  if (Number.isNaN(debut.getTime())) return null
  debut.setHours(0, 0, 0, 0)

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  return Math.max(0, Math.round((today - debut) / (1000 * 60 * 60 * 24)))
}

function phraseVie(projet) {
  const j = joursDeVie(projet)

  if (j === null) return 'Cette idée est en train de prendre vie.'
  if (j === 0) return "Cette idée est née aujourd’hui."
  if (j === 1) return 'Cette idée avance depuis hier.'
  return `Cette idée avance depuis ${j} jours.`
}

// Urgence dérivée de la vraie deadline (date ISO), pas d'un libellé fixe.
function urgenceDeDeadline(deadline) {
  const j = joursRestants(deadline)
  if (j === null) return 0
  if (j <= 0) return 30
  if (j <= 3) return 26
  if (j <= 7) return 20
  if (j <= 14) return 12
  if (j <= 30) return 6
  return 3
}

// Classement transparent : Impact (posé, 1-5) × Attention (idées liées,
// réel via idees_projets) + une pincée d'urgence de deadline.
function scoreProjet(p, nbIdees) {
  const impact = Number.isFinite(p.impact) ? p.impact : IMPACT_PAR_DEFAUT
  const attention = Math.min(nbIdees, 12) * 3.2
  return Math.round(impact * 20 + attention + urgenceDeDeadline(p.deadline))
}

function raison(p, nbIdees) {
  const impact = Number.isFinite(p.impact) ? p.impact : IMPACT_PAR_DEFAUT
  const bouts = []
  if (impact >= 5) bouts.push('impact majeur')
  else if (impact >= 4) bouts.push('fort impact')
  if (nbIdees >= 10) bouts.push('ton cerveau y revient souvent')
  else if (nbIdees >= 5) bouts.push('ton cerveau y revient')
  const j = joursRestants(p.deadline)
  if (j !== null && j <= 7) bouts.push('échéance proche')
  if (Number(p.progression || 0) >= 80) bouts.push('à deux doigts du bout')
  return bouts.slice(0, 2).join(' · ') || 'avance régulièrement'
}

function formatDeadline(deadline) {
  if (!deadline) return null
  const j = joursRestants(deadline)
  if (j !== null && j < 0) return 'En retard'
  if (j === 0) return "Aujourd’hui"
  return new Date(deadline).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

// ── Icônes fines ──
const Ico = {
  bulb: (p) => (<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.3 1 2.5h6c0-1.2.3-1.8 1-2.5A6 6 0 0 0 12 3Z"/></svg>),
  clock: (p) => (<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>),
  spark: (p) => (<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/></svg>),
  crown: (p) => (<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M4 8l3.5 3L12 5l4.5 6L20 8l-1.5 10h-13L4 8Z"/></svg>),
}

function Brain({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M24 9c-3 0-5 1.8-5.6 4.2C15.6 13 13 15.4 13 18.6c0 1 .3 2 .8 2.8-1.4.9-2.3 2.4-2.3 4.2 0 2 1.2 3.8 3 4.6.2 2.7 2.5 4.8 5.3 4.8 1.6 0 3-.7 4-1.8"
        stroke={VIOLET} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M24 9c3 0 5 1.8 5.6 4.2C32.4 13 35 15.4 35 18.6c0 1-.3 2-.8 2.8 1.4.9 2.3 2.4 2.3 4.2 0 2-1.2 3.8-3 4.6-.2 2.7-2.5 4.8-5.3 4.8-1.6 0-3-.7-4-1.8"
        stroke={VIOLET} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M24 12v25" stroke={VIOLET} strokeWidth="1.5" strokeLinecap="round" opacity="0.45"/>
      <path d="M20 18c1.4.6 2.6.6 4 0M18.5 24c1.8.9 3.4.9 5.5 0M20 30c1.3.6 2.6.6 4 0" stroke={VIOLET} strokeWidth="1.3" strokeLinecap="round" opacity="0.5"/>
    </svg>
  )
}

function Barre({ valeur, fort = false }) {
  return (
    <div className="hb-bar">
      <div className="hb-bar-fill" style={{ width: `${valeur}%`, background: fort ? VIOLET : 'linear-gradient(90deg,#C77BFF,#AA3BFF)' }} />
    </div>
  )
}

function Attention({ n }) {
  const points = Math.min(5, Math.ceil((n || 0) / 3) || 0)
  return (
    <span className="hb-att" title={`${n || 0} idée${n > 1 ? 's' : ''} liée${n > 1 ? 's' : ''}`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="hb-att-dot" style={{ background: i < points ? VIOLET : '#E4DDF0' }} />
      ))}
    </span>
  )
}

// Sélecteur d'impact 1-5, réutilisé dans le formulaire de création et
// dans la fiche projet (édition rapide).
function ImpactSelect({ valeur, onChange }) {
  return (
    <div className="hb-impact-row" role="radiogroup" aria-label="Impact du projet">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n} type="button" role="radio" aria-checked={valeur === n}
          className={`hb-impact-dot ${n <= valeur ? 'is-on' : ''}`}
          onClick={() => onChange(n)} title={`Impact ${n}/5`}
        >
          {n}
        </button>
      ))}
    </div>
  )
}

// ── Une marche du podium (cliquable → ouvre la fiche projet) ──
function PodiumMarche({ p, place, onOuvrir }) {
  const st = COULEUR_STATUT[p.statut] || COULEUR_STATUT['En cours']
  const gagnant = place === 1
  const deadline = formatDeadline(p.deadline)
  return (
    <div className={`hb-pod-col hb-pod--${place}`}>
      <article
        className={`hb-pod-card ${gagnant ? 'hb-pod-card--win' : ''}`}
        role="button" tabIndex={0}
        onClick={() => onOuvrir(p)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOuvrir(p) } }}
      >
        {gagnant && <span className="hb-tete"><Ico.crown style={{ flexShrink: 0 }} />En tête</span>}
        <h3 className="hb-pod-nom">{p.nom}</h3>
        <p className="hb-raison"><Ico.spark style={{ flexShrink: 0 }} /><span>{raison(p, p.nbIdees)}</span></p>

        <div className="hb-pod-prog">
          <div className="hb-pod-prog-row"><span>{Number(p.progression || 0)}%</span></div>
          <Barre valeur={Number(p.progression || 0)} fort={gagnant} />
        </div>

        <footer className="hb-pod-foot">
          <span className="hb-meta"><Ico.bulb />{p.nbIdees || 0}</span>
          {deadline && <span className="hb-meta"><Ico.clock />{deadline}</span>}
          <span className="hb-statut" style={{ color: st.fg, background: st.bg }}>{p.statut || 'En cours'}</span>
        </footer>
      </article>

      <div className={`hb-step hb-step--${place}`}>
        <span className="hb-step-num">{place}</span>
      </div>
    </div>
  )
}

function ProjetCarte({ p, onOuvrir }) {
  const st = COULEUR_STATUT[p.statut] || COULEUR_STATUT['En cours']
  const deadline = formatDeadline(p.deadline)
  return (
    <article
      className="hb-card"
      role="button" tabIndex={0}
      onClick={() => onOuvrir(p)}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOuvrir(p) } }}
    >
      <div className="hb-card-head">
        <h4 className="hb-card-nom">{p.nom}</h4>
        <span className="hb-statut" style={{ color: st.fg, background: st.bg }}>{p.statut || 'En cours'}</span>
      </div>
      <div className="hb-card-prog">
        <div className="hb-card-prog-row">
          <span>Avancement</span><span style={{ color: '#1A1626', fontWeight: 600 }}>{Number(p.progression || 0)}%</span>
        </div>
        <Barre valeur={Number(p.progression || 0)} />
      </div>
      <div className="hb-card-foot">
        <span className="hb-meta"><Ico.bulb />{p.nbIdees || 0} idée{p.nbIdees > 1 ? 's' : ''}</span>
        {deadline
          ? <span className="hb-meta"><Ico.clock />{deadline}</span>
          : <span className="hb-meta hb-meta--faible">pas d'échéance</span>}
      </div>
      <Attention n={p.nbIdees} />
    </article>
  )
}

function TrefleSketch({ className }) {
  const feuille =
    'M100 92 C 93 74, 76 70, 71 56 C 67 44, 77 34, 88 39 C 94 42, 98 47, 100 53 C 102 47, 106 42, 112 39 C 123 34, 133 44, 129 56 C 124 70, 107 74, 100 92 Z'

  return (
    <svg viewBox="0 0 200 224" className={className} aria-hidden="true">
      <g
        stroke="currentColor"
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="rgba(168, 85, 247, 0.07)"
      >
        <path fill="none" d="M100 110 C 105 134, 91 148, 99 176 C 103 190, 96 200, 99 212" />
        <g transform="rotate(43 100 100)"><path d={feuille} /></g>
        <g transform="rotate(134 100 100)"><path d={feuille} /></g>
        <g transform="rotate(224 100 100)"><path d={feuille} /></g>
        <g transform="rotate(313 100 100)"><path d={feuille} /></g>
      </g>
    </svg>
  )
}

function ProjetDetail({ projet: projetInitial, user, onRetour, onMiseAJour }) {
  const uid = user?.id || projetInitial.utilisateur_id
  const prenom = user?.user_metadata?.prenom || 'toi'

  const [projet, setProjet] = useState(projetInitial)
  const [taches, setTaches] = useState([])

  // ── Ressources (atelier fusionné) ──
  const [objectifs, setObjectifs] = useState(projetInitial.objectifs || '')
  const [documents, setDocuments] = useState([])
  const [notesProjet, setNotesProjet] = useState([])
  const [nouvelleNote, setNouvelleNote] = useState('')
  const [contactsProjet, setContactsProjet] = useState([])
  const [tousContacts, setTousContacts] = useState([])
  const [ajoutContactOuvert, setAjoutContactOuvert] = useState(false)
  const [uploadEnCours, setUploadEnCours] = useState(false)
  const [ajoutLienOuvert, setAjoutLienOuvert] = useState(false)
  const [lienNom, setLienNom] = useState('')
  const [lienUrl, setLienUrl] = useState('')

  // ── Aperçu ressource (overlay) ──
  const [apercu, setApercu] = useState(null)
  const [contactPopup, setContactPopup] = useState(null)
  const [ressourcesPopup, setRessourcesPopup] = useState(false)

  const timerObjectifs = useRef(null)

  useEffect(() => {
    chargerTaches()
    chargerRessources()
    return () => { if (timerObjectifs.current) clearTimeout(timerObjectifs.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projet.id])

  async function chargerTaches() {
    const data = await getElementsProjet(projet.id)
    const liste = data || []
    setTaches(liste)

    const completees = liste.filter((t) => t.statut === 'Terminée' || t.statut === 'Terminé' || t.completee).length
    const progression = liste.length > 0 ? Math.round((completees / liste.length) * 100) : Number(projet.progression || 0)
    if (progression !== projet.progression) {
      const projetMisAJour = { ...projet, progression }
      await mettreAJourProjet(projet.id, { progression })
      setProjet(projetMisAJour)
      onMiseAJour?.(projetMisAJour)
    }
  }

  async function chargerRessources() {
    const [docs, notes, contactsLies, allContacts] = await Promise.all([
      getDocumentsProjet(projet.id),
      getNotesProjet(projet.id),
      getContactsProjet(projet, uid),
      getContacts(uid),
    ])
    setDocuments(docs)
    setNotesProjet(notes)
    setContactsProjet(contactsLies)
    setTousContacts(allContacts)
  }

  // ── Impact (édition rapide) ──
  async function changerImpact(valeur) {
    const projetMisAJour = { ...projet, impact: valeur }
    setProjet(projetMisAJour)
    onMiseAJour?.(projetMisAJour)
    const ok = await mettreAJourProjet(projet.id, { impact: valeur })
    if (!ok) console.warn("Impact non enregistré : la colonne `impact` existe-t-elle sur la table `projets` ?")
  }

  // ── Éléments liés au projet ──
  // V1 : aucune création ici. Tout naît dans la Banque / Décharge, puis
  // l'IA (ou l'utilisatrice) rattache le même objet central au projet.
  async function toggleTache(tache) {
    const estTerminee = tache.statut === 'Terminée' || tache.statut === 'Terminé' || tache.completee
    await mettreAJourIdee(tache.id, { statut: estTerminee ? 'Active' : 'Terminée' })
    await chargerTaches()
  }

  async function changerStatutTache(id, statut) {
    await mettreAJourIdee(id, { statut })
    setTaches((current) => current.map((t) => (t.id === id ? { ...t, statut } : t)))
  }

  // ── Objectifs (autosave) ──
  function mettreAJourObjectifs(valeur) {
    setObjectifs(valeur)
    if (timerObjectifs.current) clearTimeout(timerObjectifs.current)
    timerObjectifs.current = setTimeout(() => setObjectifsProjet(projet.id, valeur), 900)
  }

  // ── Documents ──
  async function onUploadFichier(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setUploadEnCours(true)
    const doc = await uploadDocumentProjet(projet.id, uid, file)
    setUploadEnCours(false)
    event.target.value = ''
    if (doc) setDocuments((d) => [doc, ...d])
  }
  async function ajouterLien() {
    if (!lienNom.trim() || !lienUrl.trim()) return
    const doc = await ajouterLienProjet(projet.id, uid, lienNom.trim(), lienUrl.trim())
    if (doc) setDocuments((d) => [doc, ...d])
    setLienNom(''); setLienUrl(''); setAjoutLienOuvert(false)
  }
  async function retirerDocument(id) {
    await supprimerDocumentProjet(id)
    setDocuments((d) => d.filter((x) => x.id !== id))
    setApercu((a) => (a && a.id === id ? null : a))
  }

  // ── Notes horodatées ──
  async function ajouterNote() {
    if (!nouvelleNote.trim()) return
    const note = await ajouterNoteProjet(projet.id, uid, nouvelleNote.trim(), prenom)
    if (note) setNotesProjet((n) => [note, ...n])
    setNouvelleNote('')
  }
  async function retirerNote(id) {
    await supprimerNoteProjet(id)
    setNotesProjet((n) => n.filter((x) => x.id !== id))
  }

  // ── Contacts liés ──
  async function lierContact(contact) {
    const ids = [...contactsProjet.map((c) => c.id), contact.id]
    await setContactsProjet(projet.id, ids)
    setContactsProjet((c) => [...c, contact])
    setAjoutContactOuvert(false)
  }
  async function delierContact(id) {
    const ids = contactsProjet.filter((c) => c.id !== id).map((c) => c.id)
    await setContactsProjet(projet.id, ids)
    setContactsProjet((c) => c.filter((x) => x.id !== id))
  }

  // ── Ressources unifiées (fichiers + liens) ──
  const ressources = documents.map((d) => {
    const estLien = d.type_fichier === 'lien'
    const type = estLien
      ? 'lien'
      : (d.type_fichier || '').includes('image') || /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(d.nom_fichier || '')
        ? 'image'
        : (d.type_fichier || '').includes('pdf') || /\.pdf$/i.test(d.nom_fichier || '')
          ? 'pdf'
          : 'fichier'
    return { ...d, kind: type }
  })
  const contactsDispo = tousContacts.filter((c) => !contactsProjet.some((cp) => cp.id === c.id))

  const completees = taches.filter((t) => t.statut === 'Terminée' || t.statut === 'Terminé' || t.completee).length
  const badge = badgeDeadline(projet.deadline)
  const etat = etatProjet(projet)
  const couleur = couleurEtat(projet)
  const impact = Number.isFinite(projet.impact) ? projet.impact : IMPACT_PAR_DEFAUT

  const progression = Number(projet.progression || 0)
  let indexCourant = 0
  ROADMAP.forEach((step, index) => { if (progression >= step.min) indexCourant = index })

  function initiales(c) {
    return `${(c.prenom || '')[0] || ''}${(c.nom || '')[0] || ''}`.toUpperCase() || '?'
  }
  function categorieContact(categorie) {
    const MAP = {
      Professionnel: { color: '#0E7C7B', bg: '#E0F5F4' },
      Mentor: { color: '#AA3BFF', bg: 'var(--hb-accent-soft)' },
      Famille: { color: '#D4A017', bg: 'rgba(212,160,23,.12)' },
      Amis: { color: '#3563E9', bg: 'rgba(53,99,233,.10)' },
      Autre: { color: 'var(--hb-text-muted)', bg: 'var(--hb-surface-soft)' },
    }
    return MAP[categorie] || MAP.Autre
  }
  function tailleLisible(o) {
    if (!o) return ''
    if (o < 1024) return `${o} o`
    if (o < 1024 * 1024) return `${Math.round(o / 1024)} Ko`
    return `${(o / (1024 * 1024)).toFixed(1)} Mo`
  }
  function dateNote(iso) {
    return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
  }
  function hote(url) {
    return (url || '').replace(/^https?:\/\//, '').split('/')[0]
  }

  // Clic sur une ressource : lien → nouvel onglet ; fichier → aperçu overlay.
  function ouvrirRessource(r) {
    if (r.kind === 'lien') { window.open(r.url, '_blank', 'noopener,noreferrer'); return }
    setApercu(r)
  }

  const vignette = { image: 'IMG', pdf: 'PDF', fichier: 'FIC', lien: '↗' }

  return (
    <div className={`hb-cockpit-shell ${couleur} hb-lift-in-down`}>
      <div className="hb-floor-inner hb-fiche-inner">

        <button className="hb-cockpit-remonter" onClick={onRetour} type="button">
          <span aria-hidden="true">↑</span> Remonter aux projets
        </button>

        {/* ══════════ LEADER · pleine largeur ══════════ */}
        <div className="hb-cockpit-hero hb-fiche-leader">
          <div className="hb-cockpit-halo" aria-hidden="true" />

          <div className="hb-leader-haut">
            <div className="hb-cockpit-hero-contenu">
              <p className="hb-kicker">
                <span className={`hb-etat-dot ${couleur}`} aria-hidden="true" />
                Projet · {etat.label}
              </p>

              <h1>{projet.nom}</h1>

              {projet.description && (
                <p className="hb-cockpit-pourquoi-inline">{projet.description}</p>
              )}
            </div>

            {/* Cluster équipe + ressources (à la place de l'ancien trèfle) */}
            <div className="hb-leader-actions">
              <div className="hb-cluster">
                <p className="hb-panel-label">Équipe</p>
                <div className="hb-cluster-row">
                  {contactsProjet.map((c) => {
                    const cat = categorieContact(c.categorie)
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className="hb-avatar-stack"
                        style={{ color: cat.color, background: cat.bg }}
                        title={`${c.prenom} ${c.nom || ''}`.trim()}
                        onClick={() => setContactPopup(c)}
                      >
                        <span className="hb-bulle-ini">{initiales(c)}</span>
                        <span className="hb-avatar-nom">{c.prenom}</span>
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    className="hb-avatar-stack hb-avatar-add"
                    title="Inviter quelqu'un"
                    onClick={() => setAjoutContactOuvert(true)}
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="hb-cluster">
                <p className="hb-panel-label">Pièces jointes & liens</p>
                <button
                  type="button"
                  className="hb-trombone"
                  title="Voir les pièces jointes & liens"
                  onClick={() => setRessourcesPopup(true)}
                >
                  <svg className="hb-trombone-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                  </svg>
                  {ressources.length > 0 && <span className="hb-trombone-badge">{ressources.length}</span>}
                </button>
              </div>
            </div>
          </div>

          {/* Le chemin de l'idée */}
          <div className="hb-cockpit-chemin">
            <div className="hb-cockpit-chemin-tete">
              <p className="hb-panel-label">Le chemin de l'idée</p>
              <strong className="hb-cockpit-chemin-pct">{progression}%</strong>
            </div>

            <div className="hb-aventure-chemin hb-chemin-h">
              {ROADMAP.map((step, index) => {
                const statutStep = index < indexCourant ? 'is-done' : index === indexCourant ? 'is-current' : 'is-next'
                return (
                  <div key={step.id} className={`hb-aventure-step ${statutStep}`}>
                    <div className="hb-aventure-rail" aria-hidden="true">
                      <span className="hb-aventure-dot">
                        {index < indexCourant ? '✓' : ''}
                        {index === indexCourant && <i />}
                      </span>
                      {index < ROADMAP.length - 1 && <span className="hb-aventure-ligne" />}
                    </div>
                    <div className="hb-aventure-texte">
                      <strong>{step.label}</strong>
                      <small>{index === indexCourant ? `Tu es ici. ${ROADMAP_SOUS_TITRES[step.id]}` : ROADMAP_SOUS_TITRES[step.id]}</small>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* ══════════ Sous le leader : tâches (large) + notes (côté) ══════════ */}
        <div className="hb-fiche-grid">
          <div className="hb-fiche-main">
            <Card className="hb-ressource-card hb-fiche-taches">
              <div className="hb-ressource-tete">
                <div>
                  <p className="hb-panel-label">Tâches</p>
                  <h3>Ce que tu as sorti de ta tête pour ce projet</h3>
                </div>
                <span className="hb-atelier-compteur">{completees}/{taches.length}</span>
              </div>

              <div className="hb-project-source-note">
                <strong>Source unique HB+</strong>
                <span>Les tâches naissent dans la Banque ou la Décharge. HB+ les rattache ensuite à ce projet sans créer de copie.</span>
              </div>

              {taches.length === 0 ? (
                <p className="hb-empty-text">Aucun élément lié pour l’instant. Dépose ce qui te vient dans la Banque : HB+ pourra te suggérer de le rattacher à ce projet.</p>
              ) : (
                <div className="hb-taches-list">
                  {taches.map((tache) => {
                    const terminee = tache.statut === 'Terminée' || tache.statut === 'Terminé' || tache.completee
                    return (
                      <div key={tache.id} className={`hb-tache-row ${terminee ? 'is-done' : ''}`}>
                        <button className={`hb-check-box ${terminee ? 'is-checked' : ''}`} onClick={() => toggleTache(tache)} type="button">
                          {terminee ? '✓' : ''}
                        </button>
                        <span className="hb-tache-texte" title={tache.texte || tache.titre}>{tache.texte || tache.titre}</span>
                        {!terminee && (
                          <select className="hb-tache-statut" value={tache.statut || 'Active'} onChange={(e) => changerStatutTache(tache.id, e.target.value)}>
                            <option value="Active">À faire</option>
                            <option value="En cours">En cours</option>
                            <option value="Bloqué">Bloqué</option>
                            <option value="Terminée">Terminé</option>
                          </select>
                        )}
                        {tache.est_top3 && <span className="hb-top3-linked-badge">TOP 3</span>}
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>
          </div>

          <aside className="hb-fiche-aside">
            <Card className="hb-ressource-card hb-ressource-notes">
              <p className="hb-panel-label">Notes</p>
              <h3>Le fil des réflexions</h3>

              <div className="hb-note-ajout">
                <input
                  className="hb-tache-input"
                  placeholder="Ajouter une note, une décision..."
                  value={nouvelleNote}
                  onChange={(e) => setNouvelleNote(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') ajouterNote() }}
                />
                <Button variant="primary" size="small" onClick={ajouterNote} disabled={!nouvelleNote.trim()}>Noter</Button>
              </div>

              {notesProjet.length === 0 ? (
                <p className="hb-empty-text">Le fil des réflexions commencera avec ta première note.</p>
              ) : (
                <div className="hb-notes-fil">
                  {notesProjet.map((n) => (
                    <div key={n.id} className="hb-note-item">
                      <div className="hb-note-item-tete">
                        <small>{dateNote(n.created_at)}{n.auteur_nom ? ` · ${n.auteur_nom}` : ''}</small>
                        <button className="hb-icon-btn" type="button" onClick={() => retirerNote(n.id)}>×</button>
                      </div>
                      <p>{n.contenu}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </aside>
        </div>
      </div>

      {/* ── Popup : fiche contact ── */}
      {contactPopup && (() => {
        const cat = categorieContact(contactPopup.categorie)
        return (
          <div className="hb-apercu-overlay" onClick={() => setContactPopup(null)}>
            <div className="hb-popup-fiche" onClick={(e) => e.stopPropagation()}>
              <button className="hb-icon-btn hb-popup-close" type="button" onClick={() => setContactPopup(null)}>×</button>
              <div className="hb-popup-fiche-tete">
                <span className="hb-popup-avatar" style={{ color: cat.color, background: cat.bg }}>{initiales(contactPopup)}</span>
                <div>
                  <strong>{contactPopup.prenom} {contactPopup.nom}</strong>
                  <span className="hb-contact-category-badge" style={{ color: cat.color, background: cat.bg }}>{contactPopup.categorie || 'Autre'}</span>
                </div>
              </div>
              <div className="hb-popup-fiche-corps">
                {contactPopup.email && <p><span className="hb-popup-champ">Email</span><a href={`mailto:${contactPopup.email}`}>{contactPopup.email}</a></p>}
                {contactPopup.telephone && <p><span className="hb-popup-champ">Téléphone</span><a href={`tel:${contactPopup.telephone}`}>{contactPopup.telephone}</a></p>}
                {contactPopup.notes && <p><span className="hb-popup-champ">Notes</span><span>{contactPopup.notes}</span></p>}
                {!contactPopup.email && !contactPopup.telephone && !contactPopup.notes && (
                  <p className="hb-empty-text">Pas d'autres infos sur ce contact.</p>
                )}
              </div>
              <div className="hb-popup-fiche-pied">
                <button type="button" className="hb-ressource-add" onClick={() => { delierContact(contactPopup.id); setContactPopup(null) }}>Retirer du projet</button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ── Popup : inviter un contact (bulles d'initiales) ── */}
      {ajoutContactOuvert && (
        <div className="hb-apercu-overlay" onClick={() => setAjoutContactOuvert(false)}>
          <div className="hb-popup-fiche" onClick={(e) => e.stopPropagation()}>
            <button className="hb-icon-btn hb-popup-close" type="button" onClick={() => setAjoutContactOuvert(false)}>×</button>
            <div className="hb-popup-fiche-tete"><strong>Inviter sur le projet</strong></div>
            {contactsDispo.length === 0 ? (
              <p className="hb-empty-text">Tous tes contacts sont déjà liés (ou ton réseau est vide).</p>
            ) : (
              <div className="hb-picker-bulles" style={{ border: 0, padding: 0, background: 'transparent' }}>
                {contactsDispo.map((c) => {
                  const cat = categorieContact(c.categorie)
                  return (
                    <button key={c.id} type="button" className="hb-bulle hb-bulle-pick" style={{ color: cat.color, background: cat.bg }} title={`Ajouter ${c.prenom} ${c.nom || ''}`.trim()} onClick={() => lierContact(c)}>
                      <span className="hb-bulle-ini">{initiales(c)}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Popup : pièces jointes & liens ── */}
      {ressourcesPopup && (
        <div className="hb-apercu-overlay" onClick={() => setRessourcesPopup(false)}>
          <div className="hb-popup-fiche" onClick={(e) => e.stopPropagation()}>
            <button className="hb-icon-btn hb-popup-close" type="button" onClick={() => setRessourcesPopup(false)}>×</button>
            <div className="hb-popup-fiche-tete">
              <strong>Pièces jointes & liens</strong>
              <div className="hb-ressource-actions">
                <label className="hb-ressource-add">
                  {uploadEnCours ? 'Envoi…' : '↑ Fichier'}
                  <input type="file" onChange={onUploadFichier} disabled={uploadEnCours} hidden />
                </label>
                <button type="button" className="hb-ressource-add" onClick={() => setAjoutLienOuvert((v) => !v)}>+ Lien</button>
              </div>
            </div>

            {ajoutLienOuvert && (
              <div className="hb-ressource-lien-form">
                <input className="hb-tache-input" placeholder="Nom du lien" value={lienNom} onChange={(e) => setLienNom(e.target.value)} />
                <input className="hb-tache-input" placeholder="https://..." value={lienUrl} onChange={(e) => setLienUrl(e.target.value)} />
                <Button variant="secondary" size="small" onClick={ajouterLien} disabled={!lienNom.trim() || !lienUrl.trim()}>Ajouter</Button>
              </div>
            )}

            {ressources.length === 0 ? (
              <p className="hb-empty-text">Aucune pièce jointe ni lien pour l'instant.</p>
            ) : (
              <div className="hb-ressource-liste">
                {ressources.map((r) => (
                  <div key={r.id} className="hb-ressource-ligne">
                    <button type="button" className="hb-ressource-clic" onClick={() => ouvrirRessource(r)}>
                      <span className={`hb-doc-type is-${r.kind}`}>{vignette[r.kind]}</span>
                      <span className="hb-ressource-ligne-texte">
                        <strong>{r.nom_fichier}</strong>
                        <small>{r.kind === 'lien' ? hote(r.url) : r.taille ? tailleLisible(r.taille) : 'Aperçu'}</small>
                      </span>
                    </button>
                    <button className="hb-icon-btn" type="button" onClick={() => retirerDocument(r.id)}>×</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Overlay aperçu ressource ── */}
      {apercu && (
        <div className="hb-apercu-overlay" onClick={() => setApercu(null)}>
          <div className="hb-apercu-panel" onClick={(e) => e.stopPropagation()}>
            <div className="hb-apercu-tete">
              <div className="hb-apercu-tete-txt">
                <span className={`hb-doc-type is-${apercu.kind}`}>{vignette[apercu.kind]}</span>
                <strong>{apercu.nom_fichier}</strong>
              </div>
              <div className="hb-apercu-tete-actions">
                <a className="hb-ressource-add" href={apercu.url} target="_blank" rel="noreferrer">Ouvrir ↗</a>
                <button className="hb-icon-btn" type="button" onClick={() => setApercu(null)}>×</button>
              </div>
            </div>
            <div className="hb-apercu-corps">
              {apercu.kind === 'image' ? (
                <img src={apercu.url} alt={apercu.nom_fichier} />
              ) : apercu.kind === 'pdf' ? (
                <iframe title={apercu.nom_fichier} src={apercu.url} />
              ) : (
                <div className="hb-apercu-vide">
                  <p>Aperçu non disponible pour ce type de fichier.</p>
                  <a className="hb-ressource-add" href={apercu.url} target="_blank" rel="noreferrer">Ouvrir dans un nouvel onglet ↗</a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function ProjetsPage({ user, onNavigate, projetOuvert }) {
  const [projets, setProjets] = useState([])
  const [ideesParProjet, setIdeesParProjet] = useState({})
  const [chargement, setChargement] = useState(true)
  const [projetSelectionne, setProjetSelectionne] = useState(projetOuvert || null)
  const [tri, setTri] = useState('priorite')
  const [afficherFormulaire, setAfficherFormulaire] = useState(false)
  const [nouveauProjet, setNouveauProjet] = useState({
    nom: '',
    description: '',
    deadline: '',
    impact: IMPACT_PAR_DEFAUT,
  })
  const [creation, setCreation] = useState(false)

  // ── Ascenseur bibliothèque ↔ projet. La fiche projet n'est PAS une route
  // du Router (qui ne connaît que decharge/idees/dashboard/projets/...) : elle
  // est rendue localement dès que projetSelectionne est posé. On garde une
  // ref sur le timer plutôt qu'une garde bloquante sur phaseAscenseur, pour
  // qu'un clic ne puisse jamais rester bloqué si une animation précédente
  // n'est pas allée à son terme (unmount, double-clic, etc.) : chaque appel
  // annule le timer en cours et reprogramme le sien, qui ramène toujours la
  // phase à 'idle'.
  const [phaseAscenseur, setPhaseAscenseur] = useState('idle')
  const timerAscenseur = useRef(null)

  useEffect(() => {
    chargerProjets()
    return () => { if (timerAscenseur.current) clearTimeout(timerAscenseur.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (projetOuvert) setProjetSelectionne(projetOuvert)
  }, [projetOuvert])

  async function chargerProjets() {
    setChargement(true)
    const data = await getProjets(user.id)
    const liste = data || []
    setProjets(liste)

    const actifsIds = liste.filter((p) => !p.archive && p.statut !== 'Terminé').map((p) => p.id)
    setIdeesParProjet(actifsIds.length > 0 ? await getIdeesLieesProjets(actifsIds) : {})
    setChargement(false)
  }

  function descendreDansProjet(projet) {
    if (timerAscenseur.current) clearTimeout(timerAscenseur.current)
    setPhaseAscenseur('descente')
    timerAscenseur.current = setTimeout(() => {
      setProjetSelectionne(projet)
      setPhaseAscenseur('idle')
      timerAscenseur.current = null
      window.scrollTo(0, 0)
    }, 320)
  }

  function remonterAuxProjets() {
    if (timerAscenseur.current) clearTimeout(timerAscenseur.current)
    setPhaseAscenseur('remontee')
    timerAscenseur.current = setTimeout(() => {
      setProjetSelectionne(null)
      setPhaseAscenseur('idle')
      timerAscenseur.current = null
      window.scrollTo(0, 0)
    }, 320)
  }

  async function creerNouveauProjet() {
    if (!nouveauProjet.nom.trim()) return
    setCreation(true)

    const payload = {
      utilisateur_id: user.id,
      nom: nouveauProjet.nom.trim(),
      description: nouveauProjet.description.trim(),
      emoji: '🎯',
      deadline: nouveauProjet.deadline || null,
      statut: 'En cours',
      progression: 0,
      archive: false,
      impact: Number(nouveauProjet.impact) || IMPACT_PAR_DEFAUT,
    }

    let cree = await creerProjet(payload)
    if (!cree) {
      // Filet de sécurité : la colonne `impact` n'existe peut-être pas
      // encore côté Supabase (voir IMPACT_PAR_DEFAUT en tête de fichier).
      // On retente sans plutôt que de bloquer la création du projet.
      const { impact, ...sansImpact } = payload
      cree = await creerProjet(sansImpact)
      if (!cree) console.error('Création du projet impossible, même sans `impact`.')
    }

    setNouveauProjet({ nom: '', description: '', deadline: '', impact: IMPACT_PAR_DEFAUT })
    setAfficherFormulaire(false)
    setCreation(false)

    await chargerProjets()
  }

  if (projetSelectionne) {
  return (
    <ProjetDetail
      projet={projetSelectionne}
      user={user}
      onRetour={remonterAuxProjets}
      onMiseAJour={chargerProjets}
    />
  )
}

  const projetsActifs = projets.filter((p) => !p.archive && p.statut !== 'Terminé')

  const avecScore = projetsActifs.map((p) => {
    const nbIdees = ideesParProjet[p.id] || 0
    return { ...p, nbIdees, score: scoreProjet(p, nbIdees) }
  })

  const top3 = [...avecScore].sort((a, b) => b.score - a.score).slice(0, 3)
  const idsTop = new Set(top3.map((p) => p.id))

  // « Tous tes projets » = tout SAUF le TOP 3 (pas de doublon).
  const tousBase = avecScore.filter((p) => !idsTop.has(p.id))
  const tous = [...tousBase].sort((a, b) => {
    switch (tri) {
      case 'deadline':   return urgenceDeDeadline(b.deadline) - urgenceDeDeadline(a.deadline)
      case 'avancement': return Number(b.progression || 0) - Number(a.progression || 0)
      case 'idees':      return b.nbIdees - a.nbIdees
      case 'recents':    return new Date(b.created_at || 0) - new Date(a.created_at || 0)
      default:           return b.score - a.score
    }
  })

  return (
  <MonEntreprisePage
    user={user}
    entreprise={{
      nom: 'HB+',
    }}
    projets={avecScore}
    emails={[]}
    objectifs={[]}
    onOpenProject={descendreDansProjet}
    onCreateProject={() => setAfficherFormulaire(true)}
    onOpenMail={() => {}}
    onOpenGoals={() => {}}
  />
)
  return (
    <div className="hb-root">
      <style>{CSS}</style>

      <div className="hb-wrap">
        {/* ── Hero ── */}
        <header className="hb-hero">
          <div className="hb-hero-txt">
            <span className="hb-eyebrow">Tes projets</span>
            <h1 className="hb-hero-titre">
              Tu ne construis pas seulement une entreprise.<br />
              <span className="hb-hero-accent">Tu construis la vie que tu veux vivre.</span>
            </h1>
            <p className="hb-hero-sous">Voici où ta boîte en est, aujourd'hui — sans avoir à tout garder en tête.</p>
          </div>
          <div className="hb-hero-brain"><Brain size={64} /></div>
        </header>


        {chargement ? (
          <div className="hb-loading">Chargement...</div>
        ) : projetsActifs.length === 0 ? (
          <EmptyState
            sketch={<FolderSketch />}
            title="Aucun projet actif."
            description="Crée ton premier projet ou transforme une idée depuis la décharge mentale."
            actionLabel="Créer mon premier projet"
            onAction={() => setAfficherFormulaire(true)}
          />
        ) : (
          <>
            {/* ── TOP 3 · podium sur panneau effet verre ── */}
            <section className="hb-podium-wrap">
              <div className="hb-aura" aria-hidden="true" />
              <div className="hb-glass">
                <div className="hb-glass-head">
                  <h2 className="hb-h2">Là où ton énergie compte le plus</h2>
                  <p className="hb-section-sous">Classé par impact et par ce qui occupe vraiment ton esprit. Clique pour ouvrir.</p>
                </div>

                <div className="hb-podium">
                  {top3.map((p, i) => <PodiumMarche key={p.id} p={p} place={i + 1} onOuvrir={descendreDansProjet} />)}
                </div>
              </div>
            </section>

            {/* ── Tous les projets + filtres ── */}
            <section className="hb-section">
              <div className="hb-tous-head">
                <h2 className="hb-h2">Tous tes projets <span className="hb-count">{tous.length}</span></h2>
                <div className="hb-tous-actions">
                  <div className="hb-tris" role="tablist" aria-label="Trier les projets">
                    {TRIS.map((t) => (
                      <button
                        key={t.id}
                        className={`hb-tri ${tri === t.id ? 'is-actif' : ''}`}
                        onClick={() => setTri(t.id)}
                        style={tri === t.id ? { background: VIOLET, borderColor: VIOLET } : undefined}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <button className="hb-new-btn" type="button" onClick={() => setAfficherFormulaire(true)}>
                    + Nouveau projet
                  </button>
                </div>
              </div>

              {tous.length === 0 ? (
                <p className="hb-section-sous">Tout ton potentiel est dans le podium ci-dessus, pour l’instant.</p>
              ) : (
                <div className="hb-scroll">
                  {tous.map((p) => <ProjetCarte key={p.id} p={p} onOuvrir={descendreDansProjet} />)}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* ── Modal création ── */}
      {afficherFormulaire && (
        <div className="hb-overlay">
          <div className="hb-popup hb-project-modal">
            <div className="hb-popup-header">
              <div>
                <p className="hb-kicker">Création</p>
                <h2>Nouveau projet</h2>
              </div>

              <button className="hb-popup-close" onClick={() => setAfficherFormulaire(false)} type="button">×</button>
            </div>

            <div className="hb-popup-body">
              <div className="hb-field">
                <label className="hb-field-label">Nom du projet</label>
                <input
                  className="hb-field-input"
                  value={nouveauProjet.nom}
                  onChange={(event) => setNouveauProjet((p) => ({ ...p, nom: event.target.value }))}
                  placeholder="Ex : Lancer HB+"
                  autoFocus
                />
              </div>

              <div className="hb-field">
                <label className="hb-field-label">Description</label>
                <textarea
                  className="hb-field-textarea"
                  value={nouveauProjet.description}
                  onChange={(event) => setNouveauProjet((p) => ({ ...p, description: event.target.value }))}
                  placeholder="Objectif, contexte, intention..."
                  rows={3}
                />
              </div>

              <div className="hb-field">
                <label className="hb-field-label">Deadline</label>
                <input
                  className="hb-field-input"
                  type="date"
                  value={nouveauProjet.deadline}
                  onChange={(event) => setNouveauProjet((p) => ({ ...p, deadline: event.target.value }))}
                />
              </div>

              <div className="hb-field">
                <label className="hb-field-label">Impact (1-5)</label>
                <ImpactSelect
                  valeur={nouveauProjet.impact}
                  onChange={(valeur) => setNouveauProjet((p) => ({ ...p, impact: valeur }))}
                />
              </div>
            </div>

            <div className="hb-popup-footer">
              <Button variant="ghost" onClick={() => setAfficherFormulaire(false)}>Annuler</Button>
              <Button variant="primary" onClick={creerNouveauProjet} disabled={!nouveauProjet.nom.trim() || creation}>
                {creation ? 'Création...' : 'Créer le projet'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const CSS = `
.hb-root{
  --bg:#FBFAFE; --surface:#fff; --ink:#1A1626; --muted:#6B6580;
  --line:#ECE8F5; --violet:#AA3BFF; --tint:#F5EEFF;
  background:var(--bg); color:var(--ink); min-height:100%;
  font-family:-apple-system,'SF Pro Display','Inter',system-ui,'Segoe UI',sans-serif;
  -webkit-font-smoothing:antialiased;
}
.hb-wrap{max-width:1600px;margin:0 auto;padding:40px clamp(28px,4vw,64px) 72px;box-sizing:border-box}

/* Hero */
.hb-hero{display:flex;align-items:flex-start;justify-content:space-between;gap:24px;
  margin-bottom:44px;animation:hb-in .6s ease both}
.hb-eyebrow{display:inline-block;font-size:12px;font-weight:600;letter-spacing:.14em;
  text-transform:uppercase;color:var(--violet);margin-bottom:16px}
.hb-hero-titre{font-size:34px;line-height:1.18;font-weight:700;letter-spacing:-.02em;margin:0;max-width:600px}
.hb-hero-accent{color:var(--violet)}
.hb-hero-sous{margin:16px 0 0;color:var(--muted);font-size:16px;max-width:460px;line-height:1.5}
.hb-hero-brain{flex-shrink:0;background:var(--tint);border-radius:20px;padding:16px;display:grid;place-items:center}

.hb-loading{color:var(--muted);font-size:14px;padding:40px 0}

/* ── TOP 3 · panneau effet verre ── */
.hb-podium-wrap{position:relative;margin-bottom:52px;padding:6px;
  animation:hb-in .6s ease both;animation-delay:.06s}
.hb-aura{position:absolute;inset:-6px;z-index:0;pointer-events:none;filter:blur(46px);opacity:.8}
.hb-aura::before,.hb-aura::after{content:'';position:absolute;border-radius:50%}
.hb-aura::before{width:340px;height:340px;left:-40px;top:-60px;
  background:radial-gradient(circle,rgba(170,59,255,.42),transparent 70%)}
.hb-aura::after{width:320px;height:320px;right:-30px;bottom:-70px;
  background:radial-gradient(circle,rgba(226,120,255,.38),transparent 70%)}
.hb-glass{position:relative;z-index:1;border-radius:30px;padding:28px 26px 22px;
  background:rgba(255,255,255,.58);
  backdrop-filter:blur(22px) saturate(1.5);-webkit-backdrop-filter:blur(22px) saturate(1.5);
  border:1px solid rgba(255,255,255,.75);
  box-shadow:0 2px 6px rgba(26,22,38,.05),0 24px 70px rgba(122,31,214,.12),
             inset 0 1px 0 rgba(255,255,255,.9)}
.hb-glass-head{text-align:center;margin-bottom:26px}
.hb-glass-head .hb-h2{margin:0}
.hb-glass-head .hb-section-sous{margin:8px auto 0;max-width:440px}

.hb-podium{display:grid;grid-template-columns:1fr 1.12fr 1fr;align-items:end;gap:16px}
.hb-pod--1{grid-column:2;grid-row:1}
.hb-pod--2{grid-column:1;grid-row:1}
.hb-pod--3{grid-column:3;grid-row:1}
.hb-pod-col{display:flex;flex-direction:column}

.hb-pod-card{background:var(--surface);border:1px solid var(--line);border-radius:22px;
  padding:20px 20px 18px;display:flex;flex-direction:column;gap:12px;min-height:214px;cursor:pointer;
  box-shadow:0 1px 2px rgba(26,22,38,.04),0 10px 26px rgba(122,31,214,.06);
  transition:transform .22s ease,box-shadow .22s ease,border-color .22s ease}
.hb-pod-card:hover{transform:translateY(-3px);box-shadow:0 2px 4px rgba(26,22,38,.05),0 18px 44px rgba(122,31,214,.14)}
.hb-pod-card--win{min-height:244px;border-color:#E6D4FF;
  background:linear-gradient(180deg,#FBF6FF,#fff 46%);
  box-shadow:0 2px 6px rgba(26,22,38,.05),0 20px 50px rgba(122,31,214,.16)}
.hb-pod-card:focus-visible{outline:none;border-color:var(--violet);box-shadow:0 0 0 3px rgba(170,59,255,.3)}
.hb-tete{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;
  color:#fff;background:var(--violet);font-size:12px;font-weight:650;
  padding:5px 11px;border-radius:99px;letter-spacing:.01em}
.hb-pod-nom{font-size:16.5px;font-weight:650;line-height:1.3;margin:0;letter-spacing:-.01em}
.hb-pod-card--win .hb-pod-nom{font-size:18px}
.hb-raison{display:flex;align-items:flex-start;gap:7px;margin:0;color:var(--violet);
  font-size:13px;font-weight:550;line-height:1.4}
.hb-pod-prog{margin-top:auto}
.hb-pod-prog-row{display:flex;justify-content:flex-end;font-size:12.5px;font-weight:600;color:var(--ink);margin-bottom:7px}
.hb-pod-foot{display:flex;align-items:center;gap:11px;flex-wrap:wrap}

.hb-step{position:relative;margin-top:10px;border-radius:14px 14px 8px 8px;
  display:grid;place-items:center;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 8px 18px rgba(122,31,214,.16)}
.hb-step-num{font-size:22px;font-weight:800;color:#fff;opacity:.95;
  text-shadow:0 1px 2px rgba(80,20,140,.3)}
.hb-step--1{height:56px;background:linear-gradient(180deg,#B25CFF,#8E23E6)}
.hb-step--2{height:38px;background:linear-gradient(180deg,#C88BFF,#A65CF0)}
.hb-step--3{height:26px;background:linear-gradient(180deg,#D7AEFF,#B98BEE)}
.hb-step--3 .hb-step-num{font-size:18px}

/* Sections classiques */
.hb-section{margin-bottom:48px;animation:hb-in .6s ease both;animation-delay:.12s}
.hb-h2{font-size:20px;font-weight:700;letter-spacing:-.01em;margin:0;display:inline-flex;align-items:center;gap:9px}
.hb-count{font-size:12px;font-weight:650;color:var(--violet);background:var(--tint);padding:2px 9px;border-radius:99px}
.hb-section-sous{color:var(--muted);font-size:14.5px;line-height:1.5}

/* Tous les projets */
.hb-tous-head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:20px}
.hb-tous-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.hb-tris{display:flex;gap:8px;flex-wrap:wrap}
.hb-tri{border:1px solid var(--line);background:#fff;color:var(--muted);font-size:13px;font-weight:550;
  padding:7px 14px;border-radius:999px;cursor:pointer;font-family:inherit;transition:all .16s ease}
.hb-tri:hover{border-color:#D8C7F0;color:var(--ink)}
.hb-tri.is-actif{color:#fff}
.hb-new-btn{border:1px solid var(--violet);background:#fff;color:var(--violet);font-size:13px;font-weight:650;
  padding:7px 15px;border-radius:999px;cursor:pointer;font-family:inherit;transition:all .16s ease;white-space:nowrap}
.hb-new-btn:hover{background:var(--violet);color:#fff}

.hb-scroll{display:flex;gap:16px;overflow-x:auto;padding:4px 4px 18px;
  scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch}
.hb-scroll::-webkit-scrollbar{height:8px}
.hb-scroll::-webkit-scrollbar-thumb{background:#E4DDF0;border-radius:99px}
.hb-scroll::-webkit-scrollbar-track{background:transparent}
.hb-card{scroll-snap-align:start;flex:0 0 258px;background:var(--surface);border:1px solid var(--line);
  border-radius:22px;padding:20px;display:flex;flex-direction:column;gap:15px;cursor:pointer;
  box-shadow:0 1px 2px rgba(26,22,38,.03);transition:transform .2s ease,box-shadow .2s ease,border-color .2s ease}
.hb-card:hover{transform:translateY(-2px);box-shadow:0 12px 30px rgba(122,31,214,.09);border-color:#E6D4FF}
.hb-card:focus-visible{outline:none;border-color:var(--violet);box-shadow:0 0 0 3px rgba(170,59,255,.3)}
.hb-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.hb-card-nom{font-size:15.5px;font-weight:600;line-height:1.3;margin:0;letter-spacing:-.01em}
.hb-card-prog-row{display:flex;justify-content:space-between;font-size:12.5px;color:var(--muted);margin-bottom:8px}
.hb-card-foot{display:flex;align-items:center;gap:14px}

/* Communs */
.hb-bar{height:7px;background:#F0ECF8;border-radius:99px;overflow:hidden}
.hb-bar-fill{height:100%;border-radius:99px;transition:width .5s ease}
.hb-meta{display:inline-flex;align-items:center;gap:5px;font-size:13px;color:var(--muted);font-weight:500}
.hb-meta svg{opacity:.75}
.hb-meta--faible{opacity:.6;font-style:italic}
.hb-statut{font-size:11.5px;font-weight:600;padding:4px 10px;border-radius:99px;white-space:nowrap}
.hb-att{display:inline-flex;gap:4px;margin-top:-4px}
.hb-att-dot{width:6px;height:6px;border-radius:99px}

/* Sélecteur d'impact (formulaire + fiche projet) */
.hb-impact-row{display:inline-flex;gap:5px}
.hb-impact-dot{width:24px;height:24px;border-radius:99px;border:1px solid var(--line);background:#fff;
  color:var(--muted);font-size:11px;font-weight:650;cursor:pointer;display:grid;place-items:center;
  font-family:inherit;transition:all .14s ease}
.hb-impact-dot.is-on{background:var(--violet);border-color:var(--violet);color:#fff}

@keyframes hb-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}

@media (max-width:760px){
  .hb-wrap{padding:28px 18px 56px}
  .hb-hero{flex-direction:column-reverse;align-items:flex-start;gap:18px;margin-bottom:34px}
  .hb-hero-titre{font-size:26px}
  .hb-glass{padding:22px 16px 18px}
  .hb-podium{grid-template-columns:1fr;gap:14px;align-items:stretch}
  .hb-pod--1,.hb-pod--2,.hb-pod--3{grid-column:1;grid-row:auto}
  .hb-pod-card,.hb-pod-card--win{min-height:0}
  .hb-step{display:none}
  .hb-pod-col{gap:0}
}
`
