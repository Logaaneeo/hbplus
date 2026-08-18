import { useEffect, useRef, useState } from 'react'
import { getTop3, sauvegarderIdee, setTop3 } from '../../db.js'
import { analyserTexte, scoreSur10 } from '../../utils/scoring5S.js'
import BrainSketch from '../../components/sketches/Brain.jsx'
import { BrainLoader, Button } from '../../components/ui/index.js'
import NeuralBackground from '../../components/sketches/NeuralBackground.jsx'
import { classifierCapture } from '../../utils/classifierCapture.js'
import { creerDecision } from '../../services/hbplusIntelligence.js'
import DecisionFlow from '../decisions/DecisionFlow.jsx'
import EventSuggestionModal from '../planning/EventSuggestionModal.jsx'
import { analyserDechargeAvecBrain } from '../../services/brain/dechargeService.js'

const STORAGE_KEY = 'hbplus_decharge_session'

const TYPES = [
{ id: 'Idée', label: 'Idées', color: '#1f9e86', bg: 'rgba(31,158,134,.12)', line: 'rgba(31,158,134,.42)' },
  { id: 'Tâche', label: 'Tâches', color: '#a855f7', bg: 'rgba(168,85,247,.12)', line: 'rgba(168,85,247,.42)' },
  { id: 'Préoccupation', label: 'Préoccupations', color: '#e26d8f', bg: 'rgba(226,109,143,.12)', line: 'rgba(226,109,143,.42)' },
]

const POURQUOI_TEMPLATES = {
  'Idée': [
    "Cette action ouvre une nouvelle opportunité de croissance.",
    "Concrétiser cette idée t'aidera à avancer vers ton objectif principal.",
    "C'est le premier pas vers quelque chose qui compte vraiment.",
  ],
  'Tâche': [
    "Compléter cela libère ton énergie pour ce qui compte vraiment.",
    "C'est un blocage actif — le résoudre débloque la suite.",
    "Cette action a un impact direct et mesurable aujourd'hui.",
  ],
  'Préoccupation': [
    "Adresser ce point réduit ta charge mentale de façon significative.",
    "Cette préoccupation consomme de l'énergie. La traiter te libère.",
    "La clarté sur ce point t'aidera à avancer sereinement.",
  ],
}

function getPourquoi(idea) {
  const templates = POURQUOI_TEMPLATES[idea.type] || POURQUOI_TEMPLATES['Idée']
  return templates[idea.id % templates.length]
}

function getObjectif(idea) {
  const score = idea.score
  if (score >= 8) return "Priorité haute — impact immédiat"
  if (score >= 6) return "Avancement significatif sur ton cap"
  return "Clarification utile pour ta semaine"
}

function getMotivation(idea) {
  const estPerso = idea.sphere === 'perso'
  const drivers = [
    { poids: (idea.urgence ?? 0) * 2.0, msg: "L'échéance approche, t'en libérer maintenant t'enlève un vrai poids." },
    {
      poids: (idea.validation_marche ?? 0) * (estPerso ? 2.0 : 1.5),
      msg: estPerso
        ? "Si tu l'oublies, ça ne se rattrape pas — le sortir de ta tête maintenant, c'est la tranquillité."
        : "Fort levier sur ton activité, c'est ici que ça fait vraiment avancer.",
    },
    { poids: (idea.ressources ?? 0) * 1.0, msg: "Vite réglé, un petit geste pour un grand soulagement." },
  ]
  return drivers.sort((a, b) => b.poids - a.poids)[0].msg
}

function getType(type) {
  return TYPES.find((item) => item.id === type) || TYPES[0]
}

function countThoughts(text) {
  return text.split('\n').filter((line) => line.trim()).length
}

function createIdeasFromText(text) {
  return text.split('\n').filter((line) => line.trim()).map((line, index) => {
    const analyse = analyserTexte(line)
    return {
      id: index, texte: line.trim(), type: analyse.type || 'Idée',
      clarte: analyse.clarte ?? 1, validation_marche: analyse.validation_marche ?? 1,
      ressources: analyse.ressources ?? 1, plan_action: analyse.plan_action ?? 1,
      urgence: analyse.urgence ?? 1, score: 0, keep: true, sphere: 'pro',
    }
  })
}

function useDicteeVocale({ onTexte, onErreur }) {
  const [active, setActive] = useState(false)
  const [supporte, setSupporte] = useState(false)
  const recognitionRef = useRef(null)
  const activeRef = useRef(false)

  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (SR) setSupporte(true)
  }, [])

  function demarrer() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) return
    const recognition = new SR()
    recognition.lang = 'fr-FR'
    recognition.continuous = true
    recognition.interimResults = true
    recognition.onstart = () => { setActive(true); activeRef.current = true }
    recognition.onresult = (event) => {
      let finalText = ''
      let interimText = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const segment = event.results[i][0].transcript
        if (event.results[i].isFinal) finalText += segment
        else interimText = segment
      }
      onTexte({ final: finalText, interim: interimText })
    }
    recognition.onerror = (event) => {
      if (event.error !== 'no-speech' && event.error !== 'aborted') onErreur?.(event.error)
    }
    recognition.onend = () => {
      if (recognitionRef.current === recognition && activeRef.current) {
        try { recognition.start() } catch { setActive(false); activeRef.current = false }
      } else { setActive(false); activeRef.current = false }
    }
    recognitionRef.current = recognition
    try { recognition.start() } catch (error) { console.error(error) }
  }

  function arreter() {
    activeRef.current = false
    if (recognitionRef.current) {
      const recognition = recognitionRef.current
      recognitionRef.current = null
      recognition.onend = null
      try { recognition.stop() } catch {}
    }
    setActive(false)
  }

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.onend = null
        recognitionRef.current.stop()
      }
    }
  }, [])

  return { active, supporte, toggle: () => (active ? arreter() : demarrer()), arreter }
}

// ─────────────────────────────────────────────────────────────────
// Manifestations discrètes de l'intelligence de HB+ (étape Séparer)
// ─────────────────────────────────────────────────────────────────

const SEP_MESSAGES_VIDE = [
  "Une charge mentale en moins.",
  "Ton esprit devient un peu plus léger.",
]

function sepCountLabel(n) {
  if (n === 0) return 'vide'
  return n + (n > 1 ? ' pensées' : ' pensée')
}

