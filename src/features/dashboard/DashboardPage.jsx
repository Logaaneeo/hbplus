import {
  dateLocaleKey,
  } from '../../utils/dateLocal.js'
import { useState,
  useEffect,
  useRef } from 'react'
import {
  getTop3,
  sauvegarderIdee,
  modifierTop3AvecHistorique,
  getProjets,
  getEvenements,
  getIdees,
  getMemoiresBrain,
  enrichirIdeesAvecProjet,
  getOrUpdateStreak,
  verifierDechargeAujourdhui,
  initialiserHistoriqueTop3Jour,
  getContextesDeVie,
} from '../../db.js'

import { useContexteActuel } from '../../utils/useContexteActuel.js'
import { useTempsReel } from '../../hooks/useTempsReel.js'
import WaitingDecisionCarousel from './WaitingDecisionCarousel.jsx'
import ImprevuModal from './ImprevuModal.jsx'
import {
  classerParAttentionStrategique,
  attentionStrategiqueAChange,
  candidatsTop3Strategiques,
} from '../../services/brain/strategicAttentionService.js'


import {
  repartirMemoiresActives,
} from '../../services/brain/memoryWakeService.js'

import {
  mettreAJourIdeeEtSynchroniserProjet,
  terminerIdeeEtSynchroniserProjet,
} from '../../services/projectProgressService.js'
import {
  loadCRM,
} from '../crm/crmService.js'
import {
  buildBrainLevel3Signals,
  groupBrainLevel3Signals,
} from '../../services/brainDelegationSignalService.js'
import {
  getPreparedActions,
  BRAIN_PREPARED_ACTION_STATUSES,
} from '../../services/brainPreparedActionService.js'
const ACC_ENT = [139, 123, 240] // violet · Entreprise
const ACC_FAM = [226, 109, 143] // rose · Famille



// Formate l'échéance la plus proche pour la stat du bandeau.

// Cherche, parmi les priorités du TOP 3 et les projets actifs, l'échéance
// la plus proche (non dépassée depuis longtemps). Priorité au TOP 3.

// ── Le fil à reprendre ──
// UNE seule action, la plus utile à l'instant T. Le dashboard n'informe pas :
// il remet en mouvement. Ordre de priorité pensé pour "reprendre le fil".

function titreEvenement(ev) {
  return ev?.titre || ev?.nom || ev?.title || 'Rendez-vous'
}



