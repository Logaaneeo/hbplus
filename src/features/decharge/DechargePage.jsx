import { lierIdeeEtSynchroniserProjet } from '../../services/projectProgressService.js'
import { useEffect, useRef, useState } from 'react'
import {
  sauvegarderIdee,
  sauvegarderMemoireBrain,
  getProjets,
  modifierTop3AvecHistorique,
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
import {
  routerElementCommercialDepuisDecharge,
  resolveCommercialCalendarConflict,
} from '../../services/commercialOrchestrationService.js'
import {
  addCRMInteraction,
} from '../crm/crmService.js'
import MobileDechargeView from '../mobile/MobileDechargeView.jsx'
import {
  consommerDechargeDemoAnonyme,
} from '../../services/anonymousDemoService.js'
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

/* ============================================================
   CARTE TOP 3
   ============================================================ */

function TopCard({
  idea,
  rank,
  animDelay = 0,
}) {
  const type =
    TYPES.find(
      (item) =>
        item.id === idea.type
    ) || TYPES[0]

  const [flipped, setFlipped] =
    useState(false)

  const analyse =
    analyserTexte(
      idea.texte,
      idea.sphere
    )

  const criteres = [
    {
      cle: 'Urgence',
      niveau:
        analyse.urgence,
    },
    {
      cle:
        idea.sphere === 'perso'
          ? 'Conséquence'
          : 'Impact',
      niveau:
        analyse.validation_marche,
    },
    {
      cle: 'Facilité',
      niveau:
        analyse.ressources,
    },
  ]

  return (
    <div
      className={`hb-top-card is-flip hb-top-card-${rank} ${
        flipped
          ? 'is-flipped'
          : ''
      }`}
      style={{
        animationDelay:
          `${animDelay}ms`,
      }}
      onClick={() =>
        setFlipped(
          (value) => !value
        )
      }
    >
      <div className="hb-top-card-inner">

        <article className="hb-top-card-face hb-top-card-front">

          <header className="hb-top-card-header">

            <span className="hb-top-card-rank">
              TOP {rank}
            </span>

            <span
              className="hb-top-card-type"
              style={{
                color:
                  type.color,
                background:
                  type.bg,
              }}
            >
              {idea.type}
            </span>

          </header>

          <h3 className="hb-top-card-action">
            {idea.texte}
          </h3>

          {idea.raison_strategique && (
            <p
              className="hb-top-card-motiv"
              style={{
                borderLeftColor:
                  type.color,
              }}
            >
              {idea.raison_strategique}
            </p>
          )}

          <span className="hb-top-card-hint">
            Clique pour comprendre le score
          </span>

        </article>


        <article className="hb-top-card-face hb-top-card-back">

          <span className="hb-top-card-score-big">
            {idea.score}
            <small>/10</small>
          </span>

          <div className="hb-score-breakdown">

            {criteres.map(
              (critere) => (
                <div
                  className="hb-bd-row"
                  key={critere.cle}
                >
                  <span className="hb-bd-lab">
                    {critere.cle}
                  </span>

                  <span className="hb-bd-dots">

                    {[1, 2, 3].map(
                      (niveau) => (
                        <i
                          key={niveau}
                          className={
                            niveau <=
                            critere.niveau
                              ? 'on'
                              : ''
                          }
                        />
                      )
                    )}

                  </span>

                </div>
              )
            )}

          </div>

        </article>

      </div>
    </div>
  )
}


// ── Page principale ──────────────────────────────────────────────
export default function DechargePage({
  user,
  onFinish,
  onNavigate,
  mobile = false,
}) {
  const prenom = user?.user_metadata?.prenom || user?.email?.split('@')[0] || 'toi'

  const [etape, setEtape] = useState(1)
  const [leavingEtape, setLeavingEtape] = useState(null)
  const [texte, setTexte] = useState('')
  const [texteInterim, setTexteInterim] = useState('')
  const [idees, setIdees] = useState([])
  const [selectedIds, setSelectedIds] = useState([])
  const [modeModification, setModeModification] = useState(false)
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

  /*
   * Identité persistante de cette Décharge.
   *
   * Elle reste stable pendant toute la capture, y compris
   * après une reprise depuis localStorage.
   *
   * Elle servira ensuite à donner une provenance durable
   * aux objets métier créés depuis cette Décharge.
   */
  const captureIdRef = useRef(
    sessionSauvee?.captureId ||
    crypto.randomUUID()
  )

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
   * Éléments commerciaux détectés dès l'entrée.
   *
   * Ils ne doivent pas être absorbés par les circuits
   * génériques (événement, information, décision, etc.).
   *
   * Décharge → Brain → CRM
   */
  const commerciauxDetectesAvantTunnelRef = useRef([])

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

  const [
    resultatsCommerciaux,
    setResultatsCommerciaux,
  ] = useState([])

  /*
   * Rendez-vous commercial suspendu lorsque son créneau
   * chevauche déjà un élément du Planning.
   */
  const [
    calendarConflictActive,
    setCalendarConflictActive,
  ] = useState(null)

  const [
    calendarConflictQueue,
    setCalendarConflictQueue,
  ] = useState([])

  const [
    calendarConflictDraft,
    setCalendarConflictDraft,
  ] = useState({
    date: '',
    time: '',
  })

  const [
    calendarConflictSaving,
    setCalendarConflictSaving,
  ] = useState(false)

  const [
    calendarConflictError,
    setCalendarConflictError,
  ] = useState(null)

  /*
   * Une pensée utilisateur peut produire plusieurs faits Brain
   * et donc plusieurs opérations métier.
   *
   * L'orchestration conserve tous ces résultats.
   * L'interface, elle, restitue une seule carte par pensée
   * originale afin de respecter :
   *
   * 1 pensée déchargée = 1 résultat visible.
   */
  const resultatsCommerciauxVisibles =
    Array.from(
      resultatsCommerciaux.reduce(
        (groupes, resultat) => {
          const cle =
            String(
              resultat?.texte ||
              ''
            )
              .trim()
              .toLocaleLowerCase(
                'fr-FR'
              ) ||
            `commercial-${groupes.size}`

          const existant =
            groupes.get(cle)

          if (!existant) {
            groupes.set(
              cle,
              resultat
            )

            return groupes
          }

          groupes.set(
            cle,
            {
              ...existant,

              contactName:
                existant.contactName ||
                resultat.contactName ||
                null,

              prestation:
                existant.prestation ||
                resultat.prestation ||
                null,

              montant:
                existant.montant ||
                resultat.montant ||
                null,

              qualification:
                existant.qualification ||
                resultat.qualification ||
                null,

              date:
                existant.date ||
                resultat.date ||
                null,

              heure:
                existant.heure ||
                resultat.heure ||
                null,

              meeting:
                existant.meeting ||
                resultat.meeting ||
                null,

              calendarConflict:
                Boolean(
                  existant.calendarConflict ||
                  resultat.calendarConflict
                ),

              calendarConflicts: [
                ...(
                  existant.calendarConflicts ||
                  []
                ),
                ...(
                  resultat.calendarConflicts ||
                  []
                ),
              ],

              pendingMeeting:
                existant.pendingMeeting ||
                resultat.pendingMeeting ||
                null,
            }
          )

          return groupes
        },
        new Map()
      )
      .values()
    )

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
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...payload,
        captureId: captureIdRef.current,
        updatedAt: new Date().toISOString(),
      })
    )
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
    captureIdRef.current = crypto.randomUUID()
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
        /*
         * Intelligence projet Brain.
         *
         * Brain reçoit uniquement les projets réellement
         * exploitables de l'utilisatrice.
         *
         * Il peut suggérer une relation mais ne crée
         * et ne rattache jamais rien ici.
         */
        const projetsExistants =
          user?.id
            ? (
                await getProjets(user.id)
              ).filter((projet) => {
                if (projet?.archive) return false

                const statut =
                  String(projet?.statut || '')
                    .trim()
                    .toLowerCase()
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')

                return (
                  statut !== 'termine' &&
                  statut !== 'terminee'
                )
              })
            : []

        analysesBrain =
          await analyserDechargeAvecBrain({
            texte,

            sphereActive:
              baseIdeas[0]?.sphere ||
              'pro',

            projets:
              projetsExistants.map(
                (projet) => ({
                  id: projet.id,
                  nom:
                    projet.nom ||
                    projet.titre ||
                    'Projet',
                  description:
                    projet.description ||
                    null,
                  statut:
                    projet.statut ||
                    null,
                })
              ),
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

      /*
       * Nouvelle Décharge :
       * on repart avec un buffer commercial vide.
       */
      commerciauxDetectesAvantTunnelRef.current = []
      setResultatsCommerciaux([])

      baseIdeas.forEach(
        (idea, index) => {
          /*
           * Une pensée peut désormais contenir plusieurs faits
           * autonomes compris par Brain.
           *
           * Exemple :
           * - faire un devis ;
           * - rendez-vous demain à 14h.
           *
           * Tous les éléments Brain correspondant à la pensée
           * doivent traverser le routeur. Aucun fait ne doit être
           * perdu simplement parce qu'il partage la même phrase.
           */
          const cible =
            normaliserPourCorrespondance(
              idea.texte
            )

          /*
           * Chaque fait Brain conserve son index dans la réponse
           * originale.
           *
           * Cet index n'est pas une identité métier globale.
           * Associé à captureId + sourceThoughtId, il permet en
           * revanche d'identifier durablement deux faits distincts
           * issus de la même analyse de Décharge.
           */
          const analysesCorrespondantes =
            Array.isArray(analysesBrain)
              ? analysesBrain
                  .map(
                    (
                      analyse,
                      brainElementIndex
                    ) => ({
                      brain:
                        analyse,
                      brainElementIndex,
                    })
                  )
                  .filter(
                    ({
                      brain: analyse,
                    }) => {
                      const original =
                        analyse?.texte_original ||
                        analyse?.texte ||
                        ''

                      return (
                        normaliserPourCorrespondance(
                          original
                        ) === cible
                      )
                    }
                  )
              : []

          /*
           * Compatibilité avec l'ancien contrat Brain :
           * si aucune correspondance textuelle n'est disponible,
           * on conserve le fallback historique.
           */
          const analyseFallback =
            analysesCorrespondantes.length === 0
              ? trouverAnalyseBrain(
                  idea,
                  analysesBrain,
                  index
                )
              : null

          const fallbackBrainElementIndex =
            analyseFallback &&
            Array.isArray(analysesBrain)
              ? analysesBrain.indexOf(
                  analyseFallback
                )
              : -1

          const analysesPourIdea =
            analysesCorrespondantes.length > 0
              ? analysesCorrespondantes
              : analyseFallback
                ? [
                    {
                      brain:
                        analyseFallback,
                      brainElementIndex:
                        fallbackBrainElementIndex >= 0
                          ? fallbackBrainElementIndex
                          : index,
                    },
                  ]
                : []

          if (analysesPourIdea.length === 0) {
            ideesPourTunnel.push(idea)
            return
          }

          analysesPourIdea.forEach(({
            brain,
            brainElementIndex,
          }) => {
          const typeBrain =
            String(brain.type || '')
              .toLowerCase()
              .trim()


          /*
           * ==================================================
           * PRIORITÉ COMMERCIALE
           * ==================================================
           *
           * Une information commerciale appartient d'abord
           * au CRM, quelle que soit sa forme linguistique :
           * événement, information, décision, tâche, etc.
           *
           * Elle est conservée temporairement ici puis
           * exécutée lors de la validation finale.
           *
           * Elle ne doit donc PAS entrer directement dans :
           * - Planning
           * - Banque à idées
           * - TOP 3
           * - Mémoire informationnelle
           */
          if (
            brain?.commercial_detecte === true
          ) {
            const sphere =
              sphereHBDepuisBrain(
                brain.sphere
              )

            commerciauxDetectesAvantTunnelRef.current.push({
              /*
               * Tous les faits Brain issus de cette même pensée
               * partagent l'identité de l'idea source.
               *
               * Cette identité ne sert qu'à corréler les opérations
               * pendant CETTE exécution de Décharge.
               */
              sourceThoughtId:
                idea.id,

              /*
               * Identité du fait dans la réponse Brain originale.
               * Elle sera combinée avec l'identité persistante
               * de la Décharge avant toute écriture crm_actions.
               */
              brainElementIndex,

              idea: {
                ...idea,

                sphere,

                _destinationBrain:
                  'commercial',

                _brainType:
                  typeBrain || null,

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

              brain,
            })

            return
          }

          /*
           * ==================================================
           * INFORMATION - MÉMOIRE BRAIN
           * ==================================================
           *
           * Une information est utile à retenir,
           * mais n'est ni une idée ni une tâche.
           */
          if (
            typeBrain === 'information' &&
            brain?.commercial_detecte !== true
          ) {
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
           * PRÉOCCUPATION - SOMMEIL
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
          })
        }
      )

      /*
       * ==================================================
       * EXÉCUTION COMMERCIALE IMMÉDIATE
       * ==================================================
       *
       * Les éléments commerciaux ont déjà été identifiés
       * par Brain pendant le classement ci-dessus.
       *
       * On les exécute maintenant, AVANT l'écran Séparer.
       *
       * Résultat :
       * - l'utilisatrice voit immédiatement ce que Brain
       *   a réellement pris en charge ;
       * - le CRM reste la source de vérité commerciale ;
       * - aucun élément CRM traité ne rentre dans le TOP 3 ;
       * - si le CRM ne peut pas résoudre l'élément,
       *   celui-ci revient dans le tunnel classique afin
       *   de ne jamais perdre une pensée.
       */
      const resultatsCommerciauxTrouves = []
      const commerciauxNonResolus = []
      const conflitsCalendrierTrouves = []

      /*
       * Corrélation éphémère :
       *
       * sourceThoughtId → opportunityId
       *
       * Elle permet à plusieurs faits Brain issus d'une même
       * pensée de converger vers la même affaire SANS considérer
       * que toutes les affaires d'un même contact sont identiques.
       *
       * Cette Map disparaît à la fin de cette exécution.
       */
      const opportunitesParPensee =
        new Map()

      for (
        const elementCommercial
        of commerciauxDetectesAvantTunnelRef.current
      ) {
        const idea =
          elementCommercial?.idea

        if (!idea) continue

        const sourceThoughtId =
          elementCommercial?.sourceThoughtId ??
          idea?.id ??
          null

        const correlatedOpportunityId =
          sourceThoughtId != null
            ? (
                opportunitesParPensee.get(
                  sourceThoughtId
                ) || null
              )
            : null

        /*
         * Provenance durable de la pensée Décharge.
         *
         * Plusieurs faits Brain peuvent partager sourceId,
         * mais chaque fait possède sa propre clé idempotente.
         */
        const commercialSourceId =
          sourceThoughtId != null
            ? `${captureIdRef.current}:${sourceThoughtId}`
            : null

        const brainElementIndex =
          Number.isInteger(
            elementCommercial?.brainElementIndex
          )
            ? elementCommercial.brainElementIndex
            : null

        const actionIdempotencyKey =
          commercialSourceId != null &&
          brainElementIndex != null
            ? [
                'decharge',
                'crm-action',
                commercialSourceId,
                brainElementIndex,
              ].join(':')
            : null

        let handled = false

        try {
          const resultatCommercial =
            await routerElementCommercialDepuisDecharge({
              idea,
              utilisateurId: user.id,

              /*
               * Une opportunité corrélée n'existe que si un fait
               * précédent de CETTE pensée l'a déjà créée/résolue.
               */
              correlatedOpportunityId,

              /*
               * Identité technique du fait Brain.
               *
               * Le routeur ne décide pas de cette identité :
               * il la reçoit de la Décharge et la transmet au
               * registre crm_actions si une action explicite
               * doit réellement être persistée.
               */
              sourceType:
                'decharge',

              sourceId:
                commercialSourceId,

              actionIdempotencyKey,
            })

          if (
            resultatCommercial?.handled === true &&
            sourceThoughtId != null &&
            resultatCommercial?.opportunity?.id
          ) {
            opportunitesParPensee.set(
              sourceThoughtId,
              resultatCommercial.opportunity.id
            )
          }

handled =
            resultatCommercial?.handled === true

          if (handled) {
            const opportunityId =
              resultatCommercial?.opportunity?.id ||
              correlatedOpportunityId ||
              null

            if (
              opportunityId &&
              sourceThoughtId != null
            ) {
              await addCRMInteraction(
                opportunityId,
                {
                  type: 'decharge',
                  channel: 'Brain',
                  summary:
                    idea?.texte ||
                    '',
                  sourceType:
                    'decharge',
                  sourceId:
                    `${captureIdRef.current}:${sourceThoughtId}`,
                }
              )
            }

            const conflictId =
              resultatCommercial?.calendarConflict
                ? [
                    resultatCommercial
                      ?.pendingMeeting
                      ?.opportunityId,
                    resultatCommercial
                      ?.pendingMeeting
                      ?.date,
                    resultatCommercial
                      ?.pendingMeeting
                      ?.time,
                  ]
                    .filter(Boolean)
                    .join('-')
                : null

            const resultatPourUI = {
              texte:
                idea?.texte ||
                '',

              contactName:
                idea?._brain?.contact_name ||
                resultatCommercial?.contactName ||
                null,

              qualification:
                resultatCommercial?.qualification ||
                resultatCommercial?.opportunity?.qualification ||
                idea?._brain?.qualification_suggeree ||
                null,

              prestation:
                resultatCommercial?.opportunity?.prestation ||
                idea?._brain?.prestation_commerciale ||
                null,

              montant:
                resultatCommercial?.opportunity?.montant ??
                idea?._brain?.montant_commercial ??
                null,

              date:
                idea?._brain?.date ||
                idea?._brain?.date_evenement ||
                idea?._brainDate ||
                null,

              heure:
                idea?._brain?.heure ||
                idea?._brainHeure ||
                null,

              calendarConflict:
                resultatCommercial
                  ?.calendarConflict === true,

              calendarConflicts:
                resultatCommercial
                  ?.calendarConflicts ||
                [],

              pendingMeeting:
                resultatCommercial
                  ?.pendingMeeting ||
                null,

              meeting:
                resultatCommercial
                  ?.meeting ||
                null,

              conflictId,
            }

            resultatsCommerciauxTrouves.push(
              resultatPourUI
            )

            if (
              resultatPourUI.calendarConflict &&
              resultatPourUI.pendingMeeting
            ) {
              conflitsCalendrierTrouves.push(
                resultatPourUI
              )
            }

            console.info(
              '[HB+] Décharge routée vers le CRM',
              {
                relationId:
                  resultatCommercial
                    ?.relation?.id ||
                  null,

                qualification:
                  resultatCommercial
                    ?.qualification ||
                  null,

                created:
                  resultatCommercial
                    ?.created === true,
              }
            )
          } else {
            console.info(
              '[HB+] Élément commercial non routé',
              {
                reason:
                  resultatCommercial
                    ?.reason ||
                  'inconnu',

                contactName:
                  resultatCommercial
                    ?.contactName ||
                  null,
              }
            )
          }
        } catch (error) {
          console.warn(
            '[HB+] Routage CRM impossible - retour dans le flux HB+ :',
            error
          )
        }

        if (!handled) {
          commerciauxNonResolus.push({
            ...idea,

            _destinationBrain:
              'commercial_non_resolu',
          })
        }
      }

      /*
       * Un élément commercial non résolu redevient visible
       * dans Séparer. Brain ne prétend jamais l'avoir traité.
       */
      if (
        commerciauxNonResolus.length > 0
      ) {
        ideesPourTunnel.push(
          ...commerciauxNonResolus
        )
      }

      /*
       * Une seule mise à jour React :
       * les cartes sont disponibles dès le rendu de l'étape 2.
       */
      setResultatsCommerciaux(
        resultatsCommerciauxTrouves
      )

      if (
        conflitsCalendrierTrouves.length > 0
      ) {
        const [
          premierConflit,
          ...autresConflits
        ] = conflitsCalendrierTrouves

        setCalendarConflictActive(
          premierConflit
        )

        setCalendarConflictQueue(
          autresConflits
        )

        setCalendarConflictDraft({
          date:
            premierConflit
              ?.pendingMeeting
              ?.date ||
            '',
          time:
            premierConflit
              ?.pendingMeeting
              ?.time ||
            '',
        })

        setCalendarConflictError(null)
      }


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

  function passerConflitCalendrierSuivant() {
    const [
      prochain,
      ...reste
    ] = calendarConflictQueue

    if (!prochain) {
      setCalendarConflictActive(null)
      setCalendarConflictQueue([])

      setCalendarConflictDraft({
        date: '',
        time: '',
      })

      setCalendarConflictError(null)

      return
    }

    setCalendarConflictActive(
      prochain
    )

    setCalendarConflictQueue(
      reste
    )

    setCalendarConflictDraft({
      date:
        prochain
          ?.pendingMeeting
          ?.date ||
        '',
      time:
        prochain
          ?.pendingMeeting
          ?.time ||
        '',
    })

    setCalendarConflictError(null)
  }


  async function resoudreConflitCalendrier({
    force = false,
  } = {}) {
    const pending =
      calendarConflictActive
        ?.pendingMeeting

    if (!pending?.opportunityId) {
      return
    }

    const date =
      calendarConflictDraft.date ||
      pending.date

    const time =
      calendarConflictDraft.time ||
      null

    if (!date) {
      setCalendarConflictError(
        'Choisis une date.'
      )
      return
    }

    setCalendarConflictSaving(true)
    setCalendarConflictError(null)

    try {
      const resolution =
        await resolveCommercialCalendarConflict({
          opportunityId:
            pending.opportunityId,

          date,
          time,

          title:
            pending.title,

          durationMinutes:
            pending.durationMinutes ||
            60,

          force,
        })

      if (
        resolution?.calendarConflict
      ) {
        setCalendarConflictActive(
          (current) => ({
            ...current,

            calendarConflict:
              true,

            calendarConflicts:
              resolution
                .calendarConflicts ||
              [],

            pendingMeeting:
              resolution
                .pendingMeeting ||
              pending,
          })
        )

        setCalendarConflictError(
          'Ce nouveau créneau chevauche encore un élément de ton agenda.'
        )

        return
      }

      setResultatsCommerciaux(
        (current) =>
          current.map(
            (resultat) => {
              if (
                resultat.conflictId !==
                calendarConflictActive
                  ?.conflictId
              ) {
                return resultat
              }

              return {
                ...resultat,

                calendarConflict:
                  false,

                calendarConflicts:
                  [],

                pendingMeeting:
                  null,

                meeting:
                  resolution
                    ?.meeting ||
                  null,

                date:
                  resolution
                    ?.meeting
                    ?.date ||
                  date,

                heure:
                  resolution
                    ?.meeting
                    ?.heure ||
                  time,
              }
            }
          )
      )

      passerConflitCalendrierSuivant()
    } catch (error) {
      console.error(
        '[HB+] Arbitrage calendrier impossible',
        error
      )

      setCalendarConflictError(
        'Impossible d’enregistrer ce rendez-vous pour le moment.'
      )
    } finally {
      setCalendarConflictSaving(false)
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
  /*
   * ==========================================================
   * TOP 3 - SCORING DE LA DÉCHARGE
   * ==========================================================
   *
   * Brain comprend.
   * Le moteur 5S score.
   * L'utilisatrice décide.
   *
   * Seules les Tâches et les Idées présentes dans le tunnel
   * peuvent concourir ici.
   */

  function calculerTop3(liste) {

    const statutsEligibles =
      new Set([
        'urgent',
        'maintenant',
        'fenetre_approche',
      ])

    const scorees =
      liste
        .filter(
          (idea) =>
            idea.type === 'Tâche' ||
            idea.type === 'Idée'
        )
        .map((idea) => {

          const score =
            scoreSur10(idea)

          const statutAttention =
            String(
              idea.statut_attention ||
              idea._brain?.statut_attention ||
              'maintenant'
            )
              .toLowerCase()
              .trim()

          /*
           * Une pensée future reste importante,
           * mais ne doit pas forcément monopoliser
           * l'attention aujourd'hui.
           */
          const eligibleTop3 =
            !idea._brain ||
            statutsEligibles.has(
              statutAttention
            )

          return {
            ...idea,
            score,
            keep: true,
            _eligibleTop3:
              eligibleTop3,
          }
        })
        .sort(
          (a, b) =>
            Number(b.score || 0) -
            Number(a.score || 0)
        )


    const candidats =
      scorees.filter(
        (idea) =>
          idea._eligibleTop3
      )


    /*
     * Filet de sécurité :
     * si Brain considère tout comme futur,
     * HB+ affiche quand même les meilleurs scores
     * plutôt qu'un podium vide.
     */
    const baseTop3 =
      candidats.length
        ? candidats
        : scorees


    return {
      scorees,

      topIds:
        baseTop3
          .slice(0, 3)
          .map(
            (idea) =>
              idea.id
          ),
    }
  }


  async function scorerEtape2() {

    /*
     * Décharge 100 % prise en charge par Brain :
     * aucun élément cognitif ne reste à prioriser.
     *
     * On termine donc directement le flux normal
     * sans fabriquer un TOP 3 vide.
     */
    if (
      idees.length === 0 &&
      resultatsCommerciaux.length > 0
    ) {
      await stocker([])
      return
    }

    const ideesEnrichies =
      idees.map((idea) => {

        const brain =
          idea?._brain

        if (!brain) {
          return {
            ...idea,
            score:
              scoreSur10(idea),
          }
        }


        /*
         * IMPORTANT :
         * le type décidé manuellement dans Séparer
         * reste souverain.
         *
         * Brain ne le réécrit plus ici.
         */
        return {
          ...idea,

          score:
            scoreSur10(idea),

          _brain:
            brain,

          _brainType:
            String(
              brain.type || ''
            )
              .toLowerCase()
              .trim(),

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

          temporalite_detectee:
            brain.temporalite_detectee ===
            true,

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


    const {
      scorees,
      topIds,
    } =
      calculerTop3(
        ideesEnrichies
      )


    setIdees(scorees)

    setSelectedIds(
      topIds
    )

    setModeModification(false)


    saveSession({
      etape: 3,
      texte,
      idees: scorees,
      selectedIds:
        topIds,
    })


    scrollToEtape(3)
  }


  function recalculerPriorites() {

    const {
      scorees,
      topIds,
    } =
      calculerTop3(idees)

    setIdees(scorees)

    setSelectedIds(
      topIds
    )


    saveSession({
      etape: 3,
      texte,
      idees: scorees,
      selectedIds:
        topIds,
    })
  }


  function toggleSelection(id) {

    setSelectedIds(
      (current) => {

        if (
          current.includes(id)
        ) {
          return current.filter(
            (item) =>
              item !== id
          )
        }

        if (
          current.length >= 3
        ) {
          return current
        }

        return [
          ...current,
          id,
        ]
      }
    )
  }


  function revenirTop3HB() {

    const {
      topIds,
    } =
      calculerTop3(idees)

    setSelectedIds(
      topIds
    )
  }


  /*
   * Pour le PATCH 1, la validation stocke les pensées,
   * mais ne modifie PAS encore le TOP 3 global.
   *
   * Le raccord à modifierTop3AvecHistorique()
   * sera effectué après validation visuelle.
   */
  async function validerTop3() {

    if (saving) return

    /*
     * La limite de 2 Décharges concerne
     * uniquement l'utilisateur anonyme.
     *
     * Une utilisatrice inscrite n'est
     * jamais limitée ici.
     */
    if (user?.is_anonymous) {

      try {

        const autorisee =
          await consommerDechargeDemoAnonyme()

        if (!autorisee) {

          window.dispatchEvent(
            new CustomEvent(
              'hb:demo-signup-request'
            )
          )

          return
        }

      } catch (error) {

        console.error(
          '[HB+] Limite Décharge démo :',
          error
        )

        window.alert(
          "Impossible de valider la Décharge pour le moment."
        )

        return
      }
    }

    await stocker(idees)
  }


  function terminerDecharge() {
    localStorage.removeItem(STORAGE_KEY)
    captureIdRef.current = crypto.randomUUID()

    setDecisionActive(null)
    setDecisionQueue([])
    setEventActive(null)
    setEventQueue([])
    setFinDechargeEnAttente(false)

    if (onNavigate) {
      onNavigate('dashboard')
    } else if (onFinish) {
      onFinish()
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

  function confirmerProjetPourIdee(ideaId) {
    setIdees((currentIdeas) =>
      currentIdeas.map((idea) => {
        if (idea.id !== ideaId) {
          return idea
        }

        const brain = idea?._brain || {}

        const projectId =
          brain.project_relation === 'projet_existant' &&
          Number(brain.project_confidence || 0) >= 0.72
            ? brain.project_id
            : null

        if (projectId == null) {
          return idea
        }

        return {
          ...idea,
          projet_id_confirme: projectId,
        }
      })
    )
  }

  function retirerProjetPourIdee(ideaId) {
    setIdees((currentIdeas) =>
      currentIdeas.map((idea) =>
        idea.id === ideaId
          ? {
              ...idea,
              projet_id_confirme: null,
            }
          : idea
      )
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
       * STOCKAGE - RÉUTILISATION DE L'ANALYSE BRAIN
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

      /*
       * Les éléments commerciaux ont déjà été exécutés
       * immédiatement après l'analyse Brain.
       *
       * Ils ne sont volontairement PAS retraités ici.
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
      /*
       * Correspondance entre l'ID temporaire utilisé
       * pendant la Décharge et l'ID réel créé par Supabase.
       *
       * Indispensable pour synchroniser le TOP 3 après stockage.
       */
      const idsSupabaseParIdDecharge =
        new Map()

      for (const idea of ideesNormales) {
        const ideeCreee =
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

        const ligneCreee =
          Array.isArray(ideeCreee)
            ? ideeCreee[0]
            : ideeCreee

        if (
          ligneCreee?.id != null &&
          idea?.id != null
        ) {
          idsSupabaseParIdDecharge.set(
            String(idea.id),
            ligneCreee.id
          )

          /*
           * ====================================================
           * PROJET - LIAISON OFFICIELLE
           * ====================================================
           *
           * Brain peut proposer un projet existant.
           * L'utilisatrice doit l'avoir explicitement confirmé
           * pendant la Décharge.
           *
           * La source de vérité HB+ est idees_projets :
           * on passe donc par le service métier central afin de
           * conserver la synchronisation du Projet.
           */
          if (idea.projet_id_confirme != null) {
            const lienProjet =
              await lierIdeeEtSynchroniserProjet(
                ligneCreee.id,
                idea.projet_id_confirme
              )

            if (!lienProjet) {
              console.error(
                '[HB+] Idée créée mais rattachement au projet impossible :',
                {
                  ideeId: ligneCreee.id,
                  projetId: idea.projet_id_confirme,
                }
              )
            }
          }
        }

      }

      /*
       * ========================================================
       * TOP 3 - SYNCHRONISATION APRES DECHARGE
       * ========================================================
       *
       * selectedIds contient encore les IDs temporaires
       * utilisés pendant le tunnel.
       *
       * On les traduit en véritables IDs Supabase puis on
       * utilise LA fonction métier commune desktop/mobile.
       */
      const top3IdsSupabase =
        selectedIds
          .map((id) =>
            idsSupabaseParIdDecharge.get(
              String(id)
            )
          )
          .filter(Boolean)
          .slice(0, 3)

      if (top3IdsSupabase.length > 0) {
        const top3Result =
          await modifierTop3AvecHistorique(
            user.id,
            top3IdsSupabase,
            {
              origine:
                'decharge',
              raison_entree:
                'Priorité sélectionnée après une Décharge HB+.',
              raison_sortie:
                'TOP 3 recalculé après une nouvelle Décharge.',
            }
          )

        if (top3Result !== null) {
          window.dispatchEvent(
            new CustomEvent(
              'hb:top3-updated'
            )
          )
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

      /*
       * Les décisions ont été transformées en objets métier.
       * La mémoire temporaire de Décharge peut être vidée.
       */
      decisionsDetecteesAvantTunnelRef.current = []
      preoccupationsDetecteesAvantTunnelRef.current = []
      informationsDetecteesAvantTunnelRef.current = []

            /*
       * ========================================================
       * TOP 3 - CYCLE DE FOCUS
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
       * FIN DE DÉCHARGE - ÉCRAN DE CLÔTURE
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

  const top3 =
    idees
      .filter(
        (idea) =>
          selectedIds.includes(
            idea.id
          )
      )
      .sort(
        (a, b) =>
          selectedIds.indexOf(a.id) -
          selectedIds.indexOf(b.id)
      )
      .slice(0, 3)

  const autoTop3Ids =
    calculerTop3(idees)
      .topIds

  const top3Modifie =
    [...selectedIds]
      .sort()
      .join(',') !==
    [...autoTop3Ids]
      .sort()
      .join(',')
  /*
   * ==========================================================
   * MOBILE / PWA
   * ==========================================================
   *
   * Même moteur métier que le desktop.
   * Seul le rendu change.
   */
  if (mobile) {
    return (
      <>
        {saving && <BrainLoader />}

        {showReprise && (
          <div className="hbm-dc-overlay">
            <div className="hbm-dc-resume">
              <span className="hbm-dc-kicker">
                Session en cours
              </span>

              <h2>
                {prenom}, tu avais commencé
                une décharge.
              </h2>

              <p>
                Reprends là où tu t’étais arrêtée
                ou repars de zéro.
              </p>

              <div className="hbm-dc-resume-actions">
                <button
                  type="button"
                  className="hbm-dc-primary"
                  onClick={reprendreSession}
                >
                  Reprendre
                </button>

                <button
                  type="button"
                  className="hbm-dc-secondary"
                  onClick={abandonnerSession}
                >
                  Repartir de zéro
                </button>
              </div>
            </div>
          </div>
        )}

        <MobileDechargeView
          prenom={prenom}
          etape={etape}

          texte={texte}
          texteInterim={texteInterim}
          nbPensees={nbPensees}
          updateText={updateText}

          microSupporte={microSupporte}
          microActif={microActif}
          toggleMicro={toggleMicro}
          erreurMicro={erreurMicro}

          analyserEtape1={analyserEtape1}
          saving={saving}

          idees={idees}
          changerType={changerType}
          changerSphere={changerSphere}
          scorerEtape2={scorerEtape2}

          selectedIds={selectedIds}
          toggleSelection={toggleSelection}
          revenirTop3HB={revenirTop3HB}
          top3={top3}

          validerTop3={validerTop3}
          terminerDecharge={terminerDecharge}
        />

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
            sphere={
              eventActive.sphere ||
              'pro'
            }
            onCreated={() => {}}
            onClose={passerEvenementSuivant}
          />
        )}
      </>
    )
  }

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



      <div
        className={`hb-decharge-tunnel-wrap ${
          mobile
            ? 'hb-decharge-is-mobile'
            : ''
        }`}
      >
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

          {/* ── ÉTAPE 2 : Séparer - AVANT / APRÈS ── */}
          <section
            className={`hb-decharge-slide ${
              etape === 2 ? 'is-active' : ''
            } ${
              leavingEtape === 2 ? 'is-leaving' : ''
            }`}
          >
            <div className="hb-decharge-slide-inner hb-sep-inner">

              <div className="hb-decharge-slide-header hb-sep-header">
                <p className="hb-kicker">
                  {idees.length === 0 &&
                  resultatsCommerciaux.length > 0
                    ? 'Brain'
                    : 'Séparer'}
                </p>

                <h2 className="hb-type-t3">
                  {idees.length === 0 &&
                  resultatsCommerciaux.length > 0
                    ? 'Brain a pris le relais.'
                    : 'HB+ vient de remettre de l’ordre.'}
                </h2>

                <p>
                  {idees.length === 0 &&
                  resultatsCommerciaux.length > 0
                    ? 'Tu l’as déchargé. Brain a reconnu ce qu’il pouvait gérer et l’a envoyé au bon endroit.'
                    : resultatsCommerciaux.length > 0
                      ? 'Tu avais tout en tête. Brain a séparé ce qui reste à toi de ce qu’il a déjà pris en charge.'
                      : 'Tu avais tout en tête. Maintenant, chaque pensée a sa place.'}
                </p>
              </div>


              <div className="hb-sep-story">

                {/* ==============================================
                    AVANT - représentation de la décharge brute
                    ============================================== */}

                <aside
                  className="hb-sep-before"
                  aria-label="Avant le classement"
                >
                  <div className="hb-sep-story-heading">
                    <span>AVANT</span>
                    <small>
                      Tout était mélangé
                    </small>
                  </div>

                  <div className="hb-sep-before-cloud">
                    <div className="hb-sep-before-thread" />

                    {createIdeasFromText(texte)
                      .slice(0, 7)
                      .map((idea, index) => (
                        <div
                          key={`before-${idea.id}`}
                          className={`hb-sep-before-card is-${index % 6}`}
                        >
                          <span />
                          <p>
                            {idea.texte}
                          </p>
                        </div>
                      ))}

                    {!texte.trim() && (
                      <div className="hb-sep-before-empty">
                        Tes pensées étaient encore toutes ensemble.
                      </div>
                    )}
                  </div>

                  <div className="hb-sep-before-caption">
                    Ta décharge brute
                  </div>
                </aside>


                {/* ==============================================
                    TRANSITION
                    ============================================== */}

                <div
                  className="hb-sep-transition"
                  aria-hidden="true"
                >
                  <span>
                    →
                  </span>

                  <small>
                    HB+
                  </small>
                </div>


                {/* ==============================================
                    APRÈS - vraie zone interactive
                    ============================================== */}

                <div
                  className="hb-sep-after"
                  aria-label="Après le classement par HB+"
                >
                  <div className="hb-sep-story-heading">
                    <span>APRÈS</span>
                    <small>
                      Classé par HB+
                    </small>
                  </div>


                  <div className="hb-sep-grid">

                    {TYPES.map((type) => {

                      const list =
                        idees.filter(
                          (idea) =>
                            idea.type === type.id
                        )

                      const isOver =
                        dragOverCol === type.id

                      const isBreathing =
                        breathingCol === type.id

                      const isEmpty =
                        list.length === 0

                      const emptyNote =
                        emptyNotes[type.id]


                      return (
                        <div
                          key={type.id}
                          ref={(el) => {
                            sepColRefs.current[type.id] =
                              el
                          }}
                          className={`hb-sep-col ${
                            isOver
                              ? 'is-over'
                              : ''
                          } ${
                            isBreathing
                              ? 'is-breathing'
                              : ''
                          }`}
                          onDragOver={(e) => {
                            e.preventDefault()
                          }}
                          onDragEnter={(e) => {
                            e.preventDefault()

                            setDragOverCol(
                              type.id
                            )
                          }}
                          onDragLeave={(e) => {
                            if (
                              !e.currentTarget.contains(
                                e.relatedTarget
                              )
                            ) {
                              setDragOverCol(null)
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault()

                            setDragOverCol(null)

                            const ideaId =
                              parseInt(
                                e.dataTransfer.getData(
                                  'ideaId'
                                )
                              )

                            if (!isNaN(ideaId)) {
                              changerType(
                                ideaId,
                                type.id
                              )
                            }
                          }}
                        >

                          <div
                            className="hb-sep-nebula"
                          />

                          <div
                            className="hb-sep-ring"
                          />


                          <svg
                            ref={(el) => {
                              sepSvgRefs.current[type.id] =
                                el
                            }}
                            className="hb-sep-col-svg"
                            preserveAspectRatio="none"
                          >
                            <polyline
                              fill="none"
                              stroke="rgba(170,59,255,0.30)"
                              strokeWidth="1"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points=""
                            />
                          </svg>


                          <div className="hb-sep-col-header">

                            <div
                              className="hb-sep-col-label"
                              style={{
                                color:
                                  type.color,
                              }}
                            >
                              {type.label}
                            </div>

                            <div className="hb-sep-col-count">
                              {sepCountLabel(
                                list.length
                              )}
                            </div>

                          </div>


                          <div className="hb-sep-col-body">

                            {list.map(
                              (idea, i) => {

                                const isDragging =
                                  draggingId ===
                                  idea.id

                                const justMoved =
                                  justMovedId ===
                                  idea.id


                                return (
                                  <div
                                    key={idea.id}
                                    ref={(el) => {
                                      sepCardRefs.current[
                                        idea.id
                                      ] = el
                                    }}
                                    className={`hb-sep-card ${
                                      isDragging
                                        ? 'is-dragging'
                                        : ''
                                    } ${
                                      justMoved
                                        ? 'is-settling'
                                        : ''
                                    }`}
                                    draggable
                                    style={{
                                      animationDelay:
                                        `${
                                          (i % 4) *
                                          0.6
                                        }s`,
                                    }}
                                    onDragStart={(e) => {

                                      e.dataTransfer.setData(
                                        'ideaId',
                                        idea.id
                                      )

                                      e.dataTransfer.effectAllowed =
                                        'move'

                                      setDraggingId(
                                        idea.id
                                      )
                                    }}
                                    onDragEnd={() => {
                                      setDraggingId(null)
                                      setDragOverCol(null)
                                    }}
                                  >

                                    <span
                                      className="hb-sep-card-dot"
                                      style={{
                                        background:
                                          type.color,
                                      }}
                                    />

                                    <div className="hb-sep-card-content">
                                      <span className="hb-sep-card-text">
                                        {idea.texte}
                                      </span>

                                      {idea?._brain?.project_relation ===
                                        'projet_existant' &&
                                        Number(
                                          idea?._brain?.project_confidence ||
                                          0
                                        ) >= 0.72 && (
                                          idea?.projet_id_confirme != null ? (
                                            <button
                                              type="button"
                                              className="hb-sep-project-tag is-existing is-confirmed"
                                              title="Cliquer pour retirer le rattachement"
                                              draggable={false}
                                              onPointerDown={(e) =>
                                                e.stopPropagation()
                                              }
                                              onClick={(e) => {
                                                e.stopPropagation()
                                                retirerProjetPourIdee(
                                                  idea.id
                                                )
                                              }}
                                            >
                                              ✓{' '}
                                              {
                                                idea?._brain?.project_title ||
                                                'Projet existant'
                                              }
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              className="hb-sep-project-tag is-existing"
                                              title={
                                                idea?._brain?.project_reason ||
                                                'Associer cette pensée au projet'
                                              }
                                              draggable={false}
                                              onPointerDown={(e) =>
                                                e.stopPropagation()
                                              }
                                              onClick={(e) => {
                                                e.stopPropagation()
                                                confirmerProjetPourIdee(
                                                  idea.id
                                                )
                                              }}
                                            >
                                              Associer à «{' '}
                                              {
                                                idea?._brain?.project_title ||
                                                'Projet existant'
                                              }
                                              {' '}»
                                            </button>
                                          )
                                        )}

                                      {idea?._brain?.project_relation ===
                                        'potentiel_projet' &&
                                        idea?._brain?.potentiel_projet ===
                                          true && (
                                          <span
                                            className="hb-sep-project-tag is-potential"
                                            title={
                                              idea?._brain?.project_reason ||
                                              ''
                                            }
                                          >
                                            Potentiel projet
                                          </span>
                                        )}
                                    </div>


                                    <button
                                      type="button"
                                      className={`hb-sep-sphere ${
                                        idea.sphere ===
                                        'perso'
                                          ? 'is-perso'
                                          : 'is-pro'
                                      }`}
                                      draggable={false}
                                      onPointerDown={(e) =>
                                        e.stopPropagation()
                                      }
                                      onClick={(e) => {
                                        e.stopPropagation()

                                        changerSphere(
                                          idea.id
                                        )
                                      }}
                                    >
                                      {idea.sphere ===
                                      'perso'
                                        ? 'Perso'
                                        : 'Pro'}
                                    </button>

                                  </div>
                                )
                              }
                            )}


                            {isEmpty && (
                              <div className="hb-sep-empty">

                                <div className="hb-sep-empty-ring" />

                                <div className="hb-sep-empty-text">
                                  {emptyNote?.visible
                                    ? emptyNote.text
                                    : 'Rien ne pèse ici.'}
                                </div>

                              </div>
                            )}

                          </div>
                        </div>
                      )
                    })}


                    {resultatsCommerciaux.length > 0 && (
                      <div
                        className="hb-sep-col hb-sep-col-brain"
                      >
                        <div
                          className="hb-sep-nebula"
                        />

                        <div
                          className="hb-sep-ring"
                        />

                        <div className="hb-sep-col-header">

                          <div
                            className="hb-sep-col-label"
                            style={{
                              color:
                                'var(--hb-accent, #7a24b8)',
                            }}
                          >
                            Pris en charge par Brain
                          </div>

                          <div className="hb-sep-col-count">
                            {sepCountLabel(
                              resultatsCommerciauxVisibles.length
                            )}
                          </div>

                        </div>


                        <div className="hb-sep-col-body">

                          {resultatsCommerciauxVisibles.map(
                            (resultat, index) => {

                              const qualificationLabel =
                                ({
                                  a_contacter:
                                    'À prospecter',

                                  prospecter:
                                    'À prospecter',

                                  devis:
                                    'Devis',

                                  a_relancer:
                                    'À relancer',

                                  a_planifier:
                                    'À planifier',

                                  planifie:
                                    'Planifié',

                                  termine:
                                    'Terminé',

                                  archive:
                                    'Archivé',
                                })[
                                  resultat.qualification
                                ] ||
                                resultat.qualification ||
                                'CRM'

                              const montantLabel =
                                resultat.montant != null &&
                                Number(
                                  resultat.montant
                                ) > 0
                                  ? Number(
                                      resultat.montant
                                    ).toLocaleString(
                                      'fr-FR',
                                      {
                                        style:
                                          'currency',
                                        currency:
                                          'EUR',
                                        maximumFractionDigits:
                                          2,
                                      }
                                    )
                                  : null

                              const titre =
                                [
                                  resultat.contactName,
                                  resultat.prestation,
                                  montantLabel,
                                ]
                                  .filter(Boolean)
                                  .join(' · ') ||
                                resultat.texte ||
                                'Élément commercial'

                              return (
                                <div
                                  key={`brain-commercial-${index}`}
                                  className="hb-sep-card"
                                >
                                  <span
                                    className="hb-sep-card-dot"
                                    style={{
                                      background:
                                        'var(--hb-accent, #7a24b8)',
                                    }}
                                  />

                                  <div className="hb-sep-card-content">

                                    <span className="hb-sep-card-text">
                                      {titre}
                                    </span>

                                    <span className="hb-sep-project-tag is-existing">
                                      CRM →{' '}
                                      {
                                        qualificationLabel
                                      }
                                    </span>

                                    {(resultat.date ||
                                      resultat.heure) && (
                                      <span className="hb-sep-card-text">
                                        {[
                                          resultat.date,
                                          resultat.heure,
                                        ]
                                          .filter(
                                            Boolean
                                          )
                                          .join(
                                            ' · '
                                          )}
                                      </span>
                                    )}

                                  </div>

                                </div>
                              )
                            }
                          )}

                        </div>
                      </div>
                    )}

                  </div>
                </div>

              </div>


              <div className="hb-sep-help">
                <span>✦</span>

                <p>
                  {idees.length === 0 &&
                  resultatsCommerciaux.length > 0
                    ? 'Brain a déjà pris en charge tout ce qu’il pouvait exécuter ici.'
                    : (
                      <>
                        Une pensée n’est pas au bon endroit ?
                        <strong>
                          {' '}Glisse-la simplement.
                        </strong>
                      </>
                    )}
                </p>
              </div>

            </div>


            <div className="hb-decharge-bottom-fixed">

              <Button
                variant="secondary"
                onClick={() =>
                  scrollToEtape(1)
                }
              >
                ← Retour
              </Button>

              <Button
                variant="primary"
                onClick={scorerEtape2}
              >
                {idees.length === 0 &&
                resultatsCommerciaux.length > 0
                  ? 'Terminer ma décharge →'
                  : 'Continuer vers la suite →'}
              </Button>

            </div>

          </section>


          {/* ── ÉTAPE 3 : PRIORISER ── */}

          <section
            className={`hb-decharge-slide hb-decharge-slide-success ${
              etape === 3
                ? 'is-active'
                : ''
            } ${
              leavingEtape === 3
                ? 'is-leaving'
                : ''
            }`}
          >

            <div
              className={`hb-decharge-slide-inner hb-decharge-slide-inner-center ${
                modeModification
                  ? 'is-modifying'
                  : ''
              }`}
            >

              <div className="hb-success-brain-wrap">
                <BrainSketch className="hb-decharge-success-brain" />
              </div>


              <p className="hb-kicker">
                Prioriser
              </p>


              <h1 className="hb-type-t1">
                Voilà ce qui mérite ton attention.
              </h1>


              <p className="hb-success-sub">
                HB+ a croisé l’importance de chaque pensée
                avec ce qu’il comprend de ton contexte actuel.
                Tu gardes le dernier mot.
              </p>


              {!modeModification &&
                top3.length > 0 && (

                  <div className="hb-success-podium">

                    {top3[1] && (
                      <div className="hb-success-slot-2">
                        <TopCard
                          idea={top3[1]}
                          rank={2}
                          animDelay={150}
                        />
                      </div>
                    )}

                    {top3[0] && (
                      <TopCard
                        idea={top3[0]}
                        rank={1}
                        animDelay={50}
                      />
                    )}

                    {top3[2] && (
                      <div className="hb-success-slot-3">
                        <TopCard
                          idea={top3[2]}
                          rank={3}
                          animDelay={250}
                        />
                      </div>
                    )}

                  </div>
                )}


              {modeModification && (

                <div className="hb-top3-modifier-wrap">

                  <p className="hb-top3-modifier-hint">
                    Sélectionne jusqu’à 3 priorités
                    <span>
                      {' '}· {selectedIds.length}/3
                    </span>
                  </p>


                  <div className="hb-modif-list">

                    {idees
                      .filter(
                        (idea) =>
                          idea.type === 'Tâche' ||
                          idea.type === 'Idée'
                      )
                      .map((idea) => {

                        const type =
                          TYPES.find(
                            (item) =>
                              item.id ===
                              idea.type
                          ) ||
                          TYPES[0]

                        const selected =
                          selectedIds.includes(
                            idea.id
                          )

                        return (

                          <article
                            key={idea.id}
                            className={`hb-modif-row ${
                              selected
                                ? 'is-selected'
                                : ''
                            }`}
                            onClick={() =>
                              toggleSelection(
                                idea.id
                              )
                            }
                          >

                            <span className="hb-modif-check">

                              {selected && (
                                <svg
                                  viewBox="0 0 24 24"
                                  aria-hidden="true"
                                >
                                  <path
                                    d="M5 13 l4 4 l10 -11"
                                    fill="none"
                                    stroke="#fff"
                                    strokeWidth="2.6"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              )}

                            </span>


                            <div className="hb-modif-txt">

                              <p>
                                {idea.texte}
                              </p>

                              <small
                                style={{
                                  color:
                                    type.color,
                                }}
                              >
                                {idea.type}
                              </small>

                            </div>


                            <div className="hb-modif-score">

                              <strong>
                                {idea.score}
                              </strong>

                              <small>
                                /10
                              </small>

                            </div>

                          </article>
                        )
                      })}

                  </div>


                  <div className="hb-modif-actions">

                    <button
                      type="button"
                      className="hb-modif-recalcul"
                      onClick={
                        recalculerPriorites
                      }
                    >
                      Laisser HB+ recalculer mes priorités
                    </button>


                    {top3Modifie && (
                      <button
                        type="button"
                        className="hb-modif-reset"
                        onClick={
                          revenirTop3HB
                        }
                      >
                        ↺ Revenir au TOP 3 de HB+
                      </button>
                    )}

                  </div>

                </div>
              )}


              <div className="hb-success-actions">

                <Button
                  variant="primary"
                  onClick={
                    validerTop3
                  }
                  disabled={
                    saving ||
                    (
                      selectedIds.length === 0 &&
                      resultatsCommerciaux.length === 0
                    )
                  }
                >
                  {saving
                    ? 'Enregistrement...'
                    : selectedIds.length === 0 &&
                      resultatsCommerciaux.length > 0
                      ? 'Terminer ma décharge →'
                      : 'Valider mon TOP 3 →'}
                </Button>


                <button
                  type="button"
                  className="hb-top3-modifier-btn"
                  onClick={() =>
                    setModeModification(
                      (value) =>
                        !value
                    )
                  }
                >
                  {modeModification
                    ? 'Voir mon TOP 3'
                    : 'Modifier mon TOP 3'}
                </button>


                <button
                  type="button"
                  className="hb-success-reset"
                  onClick={() =>
                    scrollToEtape(2)
                  }
                >
                  ← Revenir à Séparer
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
              <h1 className="hb-type-t1">{prenom}, ton esprit est libéré.</h1>
              <p className="hb-success-sub">
                {resultatsCommerciaux.length > 0
                  ? `Brain a pris le relais sur ${resultatsCommerciauxVisibles.length} élément${resultatsCommerciauxVisibles.length > 1 ? 's' : ''}.`
                  : `${ideesGardees.length} pensée${ideesGardees.length > 1 ? 's' : ''} stockée${ideesGardees.length > 1 ? 's' : ''} · Tu sais maintenant où concentrer ton énergie.`}
              </p>

              {resultatsCommerciaux.length > 0 && (
                <div
                  style={{
                    width: 'min(620px, 100%)',
                    margin: '24px auto 8px',
                    display: 'grid',
                    gap: '12px',
                    textAlign: 'left',
                  }}
                >
                  {resultatsCommerciauxVisibles.map(
                    (resultat, index) => {
                      const montant =
                        Number(resultat.montant || 0) > 0
                          ? new Intl.NumberFormat(
                              'fr-FR',
                              {
                                style: 'currency',
                                currency: 'EUR',
                                maximumFractionDigits: 0,
                              }
                            ).format(
                              Number(resultat.montant)
                            )
                          : null

                      const qualificationLabels = {
                        a_contacter: 'À prospecter',
                        prospecter: 'À prospecter',
                        devis: 'Devis',
                        a_relancer: 'À relancer',
                        a_planifier: 'À planifier',
                        planifie: 'Planifié',
                        termine: 'Terminé',
                        archive: 'Archivé',
                      }

                      const titre = [
                        resultat.contactName,
                        resultat.prestation,
                        montant,
                      ]
                        .filter(Boolean)
                        .join(' · ')

                      return (
                        <article
                          key={`${resultat.texte}-${index}`}
                          style={{
                            padding: '16px 18px',
                            borderRadius: '18px',
                            border:
                              '1px solid rgba(122, 36, 184, .14)',
                            background:
                              'rgba(122, 36, 184, .055)',
                          }}
                        >
                          <div
                            style={{
                              fontWeight: 700,
                              lineHeight: 1.35,
                            }}
                          >
                            {titre || resultat.texte}
                          </div>

                          <div
                            style={{
                              marginTop: '7px',
                              fontSize: '.82rem',
                              fontWeight: 800,
                              color:
                                'var(--hb-accent, #7a24b8)',
                            }}
                          >
                            CRM →{' '}
                            {qualificationLabels[
                              resultat.qualification
                            ] ||
                              resultat.qualification ||
                              'Mis à jour'}
                          </div>
                        </article>
                      )
                    }
                  )}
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
      
      {calendarConflictActive && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Conflit dans le planning"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1200,
            display: 'grid',
            placeItems: 'center',
            padding: '24px',
            background:
              'rgba(24, 16, 32, .42)',
            backdropFilter:
              'blur(8px)',
          }}
        >
          <div
            style={{
              width:
                'min(500px, 100%)',
              borderRadius:
                '24px',
              padding:
                '24px',
              background:
                'rgba(255,255,255,.98)',
              boxShadow:
                '0 24px 80px rgba(31,18,42,.22)',
              border:
                '1px solid rgba(122,36,184,.12)',
            }}
          >
            <p
              style={{
                margin: '0 0 8px',
                fontSize: '.78rem',
                fontWeight: 800,
                letterSpacing: '.08em',
                textTransform: 'uppercase',
                color:
                  'var(--hb-accent, #7a24b8)',
              }}
            >
              Planning
            </p>

            <h2
              style={{
                margin: '0 0 10px',
                fontSize: '1.35rem',
                lineHeight: 1.25,
              }}
            >
              Tu as déjà quelque chose dans ton agenda à ce moment-là.
            </h2>

            <p
              style={{
                margin: '0 0 20px',
                opacity: .72,
                lineHeight: 1.5,
              }}
            >
              Garde ce créneau si c’est volontaire,
              ou choisis-en un autre.
            </p>

            {calendarConflictActive
              .calendarConflicts
              ?.length > 0 && (
                <div
                  style={{
                    display: 'grid',
                    gap: '8px',
                    marginBottom: '18px',
                  }}
                >
                  {calendarConflictActive
                    .calendarConflicts
                    .slice(0, 3)
                    .map((conflict) => (
                      <div
                        key={conflict.id}
                        style={{
                          padding: '11px 13px',
                          borderRadius: '12px',
                          background:
                            'rgba(122,36,184,.06)',
                          fontSize: '.88rem',
                        }}
                      >
                        <strong>
                          {String(
                            conflict.heure ||
                            ''
                          ).slice(0, 5) ||
                            'Horaire non précisé'}
                        </strong>

                        {' · '}

                        {conflict.titre ||
                          'Événement'}
                      </div>
                    ))}
                </div>
              )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns:
                  '1fr 1fr',
                gap: '12px',
                marginBottom: '16px',
              }}
            >
              <label
                style={{
                  display: 'grid',
                  gap: '6px',
                  fontSize: '.82rem',
                  fontWeight: 700,
                }}
              >
                Date

                <input
                  type="date"
                  value={
                    calendarConflictDraft.date
                  }
                  onChange={(event) =>
                    setCalendarConflictDraft(
                      (current) => ({
                        ...current,
                        date:
                          event.target.value,
                      })
                    )
                  }
                  style={{
                    minHeight: '44px',
                    borderRadius: '12px',
                    border:
                      '1px solid rgba(31,18,42,.14)',
                    padding: '0 12px',
                    font: 'inherit',
                  }}
                />
              </label>

              <label
                style={{
                  display: 'grid',
                  gap: '6px',
                  fontSize: '.82rem',
                  fontWeight: 700,
                }}
              >
                Heure

                <input
                  type="time"
                  value={
                    calendarConflictDraft.time
                  }
                  onChange={(event) =>
                    setCalendarConflictDraft(
                      (current) => ({
                        ...current,
                        time:
                          event.target.value,
                      })
                    )
                  }
                  style={{
                    minHeight: '44px',
                    borderRadius: '12px',
                    border:
                      '1px solid rgba(31,18,42,.14)',
                    padding: '0 12px',
                    font: 'inherit',
                  }}
                />
              </label>
            </div>

            {calendarConflictError && (
              <p
                style={{
                  margin: '0 0 14px',
                  fontSize: '.85rem',
                  fontWeight: 700,
                }}
              >
                {calendarConflictError}
              </p>
            )}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '10px',
                justifyContent: 'flex-end',
              }}
            >
              <button
                type="button"
                disabled={
                  calendarConflictSaving
                }
                onClick={() =>
                  resoudreConflitCalendrier({
                    force: true,
                  })
                }
                style={{
                  minHeight: '44px',
                  padding: '0 16px',
                  borderRadius: '12px',
                  border:
                    '1px solid rgba(122,36,184,.18)',
                  background: 'transparent',
                  font: 'inherit',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Je sais
              </button>

              <Button
                variant="primary"
                disabled={
                  calendarConflictSaving
                }
                onClick={() =>
                  resoudreConflitCalendrier({
                    force: false,
                  })
                }
              >
                {calendarConflictSaving
                  ? 'Enregistrement...'
                  : 'Modifier'}
              </Button>
            </div>
          </div>
        </div>
      )}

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