// ── Carte TOP ────────────────────────────────────────────────────
function TopCard({ idea, rank, animDelay = 0 }) {
  const type = getType(idea.type)
  const [flipped, setFlipped] = useState(false)
  const analyse = analyserTexte(idea.texte, idea.sphere)

  const criteres = [
    { cle: 'Urgence', niveau: analyse.urgence, aide: "À quel point c'est pressé : deadline proche, « urgent », « aujourd'hui »… Ça pèse double dans le score." },
    idea.sphere === 'perso'
      ? { cle: 'Conséquence si oublié', niveau: analyse.validation_marche, aide: "Ce que ça coûte si tu zappes : RDV médical, inscription, anniversaire… souvent daté et irrattrapable. Ça pèse double en perso." }
      : { cle: 'Impact marché', niveau: analyse.validation_marche, aide: "L'effet sur ton activité : client, vente, contrat, lancement. Ce qui fait vraiment avancer." },
    { cle: 'Facilité', niveau: analyse.ressources, aide: "L'effort à fournir : plus c'est rapide (appeler, envoyer, relancer), plus le score grimpe." },
  ]
  
  return (
    <div
      className={`hb-top-card is-flip hb-top-card-${rank} ${flipped ? 'is-flipped' : ''}`}
      style={{ animationDelay: `${animDelay}ms` }}
      onClick={() => setFlipped((v) => !v)}
    >
      <div className="hb-top-card-inner">
        <article className="hb-top-card-face hb-top-card-front">
          <header className="hb-top-card-header">
            <span className="hb-top-card-rank">TOP {rank}</span>
            <span className="hb-top-card-type" style={{ color: type.color, background: type.bg }}>
              {idea.type}
            </span>
          </header>
          <h3 className="hb-top-card-action">{idea.texte}</h3>
          <p className="hb-top-card-motiv" style={{ borderLeftColor: type.color }}>{getMotivation(idea)}</p>
          <span className="hb-top-card-hint">Survole ou tape pour le score</span>
        </article>

        <article className="hb-top-card-face hb-top-card-back">
          <span className="hb-top-card-score-big">{idea.score}<small>/10</small></span>
          <div className="hb-score-breakdown">
            {criteres.map((c) => (
              <div className="hb-bd-row" key={c.cle}>
                <span className="hb-bd-lab">
                  {c.cle}
                  <button type="button" className="hb-bd-q" onClick={(e) => e.stopPropagation()} aria-label={`C'est quoi : ${c.cle}`}>
                    ?
                    <span className="hb-bd-tip">{c.aide}</span>
                  </button>
                </span>
                <span className="hb-bd-dots">
                  {[1, 2, 3].map((n) => (
                    <i key={n} className={n <= c.niveau ? 'on' : ''} />
                  ))}
                </span>
              </div>
            ))}
          </div>
        </article>
      </div>
    </div>
  )
}