function minutesDepuisMinuit(value) {
  if (typeof value === 'number') return value
  if (!value) return null
  const match = String(value).match(/^(\d{1,2}):(\d{2})/)
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

function heureDepuisMinutes(value) {
  if (value === null || value === undefined) return ''
  const h = Math.floor(value / 60)
  const m = value % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function valeurActivite(item) {
  const raw = item?.updated_at || item?.date_modification || item?.date_completion || item?.completed_at || item?.created_at || item?.date_creation
  const time = raw ? new Date(raw).getTime() : 0
  return Number.isFinite(time) ? time : 0
}

function estTermine(item) {
  const statut = String(item?.statut || '').toLowerCase()
  return Boolean(item?.traite || item?.completee || statut === 'terminée' || statut === 'terminé')
}


function hbDashboardDateKey(date) {
  return dateLocaleKey(date)
}

export default function DashboardPage({ user, onNavigate }) {

const [selectedPlanningDay, setSelectedPlanningDay] = useState(
    () => hbDashboardDateKey(new Date())
  )


  const [horloge, setHorloge] = useState(() => new Date())

  useEffect(() => {
    const synchroniser = () => setHorloge(new Date())
    const timer = window.setInterval(synchroniser, 60 * 1000)
    return () => window.clearInterval(timer)
  }, [])

  const prenom = user?.user_metadata?.prenom || user?.email?.split('@')[0] || 'toi'

  const [top3, setTop3] = useState([])
  const [imprevuOpen, setImprevuOpen] = useState(false)
  const [projets, setProjets] = useState([])
  const [evenements, setEvenements] = useState([])
  const [idees, setIdees] = useState([])
  const [memoiresActives, setMemoiresActives] = useState({
    rappels: [],
    propositionsAction: [],
  })
  const [contextes, setContextes] = useState([])
  const [streak, setStreak] = useState(0)
  const [aFaitDecharge, setAFaitDecharge] = useState(false)
  const [chargement, setChargement] = useState(true)
  const [brainPreparedActions, setBrainPreparedActions] =
    useState([])

  const [brainLevel3Groups, setBrainLevel3Groups] =
    useState({
      attention: [],
      watching: [],
      upcoming: [],
    })

  const [continuiteBrain, setContinuiteBrain] =
    useState(null)

  const [, setContinuiteChargement] = useState(false)

  const {
    contexte,
    familleness: fam,
    prochaineBascule,
    journeeTerminee,
  } = useContexteActuel(contextes)
  const accent = ACC_ENT.map((v, i) => Math.round(v + (ACC_FAM[i] - v) * fam)).join(',')

  async function chargerDashboard({ initial = false } = {}) {
    if (!user?.id) return

    if (initial) {
      setChargement(true)
    }

    try {
      const [
        t3,
        pj,
        ev,
        id,
        memoiresBrain,
        sc,
        decharge,
        cx,
        crm,
        preparedActions,
      ] = await Promise.all([
        getTop3(user.id),
        getProjets(user.id),
        getEvenements(user.id),
        getIdees(user.id),
        getMemoiresBrain(user.id),
        getOrUpdateStreak(user.id),
        verifierDechargeAujourdhui(user.id),
        getContextesDeVie(user.id),
        /*
         * Le CRM ne doit jamais empêcher
         * le Dashboard principal de charger.
         *
         * En cas d'indisponibilité commerciale,
         * le cockpit reste utilisable et la carte
         * Commercial reste simplement vide.
         */
        loadCRM().catch((error) => {
          console.error(
            '[HB+ Dashboard] Chargement CRM impossible :',
            error
          )

          return null
        }),

        getPreparedActions({
          utilisateurId: user.id,
          statuses: [
            BRAIN_PREPARED_ACTION_STATUSES.PREPARED,
            BRAIN_PREPARED_ACTION_STATUSES.APPROVED,
            BRAIN_PREPARED_ACTION_STATUSES.EXECUTING,
            BRAIN_PREPARED_ACTION_STATUSES.FAILED,
          ],
          source: 'brain_level_2',
        }).catch((error) => {
          console.error(
            '[HB+ Dashboard] Chargement actions Brain impossible :',
            error
          )

          return []
        }),
      ])

      setTop3(t3 || [])
      setProjets(pj || [])
      setEvenements(ev || [])

      /*
       * ========================================================
       * MÉMOIRE BRAIN - RÉVEIL
       * ========================================================
       *
       * Une mémoire n'est ni une tâche ni une priorité.
       * Lorsqu'attention_at est arrivé, le moteur central décide
       * uniquement si elle doit revenir comme rappel discret ou
       * comme proposition d'action.
       *
       * Aucune tâche et aucun TOP 3 ne sont créés ici.
       */
      setMemoiresActives(
        repartirMemoiresActives(
          memoiresBrain || [],
          new Date()
        )
      )

      /*
       * Au premier chargement de la journée,
       * mémoriser le TOP 3 présent.
       *
       * La fonction est idempotente :
       * elle ne recrée pas les entrées déjà actives.
       */
      if (initial && (t3 || []).length > 0) {
        await initialiserHistoriqueTop3Jour(
          user.id,
          t3 || []
        )
      }
      /*
       * ========================================================
       * ATTENTION STRATÉGIQUE BRAIN
       * ========================================================
       *
       * Les idées/tâches restent la source métier.
       * Brain recalcule uniquement :
       * - statut_attention
       * - score_strategique
       * - raison_strategique
       *
       * Il ne modifie PAS automatiquement le TOP 3 ici.
       */
      // `idees_projets` est la source de vérité du rattachement projet.
      // On enrichit les objets uniquement en mémoire avant de les donner à Brain.
      const ideesAvecProjet =
        await enrichirIdeesAvecProjet(
          id || []
        )


      const ideesAnalysees =
        classerParAttentionStrategique(
          ideesAvecProjet
        )

      /*
       * Persister uniquement les éléments dont
       * l'état stratégique a réellement changé.
       */
      const misesAJourAttention =
        ideesAnalysees
          .map((analyse) => {
            const original =
              (id || []).find(
                (item) =>
                  String(item.id) ===
                  String(analyse.id)
              )

            if (
              !original ||
              !attentionStrategiqueAChange(
                original,
                analyse
              )
            ) {
              return null
            }

            return mettreAJourIdeeEtSynchroniserProjet(
              analyse.id,
              {
                statut_attention:
                  analyse.statut_attention,

                score_strategique:
                  analyse.score_strategique,

                raison_strategique:
                  analyse.raison_strategique,

                analyse_strategique_at:
                  new Date().toISOString(),
              }
            )
          })
          .filter(Boolean)

      if (misesAJourAttention.length > 0) {
        await Promise.all(
          misesAJourAttention
        )
      }

      /*
       * ========================================================
       * TOP 3 - AUCUNE RECONSTRUCTION AUTOMATIQUE
       * ========================================================
       *
       * Le TOP 3 actif est une décision de cycle.
       *
       * Si le TOP 3 devient vide après la fin d'un cycle,
       * chargerDashboard() doit respecter cet état.
       *
       * Un nouveau cycle ne peut être créé que par une action
       * explicite de l'utilisatrice.
       */

      setIdees(ideesAnalysees)

      setStreak(sc || 0)
      setAFaitDecharge(Boolean(decharge))
      setContextes(cx || [])
      /*
       * Le Dashboard consomme exactement les mêmes moteurs
       * Brain CRM que l'espace CRM.
       *
       * Aucune règle commerciale spécifique n'est définie ici.
       */
      setBrainPreparedActions(preparedActions || [])

      if (crm) {
        const brainSignals =
          buildBrainLevel3Signals({
            commercialRecords:
              crm.commercialRecords || [],
            contacts:
              crm.contacts || [],
            quotes:
              crm.quotes || [],
            invoices:
              crm.invoices || [],
            meetings:
              crm.meetings || [],
          })

        setBrainLevel3Groups(
          groupBrainLevel3Signals(
            brainSignals
          )
        )
      } else {
        setBrainLevel3Groups({
          attention: [],
          watching: [],
          upcoming: [],
        })
      }
    } finally {
      if (initial) {
        setChargement(false)
      }
    }
  }

  useEffect(() => {
    if (user?.id) {
      // Chargement initial volontaire lors du changement d'utilisateur.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      chargerDashboard({ initial: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  useTempsReel(
    user?.id,
    () => {
      chargerDashboard()
    },
    [
      'idees',
      'idees_projets',
      'projets',
      'evenements',
      'contextes_de_vie',
      'decisions',
      'top3_journalier',
      'crm_actions',
    ]
  )

  const completees = top3.filter(estTermine).length
  const top3Ordonne = [...top3]
    .map((idee) => ({
      ...idee,
      _act: (idee.sphere ?? 'pro') === 'perso' ? fam : 1 - fam,
    }))
    .sort((a, b) => (Number(estTermine(a)) - Number(estTermine(b))) || (b._act - a._act))
  const today = dateLocaleKey()
  const evenementsAujourdhui = evenements
    .filter((e) => e.date === today)
    .sort((a, b) => (a.heure || '').localeCompare(b.heure || ''))


  // ── Timeline du header ──
  // Source unique : les contextes réellement configurés par l'utilisatrice.
  // Aucun planning fictif n'est injecté si aucune plage n'existe.
  const jourJS = new Date().getDay() || 7
  const contextesDuJour = contextes
    .filter((c) => Number(c.jour) === jourJS)
    .map((c) => {
      const debut = c.debut_min ?? minutesDepuisMinuit(c.heure_debut || c.debut)
      const fin = c.fin_min ?? minutesDepuisMinuit(c.heure_fin || c.fin)
      return { ...c, debut, fin }
    })
    .filter((c) => Number.isFinite(c.debut) && Number.isFinite(c.fin) && c.fin > c.debut)
    .sort((a, b) => a.debut - b.debut)

  /*
   * ========================================================
   * TIMELINE RÉELLE DE LA JOURNÉE
   * ========================================================
   *
   * Source de vérité :
   *
   * - réveil / coucher → onboarding (user_metadata)
   * - horaires entreprise → contextes_de_vie du jour
   * - maintenant → horloge locale du navigateur
   *
   * La timeline représente désormais la JOURNÉE ENTIÈRE,
   * et non uniquement la plage professionnelle.
   */

  const reveilMinute =
    minutesDepuisMinuit(
      user?.user_metadata?.heure_reveil
    )

  const coucherMinute =
    minutesDepuisMinuit(
      user?.user_metadata?.heure_coucher
    )

  const timelineDebut =
    Number.isFinite(reveilMinute)
      ? reveilMinute
      : contextesDuJour.length
        ? Math.min(...contextesDuJour.map((c) => c.debut))
        : 390

  const timelineFin =
    Number.isFinite(coucherMinute) &&
    coucherMinute > timelineDebut
      ? coucherMinute
      : contextesDuJour.length
        ? Math.max(...contextesDuJour.map((c) => c.fin))
        : 1350

  const timelineAmplitude =
    Math.max(
      60,
      timelineFin - timelineDebut
    )

  /*
   * horloge est un Date représentant l'instant réel.
   * getHours/getMinutes donnent l'heure LOCALE du navigateur.
   *
   * On ne compare donc jamais directement une heure UTC
   * aux horaires de vie saisis dans l'onboarding.
   */
  const minuteActuelle =
    horloge.getHours() * 60 +
    horloge.getMinutes()

  /*
   * Position sur la timeline de la journée.
   *
   * Avant le réveil :
   * → exactement sur le point Réveil (0 %)
   *
   * Pendant la journée :
   * → position proportionnelle à l'heure réelle
   *
   * Après le coucher :
   * → exactement sur le point Coucher (100 %)
   */
  const positionTimeline = (minute) => {
    if (minute <= timelineDebut) {
      return 0
    }

    if (minute >= timelineFin) {
      return 100
    }

    return (
      (minute - timelineDebut) /
      timelineAmplitude
    ) * 100
  }

  /*
   * Début réel du temps de travail.
   * On prend le premier contexte PRO configuré pour aujourd'hui.
   * Aucun pourcentage codé en dur.
   */
  const premierContextePro = contextesDuJour.find(
    (contexte) =>
      String(contexte.sphere || '').toLowerCase() === 'pro'
  )

  const debutTravailMinute =
    premierContextePro?.debut ?? null

  const positionDebutTravail =
    Number.isFinite(debutTravailMinute)
      ? positionTimeline(debutTravailMinute)
      : null

  // ── Repères dynamiques de la timeline ─────────────────────
  // La timeline montre uniquement ce qui structure réellement
  // la journée : rendez-vous + échéances projet du jour.

  const rdvTimeline = evenementsAujourdhui
    .map((ev) => ({
      ...ev,
      minute: minutesDepuisMinuit(ev.heure),
    }))
    .filter((ev) => Number.isFinite(ev.minute))

  const deadlinesTimeline = projets
    .filter((projet) => {
      if (projet.archive) return false

      const statut = String(projet.statut || '').toLowerCase()

      if (
        statut.includes('terminé') ||
        statut.includes('termine')
      ) {
        return false
      }

      const deadline =
        projet.deadline ||
        projet.date_echeance ||
        projet.echeance ||
        null

      if (!deadline) return false

      return String(deadline).slice(0, 10) === today
    })
    .map((projet) => ({
      ...projet,

      /*
       * Une deadline projet n'a pas nécessairement d'heure.
       * On ne fabrique donc PAS une fausse heure.
       *
       * Elle est simplement ancrée visuellement peu avant
       * la fin de la journée de travail.
       */
      minute: Math.max(
        timelineDebut,
        timelineFin - 30
      ),
    }))

  // ── En attente ──
  const enAttente = idees
    .filter((item) => {
      if (item.archive || estTermine(item)) return false
      const statut = String(item.statut || item.statut_tache || '').toLowerCase()
      return statut.includes('attente') || statut.includes('bloqué') || statut.includes('bloque')
    })
    .sort((a, b) => valeurActivite(b) - valeurActivite(a))
    .slice(0, 5)

  const enAttenteTest = enAttente


  function normaliserTitreImprevu(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[’']/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  async function creerIdeeImprevu(
    texte,
    {
      estTop3 = false,
      statut = 'Active',
      dureeMin = null,
    } = {}
  ) {
    const saved = await sauvegarderIdee({
      utilisateur_id: user.id,

      texte: String(texte || '').trim(),

      type: 'Tâche',

      /*
       * Un imprévu peut être personnel ou professionnel,
       * mais sans analyse de sphère explicite ici on garde
       * le contexte actif du Dashboard.
       */
      sphere:
        contexte?.sphere === 'perso'
          ? 'perso'
          : 'pro',

      clarte: 2,
      validation_marche: 1,
      ressources: 1,
      plan_action: 2,
      urgence: estTop3 ? 3 : 1,
      score: estTop3 ? 9 : 3,

      est_top3: false,

      statut,

      /*
       * Durée estimée de l'imprévu.
       * Utile pour les arbitrages Brain et la planification.
       */
      ...(Number.isFinite(Number(dureeMin))
        ? { duree_min: Number(dureeMin) }
        : {}),

      archive: false,

      date_creation:
        dateLocaleKey(),
    })

    const row =
      Array.isArray(saved)
        ? saved[0]
        : saved

    return row || null
  }

  async function rechargerApresImprevu() {
    const [nouveauTop3, nouvellesIdees] =
      await Promise.all([
        getTop3(user.id),
        getIdees(user.id),
      ])

    setTop3(nouveauTop3 || [])
    setIdees(nouvellesIdees || [])
  }

  async function conserverImprevu({
    texte,
    dureeMin,
  }) {
    if (!texte?.trim()) return

    /*
     * L'imprévu n'est pas prioritaire :
     * on le conserve dans HB+, hors TOP 3.
     */
    await creerIdeeImprevu(
      texte,
      {
        estTop3: false,
        statut: 'Active',
        dureeMin,
      }
    )

    await rechargerApresImprevu()

  }

  async function prioriserImprevu({
    texte,
    dureeMin,
    reporter = [],
  }) {
    if (!texte?.trim()) {
      return {
        ok: false,
        raison: "L’imprévu est vide.",
      }
    }

    /*
     * ÉTAPE 1 · Calculer la future composition
     * AVANT toute écriture en base.
     */

    const titresAReporter =
      new Set(
        (reporter || [])
          .map(normaliserTitreImprevu)
          .filter(Boolean)
      )

    const topActuel =
      top3.filter(
        (item) =>
          !estTermine(item)
      )

    const conserves =
      topActuel.filter((item) => {
        const titre =
          normaliserTitreImprevu(
            item.texte ||
            item.titre
          )

        return !titresAReporter.has(titre)
      })

    /*
     * Si aucune place n'est libérée alors que
     * le TOP 3 est plein, on s'arrête ici.
     *
     * IMPORTANT :
     * aucune idée n'a encore été créée.
     */
    if (conserves.length >= 3) {
      return {
        ok: false,
        choix_requis: true,
        raison:
          "Ton TOP 3 est déjà complet. Choisis ce qui peut laisser sa place à cet imprévu.",
        priorites: conserves,
      }
    }

    /*
     * ÉTAPE 2 · La décision est maintenant cohérente.
     * On peut créer l'imprévu.
     */

    const nouvelImprevu =
      await creerIdeeImprevu(
        texte,
        {
          estTop3: false,
          statut: 'Active',
          dureeMin,
        }
      )

    if (!nouvelImprevu?.id) {
      console.error(
        '[HB+] Impossible de créer l’imprévu.'
      )

      return {
        ok: false,
        raison:
          "Impossible de créer l’imprévu.",
      }
    }

    /*
     * ÉTAPE 3 · Appliquer exactement
     * la composition validée.
     */

    const nouveauxIds = [
      ...conserves
        .slice(0, 2)
        .map((item) => item.id),
      nouvelImprevu.id,
    ]

    const nouveauTop3 =
      await modifierTop3AvecHistorique(
        user.id,
        nouveauxIds,
        {
          origine:
            'imprevu',

          raison_entree:
            'Imprévu ajouté au TOP 3 après validation de l’utilisatrice.',

          raison_sortie:
            'Priorité remplacée par un imprévu après validation de l’utilisatrice.',
        }
      )

    if (!nouveauTop3) {
      console.error(
        '[HB+] Réorganisation du TOP 3 impossible.'
      )

      return {
        ok: false,
        raison:
          "La réorganisation du TOP 3 a échoué.",
      }
    }

    await rechargerApresImprevu()

    return {
      ok: true,
      nouveauxIds,
    }
  }

  const dateDuJour = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })


  /*
   * ==========================================================
   * NOUVEAU CYCLE - CONTINUER À PRODUIRE
   * ==========================================================
   *
   * V1 :
   * - respecte le contexte réel de la journée ;
   * - utilise l'attention stratégique existante ;
   * - n'invente aucune durée de tâche ;
   * - limite simplement la taille du nouveau cycle selon
   *   le temps disponible.
   *
   * Lorsque HB+ possédera une durée estimée fiable par tâche,
   * cette fonction pourra évoluer vers un vrai packing temporel.
   */

  async function continuerAProduire() {
    if (!user?.id) return

    const maintenant = new Date()

    const minuteActuelle =
      maintenant.getHours() * 60 +
      maintenant.getMinutes()

    /*
     * prochaineBascule vient du moteur de contexte.
     *
     * On tente plusieurs représentations car le moteur peut
     * fournir soit une minute numérique, soit une heure.
     */
    let minuteFinDisponible = null

    if (prochaineBascule) {
      minuteFinDisponible =
        Number.isFinite(
          Number(prochaineBascule.minute)
        )
          ? Number(prochaineBascule.minute)
          : Number.isFinite(
              Number(prochaineBascule.fin_min)
            )
            ? Number(prochaineBascule.fin_min)
            : minutesDepuisMinuit(
                prochaineBascule.heure ||
                prochaineBascule.at ||
                prochaineBascule
              )
    }

    /*
     * Filet de sécurité :
     * si aucune prochaine bascule n'est disponible,
     * on prend la fin du dernier contexte professionnel
     * encore à venir aujourd'hui.
     */
    if (!Number.isFinite(minuteFinDisponible)) {
      const finsPro =
        contextesDuJour
          .filter((bloc) => {
            const sphere =
              String(bloc.sphere || '')
                .toLowerCase()

            return (
              (
                sphere === 'pro' ||
                sphere === 'entreprise'
              ) &&
              bloc.fin > minuteActuelle
            )
          })
          .map((bloc) => bloc.fin)

      if (finsPro.length > 0) {
        minuteFinDisponible =
          Math.min(...finsPro)
      }
    }

    /*
     * Si le contexte ne permet vraiment pas de déterminer
     * une fin exploitable, on ne fabrique pas de planning.
     */
    if (!Number.isFinite(minuteFinDisponible)) {
      setContinuiteBrain({
        decision: 'cycle_impossible',
        message:
          "Je n’arrive pas à déterminer combien de temps il te reste dans ton contexte de travail.",
      })
      return
    }

    const tempsRestant =
      Math.max(
        0,
        minuteFinDisponible -
        minuteActuelle
      )

    /*
     * On ne crée pas artificiellement trois priorités.
     *
     * Sans durée estimée fiable par tâche :
     * - moins de 30 min  → 1 priorité maximum
     * - moins de 90 min  → 2 priorités maximum
     * - 90 min et plus   → 3 priorités maximum
     */
    const nombreMax =
      tempsRestant < 30
        ? 1
        : tempsRestant < 90
          ? 2
          : 3

    const candidats =
      candidatsTop3Strategiques(
        idees.filter(
          (item) =>
            item?.id &&
            !item.archive &&
            !item.est_top3 &&
            !estTermine(item)
        ),
        maintenant
      )
        .slice(0, nombreMax)

    if (candidats.length === 0) {
      setContinuiteBrain({
        decision: 'cycle_aucun_candidat',
        tempsRestant,
        message:
          "Tu as encore du temps, mais rien dans tes tâches ne mérite d’être remonté maintenant. Tu peux terminer ta journée sans culpabiliser.",
      })
      return
    }

    const nouveauTop3 =
      await modifierTop3AvecHistorique(
        user.id,
        candidats.map(
          (item) => item.id
        ),
        {
          origine:
            'brain_cycle',

          raison_entree:
            `Nouveau cycle demandé par l’utilisatrice avec ${tempsRestant} minute(s) disponibles.`,

          raison_sortie:
            'Passage au cycle suivant.',
        }
      )

    if (!nouveauTop3) {
      console.error(
        '[HB+] Impossible de créer le nouveau cycle.'
      )

      setContinuiteBrain({
        decision: 'cycle_erreur',
        message:
          "Je n’ai pas réussi à préparer ton prochain cycle.",
      })

      return
    }

    setTop3(nouveauTop3)
    setContinuiteBrain(null)

    await chargerDashboard()
  }


  const prioritesEnCours = useRef(new Set())

  async function basculerPriorite(idee) {
    if (!idee?.id) return

    const clePriorite = String(idee.id)

    /*
     * Une priorité ne peut être basculée qu'une fois
     * tant que son traitement précédent n'est pas terminé.
     *
     * Cela protège :
     * - la mise à jour Supabase
     * - top3_journalier
     * - l'analyse Brain
     * contre les doubles clics / doubles événements.
     */
    if (prioritesEnCours.current.has(clePriorite)) {
      return
    }

    prioritesEnCours.current.add(clePriorite)

    try {
    const estActuellementTerminee =
      estTermine(idee)

    const nouvelEtat =
      !estActuellementTerminee

    const modifications = {
      traite: nouvelEtat,
      statut:
        nouvelEtat
          ? 'Terminée'
          : 'Active',

      /*
       * est_top3 représente uniquement
       * une place ACTIVE dans le focus courant.
       */
      ...(nouvelEtat
        ? { est_top3: false }
        : {}),
    }

    /*
     * UI optimiste :
     * dès qu'elle est terminée, la priorité
     * libère immédiatement sa place.
     */
    setTop3((prev) =>
      nouvelEtat
        ? prev.filter(
            (i) =>
              String(i.id) !==
              String(idee.id)
          )
        : prev.map((i) =>
            i.id === idee.id
              ? {
                  ...i,
                  ...modifications,
                }
              : i
          )
    )

    /*
     * Persistance métier centralisée.
     *
     * TERMINER :
     * - idée centrale terminée
     * - est_top3 = false
     * - historique quotidien marqué terminé
     * - sortie TOP 3 enregistrée
     *
     * ROUVRIR :
     * cas défensif uniquement.
     * Une priorité sortie du TOP 3 ne revient jamais
     * automatiquement dans le focus courant.
     */
    if (nouvelEtat) {
      await terminerIdeeEtSynchroniserProjet(
        user.id,
        idee.id,
        {
          raison_sortie:
            'Priorité terminée depuis le Dashboard - place libérée dans le TOP 3 actif.',
        }
      )
    } else {
      await mettreAJourIdeeEtSynchroniserProjet(
        idee.id,
        {
          traite: false,
          statut: 'Active',
          est_top3: false,
        }
      )

      setContinuiteBrain(null)
      return
    }

    /*
     * ========================================================
     * FIN D'UNE PRIORITÉ - MOTEUR DE CYCLE
     * ========================================================
     *
     * Une place libérée n'est jamais remplie automatiquement.
     *
     * Tant qu'il reste une priorité du cycle courant :
     * le cycle continue.
     *
     * Lorsque la dernière priorité est terminée :
     * Brain propose soit de terminer la journée,
     * soit de commencer un nouveau cycle.
     */

    const prioritesRestantes =
      top3.filter(
        (item) =>
          String(item.id) !==
            String(idee.id) &&
          !estTermine(item)
      )

    /*
     * Il reste au moins une priorité active.
     * Aucun remplacement automatique.
     */
    if (prioritesRestantes.length > 0) {
      setContinuiteBrain(null)
      setContinuiteChargement(false)

      await chargerDashboard()
      return
    }

    /*
     * ========================================================
     * CYCLE TERMINÉ
     * ========================================================
     *
     * Ce bloc n'est atteint qu'après l'action explicite
     * de terminer la dernière priorité du TOP 3 courant.
     *
     * Un Dashboard simplement chargé avec un TOP 3 vide
     * ne déclenche donc pas cette décision.
     */

    setContinuiteChargement(false)

    const maintenant =
      new Date()

    const heure =
      `${String(
        maintenant.getHours()
      ).padStart(2, '0')}:${String(
        maintenant.getMinutes()
      ).padStart(2, '0')}`

    setContinuiteBrain({
      decision:
        journeeTerminee === true
          ? 'cycle_termine_fin_journee'
          : 'cycle_termine',

      heure,

      message:
        journeeTerminee === true
          ? 'Ton TOP 3 est terminé. Ta journée de travail est arrivée à son terme.'
          : 'Ton TOP 3 est terminé. Tu as tenu ton cap.',

      candidat: null,
    })

    await chargerDashboard()

    } finally {
      prioritesEnCours.current.delete(
        clePriorite
      )
    }
  }


  /*
   * La fin de journée est déterminée exclusivement
   * par contexteEngine.
   *
   * Le Dashboard ne décide pas de l'heure.
   * Il décide seulement s'il doit proposer la clôture.
   */

  const evenementsJourSelectionne = [...(evenements || [])]
    .filter((event) => {
      const eventDate =
        event.date ||
        event.date_evenement ||
        event.start_date ||
        event.date_debut

      if (!eventDate) return false

      return hbDashboardDateKey(eventDate) === selectedPlanningDay
    })
    .sort((a, b) =>
      String(a.heure || a.start_time || '').localeCompare(
        String(b.heure || b.start_time || '')
      )
    )
return (
    <main className="hb-dash">
      <div
        aria-hidden="true"
        style={{
          position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 50,
          mixBlendMode: 'multiply',
          background: `radial-gradient(120% 70% at 50% 0%, rgba(${accent},0.12), transparent 62%)`,
          transition: 'background .5s ease',
        }}
      />
      <div className="hb-dash-shell">







        {/* ── Le fil ── */}




        {/* ==================================================
            LE FIL - intégré directement au Dashboard
            ================================================== */}
        <section className="hb-dashboard-fil">

          <div className="hb-dashboard-fil-brand">
            <span className="hb-dashboard-fil-live-dot" />

            <div>
              <strong>LE FIL</strong>
              <small>EN DIRECT</small>
            </div>
          </div>


          <div className="hb-dashboard-fil-window">

            <div className="hb-dashboard-fil-track">

              {/* HB+ CRM FOCUS -
                  Bloc "EN ATTENTE" mis en sommeil.
              */}

            </div>

          </div>

        </section>


        {/* ── Hero du jour + timeline intégrée ── */}
        <header className="hb-dash-hero">
          <div className="hb-dash-hero-glow hb-dash-hero-glow--a" aria-hidden="true" />
          <div className="hb-dash-hero-glow hb-dash-hero-glow--b" aria-hidden="true" />

          <div className="hb-dash-hero-main">
            <div className="hb-dash-hero-copy">
              <span className="hb-dash-hero-kicker">
                {fam >= 0.5 ? 'Temps personnel' : 'Temps entreprise'}
              </span>
              <h1 className="hb-type-t1">Bonjour {prenom}.</h1>
              <p className="hb-dash-hero-date">{dateDuJour}</p>
              <p className="hb-dash-hero-message">
                {fam >= 0.5
                  ? 'Ton travail peut attendre ici. Le reste continue de tenir.'
                  : 'Tu peux te concentrer ici. Le reste continue de tenir.'}
              </p>
            </div>

            <div className="hb-dash-hero-actions">
              <button
                type="button"
                className="hb-dash-opportunity"
                onClick={() => {
                  sessionStorage.setItem(
                    'hbplus:crm:new-opportunity',
                    '1'
                  )
                  onNavigate('crm')
                }}
              >
                + Opportunité
              </button>

              {streak > 0 && (
                <button
                  type="button"
                  className={`hb-dash-streak hb-dash-streak--hero ${!aFaitDecharge ? 'is-live' : 'is-safe'}`}
                  onClick={() => {
                    if (aFaitDecharge) {
                      onNavigate('parcours')
                      return
                    }

                    window.dispatchEvent(
                      new CustomEvent('hb:ouvrir-brain')
                    )
                  }}
                >
                  {aFaitDecharge
                    ? `${streak} jour${streak > 1 ? 's' : ''} d’avancée`
                    : `${streak} jour${streak > 1 ? 's' : ''} · série à garder`}
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Timeline du jour */}
                <div className="hb-dayband-row">

<section className="hb-dayband">
          <div className="hb-dayband-head">
            <span>Le fil de ta journée</span>

            <small>
              {heureDepuisMinutes(timelineDebut)}
              {' '}à{' '}
              {heureDepuisMinutes(timelineFin)}
            </small>
          </div>

          <div className="hb-dayband-track">

            <div className="hb-dayband-line" />

            {/* Début de journée */}
            <div
              className="hb-dayband-anchor is-start"
              style={{ left: '0%' }}
            >
              <span className="hb-dayband-main-dot" />

              <div className="hb-dayband-label">
                <strong>
                  {heureDepuisMinutes(timelineDebut)}
                </strong>
                <small>Début de journée</small>
              </div>
            </div>


            {/* Début travail réel
                On ne crée pas un second point si le travail
                commence exactement au début de la journée. */}
            {positionDebutTravail !== null &&
              Number.isFinite(debutTravailMinute) &&
              Math.abs(
                debutTravailMinute - timelineDebut
              ) >= 1 && (
              <div
                className="hb-dayband-anchor is-work"
                style={{
                  left: `${positionDebutTravail}%`,
                }}
              >
                <span className="hb-dayband-main-dot" />

                <div className="hb-dayband-label">
                  <strong>
                    {heureDepuisMinutes(
                      debutTravailMinute
                    )}
                  </strong>
                  <small>Début travail</small>
                </div>
              </div>
            )}


            {/* Rendez-vous */}
            {rdvTimeline.map((ev, index) => (
              <button
                key={`timeline-rdv-${ev.id || index}`}
                type="button"
                className={`hb-dayband-event ${
                  ev.sphere === 'perso'
                    ? 'is-perso'
                    : 'is-pro'
                }`}
                style={{
                  left: `${positionTimeline(ev.minute)}%`,
                }}
                title={`${ev.heure || ''} ${titreEvenement(ev)}`}
                aria-label={`Rendez-vous ${ev.heure || ''} ${titreEvenement(ev)}`}
                onClick={() => onNavigate('planning')}
              />
            ))}


            {/* Deadlines */}
            {deadlinesTimeline.map((projet, index) => (
              <button
                key={`timeline-deadline-${projet.id || index}`}
                type="button"
                className="hb-dayband-event is-deadline"
                style={{
                  left: `${positionTimeline(projet.minute)}%`,
                }}
                title={`Échéance aujourd’hui ${
                  projet.nom ||
                  projet.titre ||
                  'Projet'
                }`}
                aria-label={`Échéance aujourd’hui ${
                  projet.nom ||
                  projet.titre ||
                  'Projet'
                }`}
                onClick={() => onNavigate('projets')}
              />
            ))}


            {/* Position actuelle : POINT UNIQUEMENT */}
            <div
              className="hb-dayband-now"
              style={{
                left: `${positionTimeline(minuteActuelle)}%`,
              }}
            >
              <span className="hb-dayband-now-dot" />
              <small>Tu es ici</small>
            </div>


            {/* Fin de journée : coucher */}
            <div
              className="hb-dayband-anchor is-end"
              style={{ left: '100%' }}
            >
              <span className="hb-dayband-main-dot" />

              <div className="hb-dayband-label">
                <strong>
                  {heureDepuisMinutes(timelineFin)}
                </strong>
                <small>Coucher</small>
              </div>
            </div>

          </div>
        </section>

          <button
            type="button"
            className="hb-dayband-imprevu"
            onClick={() => setImprevuOpen(true)}
          >
            Un imprévu ?
          </button>

        </div>





          {/* Colonne gauche : les priorités */}

        {/* ── Cockpit principal : 3 cartes ── */}
        <div className="hb-dash-cockpit">

          {/* HB+ CRM FOCUS -
              Ancien bloc "En attente" mis en sommeil.
          */}

          {(memoiresActives.rappels.length > 0 ||
            memoiresActives.propositionsAction.length > 0) && (
            <section className="hb-dash-top3-card">
              <div className="hb-dash-top3-card-head">
                <div>
                  <p className="hb-dash-top3-kicker">
                    Brain te rappelle
                  </p>
                  <h2>À garder en tête</h2>
                </div>

                <span className="hb-dash-top3-count">
                  {memoiresActives.rappels.length +
                    memoiresActives.propositionsAction.length}
                </span>
              </div>

              <div className="hb-dash-top3-list">
                {[
                  ...memoiresActives.propositionsAction,
                  ...memoiresActives.rappels,
                ]
                  .slice(0, 3)
                  .map((memoire) => (
                    <div
                      key={memoire.id}
                      className="hb-dash-top3-item"
                    >
                      <span className="hb-dash-top3-number">
                        {memoire.action_reveil === 'proposer_action'
                          ? '→'
                          : '•'}
                      </span>

                      <span className="hb-dash-top3-content">
                        <strong>
                          {memoire.texte}
                        </strong>

                        <span>
                          {memoire.action_reveil === 'proposer_action'
                            ? 'Ce sujet peut maintenant demander une action.'
                            : 'Tu voulais que HB+ te le remette en tête maintenant.'}
                        </span>
                      </span>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {/* ── TOP 3 ── */}
          <section className="hb-dash-top3-card">

            <div className="hb-dash-top3-card-head">
              <div>
                <p className="hb-dash-top3-kicker">Aujourd’hui</p>
                <h2>TOP 3</h2>
              </div>

              {top3.length > 0 && (
                <span className="hb-dash-top3-count">
                  {completees}/3
                </span>
              )}
            </div>


            {chargement ? (

              <p className="hb-dash-top3-loading">
                Chargement…
              </p>

            ) : top3.length === 0 && !continuiteBrain ? (

              <div className="hb-dash-top3-empty">
                <strong>Ton TOP 3 est encore vide.</strong>

                <p>
                  Fais une décharge pour laisser HB+ faire émerger
                  ce qui mérite vraiment ton attention.
                </p>

                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent('hb:ouvrir-brain')
                    )
                  }
                >
                  Parler à Brain
                </button>
              </div>

            ) : (

              <>
                <div className="hb-dash-top3-list">

                  {top3Ordonne.map((idee, index) => {

                    const done = estTermine(idee)

                    return (
                      <button
                        key={idee.id}
                        type="button"
                        className={`hb-dash-top3-item ${done ? 'is-done' : ''}`}
                        onClick={() => basculerPriorite(idee)}
                      >

                        <span className="hb-dash-top3-number">
                          {done ? '✓' : index + 1}
                        </span>

                        <span className="hb-dash-top3-content">

                          <strong>
                            {idee.texte || idee.titre || idee.title}
                          </strong>

                          <span className="hb-dash-top3-meta">

                            <span>
                              {idee.projet_nom || idee.type || 'Idée'}
                            </span>

                            <span
                              className={
                                (idee.sphere ?? 'pro') === 'perso'
                                  ? 'is-perso'
                                  : 'is-pro'
                              }
                            >
                              {(idee.sphere ?? 'pro') === 'perso'
                                ? 'Perso'
                                : 'Pro'}
                            </span>

                          </span>

                        </span>

                        <span className="hb-dash-top3-check">
                          {done ? '✓' : ''}
                        </span>

                      </button>
                    )
                  })}

                </div>

                {continuiteBrain?.decision ===
                  'cycle_termine_fin_journee' && (
                  <div
                    className="hb-brain-top3-overlay"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="hb-cycle-end-title"
                  >
                    <div className="hb-brain-top3-modal">

                      <div className="hb-brain-top3-head">
                        <span className="hb-brain-top3-mark">
                          ✦
                        </span>

                        <div>
                          <span className="hb-brain-top3-kicker">
                            BRAIN · TON CAP
                          </span>

                          <h2 id="hb-cycle-end-title">
                            Ton TOP 3 est terminé.
                          </h2>
                        </div>
                      </div>

                      <p className="hb-brain-top3-message">
                        Tu as terminé les trois priorités que tu
                        avais choisies pour aujourd’hui.
                        Ta journée de travail arrive à son terme.
                      </p>

                      <div className="hb-brain-top3-actions">
                        <button
                          type="button"
                          className="is-primary"
                          onClick={() => {
                            setContinuiteBrain(null)
                          }}
                        >
                          Terminer ma journée
                        </button>
                      </div>

                    </div>
                  </div>
                )}

                {continuiteBrain?.decision ===
                  'cycle_termine' && (
                  <div
                    className="hb-brain-top3-overlay"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="hb-cycle-title"
                  >
                    <div className="hb-brain-top3-modal">

                      <div className="hb-brain-top3-head">
                        <span className="hb-brain-top3-mark">
                          ✦
                        </span>

                        <div>
                          <span className="hb-brain-top3-kicker">
                            BRAIN · TON CAP
                          </span>

                          <h2 id="hb-cycle-title">
                            Ton TOP 3 est terminé.
                          </h2>
                        </div>
                      </div>

                      <p className="hb-brain-top3-message">
                        Il est {continuiteBrain.heure}.
                        Tu as terminé les trois priorités de ton cycle.
                        Tu peux t’arrêter là ou continuer à avancer.
                      </p>

                      <div className="hb-brain-top3-actions">

                        <button
                          type="button"
                          className="is-primary"
                          onClick={() => {
                            setContinuiteBrain(null)
                          }}
                        >
                          Terminer ma journée
                        </button>

                        <button
                          type="button"
                          className="is-secondary"
                          onClick={() => {
                            continuerAProduire()
                          }}
                        >
                          Continuer à produire
                        </button>

                      </div>

                    </div>
                  </div>
                )}

                {[
                  'cycle_impossible',
                  'cycle_aucun_candidat',
                  'cycle_erreur',
                ].includes(
                  continuiteBrain?.decision
                ) && (
                  <div
                    className="hb-brain-top3-overlay"
                    role="dialog"
                    aria-modal="true"
                  >
                    <div className="hb-brain-top3-modal">

                      <div className="hb-brain-top3-head">
                        <span className="hb-brain-top3-mark">
                          ✦
                        </span>

                        <div>
                          <span className="hb-brain-top3-kicker">
                            BRAIN · TON CAP
                          </span>

                          <h2>
                            Tu peux t’arrêter ici.
                          </h2>
                        </div>
                      </div>

                      <p className="hb-brain-top3-message">
                        {continuiteBrain.message}
                      </p>

                      <div className="hb-brain-top3-actions">
                        <button
                          type="button"
                          className="is-primary"
                          onClick={() => {
                            setContinuiteBrain(null)
                          }}
                        >
                          Terminer ma journée
                        </button>
                      </div>

                    </div>
                  </div>
                )}

                <div className="hb-dash-top3-footer">

                  <div className="hb-dash-top3-progress">
                    <span
                      style={{
                        width: `${Math.min(100, (completees / 3) * 100)}%`
                      }}
                    />
                  </div>

                  <small>
                    {completees}/3 traité{completees > 1 ? 's' : ''}
                  </small>

                </div>
              </>
            )}

          </section>



          {/* Brain CRM */}
          <section className="hb-dash-commercial-card hb-dash-brain-card">

            <div className="hb-dash-commercial-head">
              <div>
                <p className="hb-dash-commercial-kicker">
                  BRAIN
                </p>

                <h2>
                  Je garde le fil et je prépare ce qui peut l’être.
                </h2>

                <small className="hb-dash-brain-mode">
                  informe · prépare
                </small>
              </div>

              <button
                type="button"
                className="hb-dash-commercial-open"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('hb:ouvrir-brain')
                  )
                }
              >
                Parler à Brain →
              </button>
            </div>

            <div className="hb-dash-brain-groups">

              <div className="hb-dash-brain-group">
                <span className="hb-dash-brain-label">
                  À VALIDER
                </span>

                {brainPreparedActions.length > 0 ? (
                  brainPreparedActions
                    .slice(0, 5)
                    .map(action => (
                      <button
                        key={action.id}
                        type="button"
                        className="hb-dash-commercial-item is-important"
                        onClick={() =>
                          onNavigate(
                            'crm',
                            action.opportunityId != null
                              ? {
                                  opportunityId:
                                    action.opportunityId,
                                }
                              : undefined
                          )
                        }
                      >
                        <span className="hb-dash-commercial-copy">
                          <strong>
                            {action.title}
                          </strong>

                          <small>
                            {action.rationale ||
                              'Brain a préparé cette action. Aucune action externe n’a encore été exécutée.'}
                          </small>
                        </span>
                      </button>
                    ))
                ) : (
                  <div className="hb-dash-commercial-empty">
                    <strong>
                      Rien à valider pour le moment.
                    </strong>

                    <span>
                      Brain n’a actuellement aucune action préparée en attente de ta validation.
                    </span>
                  </div>
                )}
              </div>

              <div className="hb-dash-brain-group">
                <span className="hb-dash-brain-label">
                  À TON ATTENTION
                </span>

                {brainLevel3Groups.attention.length > 0 ? (
                  brainLevel3Groups.attention
                    .slice(0, 5)
                    .map(signal => (
                      <button
                        key={signal.id}
                        type="button"
                        className="hb-dash-commercial-item is-important"
                        onClick={() =>
                          onNavigate(
                            'crm',
                            signal.opportunityId != null
                              ? {
                                  opportunityId:
                                    signal.opportunityId,
                                }
                              : undefined
                          )
                        }
                      >
                        <span className="hb-dash-commercial-copy">
                          <strong>
                            {signal.title}
                          </strong>

                          <small>
                            {signal.message}
                          </small>
                        </span>
                      </button>
                    ))
                ) : (
                  <div className="hb-dash-commercial-empty">
                    <strong>
                      Rien ne demande ton attention immédiate.
                    </strong>

                    <span>
                      Aucun signal prioritaire n’est détecté dans l’état actuel du CRM.
                    </span>
                  </div>
                )}
              </div>

              <div className="hb-dash-brain-group">
                <span className="hb-dash-brain-label">
                  JE SURVEILLE
                </span>

                {brainLevel3Groups.watching.length > 0 ? (
                  brainLevel3Groups.watching
                    .slice(0, 5)
                    .map(signal => (
                      <button
                        key={signal.id}
                        type="button"
                        className="hb-dash-commercial-item"
                        onClick={() =>
                          onNavigate(
                            'crm',
                            signal.opportunityId != null
                              ? {
                                  opportunityId:
                                    signal.opportunityId,
                                }
                              : undefined
                          )
                        }
                      >
                        <span className="hb-dash-commercial-copy">
                          <strong>
                            {signal.title}
                          </strong>

                          <small>
                            {signal.message}
                          </small>
                        </span>
                      </button>
                    ))
                ) : (
                  <div className="hb-dash-commercial-empty">
                    <strong>
                      Rien à surveiller pour le moment.
                    </strong>

                    <span>
                      Aucun devis ou paiement en attente n’est actuellement signalé.
                    </span>
                  </div>
                )}
              </div>

              <div className="hb-dash-brain-group">
                <span className="hb-dash-brain-label">
                  À VENIR
                </span>

                {brainLevel3Groups.upcoming.length > 0 ? (
                  brainLevel3Groups.upcoming
                    .slice(0, 5)
                    .map(signal => (
                      <button
                        key={signal.id}
                        type="button"
                        className="hb-dash-commercial-item"
                        onClick={() =>
                          onNavigate(
                            'crm',
                            signal.opportunityId != null
                              ? {
                                  opportunityId:
                                    signal.opportunityId,
                                }
                              : undefined
                          )
                        }
                      >
                        <span className="hb-dash-commercial-copy">
                          <strong>
                            {signal.title}
                          </strong>

                          <small>
                            {signal.message}
                          </small>
                        </span>
                      </button>
                    ))
                ) : (
                  <div className="hb-dash-commercial-empty">
                    <strong>
                      Rien de particulier à venir.
                    </strong>

                    <span>
                      Aucun rendez-vous ou prochaine action future n’est détecté.
                    </span>
                  </div>
                )}
              </div>

            </div>

            <button
              type="button"
              className="hb-dash-commercial-open hb-dash-brain-crm-open"
              onClick={() => onNavigate('crm')}
            >
              Voir tout le CRM →
            </button>

          </section>


          {/* ── Agenda Dashboard ── */}
          <section className="hb-dash-agenda-card">

            <div className="hb-dash-agenda-head">
              <div>
                <p className="hb-dash-agenda-kicker">
                  Agenda
                </p>

                <h2>Cette semaine</h2>
              </div>

              <button
                type="button"
                className="hb-dash-agenda-open"
                onClick={() => onNavigate('planning')}
              >
                Voir le planning →
              </button>
            </div>


            <div className="hb-dash-agenda-days">

              {Array.from({ length: 7 }, (_, index) => {

                const date = new Date()

                const currentDay = date.getDay()

                const mondayOffset =
                  currentDay === 0
                    ? -6
                    : 1 - currentDay

                date.setHours(12, 0, 0, 0)

                date.setDate(
                  date.getDate() +
                  mondayOffset +
                  index
                )

                const dateKey =
                  hbDashboardDateKey(date)

                const isToday =
                  dateKey ===
                  hbDashboardDateKey(new Date())

                const isSelected =
                  dateKey ===
                  selectedPlanningDay

                return (
                  <button
                    key={dateKey}
                    type="button"
                    className={`hb-dash-agenda-day ${
                      isToday ? 'is-today' : ''
                    } ${
                      isSelected ? 'is-selected' : ''
                    }`}
                    onClick={() =>
                      setSelectedPlanningDay(dateKey)
                    }
                    aria-pressed={isSelected}
                  >
                    <span>
                      {date
                        .toLocaleDateString(
                          'fr-FR',
                          { weekday: 'short' }
                        )
                        .replace('.', '')}
                    </span>

                    <strong>
                      {date.getDate()}
                    </strong>
                  </button>
                )
              })}

            </div>


            <div className="hb-dash-agenda-content">

              <div className="hb-dash-agenda-selected-date">
                {new Date(
                  `${selectedPlanningDay}T12:00:00`
                ).toLocaleDateString(
                  'fr-FR',
                  {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  }
                )}
              </div>


              {evenementsJourSelectionne.length > 0 ? (

                <div className="hb-dash-agenda-events">

                  {evenementsJourSelectionne
                    .slice(0, 4)
                    .map((event, index) => (

                      <div
                        key={event.id || index}
                        className="hb-dash-agenda-event"
                      >

                        <span
                          className={`hb-dash-agenda-event-dot ${
                            event.sphere === 'perso'
                              ? 'is-perso'
                              : 'is-pro'
                          }`}
                        />

                        <div className="hb-dash-agenda-event-copy">

                          <strong>
                            {event.titre ||
                              event.nom ||
                              event.title ||
                              'Événement'}
                          </strong>

                          <small>
                            {Number.isFinite(
                              minutesDepuisMinuit(
                                event.heure ||
                                event.start_time
                              )
                            )
                              ? heureDepuisMinutes(
                                  minutesDepuisMinuit(
                                    event.heure ||
                                    event.start_time
                                  )
                                )
                              : 'Heure non précisée'}
                          </small>

                        </div>

                      </div>

                    ))}

                </div>

              ) : (

                <div className="hb-dash-agenda-empty">
                  <strong>
                    Rien de prévu.
                  </strong>

                  <span>
                    Cette journée est libre pour le moment.
                  </span>
                </div>

              )}

            </div>


            <button
              type="button"
              className="hb-dash-agenda-add"
              onClick={() => onNavigate('planning')}
            >
              + Ajouter un événement
            </button>

          </section>

        </div>


      <ImprevuModal
        open={imprevuOpen}
        top3={top3}

        onClose={() => {
          setImprevuOpen(false)
        }}

        onConserver={async (payload) => {
          await conserverImprevu(payload)
        }}

        onPrioriser={async (payload) => {
          return await prioriserImprevu(payload)
        }}
      />



      </div>
    </main>
  )
}
