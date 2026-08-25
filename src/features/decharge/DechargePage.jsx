import { useEffect, useRef, useState } from 'react'
import {
  sauvegarderIdee,
  sauvegarderMemoireBrain,
} from '../../db.js'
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
]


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
  const [supporte] = useState(
    () =>
      Boolean(
        window.SpeechRecognition ||
        window.webkitSpeechRecognition
      )
  )
  const recognitionRef = useRef(null)
  const activeRef = useRef(false)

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
      try { recognition.stop() } catch { /* arrêt déjà effectué */ }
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
// ── Page principale ──────────────────────────────────────────────
export default function DechargePage({ user, onFinish, onNavigate }) {
  const prenom = user?.user_metadata?.prenom || user?.email?.split('@')[0] || 'toi'

  const [etape, setEtape] = useState(1)
  const [leavingEtape, setLeavingEtape] = useState(null)
  const [texte, setTexte] = useState('')
  const [texteInterim, setTexteInterim] = useState('')
  const [idees, setIdees] = useState([])
  const [saving, setSaving] = useState(false)
  const [sessionSauvee, setSessionSauvee] = useState(() => {
    const rawSession = localStorage.getItem(STORAGE_KEY)

    if (!rawSession) return null

    try {
      const session = JSON.parse(rawSession)

      return session?.texte?.trim()
        ? session
        : null
    } catch {
      localStorage.removeItem(STORAGE_KEY)
      return null
    }
  })

  const [showReprise, setShowReprise] = useState(
    () => Boolean(sessionSauvee)
  )
  const [erreurMicro, setErreurMicro] = useState(null)

  // ── Intelligence HB+ : décisions ───────────────────────────
  const [decisionActive, setDecisionActive] = useState(null)
  const [decisionQueue, setDecisionQueue] = useState([])
  const [finDechargeEnAttente, setFinDechargeEnAttente] = useState(false)

  const [eventActive, setEventActive] = useState(null)
  const [eventQueue, setEventQueue] = useState([])

  /*
   * Décisions détectées dès l'entrée de la Décharge.
   *
   * Elles restent hors de l'écran
   * Idées / Tâches / Préoccupations,
   * mais doivent être conservées jusqu'au stockage.
   *
   * useRef permet à stocker() de les lire immédiatement
   * sans attendre un nouveau rendu React.
   */
  const decisionsDetecteesAvantTunnelRef = useRef([])

  /*
   * Préoccupations détectées dès l'entrée de la Décharge.
   *
   * Pour l'instant elles sont mises en sommeil :
   * - hors écran Séparer
   * - hors Banque visible
   * - hors TOP 3
   *
   * Elles restent néanmoins conservées en base
   * pour le futur module Préoccupations.
   */
  const preoccupationsDetecteesAvantTunnelRef = useRef([])

  /*
   * Informations détectées dès l'entrée.
   *
   * Elles ne sont ni des idées ni des tâches :
   * elles alimentent la mémoire générique de Brain.
   */
  const informationsDetecteesAvantTunnelRef = useRef([])

  /*
   * Événements détectés dès l'entrée de la Décharge.
   *
   * Ils sont volontairement hors :
   * - Tâches
   * - Idées
   * - Préoccupations
   * - TOP 3
   */
  const [
    evenementsDetectesAvantTunnel,
    setEvenementsDetectesAvantTunnel,
  ] = useState([])

  // ── Séquence de soulagement avant le CTA (étape Sélectionner) ──
  // settling : les cartes finissent leur montée, silence
  // relief   : les cartes s'écartent légèrement, l'espace mental s'ouvre
  // brain    : Brain apparaît doucement et parle
  // ready    : le CTA arrive comme une récompense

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

  // ── Séquence de soulagement (étape 3 · Sélectionner) ──


  useEffect(() => {
    const noteTimers = sepNoteTimers.current

    return () => {
      cancelAnimationFrame(sepRaf.current)
      clearTimeout(sepBreatheTimer.current)
      Object.values(noteTimers).forEach(clearTimeout)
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

  async function analyserEtape1() {
    if (!texte.trim()) return

    setSaving(true)

    try {
      /*
       * Base locale :
       * sert uniquement de filet de sécurité.
       */
      const baseIdeas =
        createIdeasFromText(texte)

      let analysesBrain = null

      try {
        analysesBrain =
          await analyserDechargeAvecBrain({
            texte,

            sphereActive:
              baseIdeas[0]?.sphere ||
              'pro',
          })
      } catch (error) {
        console.warn(
          '[HB+] Brain indisponible à l’entrée de la Décharge :',
          error
        )
      }

      /*
       * Si Brain est indisponible :
       * on conserve le comportement historique.
       */
      if (!analysesBrain) {
        setIdees(baseIdeas)

        sepEmptySeen.current =
          new Set()

        saveSession({
          etape: 2,
          texte,
          idees: baseIdeas,
        })

        scrollToEtape(2)
        return
      }

      const ideesPourTunnel = []
      const evenementsTrouves = []
      const decisionsTrouvees = []
      const preoccupationsTrouvees = []
      const informationsTrouvees = []

      baseIdeas.forEach(
        (idea, index) => {
          const brain =
            trouverAnalyseBrain(
              idea,
              analysesBrain,
              index
            )

          if (!brain) {
            ideesPourTunnel.push(idea)
            return
          }

          const typeBrain =
            String(brain.type || '')
              .toLowerCase()
              .trim()

          /*
           * ==================================================
           * INFORMATION — MÉMOIRE BRAIN
           * ==================================================
           *
           * Une information est utile à retenir,
           * mais n'est ni une idée ni une tâche.
           */
          if (typeBrain === 'information') {
            const sphere =
              sphereHBDepuisBrain(
                brain.sphere
              )

            informationsTrouvees.push({
              texte:
                brain.title ||
                idea.texte,

              texte_original:
                idea.texte,

              sphere,

              brain,
            })

            return
          }

          /*
           * ==================================================
           * PRÉOCCUPATION — SOMMEIL
           * ==================================================
           *
           * Les préoccupations auront leur propre module.
           *
           * Pour l'instant :
           * - elles ne passent pas dans l'écran Séparer ;
           * - elles ne remontent jamais dans le TOP 3 ;
           * - elles sont conservées silencieusement en base.
           */
          if (
            typeBrain === 'preoccupation' ||
            typeBrain === 'préoccupation'
          ) {
            const sphere =
              sphereHBDepuisBrain(
                brain.sphere
              )

            preoccupationsTrouvees.push({
              idea: {
                ...idea,

                type:
                  'Préoccupation',

                sphere,

                _destinationBrain:
                  'preoccupation_sommeil',

                _brainType:
                  'preoccupation',

                _brain:
                  brain,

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
              },

              classification: {
                destination:
                  'preoccupation_sommeil',

                source:
                  'brain',

                brain,
              },
            })

            return
          }

          /*
           * ==================================================
           * DÉCISION
           * ==================================================
           *
           * Une décision possède son propre circuit métier.
           * Elle ne doit jamais apparaître temporairement
           * comme Idée / Tâche / Préoccupation.
           */
          if (typeBrain === 'decision') {
            const sphere =
              sphereHBDepuisBrain(
                brain.sphere
              )

            const ideeDecision = {
              ...idea,

              sphere,

              _destinationBrain:
                'decision',

              _brainType:
                'decision',

              _brain:
                brain,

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

            decisionsTrouvees.push({
              idea:
                ideeDecision,

              classification: {
                destination:
                  'decision',

                source:
                  'brain',

                brain,

                decision: {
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
                },
              },
            })

            return
          }

          /*
           * ==================================================
           * ÉVÉNEMENT
           * ==================================================
           *
           * Il sort immédiatement du tunnel cognitif.
           */
          if (
            typeBrain === 'evenement' ||
            typeBrain === 'événement'
          ) {
            const sphere =
              sphereHBDepuisBrain(
                brain.sphere
              )

            evenementsTrouves.push({
              titre:
                brain.title ||
                idea.texte,

              date:
                brain.date ||
                brain.deadline ||
                null,

              heure:
                brain.heure ||
                '',

              sphere,

              _idea: {
                ...idea,

                sphere,

                _destinationBrain:
                  'evenement',

                _brainType:
                  'evenement',

                _brainDate:
                  brain.date ||
                  null,

                _brainHeure:
                  brain.heure ||
                  null,

                _brainDeadline:
                  brain.deadline ||
                  null,

                _brain:
                  brain,
              },
            })

            return
          }

          /*
           * Pensées normales :
           * elles continuent dans Séparer → TOP 3.
           */
          const typeHB =
            typeHBDepuisBrain(
              brain.type
            )

          ideesPourTunnel.push({
            ...idea,

            ...(typeHB
              ? { type: typeHB }
              : {}),

            sphere:
              sphereHBDepuisBrain(
                brain.sphere
              ),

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
          })
        }
      )

      /*
       * Ces décisions sont volontairement hors
       * de l'écran Séparer mais restent disponibles
       * pour stocker().
       */
      decisionsDetecteesAvantTunnelRef.current =
        decisionsTrouvees

      preoccupationsDetecteesAvantTunnelRef.current =
        preoccupationsTrouvees

      informationsDetecteesAvantTunnelRef.current =
        informationsTrouvees

      setEvenementsDetectesAvantTunnel(
        evenementsTrouves
      )

      setIdees(
        ideesPourTunnel
      )

      sepEmptySeen.current =
        new Set()

      saveSession({
        etape: 2,
        texte,
        idees: ideesPourTunnel,
      })

      /*
       * S'il n'y a QUE des événements,
       * on saute l'étape "Séparer" devenue inutile.
       *
       * On lance directement leur circuit dédié.
       */
      if (
        ideesPourTunnel.length === 0 &&
        evenementsTrouves.length > 0
      ) {
        const [premier, ...reste] =
          evenementsTrouves

        setEventActive(premier)
        setEventQueue(reste)
        setFinDechargeEnAttente(true)

        return
      }

      /*
       * Si les seules pensées détectées sont des objets
       * possédant leur propre circuit métier
       * (décisions / événements),
       * on n'affiche pas l'écran Séparer vide.
       *
       * Les décisions passent par stocker().
       * Le circuit événements seul reste géré séparément
       * par la logique déjà présente.
       */
      if (
        ideesPourTunnel.length === 0 &&
        (
          decisionsTrouvees.length > 0 ||
          preoccupationsTrouvees.length > 0 ||
          informationsTrouvees.length > 0
        )
      ) {
        await stocker([])
        return
      }

      scrollToEtape(2)

    } finally {
      setSaving(false)
    }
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

  // Calcule les scores et le TOP 3 associé · réutilisé au passage à l'étape 3
  // et par le bouton « Laisser HB+ recalculer mes priorités » en modification.
  async function scorerEtape2() {
    /*
     * ========================================================
     * RÉUTILISATION DE L'ANALYSE BRAIN
     * ========================================================
     *
     * Brain a déjà analysé chaque pensée à l'entrée
     * de la Décharge dans analyserEtape1().
     *
     * On réutilise donc strictement idea._brain :
     * aucun nouvel appel IA ici.
     */
    const ideesEnrichies =
      idees.map((idea) => {
        const brain =
          idea?._brain

        if (!brain) {
          return idea
        }

        const typeHB =
          typeHBDepuisBrain(brain.type)

        return {
          ...idea,

          ...(typeHB
            ? { type: typeHB }
            : {}),

          sphere:
            sphereHBDepuisBrain(
              brain.sphere
            ),

          /*
           * Analyse Brain conservée immédiatement
           * dans l'objet utilisé pour le TOP 3.
           */
          _brain: brain,

          _brainType:
            String(brain.type || '')
              .toLowerCase()
              .trim(),

          _brainDate:
            brain.date || null,

          _brainHeure:
            brain.heure || null,

          _brainDeadline:
            brain.deadline || null,

          _brainConfidence:
            Number(
              brain.confidence || 0
            ),

          /*
           * Mémoire stratégique disponible
           * AVANT la sélection du TOP 3.
           */
          temporalite_detectee:
            brain.temporalite_detectee === true,

          evenement_temporel:
            brain.evenement_temporel ||
            null,

          date_evenement:
            brain.date_evenement ||
            null,

          attention_at:
            brain.attention_at ||
            null,

          temporalite_source:
            brain.temporalite_source ||
            null,

          confiance_temporelle:
            Number(
              brain.confiance_temporelle ||
              0
            ),

          statut_attention:
            brain.statut_attention ||
            'maintenant',

          raison_strategique:
            brain.raison_strategique ||
            null,
        }
      })

    /*
     * ========================================================
     * FIN D'ANALYSE — PAS DE REPRIORISATION
     * ========================================================
     *
     * La Décharge comprend et enrichit les pensées.
     * Elle ne génère plus de TOP 3.
     *
     * Le focus courant appartient au moteur de cycle.
     */
    setIdees(ideesEnrichies)

    saveSession({
      etape: 2,
      texte,
      idees: ideesEnrichies,
    })

    /*
     * On transmet directement les pensées enrichies
     * au stockage.
     */
    await stocker(ideesEnrichies)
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
        setEtape(4)
        scrollToEtape(4)
      }, 0)
    }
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
        /*
         * Un événement possède son propre circuit.
         * Il ne doit jamais devenir un type visuel
         * Idée / Tâche / Préoccupation.
         */
        return null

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

  async function stocker(ideesSource = null) {
    const source =
      Array.isArray(ideesSource)
        ? ideesSource
        : idees

    const ideasToStore =
      source.filter((idea) => idea.keep !== false)

    setSaving(true)

    try {
      /*
       * ========================================================
       * STOCKAGE — RÉUTILISATION DE L'ANALYSE BRAIN
       * ========================================================
       *
       * Chaque pensée a déjà été analysée une seule fois
       * dans analyserEtape1().
       *
       * On réutilise strictement idea._brain ici :
       * aucun nouvel appel IA pendant le stockage.
       */
      const analyses =
        ideasToStore.map(
          (idea) => {
            const brain =
              idea?._brain || null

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

      /*
       * Décisions :
       * - détectées directement à l'entrée de la Décharge ;
       * - ou détectées par le filet de sécurité de stockage.
       *
       * Une décision sortie du tunnel ne doit jamais être perdue.
       */
      const decisionsDetectees = [
        ...decisionsDetecteesAvantTunnelRef.current,

        ...analyses.filter(
          ({ classification }) =>
            classification.destination ===
            'decision'
        ),
      ].filter(
        (item, index, liste) =>
          liste.findIndex(
            (candidate) =>
              String(
                candidate?.idea?.texte ||
                ''
              ) ===
              String(
                item?.idea?.texte ||
                ''
              )
          ) === index
      )

      /*
       * Pour l'instant les événements restent dans
       * le flux normal afin de NE RIEN perdre.
       *
       * À l'étape suivante on ouvrira la confirmation
       * "Ajouter à mon agenda ?" avant de les stocker
       * comme tâche.
       */
      const evenementsDetectesStockage =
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

      /*
       * Les événements détectés dès l'entrée
       * sont fusionnés avec le filet de sécurité
       * de l'analyse finale.
       *
       * Déduplication sur titre/date/heure.
       */
      const evenementsDetectes = [
        ...evenementsDetectesAvantTunnel,
        ...evenementsDetectesStockage,
      ].filter(
        (event, index, liste) =>
          liste.findIndex(
            (candidate) =>
              String(candidate.titre || '') ===
                String(event.titre || '') &&
              String(candidate.date || '') ===
                String(event.date || '') &&
              String(candidate.heure || '') ===
                String(event.heure || '')
          ) === index
      )

      /*
       * Brain peut toujours détecter une préoccupation,
       * mais elle ne devient plus un objet de la Banque.
       */
      const ideesNormales = [
        ...analyses,
      ]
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

      /*
       * ========================================================
       * FILTRE STRATÉGIQUE TOP 3
       * ========================================================
       *
       * Une pensée peut être importante sans être importante
       * AUJOURD'HUI.
       *
       * Brain peut donc la conserver dans la Banque sans
       * l'autoriser à entrer immédiatement dans le TOP 3.
       *
       * Autorisés à concourir :
       * - fenetre_approche
       * - maintenant
       * - urgent
       *
       * Exclus :
       * - plus_tard
       * - a_surveiller
       */

      // ── Mémoire Brain : informations ─────────────────────────
      for (
        const information
        of informationsDetecteesAvantTunnelRef.current
      ) {
        const brain =
          information.brain ||
          {}

        await sauvegarderMemoireBrain({
          utilisateur_id:
            user.id,

          texte:
            information.texte_original ||
            information.texte,

          type_source:
            'information',

          source:
            'decharge',

          sphere:
            information.sphere ||
            'pro',

          contexte: {
            titre:
              information.texte ||
              null,

            raison:
              brain.reason ||
              null,

            confidence:
              Number(
                brain.confidence ||
                0
              ),
          },

          date_evenement:
            brain.date_evenement ||
            brain.date ||
            null,

          attention_at:
            brain.attention_at ||
            null,

          archive:
            false,
        })
      }

      // ── Flux HB+ classique ─────────────────────────────────
      for (const idea of ideesNormales) {
        await sauvegarderIdee({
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

          /*
           * ====================================================
           * MÉMOIRE STRATÉGIQUE BRAIN
           * ====================================================
           *
           * Brain peut comprendre qu'un sujet n'est pas
           * important aujourd'hui mais qu'il devra revenir
           * dans le champ d'attention plus tard.
           */

          temporalite_detectee:
            idea._brain?.temporalite_detectee === true,

          evenement_temporel:
            idea._brain?.evenement_temporel ||
            null,

          date_evenement:
            idea._brain?.date_evenement ||
            null,

          attention_at:
            idea._brain?.attention_at ||
            null,

          temporalite_source:
            idea._brain?.temporalite_source ||
            null,

          confiance_temporelle:
            Number(
              idea._brain?.confiance_temporelle ||
              0
            ),

          statut_attention:
            idea._brain?.statut_attention ||
            'maintenant',

          raison_strategique:
            idea._brain?.raison_strategique ||
            null,

          analyse_strategique_at:
            idea._brain
              ? new Date().toISOString()
              : null,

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

          /*
           * Les préoccupations sont conservées silencieusement
           * jusqu'au développement de leur module dédié.
           */
          archive:
            idea._destinationBrain ===
            'preoccupation_sommeil',

          date_creation: new Date()
            .toISOString()
            .slice(0, 10),
        })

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

      /*
       * Les décisions ont été transformées en objets métier.
       * La mémoire temporaire de Décharge peut être vidée.
       */
      decisionsDetecteesAvantTunnelRef.current = []
      preoccupationsDetecteesAvantTunnelRef.current = []
      informationsDetecteesAvantTunnelRef.current = []

            /*
       * ========================================================
       * TOP 3 — CYCLE DE FOCUS
       * ========================================================
       *
       * La Décharge n'est plus propriétaire du TOP 3.
       *
       * Elle enrichit la mémoire HB+ et fournit de nouveaux
       * candidats au moteur d'attention, mais elle ne remplace
       * jamais directement le focus actif.
       *
       * Le TOP 3 évolue désormais uniquement via le moteur
       * de cycle / continuité.
       */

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

      /*
       * ========================================================
       * FIN DE DÉCHARGE — ÉCRAN DE CLÔTURE
       * ========================================================
       *
       * Après stockage complet, on affiche l'étape 4.
       * Le TOP 3 n'est pas recalculé ici.
       */
      setEtape(4)
      scrollToEtape(4)

    } catch (e) {
      console.error(
        'Erreur stockage / intelligence décharge :',
        e
      )
    } finally {
      setSaving(false)
    }
  }

  const nbPensees = countThoughts(texte)
  const ideesGardees = idees.filter((idea) => idea.keep)
  return (
    <>
      {saving && <BrainLoader />}

      {showReprise && (
        <div className="hb-overlay">
          <div className="hb-decharge-popup">
            <BrainSketch className="hb-decharge-popup-sketch" />
            <p className="hb-kicker">Session en cours</p>
            <h2 className="hb-type-t3">{prenom}, tu avais commencé une décharge.</h2>
            <p>Tu peux reprendre là où tu t'es arrêté·e ou repartir de zéro.</p>
            <div className="hb-decharge-popup-actions">
              <Button variant="primary" onClick={reprendreSession}>Reprendre</Button>
              <Button variant="ghost" onClick={abandonnerSession}>Repartir de zéro</Button>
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
                  <h1 className="hb-type-t1">Vide ton esprit, {prenom}.</h1>
                  <p>Dépose tout ce qui t'occupe. N'organise rien · HB+ s'en charge.</p>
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

              <div className="hb-decharge-progress">
              {[1, 2, 3, 4].map((i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Aller à l'étape ${i}`}
                  className={`hb-decharge-progress-dot ${
                    etape >= i ? 'is-active' : ''
                  }`}
                  onClick={() => scrollToEtape(i)}
                />
              ))}
            </div>
            </div>
          </section>

          {/* ── ÉTAPE 2 : Séparer ── */}
          <section className={`hb-decharge-slide ${etape === 2 ? 'is-active' : ''} ${leavingEtape === 2 ? 'is-leaving' : ''}`}>
            <div className="hb-decharge-slide-inner hb-sep-inner">
              <div className="hb-decharge-slide-header hb-sep-header">
                <p className="hb-kicker">Séparer</p>
                <h2 className="hb-type-t3">Votre esprit retrouve sa place.</h2>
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

          {/* ── ÉTAPE 4 : Succès ── */}
          <section className={`hb-decharge-slide hb-decharge-slide-success ${etape === 4 ? 'is-active' : ''} ${leavingEtape === 4 ? 'is-leaving' : ''}`}>
            <div className="hb-decharge-slide-inner hb-decharge-slide-inner-center">
              <div className="hb-success-brain-wrap">
                <BrainSketch className="hb-decharge-success-brain" />
              </div>
              <p className="hb-kicker">Clarté obtenue</p>
              <h1 className="hb-type-t1">{prenom}, ton esprit est libéré.</h1>
              <p className="hb-success-sub">
                {ideesGardees.length} pensée{ideesGardees.length > 1 ? 's' : ''} stockée{ideesGardees.length > 1 ? 's' : ''} · Tu sais maintenant où concentrer ton énergie.
              </p>

              <div className="hb-success-actions">
                <Button variant="primary" onClick={() => { if (onFinish) { onFinish() } else if (onNavigate) { onNavigate('dashboard') } }}>
                  Voir mon cockpit →
                </Button>
              </div>
            </div>
          </section>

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

          onClose={passerEvenementSuivant}
        />
      )}
</div>
    </>
  )
}