// ── Page principale ──────────────────────────────────────────────
export default function DechargePage({ user, onFinish, onNavigate, onUpgradeRequired }) {
  const prenom = user?.user_metadata?.prenom || user?.email?.split('@')[0] || 'toi'

  const [etape, setEtape] = useState(1)
  const [leavingEtape, setLeavingEtape] = useState(null)
  const [texte, setTexte] = useState('')
  const [texteInterim, setTexteInterim] = useState('')
  const [idees, setIdees] = useState([])
  const [selectedIds, setSelectedIds] = useState([])
  const [saving, setSaving] = useState(false)
  const [showReprise, setShowReprise] = useState(false)
  const [sessionSauvee, setSessionSauvee] = useState(null)
  const [showAvertissement, setShowAvertissement] = useState(false)
  const [ancienTop3, setAncienTop3] = useState([])
  const [garderTop3Actuel, setGarderTop3Actuel] = useState(false)
  const [erreurMicro, setErreurMicro] = useState(null)
  const [modeModification, setModeModification] = useState(false)

  // ── Intelligence HB+ : décisions ───────────────────────────
  const [decisionActive, setDecisionActive] = useState(null)
  const [decisionQueue, setDecisionQueue] = useState([])
  const [finDechargeEnAttente, setFinDechargeEnAttente] = useState(false)

  const [eventActive, setEventActive] = useState(null)
  const [eventQueue, setEventQueue] = useState([])

  // ── Séquence de soulagement avant le CTA (étape Sélectionner) ──
  // settling : les cartes finissent leur montée, silence
  // relief   : les cartes s'écartent légèrement, l'espace mental s'ouvre
  // brain    : Brain apparaît doucement et parle
  // ready    : le CTA arrive comme une récompense
  const [top3Phase, setTop3Phase] = useState('settling')
  const top3Timers = useRef([])

  // ── Étape Séparer : état des manifestations discrètes ──
  const [dragOverCol, setDragOverCol] = useState(null)
  const [draggingId, setDraggingId] = useState(null)
  const [justMovedId, setJustMovedId] = useState(null)
  const [breathingCol, setBreathingCol] = useState(null)
  const [emptyNotes, setEmptyNotes] = useState({})

  const sepColRefs = useRef({})
  const sepSvgRefs = useRef({})
  const sepCardRefs = useRef({})
  const sepRaf = useRef(null)
  const sepEmptySeen = useRef(new Set())
  const sepBreatheTimer = useRef(null)
  const sepNoteTimers = useRef({})

  const { active: microActif, supporte: microSupporte, toggle: toggleMicro, arreter: arreterMicro } = useDicteeVocale({
    onTexte: ({ final, interim }) => {
      if (final) {
        setTexte((current) => {
          const base = current.trimEnd()
          const next = `${base}${base ? '\n' : ''}${final.trim()}`
          saveSession({ etape: 1, texte: next })
          return next
        })
        setTexteInterim('')
      } else {
        setTexteInterim(interim)
      }
    },
    onErreur: (error) => {
      const messages = {
        'not-allowed': 'Accès au micro refusé.',
        network: 'Connexion nécessaire pour la dictée.',
        'service-not-allowed': 'Dictée non disponible sur ce navigateur.',
      }
      setErreurMicro(messages[error] || 'Erreur de reconnaissance vocale.')
      setTimeout(() => setErreurMicro(null), 4200)
    },
  })

  useEffect(() => {
    const rawSession = localStorage.getItem(STORAGE_KEY)
    if (!rawSession) return
    try {
      const session = JSON.parse(rawSession)
      if (session?.texte?.trim()) { setSessionSauvee(session); setShowReprise(true) }
    } catch { localStorage.removeItem(STORAGE_KEY) }
  }, [])

  useEffect(() => {
    if (etape !== 1 && microActif) arreterMicro()
  }, [etape, microActif, arreterMicro])

  // ── Boucle de dessin du fil de pensées (un fil par colonne) ──
  function drawSepConnections() {
    TYPES.forEach((type) => {
      const colEl = sepColRefs.current[type.id]
      const svg = sepSvgRefs.current[type.id]
      if (!colEl || !svg) return
      const cr = colEl.getBoundingClientRect()
      const list = idees.filter((idea) => idea.type === type.id)
      const AMP = 26
      const pts = list.map((idea, i) => {
        const el = sepCardRefs.current[idea.id]
        if (!el) return null
        const r = el.getBoundingClientRect()
        const cx = r.left - cr.left + r.width / 2
        const cy = r.top - cr.top + r.height / 2
        return { x: cx + (i % 2 === 0 ? -AMP : AMP), y: cy }
      }).filter(Boolean)

      if (cr.width) svg.setAttribute('viewBox', `0 0 ${cr.width} ${cr.height}`)
      let poly = svg.querySelector('polyline')
      if (!poly) {
        poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline')
        poly.setAttribute('fill', 'none')
        poly.setAttribute('stroke', 'rgba(170,59,255,0.30)')
        poly.setAttribute('stroke-width', '1')
        poly.setAttribute('stroke-linecap', 'round')
        poly.setAttribute('stroke-linejoin', 'round')
        svg.appendChild(poly)
      }
      poly.setAttribute('stroke', type.line)
      if (pts.length >= 2) {
        poly.setAttribute('points', pts.map((p) => `${p.x},${p.y}`).join(' '))
        svg.style.opacity = '1'
      } else {
        poly.setAttribute('points', '')
        svg.style.opacity = '0'
      }
    })
  }

  useEffect(() => {
    if (etape !== 2) return
    let running = true
    function loop() {
      if (!running) return
      drawSepConnections()
      sepRaf.current = requestAnimationFrame(loop)
    }
    sepRaf.current = requestAnimationFrame(loop)
    return () => { running = false; cancelAnimationFrame(sepRaf.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etape, idees])

  // ── Détection des colonnes qui se vident ──
  useEffect(() => {
    if (etape !== 2) return
    TYPES.forEach((type) => {
      const n = idees.filter((i) => i.type === type.id).length
      const wasEmpty = sepEmptySeen.current.has(type.id)
      if (n === 0 && !wasEmpty) {
        sepEmptySeen.current.add(type.id)
        const msg = SEP_MESSAGES_VIDE[Math.floor(Math.random() * SEP_MESSAGES_VIDE.length)]
        setEmptyNotes((prev) => ({ ...prev, [type.id]: { text: msg, visible: true } }))
        clearTimeout(sepNoteTimers.current['empty_' + type.id])
        sepNoteTimers.current['empty_' + type.id] = setTimeout(() => {
          setEmptyNotes((prev) => (prev[type.id] ? { ...prev, [type.id]: { ...prev[type.id], visible: false } } : prev))
        }, 3000)
      } else if (n > 0 && wasEmpty) {
        sepEmptySeen.current.delete(type.id)
      }
    })
  }, [idees, etape])

  // ── Séquence de soulagement (étape 3 — Sélectionner) ──
  useEffect(() => {
    if (etape !== 3 || modeModification) return
    top3Timers.current.forEach(clearTimeout)
    top3Timers.current = []
    setTop3Phase('settling')
    // les cartes terminent leur entrée, puis silence (l'écran respire)
    top3Timers.current.push(setTimeout(() => setTop3Phase('relief'), 900))
    // léger écartement des cartes — l'espace mental s'ouvre — puis Brain apparaît
    top3Timers.current.push(setTimeout(() => setTop3Phase('brain'), 2100))
    // le CTA arrive comme une récompense, après la 2e phrase de Brain
    top3Timers.current.push(setTimeout(() => setTop3Phase('ready'), 3500))
    return () => top3Timers.current.forEach(clearTimeout)
  }, [etape, modeModification])

  useEffect(() => {
    return () => {
      cancelAnimationFrame(sepRaf.current)
      clearTimeout(sepBreatheTimer.current)
      Object.values(sepNoteTimers.current).forEach(clearTimeout)
      top3Timers.current.forEach(clearTimeout)
    }
  }, [])

  function scrollToEtape(n) {
    setLeavingEtape(etape)
    setTimeout(() => { setEtape(n); setLeavingEtape(null) }, 320)
  }

  function saveSession(payload) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...payload, updatedAt: new Date().toISOString() }))
  }

  function updateText(value) { setTexte(value); saveSession({ etape: 1, texte: value }) }

  function reprendreSession() {
    if (!sessionSauvee) return
    setTexte(sessionSauvee.texte || '')
    scrollToEtape(sessionSauvee.etape || 1)
    setShowReprise(false)
  }

  function abandonnerSession() {
    localStorage.removeItem(STORAGE_KEY)
    setTexte(''); setSessionSauvee(null); setShowReprise(false)
  }

  function analyserEtape1() {
    const nextIdeas = createIdeasFromText(texte)
    setIdees(nextIdeas)
    sepEmptySeen.current = new Set()
    saveSession({ etape: 2, texte, idees: nextIdeas })
    scrollToEtape(2)
  }

  // ── Changement de type : conserve la logique, ajoute la respiration silencieuse ──
  function changerType(id, type) {
    const nextIdeas = idees.map((idea) => (idea.id === id ? { ...idea, type } : idea))
    setIdees(nextIdeas)
    saveSession({ etape: 2, texte, idees: nextIdeas })
    setJustMovedId(id)
    setBreathingCol(type)
    clearTimeout(sepBreatheTimer.current)
    sepBreatheTimer.current = setTimeout(() => { setJustMovedId(null); setBreathingCol(null) }, 700)
  }

  // Bascule Pro/Perso : ré-analyse l'item avec le bon profil et le re-score.
  // On préserve le `type` (l'utilisatrice a pu le trier à la main via drag).
  function changerSphere(id) {
    const nextIdeas = idees.map((idea) => {
      if (idea.id !== id) return idea
      const sphere = idea.sphere === 'perso' ? 'pro' : 'perso'
      const a = analyserTexte(idea.texte, sphere)
      const next = {
        ...idea, sphere,
        urgence: a.urgence, validation_marche: a.validation_marche,
        ressources: a.ressources, clarte: a.clarte,
      }
      return { ...next, score: scoreSur10(next) }
    })
    setIdees(nextIdeas)
    saveSession({ etape: 2, texte, idees: nextIdeas })
  }

  // Calcule les scores et le TOP 3 associé — réutilisé au passage à l'étape 3
  // et par le bouton « Laisser HB+ recalculer mes priorités » en modification.
  function calculerTop3(liste) {
    const scorees = liste.map((idea) => ({ ...idea, score: scoreSur10(idea), keep: true })).sort((a, b) => b.score - a.score)
    return { scorees, topIds: scorees.slice(0, 3).map((idea) => idea.id) }
  }

  function scorerEtape2() {
    const { scorees, topIds } = calculerTop3(idees)
    setIdees(scorees)
    setSelectedIds(topIds)
    setModeModification(false)
    setTop3Phase('settling')
    saveSession({ etape: 3, texte, idees: scorees })
    scrollToEtape(3)
  }

  function recalculerPriorites() {
    const { scorees, topIds } = calculerTop3(idees)
    setIdees(scorees)
    setSelectedIds(topIds)
    saveSession({ etape: 3, texte, idees: scorees })
  }

  function toggleSelection(id) {
    setSelectedIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id)
      if (current.length >= 3) return current
      return [...current, id]
    })
  }

  function toggleKeep(id) {
    setIdees((current) => current.map((idea) => (idea.id === id ? { ...idea, keep: !idea.keep } : idea)))
  }

  // ── Validation : vérifie top3 existant puis stocke ──
  async function validerTop3() {
    if (saving) return
    try {
      const topExistant = await getTop3(user.id)
      const nonTraites = (topExistant || []).filter((i) => !i.traite)
      if (nonTraites.length > 0) {
        setAncienTop3(topExistant)
        setShowAvertissement(true)
        return
      }
    } catch (e) {
      console.error('[validerTop3] erreur:', e)
    }
    await stocker([])
  }

  function terminerDecharge() {
    localStorage.removeItem(STORAGE_KEY)

    setDecisionActive(null)
    setDecisionQueue([])
    setEventActive(null)
    setEventQueue([])
    setFinDechargeEnAttente(false)

    if (onFinish) {
      onFinish()
    } else if (onNavigate) {
      onNavigate('dashboard')
    }
  }

  function passerDecisionSuivante() {
    if (decisionQueue.length > 0) {
      const [next, ...reste] = decisionQueue

      setDecisionActive(next)
      setDecisionQueue(reste)

      return
    }

    setDecisionActive(null)
    setDecisionQueue([])

    /*
     * Une fois les décisions traitées,
     * HB+ passe aux événements détectés.
     */
    if (eventQueue.length > 0) {
      const [next, ...reste] = eventQueue

      setEventActive(next)
      setEventQueue(reste)

      return
    }

    if (finDechargeEnAttente) {
      setFinDechargeEnAttente(false)

      setTimeout(() => {
        terminerDecharge()
      }, 0)
    }
  }

  function passerEvenementSuivant() {
    if (eventQueue.length > 0) {
      const [next, ...reste] = eventQueue

      setEventActive(next)
      setEventQueue(reste)
      return
    }

    setEventActive(null)
    setEventQueue([])

    if (finDechargeEnAttente) {
      setFinDechargeEnAttente(false)

      setTimeout(() => {
        terminerDecharge()
      }, 0)
    }
  }

  async function garderEvenementCommeNote(suggestion) {
    if (!suggestion) return

    const idea = suggestion._idea

    if (!idea) return

    await sauvegarderIdee({
      utilisateur_id: user.id,
      texte: idea.texte,

      type: 'Tâche',
      sphere: idea.sphere ?? 'pro',

      clarte: idea.clarte,
      validation_marche: idea.validation_marche,
      ressources: idea.ressources,
      plan_action: idea.plan_action,
      urgence: idea.urgence,
      score: idea.score,

      est_top3: false,

      deadline:
        suggestion.date ||
        idea._brainDeadline ||
        idea._brainDate ||
        null,

      statut: 'Active',
      traite: false,
      archive: false,

      date_creation: new Date()
        .toISOString()
        .slice(0, 10),
    })
  }

  function typeHBDepuisBrain(type) {
    switch (
      String(type || '')
        .toLowerCase()
        .trim()
    ) {
      case 'tache':
      case 'tâche':
        return 'Tâche'

      case 'idee':
      case 'idée':
        return 'Idée'

      case 'preoccupation':
      case 'préoccupation':
        return 'Préoccupation'

      /*
       * Ces objets ont leur propre logique métier.
       * Ils restent hors des 3 types visuels classiques.
       *
       * Pour l'instant :
       * - décision : interceptée avant Banque
       * - événement : gardé comme tâche jusqu'au
       *   branchement Agenda
       * - blocage : devient une préoccupation en attente
       * - information : conservée comme idée
       */
      case 'evenement':
      case 'événement':
        return 'Tâche'

      case 'blocage':
        return 'Préoccupation'

      case 'information':
        return 'Idée'

      default:
        return null
    }
  }

  function sphereHBDepuisBrain(sphere) {
    const value =
      String(sphere || '')
        .toLowerCase()
        .trim()

    if (
      value === 'personnel' ||
      value === 'perso'
    ) {
      return 'perso'
    }

    return 'pro'
  }

  function normaliserPourCorrespondance(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .replace(/[’']/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim()
  }

  function trouverAnalyseBrain(
    idea,
    analysesBrain,
    index
  ) {
    if (!Array.isArray(analysesBrain)) {
      return null
    }

    /*
     * Brain doit renvoyer 1 élément par ligne et
     * conserver le même ordre.
     */
    const positionnelle =
      analysesBrain[index]

    if (positionnelle) {
      return positionnelle
    }

    /*
     * Filet de sécurité si un jour l'ordre change.
     */
    const cible =
      normaliserPourCorrespondance(
        idea.texte
      )

    return (
      analysesBrain.find((analyse) => {
        const original =
          analyse?.texte_original ||
          analyse?.texte ||
          analyse?.title

        return (
          normaliserPourCorrespondance(
            original
          ) === cible
        )
      }) || null
    )
  }

  async function stocker() {
    const ideasToStore = idees.filter((idea) => idea.keep)

    const isFree =
      user?.user_metadata?.estPremium === false ||
      user?.estPremium === false

    if (isFree && ideasToStore.length > 30) {
      onUpgradeRequired?.('ideas_limit')
      return
    }

    setSaving(true)

    try {
      // ── Brain / Claude : analyse globale de la Décharge ───
      //
      // Une SEULE requête Claude pour toutes les pensées.
      // Le moteur local reste le fallback si Brain ne répond pas.
      const texteLot = ideasToStore
        .map((idea) => idea.texte)
        .join('\n')

      const sphereActive =
        ideasToStore[0]?.sphere ??
        'pro'

      const analysesBrain =
        await analyserDechargeAvecBrain({
          texte: texteLot,
          sphereActive,
        })

      if (analysesBrain) {
      } else {
        console.warn(
          '[HB+] Brain indisponible → fallback local'
        )
      }

      const analyses =
        ideasToStore.map(
          (idea, index) => {
            const brain =
              trouverAnalyseBrain(
                idea,
                analysesBrain,
                index
              )

            /*
             * Brain est la source principale.
             */
            if (brain) {
              const typeBrain =
                String(
                  brain.type || ''
                )
                  .toLowerCase()
                  .trim()

              const estDecision =
                typeBrain ===
                'decision'

              const typeHB =
                typeHBDepuisBrain(
                  brain.type
                )

              const ideeEnrichie = {
                ...idea,

                /*
                 * On ne remplace que ce que Brain
                 * comprend avec suffisamment
                 * de confiance.
                 */
                ...(typeHB
                  ? {
                      type:
                        typeHB,
                    }
                  : {}),

                sphere:
                  sphereHBDepuisBrain(
                    brain.sphere
                  ),

                /*
                 * Métadonnées non envoyées à Supabase
                 * pour le moment.
                 * Elles servent au moteur pendant
                 * cette session.
                 */
                _brain: brain,

                _brainType:
                  typeBrain,

                _brainDate:
                  brain.date ||
                  null,

                _brainHeure:
                  brain.heure ||
                  null,

                _brainDeadline:
                  brain.deadline ||
                  null,

                _brainConfidence:
                  Number(
                    brain.confidence ||
                    0
                  ),
              }

              return {
                idea:
                  ideeEnrichie,

                classification: {
                  destination:
                    estDecision
                      ? 'decision'
                      : (
                          typeBrain ===
                          'evenement'
                            ? 'evenement'
                            : (
                                typeBrain ===
                                'blocage'
                                  ? 'blocage'
                                  : 'idee'
                              )
                        ),

                  source: 'brain',

                  brain,

                  decision:
                    estDecision
                      ? {
                          score:
                            Math.max(
                              3,
                              Math.round(
                                Number(
                                  brain.confidence ||
                                  0.7
                                ) * 10
                              )
                            ),

                          options:
                            brain.options ||
                            [],
                        }
                      : null,
                },
              }
            }

            /*
             * Fallback local.
             */
            return {
              idea,

              classification: {
                ...classifierCapture(
                  idea.texte
                ),

                source: 'local',
              },
            }
          }
        )

      const decisionsDetectees =
        analyses.filter(
          ({ classification }) =>
            classification.destination ===
            'decision'
        )

      /*
       * Pour l'instant les événements restent dans
       * le flux normal afin de NE RIEN perdre.
       *
       * À l'étape suivante on ouvrira la confirmation
       * "Ajouter à mon agenda ?" avant de les stocker
       * comme tâche.
       */
      const evenementsDetectes =
        analyses
          .filter(
            ({ classification }) =>
              classification.destination ===
              'evenement'
          )
          .map(({ idea, classification }) => {
            const brain =
              classification?.brain ||
              idea?._brain ||
              {}

            return {
              titre:
                brain.title ||
                idea.texte,

              date:
                brain.date ||
                brain.deadline ||
                idea._brainDate ||
                idea._brainDeadline ||
                null,

              heure:
                brain.heure ||
                idea._brainHeure ||
                '',

              sphere:
                idea.sphere ??
                'pro',

              _idea: {
                ...idea,

                _destinationBrain:
                  'evenement',

                _brain:
                  brain,
              },
            }
          })

      const ideesNormales =
        analyses
          .filter(
            ({ classification }) =>
              classification.destination !==
                'decision' &&
              classification.destination !==
                'evenement'
          )
          .map(({ idea, classification }) => ({
            ...idea,

            _destinationBrain:
              classification?.destination || null,

            _brain:
              classification?.brain || null,
          }))

      // Si une décision faisait partie du TOP 3,
      // on complète avec la meilleure idée normale disponible.
      const top3Locaux = ideesNormales
        .filter(
          (idea) =>
            selectedIds.includes(idea.id) &&
            idea._destinationBrain !== 'blocage'
        )
        .map((idea) => idea.id)

      if (!garderTop3Actuel && top3Locaux.length < 3) {
        const complements = [...ideesNormales]
          .filter(
            (idea) =>
              !top3Locaux.includes(idea.id) &&
              idea._destinationBrain !== 'blocage'
          )
          .sort(
            (a, b) =>
              Number(b.score || 0) - Number(a.score || 0)
          )

        for (const idea of complements) {
          if (top3Locaux.length >= 3) break
          top3Locaux.push(idea.id)
        }
      }

      const nouveauxTop3Ids = []

      // ── Flux HB+ classique ─────────────────────────────────
      for (const idea of ideesNormales) {
        const saved = await sauvegarderIdee({
          utilisateur_id: user.id,
          texte: idea.texte,
          type: idea.type,
          sphere: idea.sphere ?? 'pro',

          clarte: idea.clarte,
          validation_marche: idea.validation_marche,
          ressources: idea.ressources,
          plan_action: idea.plan_action,
          urgence: idea.urgence,
          score: idea.score,

          est_top3: false,

          /*
           * Brain peut avoir compris une échéance
           * ou une date explicite dans la pensée.
           *
           * On conserve cette information dans
           * la colonne centrale idees.deadline.
           */
          deadline:
            idea._brainDeadline ||
            idea._brainDate ||
            idea.deadline ||
            null,

          // Un blocage détecté par Brain devient
          // immédiatement un élément "En attente".
          statut:
            idea._destinationBrain === 'blocage'
              ? 'En attente'
              : 'Active',

          /*
           * Une idée créée depuis la Décharge
           * commence toujours non traitée.
           */
          traite: false,

          archive: false,

          date_creation: new Date()
            .toISOString()
            .slice(0, 10),
        })

        if (
          !garderTop3Actuel &&
          top3Locaux.includes(idea.id)
        ) {
          const row = Array.isArray(saved)
            ? saved[0]
            : saved

          if (row?.id) {
            nouveauxTop3Ids.push(row.id)
          }
        }
      }

      // ── Décisions ──────────────────────────────────────────
      const decisionsCreees = []

      for (const { idea, classification } of decisionsDetectees) {
        const decision = await creerDecision({
          utilisateurId: user.id,
          question: idea.texte,
          sphere: idea.sphere ?? 'pro',

          importance:
            classification.decision?.score >= 6
              ? 3
              : 2,
        })

        if (decision) {
          decisionsCreees.push(decision)
        }
      }

      // ── Nouveau TOP 3 ──────────────────────────────────────
      if (
        !garderTop3Actuel &&
        nouveauxTop3Ids.length > 0
      ) {
        await setTop3(
          user.id,
          nouveauxTop3Ids.slice(0, 3)
        )
      }

      localStorage.removeItem(STORAGE_KEY)

      /*
       * La séquence de sortie de Décharge est :
       *
       * 1. décisions
       * 2. événements
       * 3. fin
       */
      if (decisionsCreees.length > 0) {
        const [premiere, ...reste] =
          decisionsCreees

        setDecisionActive(premiere)
        setDecisionQueue(reste)

        setEventQueue(evenementsDetectes)

        setFinDechargeEnAttente(true)

        return
      }

      if (evenementsDetectes.length > 0) {
        const [premier, ...reste] =
          evenementsDetectes

        setEventActive(premier)
        setEventQueue(reste)

        setFinDechargeEnAttente(true)

        return
      }

      terminerDecharge()

    } catch (e) {
      console.error(
        'Erreur stockage / intelligence décharge :',
        e
      )
    } finally {
      setSaving(false)
    }
  }


  async function garderAncienTop3() {
    setGarderTop3Actuel(true)
    setShowAvertissement(false)
    await stocker([])
  }

  function reset() {
    localStorage.removeItem(STORAGE_KEY)

    setEtape(1)
    setTexte('')
    setTexteInterim('')

    setIdees([])
    setSelectedIds([])
    setAncienTop3([])

    setGarderTop3Actuel(false)
    setModeModification(false)

    setDecisionActive(null)
    setDecisionQueue([])
    setFinDechargeEnAttente(false)
  }

  const nbPensees = countThoughts(texte)
  const ideesGardees = idees.filter((idea) => idea.keep)
  const top3 = idees.filter((idea) => selectedIds.includes(idea.id)).slice(0, 3)
  const autoTop3Ids = [...idees].sort((a, b) => b.score - a.score).slice(0, 3).map((i) => i.id)
  const top3Modifie = [...selectedIds].sort().join(',') !== [...autoTop3Ids].sort().join(',')
  
  function revenirTop3HB() {
    setSelectedIds([...idees].sort((a, b) => b.score - a.score).slice(0, 3).map((i) => i.id))
  }
  
  return (
    <>
      {saving && <BrainLoader />}

      {showReprise && (
        <div className="hb-overlay">
          <div className="hb-decharge-popup">
            <BrainSketch className="hb-decharge-popup-sketch" />
            <p className="hb-kicker">Session en cours</p>
            <h2>{prenom}, tu avais commencé une décharge.</h2>
            <p>Tu peux reprendre là où tu t'es arrêté·e ou repartir de zéro.</p>
            <div className="hb-decharge-popup-actions">
              <Button variant="primary" onClick={reprendreSession}>Reprendre</Button>
              <Button variant="ghost" onClick={abandonnerSession}>Repartir de zéro</Button>
            </div>
          </div>
        </div>
      )}

      {showAvertissement && (
        <div className="hb-overlay">
          <div className="hb-decharge-popup">
            <p className="hb-kicker">TOP 3 existant</p>
            <h2>
              {ancienTop3.filter((i) => !i.traite).length} priorité
              {ancienTop3.filter((i) => !i.traite).length > 1 ? 's' : ''} non traitée
              {ancienTop3.filter((i) => !i.traite).length > 1 ? 's' : ''}.
            </h2>
            <p>Tu peux garder ton TOP 3 actuel ou le remplacer par celui de cette décharge.</p>
            <div className="hb-decharge-popup-actions">
              <Button variant="ghost" onClick={() => setShowAvertissement(false)}>Annuler</Button>
              <Button variant="secondary" onClick={garderAncienTop3}>Garder l'actuel</Button>
              <Button variant="primary" onClick={() => { setShowAvertissement(false); stocker() }}>Remplacer</Button>
            </div>
          </div>
        </div>
      )}

      <div className="hb-decharge-tunnel-wrap">
        <NeuralBackground etape={etape} />

        <div className="hb-decharge-tunnel">

          {/* ── ÉTAPE 1 : Saisie ── */}
          <section className={`hb-decharge-slide ${etape === 1 ? 'is-active' : ''} ${leavingEtape === 1 ? 'is-leaving' : ''}`}>
            <div className="hb-decharge-slide-inner hb-decharge-slide-inner-saisie">
              <div className="hb-decharge-hero hb-decharge-hero-compact">
                <BrainSketch className="hb-decharge-brain" />
                <div>
                  <p className="hb-kicker">Décharge mentale</p>
                  <h1>Vide ton esprit, {prenom}.</h1>
                  <p>Dépose tout ce qui t'occupe. N'organise rien — HB+ s'en charge.</p>
                </div>
              </div>
              <div className="hb-decharge-paper">
                <textarea
                  value={texte}
                  onChange={(e) => updateText(e.target.value)}
                  placeholder={`Appeler mon client avant vendredi\nFinir le post LinkedIn\nRenouveler le contrat fournisseur...`}
                  className={microActif ? 'is-recording' : ''}
                />
                {texteInterim && <div className="hb-decharge-interim">{texteInterim}...</div>}
              </div>
              {erreurMicro && <div className="hb-error-banner">{erreurMicro}</div>}
              <footer className="hb-decharge-bottom-bar">
                <div className="hb-decharge-bottom-left">
                  {microSupporte && (
                    <button type="button" className={`hb-decharge-mic ${microActif ? 'is-active' : ''}`} onClick={toggleMicro} aria-label={microActif ? 'Arrêter la dictée' : 'Dicter'}>
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="hb-decharge-mic-icon">
                    <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3 a4 4 0 0 1 4 4 v4 a4 4 0 0 1 -8 0 v-4 a4 4 0 0 1 4 -4 z" />
                    <path d="M6 11 a6 6 0 0 0 12 0" />
                    <path d="M12 17 v3 M9 21 h6" />
                    </g>
                    </svg>
                  </button>
                  )}
                  <small>{microActif ? 'Dictée en cours...' : nbPensees > 0 ? `${nbPensees} pensée${nbPensees > 1 ? 's' : ''}` : 'Commence à écrire'}</small>
                </div>
                {texte.trim() && (
                  <Button variant="primary" onClick={analyserEtape1}>
                    Analyser ma décharge →
                  </Button>
                )}
              </footer>
            </div>
          </section>

          {/* ── ÉTAPE 2 : Séparer ── */}
          <section className={`hb-decharge-slide ${etape === 2 ? 'is-active' : ''} ${leavingEtape === 2 ? 'is-leaving' : ''}`}>
            <div className="hb-decharge-slide-inner hb-sep-inner">
              <div className="hb-decharge-slide-header hb-sep-header">
                <p className="hb-kicker">Séparer</p>
                <h2>Votre esprit retrouve sa place.</h2>
                <p>Chaque pensée a trouvé où se poser. Déplacez celle qui respirerait mieux ailleurs.</p>
              </div>

              <div className="hb-sep-grid">
                {TYPES.map((type) => {
                  const list = idees.filter((idea) => idea.type === type.id)
                  const isOver = dragOverCol === type.id
                  const isBreathing = breathingCol === type.id
                  const isEmpty = list.length === 0
                  const emptyNote = emptyNotes[type.id]

                  return (
                    <div
                      key={type.id}
                      ref={(el) => { sepColRefs.current[type.id] = el }}
                      className={`hb-sep-col ${isOver ? 'is-over' : ''} ${isBreathing ? 'is-breathing' : ''}`}
                      onDragOver={(e) => { e.preventDefault() }}
                      onDragEnter={(e) => { e.preventDefault(); setDragOverCol(type.id) }}
                      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragOverCol(null) }}
                      onDrop={(e) => {
                        e.preventDefault()
                        setDragOverCol(null)
                        const ideaId = parseInt(e.dataTransfer.getData('ideaId'))
                        if (!isNaN(ideaId)) changerType(ideaId, type.id)
                      }}
                    >
                      <div className="hb-sep-nebula" />
                      <div className="hb-sep-ring" />

                      <svg
                        ref={(el) => { sepSvgRefs.current[type.id] = el }}
                        className="hb-sep-col-svg"
                        preserveAspectRatio="none"
                      >
                        <polyline fill="none" stroke="rgba(170,59,255,0.30)" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" points="" />
                      </svg>

                      <div className="hb-sep-col-header">
                        <div className="hb-sep-col-label" style={{ color: type.color }}>{type.label}</div>
                        <div className="hb-sep-col-count">{sepCountLabel(list.length)}</div>
                      </div>

                      <div className="hb-sep-col-body">
                        {list.map((idea, i) => {
                          const isDragging = draggingId === idea.id
                          const justMoved = justMovedId === idea.id
                          return (
                            <div
                              key={idea.id}
                              ref={(el) => { sepCardRefs.current[idea.id] = el }}
                              className={`hb-sep-card ${isDragging ? 'is-dragging' : ''} ${justMoved ? 'is-settling' : ''}`}
                              draggable
                              style={{ animationDelay: `${(i % 4) * 0.6}s` }}
                              onDragStart={(e) => {
                                e.dataTransfer.setData('ideaId', idea.id)
                                e.dataTransfer.effectAllowed = 'move'
                                setDraggingId(idea.id)
                              }}
                              onDragEnd={() => { setDraggingId(null); setDragOverCol(null) }}
                            >
                              <span className="hb-sep-card-dot" style={{ background: type.color }} />
                              <span className="hb-sep-card-text">{idea.texte}</span>
                              <button
                                type="button"
                                draggable={false}
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => { e.stopPropagation(); changerSphere(idea.id) }}
                                style={{
                                  marginLeft: 'auto', flexShrink: 0, fontSize: '10px',
                                  fontWeight: 600, lineHeight: 1, padding: '3px 7px',
                                  borderRadius: '999px', cursor: 'pointer', border: '1px solid',
                                  borderColor: idea.sphere === 'perso' ? 'rgba(226,109,143,.5)' : 'rgba(148,163,184,.4)',
                                  color: idea.sphere === 'perso' ? '#e26d8f' : '#94a3b8',
                                  background: idea.sphere === 'perso' ? 'rgba(226,109,143,.12)' : 'transparent',
                                }}
                              >
                                {idea.sphere === 'perso' ? 'Perso' : 'Pro'}
                              </button>
                            </div>
                          )
                        })}

                        {isEmpty && (
                          <div className="hb-sep-empty">
                            <div className="hb-sep-empty-ring" />
                            <div className="hb-sep-empty-text">
                              {emptyNote?.visible ? emptyNote.text : 'Rien ne pèse ici.'}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
            {/* Barre fixe en bas */}
            <div className="hb-decharge-bottom-fixed">
              <Button variant="secondary" onClick={() => scrollToEtape(1)}>← Retour</Button>
              <Button variant="primary" onClick={scorerEtape2}>Continuer vers les priorités</Button>
            </div>
          </section>

          {/* ── ÉTAPE 3 : TOP 3 (Sélectionner + Succès fusionnés) ── */}
          <section className={`hb-decharge-slide hb-decharge-slide-success ${etape === 3 ? 'is-active' : ''} ${leavingEtape === 3 ? 'is-leaving' : ''}`}>
            <div className={`hb-decharge-slide-inner hb-decharge-slide-inner-center ${modeModification ? 'is-modifying' : ''}`}>

              <div className="hb-success-brain-wrap">
                <BrainSketch className="hb-decharge-success-brain" />
              </div>
              <p className="hb-kicker">Clarté obtenue</p>
              <h1>{prenom}, ton esprit est libéré.</h1>
              <p className="hb-success-sub">
                {ideesGardees.length} pensée{ideesGardees.length > 1 ? 's' : ''} stockée{ideesGardees.length > 1 ? 's' : ''} · HB+ a identifié les 3 choses qui méritent vraiment ton attention.
              </p>

              {!modeModification && top3.length > 0 && (
                <div className="hb-success-podium">
                  {top3[1] && <div className="hb-success-slot-2"><TopCard idea={top3[1]} rank={2} animDelay={0} /></div>}
                  {top3[0] && <TopCard idea={top3[0]} rank={1} animDelay={0} />}
                  {top3[2] && <div className="hb-success-slot-3"><TopCard idea={top3[2]} rank={3} animDelay={0} /></div>}
                </div>
              )}

              {modeModification && (
                <div className="hb-top3-modifier-wrap">
                  <p className="hb-top3-modifier-hint">Sélectionne jusqu'à 3 priorités <span>· {selectedIds.length}/3</span></p>
                  <div className="hb-modif-list">
                    {idees.map((idea) => {
                      const type = getType(idea.type)
                      const selected = selectedIds.includes(idea.id)
                      const analyse = analyserTexte(idea.texte, idea.sphere)
                      const estPerso = idea.sphere === 'perso'
                      return (
                        <article
                          key={idea.id}
                          className={`hb-modif-row ${selected ? 'is-selected' : ''}`}
                          onClick={() => toggleSelection(idea.id)}
                        >
                          <span className="hb-modif-check">
                            {selected && (
                              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13 l4 4 l10 -11" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                            )}
                          </span>
                          <div className="hb-modif-txt">
                            <p>{idea.texte}</p>
                            <small style={{ color: type.color }}>{idea.type}</small>
                          </div>
                          <div className="hb-modif-score">
                            <strong>{idea.score}</strong>
                            <button type="button" className="hb-bd-q" onClick={(e) => e.stopPropagation()} aria-label="Explication du score">
                              ?
                              <span className="hb-bd-tip hb-bd-tip-score">
                                <span className="hb-bd-tip-title">Pourquoi {idea.score} ?</span>
                                <span className="hb-bd-tip-row"><span>Urgence</span><span className="hb-bd-dots hb-bd-dots-sm">{[1, 2, 3].map((n) => <i key={n} className={n <= idea.urgence ? 'on' : ''} />)}</span></span>
                                <span className="hb-bd-tip-row"><span>Impact marché</span><span className="hb-bd-dots hb-bd-dots-sm">{[1, 2, 3].map((n) => <i key={n} className={n <= idea.validation_marche ? 'on' : ''} />)}</span></span>
                                <span className="hb-bd-tip-row"><span>Facilité</span><span className="hb-bd-dots hb-bd-dots-sm">{[1, 2, 3].map((n) => <i key={n} className={n <= idea.ressources ? 'on' : ''} />)}</span></span>
                              </span>
                            </button>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                  <div className="hb-modif-actions">
                    <button type="button" className="hb-modif-recalcul" onClick={recalculerPriorites}>
                      ✨ Laisser HB+ recalculer mes priorités
                    </button>
                    {top3Modifie && (
                      <button type="button" className="hb-modif-reset" onClick={revenirTop3HB}>
                        ↺ Revenir au TOP 3 de HB+
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="hb-success-actions">
                <Button variant="primary" onClick={validerTop3} disabled={saving || selectedIds.length === 0}>
                  {saving ? 'Enregistrement...' : 'Accéder au cockpit →'}
                </Button>
                <button type="button" className="hb-top3-modifier-btn" onClick={() => setModeModification((v) => !v)}>
                  {modeModification ? 'Voir mon TOP 3' : 'Modifier mon TOP 3'}
                </button>
                <button type="button" className="hb-success-reset" onClick={reset}>
                  Faire une nouvelle décharge
                </button>
              </div>

            </div>
          </section>

          {/* ── ÉTAPE 4 : Succès ── */}
          <section className={`hb-decharge-slide hb-decharge-slide-success ${etape === 4 ? 'is-active' : ''} ${leavingEtape === 4 ? 'is-leaving' : ''}`}>
            <div className="hb-decharge-slide-inner hb-decharge-slide-inner-center">
              <div className="hb-success-brain-wrap">
                <BrainSketch className="hb-decharge-success-brain" />
              </div>
              <p className="hb-kicker">Clarté obtenue</p>
              <h1>{prenom}, ton esprit est libéré.</h1>
              <p className="hb-success-sub">
                {ideesGardees.length} pensée{ideesGardees.length > 1 ? 's' : ''} stockée{ideesGardees.length > 1 ? 's' : ''} · Tu sais maintenant où concentrer ton énergie.
              </p>

              {false && top3.length > 0 && (
                <div className="hb-success-podium">
                  {top3[1] && <div className="hb-success-slot-2"><TopCard idea={top3[1]} rank={2} animDelay={220} /></div>}
                  {top3[0] && <TopCard idea={top3[0]} rank={1} animDelay={100} />}
                  {top3[2] && <div className="hb-success-slot-3"><TopCard idea={top3[2]} rank={3} animDelay={340} /></div>}
                </div>
              )}

              <div className="hb-success-actions">
                <Button variant="primary" onClick={() => { if (onFinish) { onFinish() } else if (onNavigate) { onNavigate('dashboard') } }}>
                  Voir mon cockpit →
                </Button>
              </div>
            </div>
          </section>

        </div>

        <div className="hb-decharge-progress">
          {[1, 2, 3, 4].map(i => (
            <button key={i} type="button" className={`hb-decharge-progress-dot ${etape >= i ? 'is-active' : ''}`} onClick={() => scrollToEtape(i)} />
          ))}
        </div>
      
      {decisionActive && (
        <DecisionFlow
          user={user}
          decision={decisionActive}
          onClose={passerDecisionSuivante}
          onDone={passerDecisionSuivante}
        />
      )}

      {eventActive && (
        <EventSuggestionModal
          user={user}
          suggestion={eventActive}
          sphere={eventActive.sphere || 'pro'}

          onCreated={() => {
            /*
             * L'événement a été enregistré.
             * onClose fera avancer la file.
             */
          }}

          onKeepNote={garderEvenementCommeNote}

          onClose={passerEvenementSuivant}
        />
      )}
</div>
    </>
  )
}