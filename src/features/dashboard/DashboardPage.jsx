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
  enrichirIdeesAvecProjet,
  getOrUpdateStreak,
  verifierDechargeAujourdhui,
  getHistoriqueTop3Jour,
  initialiserHistoriqueTop3Jour,
  getContextesDeVie,
  getClotureJour,
} from '../../db.js'

import { useContexteActuel } from '../../utils/useContexteActuel.js'
import { useTempsReel } from '../../hooks/useTempsReel.js'
import WaitingDecisionCarousel from './WaitingDecisionCarousel.jsx'
import HelpAssistantBubble from './HelpAssistantBubble.jsx'
import ImprevuModal from './ImprevuModal.jsx'
import { analyserSuitePriorite } from '../../services/brain/continuiteService.js'
import { construireContexteBrain } from '../../services/brain/brainContextService.js'
import {
  classerParAttentionStrategique,
  attentionStrategiqueAChange,
  candidatsTop3Strategiques,
} from '../../services/brain/strategicAttentionService.js'


import {
  mettreAJourIdeeEtSynchroniserProjet,
  terminerIdeeEtSynchroniserProjet,
} from '../../services/projectProgressService.js'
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
  const [contextes, setContextes] = useState([])
  const [streak, setStreak] = useState(0)
  const [aFaitDecharge, setAFaitDecharge] = useState(false)
  const [chargement, setChargement] = useState(true)
  const [clotureJour, setClotureJour] = useState(null)

  const [continuiteBrain, setContinuiteBrain] =
    useState(null)

  const [continuiteChargement, setContinuiteChargement] =
    useState(false)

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
        sc,
        decharge,
        cx,
        cloture,
      ] = await Promise.all([
        getTop3(user.id),
        getProjets(user.id),
        getEvenements(user.id),
        getIdees(user.id),
        getOrUpdateStreak(user.id),
        verifierDechargeAujourdhui(user.id),
        getContextesDeVie(user.id),
        getClotureJour(user.id),
      ])

      setTop3(t3 || [])
      setProjets(pj || [])
      setEvenements(ev || [])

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
       * TOP 3 — AMORÇAGE / COMPLÉTION AUTOMATIQUE
       * ========================================================
       *
       * Le TOP 3 actif reste la source de vérité.
       *
       * Brain ne remplace jamais silencieusement
       * une priorité déjà présente.
       *
       * Il remplit uniquement les places réellement libres.
       */

      const top3Actuel =
        Array.isArray(t3)
          ? t3
          : []

      if (top3Actuel.length === 0) {

        const idsTop3Actuel =
          new Set(
            top3Actuel.map(
              (idee) =>
                String(idee.id)
            )
          )

        const placesLibres =
          Math.max(
            0,
            3 - top3Actuel.length
          )

        const candidats =
          candidatsTop3Strategiques(
            ideesAnalysees
          )
            .filter(
              (idee) =>
                idee?.id &&
                !idsTop3Actuel.has(
                  String(idee.id)
                )
            )
            .slice(
              0,
              placesLibres
            )

        if (candidats.length > 0) {

          const nouveauxIds = [
            ...top3Actuel.map(
              (idee) => idee.id
            ),

            ...candidats.map(
              (idee) => idee.id
            ),
          ].slice(0, 3)

          const top3Complete =
            await modifierTop3AvecHistorique(
              user.id,
              nouveauxIds,
              {
                origine:
                  'brain',

                raison_entree:
                  top3Actuel.length === 0
                    ? 'Priorité sélectionnée automatiquement par Brain pour amorcer le TOP 3.'
                    : 'Priorité sélectionnée automatiquement par Brain pour compléter une place libre du TOP 3.',

                raison_sortie:
                  'Réorganisation automatique du TOP 3.',
              }
            )

          if (top3Complete) {
            setTop3(top3Complete)
          }
        }
      }

      setIdees(ideesAnalysees)

      setStreak(sc || 0)
      setAFaitDecharge(Boolean(decharge))
      setContextes(cx || [])
      setClotureJour(cloture || null)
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

  async function appliquerRemonteeBrain() {
    const candidat =
      continuiteBrain?.candidat

    if (
      !user?.id ||
      !candidat?.id
    ) {
      console.error(
        '[HB+] Remontée impossible : candidat Brain invalide',
        candidat
      )
      return
    }

    /*
     * On relit toujours le TOP 3 réel depuis Supabase.
     *
     * Avec l'architecture actuelle :
     * est_top3 = uniquement les places ACTIVES.
     *
     * Une priorité terminée a donc déjà quitté
     * le TOP 3 avant cette fonction.
     */
    const top3Actuel =
      await getTop3(user.id)

    const candidatExiste =
      idees.find(
        (idee) =>
          String(idee.id) ===
          String(candidat.id)
      )

    if (!candidatExiste) {
      console.error(
        '[HB+] Le candidat proposé par Brain n’existe plus.',
        candidat
      )

      setContinuiteBrain(null)
      await chargerDashboard()
      return
    }

    /*
     * Le candidat a peut-être déjà rejoint le TOP 3
     * entre la recommandation et le clic.
     */
    if (
      top3Actuel.some(
        (idee) =>
          String(idee.id) ===
          String(candidat.id)
      )
    ) {
      setContinuiteBrain(null)
      await chargerDashboard()
      return
    }

    /*
     * Brain ne remplace plus une priorité terminée.
     *
     * Il remplit uniquement une place réellement libre.
     */
    if (top3Actuel.length >= 3) {
      console.error(
        '[HB+] Aucun emplacement libre dans le TOP 3.'
      )

      setContinuiteBrain(null)
      await chargerDashboard()
      return
    }

    /*
     * Sécurité métier :
     * on ne fait jamais remonter un élément
     * supprimé ou déjà terminé.
     */
    if (
      candidatExiste.archive ||
      estTermine(candidatExiste)
    ) {
      console.error(
        '[HB+] Le candidat Brain n’est plus éligible au TOP 3.',
        candidatExiste
      )

      setContinuiteBrain(null)
      await chargerDashboard()
      return
    }

    const nouveauxIds = [
      ...top3Actuel.map(
        (idee) => idee.id
      ),
      candidatExiste.id,
    ].slice(0, 3)

    /*
     * Modification métier centralisée :
     * - TOP 3 actif
     * - ordre
     * - historique d'entrée
     *
     * La priorité terminée précédente est déjà sortie
     * via terminerIdeeEtSynchroniserProjet().
     */
    const nouveauTop3 =
      await modifierTop3AvecHistorique(
        user.id,
        nouveauxIds,
        {
          origine:
            'brain',

          raison_entree:
            candidat.raison ||
            continuiteBrain?.message ||
            'Nouvelle priorité proposée par Brain et validée par l’utilisatrice.',

          raison_sortie:
            'Réorganisation du TOP 3 après validation d’une proposition Brain.',
        }
      )

    if (!nouveauTop3) {
      console.error(
        '[HB+] Échec de la remontée Brain : TOP 3 inchangé.'
      )
      return
    }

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
            'Priorité terminée depuis le Dashboard — place libérée dans le TOP 3 actif.',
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
     * Une priorité vient d'être terminée.
     * Brain observe ce qui reste mais ne modifie rien.
     */
    /*
     * Brain reste silencieux après une simple priorité terminée.
     *
     * Il intervient seulement lorsque :
     * - 2 priorités ont été terminées aujourd'hui ;
     * - une priorité du TOP 3 initial reste encore ouverte ;
     * - cette priorité est bloquée / en attente.
     */

    const historiqueTop3 =
      await getHistoriqueTop3Jour(
        user.id
      )

    const prioritesTermineesAujourdhui =
      (historiqueTop3 || []).filter(
        (entree) =>
          String(entree?.statut || '').toLowerCase() ===
            'terminee' ||
          Boolean(entree?.terminee_at)
      )

    const prioritesRestantes =
      top3.filter(
        (item) =>
          String(item.id) !==
            String(idee.id) &&
          !estTermine(item)
      )

    const prioriteBloquee =
      prioritesRestantes.find(
        (item) => {
          const statut =
            String(
              item?.statut ||
              item?.statut_tache ||
              ''
            )
              .trim()
              .toLowerCase()
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')

          return (
            statut.includes('attente') ||
            statut.includes('bloque')
          )
        }
      )

    if (
      prioritesTermineesAujourdhui.length < 2 ||
      !prioriteBloquee
    ) {
      setContinuiteBrain(null)
      setContinuiteChargement(false)

      await chargerDashboard()
      return
    }

    setContinuiteChargement(true)
    setContinuiteBrain(null)

    try {
      const maintenant =
        new Date()

      const heure =
        `${String(
          maintenant.getHours()
        ).padStart(2, '0')}:${String(
          maintenant.getMinutes()
        ).padStart(2, '0')}`

      const prioritesOuvertes =
        top3
          .filter(
            (item) =>
              item.id !== idee.id &&
              !estTermine(item)
          )
          .map((item) => ({
            id: item.id,
            titre:
              item.texte ||
              item.titre ||
              'Priorité',
            deadline:
              item.deadline || null,
            score:
              Number(item.score || 0),
            sphere:
              item.sphere || null,
          }))

      const maintenantMinutes =
        maintenant.getHours() * 60 +
        maintenant.getMinutes()

      const rendezVousRestants =
        evenementsAujourdhui
          .filter((event) => {
            if (!event.heure) return true

            const [h, m] =
              String(event.heure)
                .split(':')
                .map(Number)

            if (
              !Number.isFinite(h) ||
              !Number.isFinite(m)
            ) {
              return true
            }

            return (
              h * 60 + m >=
              maintenantMinutes
            )
          })
          .map((event) => ({
            id: event.id || null,
            titre:
              event.titre ||
              event.nom ||
              'Rendez-vous',
            heure:
              event.heure || null,
          }))

      /*
       * Candidats hors TOP 3.
       * On exclut :
       * - éléments terminés
       * - archivés
       * - éléments déjà TOP 3
       *
       * On limite volontairement le volume envoyé à Brain.
       */
      /*
       * Candidats stratégiquement pertinents.
       *
       * Brain ne regarde plus simplement les meilleurs scores
       * historiques : il regarde ce qui mérite réellement
       * l'attention maintenant.
       */
      const candidats =
        candidatsTop3Strategiques(
          idees.filter(
            (item) =>
              !item.archive &&
              !estTermine(item) &&
              !item.est_top3
          )
        )
          .slice(0, 10)
          .map((item) => ({
            id: item.id,

            titre:
              item.texte ||
              item.titre ||
              'Élément',

            type:
              item.type || null,

            score:
              Number(item.score || 0),

            score_strategique:
              Number(
                item.score_strategique || 0
              ),

            statut_attention:
              item.statut_attention || null,

            raison_strategique:
              item.raison_strategique || null,

            deadline:
              item.deadline || null,

            attention_at:
              item.attention_at || null,

            sphere:
              item.sphere || null,
          }))

      const contexte =
        await construireContexteBrain(
          user.id
        )
const resultat =
        await analyserSuitePriorite({
          prioriteTerminee: {
            id: idee.id,
            titre:
              idee.texte ||
              idee.titre ||
              'Priorité',
          },

          heure,

          prioritesOuvertes,
          rendezVousRestants,
          candidats,
          contexte,
        })

      /*
       * Sécurité :
       * si Brain propose un candidat,
       * son ID doit réellement appartenir
       * à la liste envoyée.
       */
      if (
        resultat?.decision ===
          'proposer_remontee' &&
        resultat?.candidat?.id
      ) {
        const candidatValide =
          candidats.find(
            (item) =>
              String(item.id) ===
              String(
                resultat.candidat.id
              )
          )

        if (!candidatValide) {
          console.warn(
            '[HB+] Brain a proposé un candidat hors liste. Proposition ignorée.'
          )

          setContinuiteBrain({
            decision: 'garder_espace',
            message:
              "Tu as avancé. Je te propose de garder cet espace pour l’instant.",
            raison:
              "Aucun élément proposé par Brain n’a pu être vérifié dans les données.",
            candidat: null,
          })

          return
        }

        resultat.candidat = {
          ...resultat.candidat,
          ...candidatValide,
        }
      }

      setContinuiteBrain(
        resultat || null
      )

    } catch (error) {
      console.error(
        '[HB+] Erreur continuité Brain :',
        error
      )
    } finally {
      setContinuiteChargement(false)
    }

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

  const doitProposerCloture =
  journeeTerminee === true &&
  clotureJour?.statut !== 'cloturee'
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
            LE FIL — intégré directement au Dashboard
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

              {[0, 1].map((copy) => (

                <div
                  key={copy}
                  className="hb-dashboard-fil-group"
                  aria-hidden={copy === 1 ? 'true' : undefined}
                >

                  {/* TOP 3 */}
                  <button
                    type="button"
                    className="hb-dashboard-fil-item"
                    onClick={() =>
                      document
                        .querySelector('.hb-dash-top3-card')
                        ?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'center',
                        })
                    }
                  >
                    <i />
                    <b>TOP 3</b>
                    <span>
                      {completees}/{top3.length || 3} priorité
                      {completees > 1 ? 's' : ''} terminée
                      {completees > 1 ? 's' : ''}
                    </span>
                  </button>


                  {/* ATTENTES */}
                  <button
                    type="button"
                    className="hb-dashboard-fil-item"
                    onClick={() =>
                      document
                        .querySelector('.hb-wait-decision')
                        ?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'center',
                        })
                    }
                  >
                    <i />
                    <b>EN ATTENTE</b>
                    <span>
                      {enAttente.length} élément
                      {enAttente.length > 1 ? 's' : ''} à surveiller
                    </span>
                  </button>


                  {/* PROJETS */}
                  <button
                    type="button"
                    className="hb-dashboard-fil-item"
                    onClick={() => onNavigate('projets')}
                  >
                    <i />
                    <b>PROJETS</b>
                    <span>
                      {projets.filter(
                        (projet) =>
                          !projet.archive &&
                          String(projet.statut || '').toLowerCase() !== 'terminé'
                      ).length} projet
                      {projets.filter(
                        (projet) =>
                          !projet.archive &&
                          String(projet.statut || '').toLowerCase() !== 'terminé'
                      ).length > 1 ? 's' : ''} actif
                      {projets.filter(
                        (projet) =>
                          !projet.archive &&
                          String(projet.statut || '').toLowerCase() !== 'terminé'
                      ).length > 1 ? 's' : ''}
                    </span>
                  </button>


                  {/* AGENDA */}
                  <button
                    type="button"
                    className="hb-dashboard-fil-item"
                    onClick={() => onNavigate('planning')}
                  >
                    <i />
                    <b>AGENDA</b>
                    <span>
                      {evenements.length} événement
                      {evenements.length > 1 ? 's' : ''} enregistré
                      {evenements.length > 1 ? 's' : ''}
                    </span>
                  </button>


                  {/* RYTHME */}
                  {prochaineBascule && (
                    <div className="hb-dashboard-fil-item is-static">
                      <i />
                      <b>RYTHME</b>
                      <span>
                        Prochaine transition dans{' '}
                        {Math.max(
                          1,
                          Math.round(Number(prochaineBascule.mins || 0))
                        )} min
                      </span>
                    </div>
                  )}


                  {/* MESSAGE HB+ */}
                  <div className="hb-dashboard-fil-item is-static">
                    <i />
                    <b>HB+</b>
                    <span>
                      Tu n’as pas besoin de tout garder en tête.
                      HB+ tient le fil.
                    </span>
                  </div>

                </div>

              ))}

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

            {streak > 0 && (
              <button
                type="button"
                className={`hb-dash-streak hb-dash-streak--hero ${!aFaitDecharge ? 'is-live' : 'is-safe'}`}
                onClick={() => (aFaitDecharge ? onNavigate('parcours') : onNavigate('decharge'))}
              >
                {aFaitDecharge
                  ? `${streak} jour${streak > 1 ? 's' : ''} d’avancée`
                  : `${streak} jour${streak > 1 ? 's' : ''} · série à garder`}
              </button>
            )}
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


            {/* Début travail réel */}
            {positionDebutTravail !== null && (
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







                {/* ── Clôture réelle de la journée ── */}
        {doitProposerCloture && (
          <section className="hb-dash-reprise hb-dash-reprise--end-day">
            <div>
              <span className="hb-dash-reprise-eyebrow">
                Fin de journée
              </span>

              <strong>
                Ta journée peut rester ici.
              </strong>

              <p>
                Fais le point en quelques minutes et laisse
                HB+ garder le relais pour demain.
              </p>
            </div>

            <div className="hb-dash-reprise-actions">
              <button
                type="button"
                className="hb-dash-btn-primary"
                onClick={() => onNavigate('cloture')}
              >
                Fermer ma journée
              </button>
            </div>
          </section>
        )}

        {/* ── Cockpit principal : 3 cartes ── */}
        <div className="hb-dash-cockpit">

          {/* ── Choses en attente ── */}
          <div className="hb-dash-cockpit-cell hb-dash-cockpit-cell--waiting">
            <WaitingDecisionCarousel
              user={user}
              enAttente={enAttenteTest}
              projets={projets}
              top3={top3}
              idees={idees}
              evenements={evenements}
              onNavigate={onNavigate}
              onRefresh={() => chargerDashboard()}
            />
          </div>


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

            ) : top3.length === 0 ? (

              <div className="hb-dash-top3-empty">
                <strong>Ton TOP 3 est encore vide.</strong>

                <p>
                  Fais une décharge pour laisser HB+ faire émerger
                  ce qui mérite vraiment ton attention.
                </p>

                <button
                  type="button"
                  onClick={() => onNavigate('decharge')}
                >
                  Faire une décharge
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

                {continuiteChargement && (
                  <div className="hb-dash-continuite">
                    <p>Brain regarde la suite…</p>
                  </div>
                )}

                {!continuiteChargement &&
                  continuiteBrain?.decision === 'proposer_remontee' &&
                  continuiteBrain?.candidat && (
                    <div
                      className="hb-brain-top3-overlay"
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="hb-brain-top3-title"
                    >
                      <div className="hb-brain-top3-modal">

                        <button
                          type="button"
                          className="hb-brain-top3-close"
                          aria-label="Fermer"
                          onClick={() => setContinuiteBrain(null)}
                        >
                          ×
                        </button>

                        <div className="hb-brain-top3-head">
                          <span className="hb-brain-top3-mark">
                            ✦
                          </span>

                          <div>
                            <span className="hb-brain-top3-kicker">
                              BRAIN · COPILOTE
                            </span>

                            <h2 id="hb-brain-top3-title">
                              J’ai repéré quelque chose.
                            </h2>
                          </div>
                        </div>

                        <p className="hb-brain-top3-message">
                          {continuiteBrain.message ||
                            "Une autre priorité pourrait te permettre de continuer à avancer."}
                        </p>

                        <div className="hb-brain-top3-suggestion">
                          <span>
                            JE TE PROPOSE
                          </span>

                          <strong>
                            {continuiteBrain.candidat.titre ||
                              continuiteBrain.candidat.texte ||
                              'Nouvelle priorité'}
                          </strong>
                        </div>

                        {continuiteBrain.raison && (
                          <div className="hb-brain-top3-reason">
                            <span>Pourquoi ?</span>

                            <p>
                              {continuiteBrain.raison}
                            </p>
                          </div>
                        )}

                        <div className="hb-brain-top3-actions">
                          <button
                            type="button"
                            className="is-primary"
                            onClick={appliquerRemonteeBrain}
                          >
                            Ajouter à mon TOP 3
                          </button>

                          <button
                            type="button"
                            className="is-secondary"
                            onClick={() => setContinuiteBrain(null)}
                          >
                            Pas maintenant
                          </button>
                        </div>

                      </div>
                    </div>
                  )}

                {!continuiteChargement &&
                  continuiteBrain?.decision === 'garder_espace' && (
                    <div className="hb-dash-continuite">
                      <p>
                        {continuiteBrain.message ||
                          "Tu as avancé. Cet espace peut rester libre pour l’instant."}
                      </p>

                      <button
                        type="button"
                        onClick={() => setContinuiteBrain(null)}
                      >
                        OK
                      </button>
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
                            {event.heure ||
                              event.start_time ||
                              'Heure non précisée'}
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

      <HelpAssistantBubble
        user={user}
        pageActuelle="Dashboard"
      />

      </div>
    </main>
  )
}
