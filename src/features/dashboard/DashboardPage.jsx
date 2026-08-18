import { useState, useEffect, useRef } from 'react'
import {
  getTop3,
  sauvegarderIdee,
  setTop3 as sauvegarderTop3,
  getProjets,
  getEvenements,
  getIdees,
  getOrUpdateStreak,
  verifierDechargeAujourdhui,
  mettreAJourIdee,
  initialiserHistoriqueTop3Jour,
  marquerTop3Termine,
  rouvrirTop3Termine,
  enregistrerEntreeTop3,
  enregistrerSortieTop3,
  getContextesDeVie,
  getClotureJour,
} from '../../db.js'

import { useContexteActuel } from '../../utils/useContexteActuel.js'
import { useTempsReel } from '../../hooks/useTempsReel.js'
import WaitingDecisionCarousel from './WaitingDecisionCarousel.jsx'
import DashboardLiveStrip from './DashboardLiveStrip.jsx'
import HelpAssistantBubble from './HelpAssistantBubble.jsx'
import ImprevuModal from './ImprevuModal.jsx'
import { analyserSuitePriorite } from '../../services/brain/continuiteService.js'
import { construireContexteBrain } from '../../services/brain/brainContextService.js'

// Blocs de test (journée type de Julie), répétés sur les 7 jours le temps que
// l'onboarding les remplisse pour de vrai. À supprimer quand les vrais blocs arrivent.
const PATRON_TEST = [
  { debut_min: 390,  fin_min: 540,  sphere: 'perso', label: 'Famille' },    // 06:30–09:00
  { debut_min: 540,  fin_min: 1005, sphere: 'pro',   label: 'Entreprise' }, // 09:00–16:45
  { debut_min: 1005, fin_min: 1320, sphere: 'perso', label: 'Famille' },    // 16:45–22:00
]
const BLOCS_TEST = [1, 2, 3, 4, 5, 6, 7].flatMap((jour) => PATRON_TEST.map((b) => ({ ...b, jour })))
const ACC_ENT = [139, 123, 240] // violet · Entreprise
const ACC_FAM = [226, 109, 143] // rose · Famille

const MOIS_COURT = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc']

function joursRestants(deadline) {
  if (!deadline) return null
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const d = new Date(deadline); d.setHours(0, 0, 0, 0)
  return Math.ceil((d - today) / (1000 * 60 * 60 * 24))
}

// Formate l'échéance la plus proche pour la stat du bandeau.
function labelEcheance(j) {
  if (j < 0) return 'En retard'
  if (j === 0) return 'Aujourd’hui'
  if (j === 1) return 'Demain'
  if (j <= 7) return `${j} jours`
  return `${j} jours`
}

// Cherche, parmi les priorités du TOP 3 et les projets actifs, l'échéance
// la plus proche (non dépassée depuis longtemps). Priorité au TOP 3.
function prochaineEcheance(top3, projets) {
  const candidats = []

  top3.forEach((idee) => {
    const j = joursRestants(idee.deadline)
    if (j !== null && j >= -3) {
      candidats.push({ j, titre: idee.texte || idee.titre, type: 'Priorité' })
    }
  })

  projets.forEach((p) => {
    if (p.statut === 'Terminé' || p.archive) return
    const j = joursRestants(p.deadline || p.echeance)
    if (j !== null && j >= -3) {
      candidats.push({ j, titre: p.nom || p.title, type: 'Projet' })
    }
  })

  if (candidats.length === 0) return null
  candidats.sort((a, b) => a.j - b.j)
  return candidats[0]
}

// ── Le fil à reprendre ──
// UNE seule action, la plus utile à l'instant T. Le dashboard n'informe pas :
// il remet en mouvement. Ordre de priorité pensé pour "reprendre le fil".
function filAReprendre({ echeance, aFaitDecharge, ideesMures, projetActif, top3, completees, onNavigate, scrollTop3 }) {
  // 1. Une échéance imminente : c'est ce qui remet le plus vite en action.
  if (echeance && echeance.j <= 2) {
    return {
      texte: `« ${echeance.titre} » — ${labelEcheance(echeance.j).toLowerCase()}`,
      cta: 'Reprendre',
      urgence: echeance.j <= 1 ? 'urgent' : 'soon',
      action: scrollTop3,
    }
  }

  // 2. Esprit à vider : la porte d'entrée du rituel.
  if (!aFaitDecharge) {
    return {
      texte: 'Ton esprit s’est rempli depuis hier',
      cta: 'Je vide mon cerveau',
      urgence: 'none',
      action: () => onNavigate('decharge'),
    }
  }

  // 3. Des idées mûres attendent de devenir des projets.
  if (ideesMures > 0) {
    return {
      texte: `${ideesMures} idée${ideesMures > 1 ? 's' : ''} mûre${ideesMures > 1 ? 's' : ''} attend${ideesMures > 1 ? 'ent' : ''} de devenir un projet`,
      cta: 'Les transformer',
      urgence: 'none',
      action: () => onNavigate('idees'),
    }
  }

  // 4. Il reste des priorités à traiter aujourd'hui.
  if (top3.length > 0 && completees < 3) {
    const reste = 3 - completees
    return {
      texte: `Il te reste ${reste} priorité${reste > 1 ? 's' : ''} à traiter aujourd’hui`,
      cta: 'Reprendre',
      urgence: 'none',
      action: scrollTop3,
    }
  }

  // 5. Un projet en cours t'attend.
  if (projetActif) {
    return {
      texte: `Ton projet « ${projetActif.nom || projetActif.title} » t’attend`,
      cta: 'Rouvrir le cockpit',
      urgence: 'none',
      action: () => onNavigate('projets'),
    }
  }

  // 6. Tout est fait.
  return {
    texte: 'Tout est traité. Tu peux fermer l’ordinateur l’esprit léger.',
    cta: null,
    urgence: 'done',
    action: null,
  }
}

function titreEvenement(ev) {
  return ev?.titre || ev?.nom || ev?.title || 'Rendez-vous'
}

function piedPhrase(completees) {
  return [
    'Un seul pas à la fois. Tu es exactement où il faut.',
    'Un pas de fait. Tu avances déjà.',
    'Deux sur trois. La journée est presque gagnée.',
    'Tout est fait. Ferme l’ordinateur la tête légère.',
  ][Math.min(completees, 3)]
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

export default function DashboardPage({ user, onNavigate }) {
  const [horloge, setHorloge] = useState(() => new Date())

  function formatDeadlineTop3(deadline) {
  if (!deadline) return null

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const d = new Date(deadline)
  d.setHours(0, 0, 0, 0)

  const diff = Math.ceil((d - today) / 86400000)

  if (diff < 0) return 'En retard'
  if (diff === 0) return "Aujourd’hui"
  if (diff === 1) return 'Demain'

  return d.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  })
}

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
    finJournee,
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
      setIdees(id || [])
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
      chargerDashboard({ initial: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  useTempsReel(
    user?.id,
    (table) => {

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
  const today = new Date().toISOString().slice(0, 10)
  const prochainEvenement = evenements.find((e) => e.date >= today)
  const maintenantHM = (() => {
    const d = new Date()
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  })()
  const evenementsAujourdhui = evenements
    .filter((e) => e.date === today)
    .sort((a, b) => (a.heure || '').localeCompare(b.heure || ''))


  // ── Timeline du header ──
  // On préfère les vrais contextes configurés à l'onboarding. Le patron de test
  // n'est utilisé qu'en secours si aucune plage n'existe encore.
  const jourJS = new Date().getDay() || 7
  const contextesDuJour = (contextes.length ? contextes : BLOCS_TEST)
    .filter((c) => Number(c.jour) === jourJS)
    .map((c) => {
      const debut = c.debut_min ?? minutesDepuisMinuit(c.heure_debut || c.debut)
      const fin = c.fin_min ?? minutesDepuisMinuit(c.heure_fin || c.fin)
      return { ...c, debut, fin }
    })
    .filter((c) => Number.isFinite(c.debut) && Number.isFinite(c.fin) && c.fin > c.debut)
    .sort((a, b) => a.debut - b.debut)

  const timelineDebut = contextesDuJour.length ? Math.min(...contextesDuJour.map((c) => c.debut)) : 360
  const timelineFin = contextesDuJour.length ? Math.max(...contextesDuJour.map((c) => c.fin)) : 1320
  const timelineAmplitude = Math.max(60, timelineFin - timelineDebut)
  const minuteActuelle = horloge.getHours() * 60 + horloge.getMinutes()
  const positionTimeline = (minute) => Math.max(0, Math.min(100, ((minute - timelineDebut) / timelineAmplitude) * 100))
  const heureActuelleTimeline = `${String(horloge.getHours()).padStart(2, '0')}:${String(horloge.getMinutes()).padStart(2, '0')}`

  const rdvTimeline = evenementsAujourdhui
    .map((ev) => ({
      ...ev,
      minute: minutesDepuisMinuit(ev.heure),
    }))
    .filter((ev) => Number.isFinite(ev.minute))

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
  // ── Reprendre le fil ──
  // Le dernier élément significatif vient de la même table centrale que le TOP 3.
  // Priorité : un TOP 3 encore ouvert ; sinon le dernier élément récemment terminé.
  const dernierTop3Ouvert = [...top3]
    .filter((item) => !estTermine(item))
    .sort((a, b) => valeurActivite(b) - valeurActivite(a))[0]

  const dernierTermine = [...idees]
    .filter((item) => estTermine(item))
    .sort((a, b) => valeurActivite(b) - valeurActivite(a))[0]

  const reprise = dernierTop3Ouvert
    ? {
        item: dernierTop3Ouvert,
        eyebrow: 'Là où tu t’es arrêtée',
        titre: dernierTop3Ouvert.texte || dernierTop3Ouvert.titre || 'Ta priorité',
        detail: 'Cette priorité est toujours dans ton TOP 3.',
        cta: 'Reprendre',
        action: scrollTop3,
        terminee: false,
      }
    : dernierTermine
      ? {
          item: dernierTermine,
          eyebrow: 'Dernière avancée',
          titre: dernierTermine.texte || dernierTermine.titre || 'Une action terminée',
          detail: 'C’est terminé. HB+ te propose de poursuivre avec la prochaine priorité.',
          cta: top3.find((item) => !estTermine(item)) ? 'Continuer' : 'Voir mes projets',
          action: top3.find((item) => !estTermine(item)) ? scrollTop3 : () => onNavigate('projets'),
          terminee: true,
        }
      : null

  // ── Clôture avant bascule ──
  const SEUIL_CLOTURE = 1000 // minutes avant la bascule où la clôture apparaît
  const bascule = prochaineBascule
  const clotureActive = Boolean(bascule) && bascule.mins > 0 && bascule.mins <= SEUIL_CLOTURE
  const clotureKey = clotureActive ? `hb-cloture-${user.id}-${today}-${bascule.at}` : null
  const [clotureFermee, setClotureFermee] = useState(false)
  useEffect(() => {
    if (!clotureKey) return
    try { setClotureFermee(localStorage.getItem(clotureKey) === '1') } catch { setClotureFermee(false) }
  }, [clotureKey])
  function fermerCloture() {
    if (clotureKey) { try { localStorage.setItem(clotureKey, '1') } catch { /* mode privé */ } }
    setClotureFermee(true)
  }
  const itemCloture = clotureActive && !clotureFermee
    ? top3.find((i) => (i.sphere ?? 'pro') === bascule.from && !estTermine(i))
    : null
  const clotureVers = clotureActive ? (bascule.to === 'perso' ? 'en famille' : 'au travail') : ''
  const clotureDe = clotureActive ? (bascule.from === 'perso' ? 'à la maison' : 'côté travail') : ''

  const projetActif = projets.find((p) => p.statut !== 'Terminé' && !p.archive)
  const echeance = prochaineEcheance(top3, projets)

  // Idées mûres : fort score, pas encore traitées, pas encore rattachées à un projet.
  const ideesMures = idees.filter(
    (i) => !estTermine(i) && !i.archive && !i.projet_id && Number(i.score || 0) >= 3.5
  ).length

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

      archive: false,

      date_creation:
        new Date()
          .toISOString()
          .slice(0, 10),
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
     * ÉTAPE 1 — Calculer la future composition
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
     * ÉTAPE 2 — La décision est maintenant cohérente.
     * On peut créer l'imprévu.
     */

    const nouvelImprevu =
      await creerIdeeImprevu(
        texte,
        {
          estTop3: false,
          statut: 'Active',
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
     * ÉTAPE 3 — Appliquer exactement
     * la composition validée.
     */

    const nouveauxIds = [
      ...conserves
        .slice(0, 2)
        .map((item) => item.id),
      nouvelImprevu.id,
    ]

    const ok =
      await sauvegarderTop3(
        user.id,
        nouveauxIds
      )

    if (!ok) {
      console.error(
        '[HB+] Réorganisation du TOP 3 impossible.'
      )

      return {
        ok: false,
        raison:
          "La réorganisation du TOP 3 a échoué.",
      }
    }

    /*
     * Le TOP 3 métier vient d'être validé.
     * On historise maintenant la transition.
     *
     * idees.est_top3 = source de vérité actuelle.
     * top3_journalier = mémoire de ce qui s'est passé.
     */
    const idsNouveaux =
      new Set(
        nouveauxIds.map(
          (id) => String(id)
        )
      )

    const sorties =
      top3.filter(
        (item) =>
          !idsNouveaux.has(
            String(item.id)
          )
      )

    for (const item of sorties) {
      await enregistrerSortieTop3(
        user.id,
        item.id,
        {
          raison_sortie:
            'Priorité remplacée par un imprévu après validation de l’utilisatrice.',
        }
      )
    }

    /*
     * enregistrerEntreeTop3 est idempotente :
     * si une priorité était déjà présente,
     * son ordre est simplement actualisé.
     *
     * L'imprévu obtient quant à lui sa vraie
     * entrée dans l'historique quotidien.
     */
    for (
      let index = 0;
      index < nouveauxIds.length;
      index += 1
    ) {
      const ideeId =
        nouveauxIds[index]

      const estNouvelImprevu =
        String(ideeId) ===
        String(nouvelImprevu.id)

      await enregistrerEntreeTop3({
        utilisateur_id:
          user.id,

        idee_id:
          ideeId,

        ordre:
          index + 1,

        origine:
          estNouvelImprevu
            ? 'imprevu'
            : 'utilisatrice',

        raison_entree:
          estNouvelImprevu
            ? 'Imprévu ajouté au TOP 3 après validation de l’utilisatrice.'
            : null,
      })
    }

    await rechargerApresImprevu()

    return {
      ok: true,
      nouveauxIds,
    }
  }

  function scrollTop3() {
    document.querySelector('.hb-dash-focus')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const fil = filAReprendre({
    echeance, aFaitDecharge, ideesMures, projetActif, top3, completees, onNavigate, scrollTop3,
  })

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
     * Brain propose.
     * L'utilisatrice vient ici de valider explicitement.
     *
     * On retrouve donc l'état RÉEL du TOP 3 avant
     * d'appliquer quoi que ce soit.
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

    if (
      top3Actuel.some(
        (idee) =>
          String(idee.id) ===
          String(candidat.id)
      )
    ) {
      /*
       * Entre la recommandation et le clic,
       * le candidat a déjà rejoint le TOP 3.
       * On ne fait rien de plus.
       */
      setContinuiteBrain(null)
      await chargerDashboard()
      return
    }

    /*
     * Une remontée Brain n'est autorisée que lorsqu'une
     * priorité du TOP 3 courant est déjà terminée.
     */
    const prioriteTerminee =
      top3Actuel.find(
        (idee) =>
          estTermine(idee)
      )

    if (!prioriteTerminee) {
      console.error(
        '[HB+] Aucun emplacement libéré dans le TOP 3.'
      )

      setContinuiteBrain(null)
      await chargerDashboard()
      return
    }

    const conserves =
      top3Actuel.filter(
        (idee) =>
          String(idee.id) !==
          String(prioriteTerminee.id)
      )

    const nouveauxIds = [
      ...conserves.map(
        (idee) => idee.id
      ),
      candidatExiste.id,
    ].slice(0, 3)

    /*
     * 1. On modifie d'abord la source de vérité :
     *    idees.est_top3.
     *
     * Si cela échoue, l'historique n'est pas touché.
     */
    const ok =
      await sauvegarderTop3(
        user.id,
        nouveauxIds
      )

    if (!ok) {
      console.error(
        '[HB+] Échec de la remontée Brain : TOP 3 inchangé.'
      )
      return
    }

    /*
     * 2. Le TOP 3 courant est maintenant validé.
     *    On peut mémoriser la transition.
     */
    const sortie =
      await enregistrerSortieTop3(
        user.id,
        prioriteTerminee.id,
        {
          raison_sortie:
            'Priorité terminée remplacée après validation d’une recommandation Brain.',
        }
      )

    const entree =
      await enregistrerEntreeTop3({
        utilisateur_id:
          user.id,

        idee_id:
          candidatExiste.id,

        ordre:
          nouveauxIds.findIndex(
            (id) =>
              String(id) ===
              String(candidatExiste.id)
          ) + 1,

        origine:
          'brain',

        raison_entree:
          candidat.raison ||
          continuiteBrain?.message ||
          'Remontée proposée par Brain et validée par l’utilisatrice.',
      })

    if (!sortie || !entree) {
      /*
       * Le TOP 3 métier est déjà correct.
       * On ne le détruit pas pour une erreur
       * d'historisation.
       *
       * On journalise fortement l'anomalie pour
       * pouvoir la corriger sans inventer d'état.
       */
      console.error(
        '[HB+] TOP 3 modifié mais historique incomplet.',
        {
          sortie,
          entree,
          prioriteTerminee:
            prioriteTerminee.id,
          candidat:
            candidatExiste.id,
        }
      )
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
    }

    setTop3((prev) =>
      prev.map((i) =>
        i.id === idee.id
          ? {
              ...i,
              ...modifications,
            }
          : i
      )
    )

    await mettreAJourIdee(
      idee.id,
      modifications
    )

    /*
     * Synchroniser la mémoire quotidienne du TOP 3.
     *
     * L'objet `idees` reste la source de vérité métier.
     * `top3_journalier` mémorise l'événement de la journée.
     */
    if (nouvelEtat) {
      await marquerTop3Termine(
        user.id,
        idee.id
      )
    } else {
      await rouvrirTop3Termine(
        user.id,
        idee.id
      )
    }

    /*
     * Si l'utilisatrice ROUVRE une priorité,
     * aucune analyse Brain n'est nécessaire.
     */
    if (!nouvelEtat) {
      setContinuiteBrain(null)
      return
    }

    /*
     * Une priorité vient d'être terminée.
     * Brain observe ce qui reste mais ne modifie rien.
     */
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
      const candidats =
        idees
          .filter(
            (item) =>
              !item.archive &&
              !estTermine(item) &&
              !item.est_top3
          )
          .sort(
            (a, b) =>
              Number(b.score || 0) -
              Number(a.score || 0)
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
            deadline:
              item.deadline || null,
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

        {/* ── Hero du jour + timeline intégrée ── */}
        <header className="hb-dash-hero">
          <div className="hb-dash-hero-glow hb-dash-hero-glow--a" aria-hidden="true" />
          <div className="hb-dash-hero-glow hb-dash-hero-glow--b" aria-hidden="true" />

          <div className="hb-dash-hero-main">
            <div className="hb-dash-hero-copy">
              <span className="hb-dash-hero-kicker">
                {fam >= 0.5 ? 'Temps personnel' : 'Temps entreprise'}
              </span>
              <h1>Bonjour {prenom}.</h1>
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

       

          {/* Colonne gauche : les priorités */}
          <section className="hb-dash-focus">
            <div className="hb-dash-focus-glow" aria-hidden="true" />

            <div className="hb-dash-eyebrow">
              <span className="hb-dash-pulse" aria-hidden="true" />
              <span>Ce qui mérite ton attention</span>
            </div>

            {chargement ? (
              <p className="hb-dash-loading">Chargement…</p>
            ) : top3.length === 0 ? (
              <>
                <h2 className="hb-dash-focus-title">Ton esprit est encore plein.</h2>
                <p className="hb-dash-focus-hint">
                  Commence par une décharge mentale. HB+ fera émerger les trois choses qui comptent vraiment aujourd’hui.
                </p>
                <div className="hb-dash-focus-cta-row">
                  <button type="button" className="hb-dash-btn-primary" onClick={() => onNavigate('decharge')}>
                    Je vide mon cerveau · 2 min
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className="hb-dash-focus-title">Tes trois priorités du jour.</h2>
                <p className="hb-dash-focus-hint">HB+ garde ici les trois sujets qui méritent vraiment ton attention.</p>

                <div className="hb-top3-band-title">
                  <strong>Mes priorités</strong>
                </div>
                <div className="hb-dash-prios">
                  {top3Ordonne.map((idee, index) => (
                    <button
                      key={idee.id}
                      type="button"
                      className={`hb-dash-prio ${estTermine(idee) ? 'is-done' : ''}`}
                      onClick={() => basculerPriorite(idee)}
                      style={{
                        opacity: estTermine(idee) ? 0.45 : (0.4 + 0.6 * idee._act).toFixed(2),
                        transition: 'opacity .5s ease',
                      }}
                    >
                      <span className="hb-dash-prio-dot">{estTermine(idee) ? '✓' : index + 1}</span>
                      <span className="hb-dash-prio-body">
                        <strong>{idee.texte || idee.titre || idee.title}</strong>
                        <small>
                          {idee.projet_nom || idee.type || 'Idée'} ·{' '}
                          <span style={{ color: (idee.sphere ?? 'pro') === 'perso' ? '#e26d8f' : '#8a90b0', fontWeight: 600 }}>
                            {(idee.sphere ?? 'pro') === 'perso' ? 'Perso' : 'Pro'}
                          </span>
                        </small>
                      </span>
                    </button>
                  ))}
                </div>

                {(continuiteChargement || continuiteBrain) && (
                  <div className="hb-continuite-brain">
                    {continuiteChargement ? (
                      <p>
                        Brain regarde ce qu’il reste de ta journée…
                      </p>
                    ) : (
                      <>
                        <span>
                          Après cette avancée
                        </span>

                        <strong>
                          {continuiteBrain?.decision ===
                          'proposer_remontee'
                            ? 'Tu peux continuer si tu en as envie.'
                            : 'Tu peux garder cet espace.'}
                        </strong>

                        {continuiteBrain?.message && (
                          <p>
                            {continuiteBrain.message}
                          </p>
                        )}

                        {continuiteBrain?.decision ===
                          'proposer_remontee' &&
                          continuiteBrain?.candidat && (
                            <div className="hb-continuite-candidat">
                              <small>
                                Brain suggère
                              </small>

                              <strong>
                                {continuiteBrain.candidat.titre}
                              </strong>

                              {continuiteBrain.candidat.raison && (
                                <p>
                                  {continuiteBrain.candidat.raison}
                                </p>
                              )}
                            </div>
                          )}

                        <div className="hb-continuite-actions">
                          <button
                            type="button"
                            className="hb-dash-btn-ghost"
                            onClick={() =>
                              setContinuiteBrain(null)
                            }
                          >
                            Garder mon espace
                          </button>

                          {continuiteBrain?.decision ===
                            'proposer_remontee' &&
                            continuiteBrain?.candidat && (
                              <button
                                type="button"
                                className="hb-dash-btn-primary"
                                onClick={appliquerRemonteeBrain}
                              >
                                Faire remonter cette priorité
                              </button>
                            )}
                        </div>
                      </>
                    )}
                  </div>
                )}

                <div className="hb-dash-focus-foot">
                  <div className="hb-dash-progress">
                    <div className="hb-dash-progress-fill" style={{ width: `${(completees / 3) * 100}%` }} />
                  </div>
                  <span>{completees}/3 traité{completees > 1 ? 's' : ''}</span>
                </div>
              </>
            )}
          </section>


        {/* ── Passage de relais : uniquement lorsqu’une transition approche ── */}
        {clotureActive && !clotureFermee && (
          <div className="hb-dash-reprise hb-dash-reprise--transition">
            <div>
              <span className="hb-dash-reprise-eyebrow">Passage de relais</span>
              <strong>{itemCloture ? `« ${itemCloture.texte || itemCloture.titre} »` : `Tout est en ordre ${clotureDe}.`}</strong>
              <p>{itemCloture ? `Un dernier geste avant de passer ${clotureVers}.` : `Tu peux passer ${clotureVers} l’esprit libre.`}</p>
            </div>
            <div className="hb-dash-reprise-actions">
              {itemCloture && (
                <button type="button" className="hb-dash-btn-primary" onClick={() => { basculerPriorite(itemCloture); fermerCloture() }}>
                  C’est réglé
                </button>
              )}
              <button type="button" className="hb-dash-btn-ghost" onClick={fermerCloture}>
                {itemCloture ? 'Ça attendra' : 'Continuer'}
              </button>
            </div>
          </div>
        )}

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

        {/* ── Briefing : deux colonnes ── */}
        <div className="hb-dash-grid">

{/* ── Ma journée ── */}
          <section className="hb-day-agenda-card">
            <div className="hb-day-agenda-head">
              <div>
                <h2>Ma journée</h2>
              </div>

              <span>
                {evenementsAujourdhui.length} événement
                {evenementsAujourdhui.length > 1 ? 's' : ''}
              </span>
            </div>

            <div className="hb-day-agenda-list">
              {evenementsAujourdhui.length === 0 ? (
                <div className="hb-day-agenda-empty">
                  <strong>Rien de prévu pour l’instant.</strong>
                  <span>Tes rendez-vous apparaîtront ici.</span>
                </div>
              ) : (
                evenementsAujourdhui.map((ev, index) => {
                  const heure = ev.heure || ''
                  const minuteEvenement = minutesDepuisMinuit(heure)

                  const estPasse =
                    Number.isFinite(minuteEvenement) &&
                    minuteEvenement < minuteActuelle

                  return (
                    <div
                      key={ev.id || `${heure}-${index}`}
                      className={`hb-day-agenda-row ${estPasse ? 'is-past' : ''}`}
                    >
                      <time className="hb-day-agenda-time">
                        {heure || '—'}
                      </time>

                      <div className="hb-day-agenda-axis">
                        <span className={`hb-day-agenda-dot color-${index % 5}`} />

                        {index < evenementsAujourdhui.length - 1 && (
                          <span className="hb-day-agenda-line" />
                        )}
                      </div>

                      <div className="hb-day-agenda-content">
                        <strong>{titreEvenement(ev)}</strong>
                        <small>
                          {ev.tag || (ev.sphere === 'perso' ? 'Perso' : 'HB+')}
                        </small>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <div className="hb-day-agenda-end">
              <span>↓</span>
              Fin de journée · {heureDepuisMinutes(timelineFin)}
            </div>

            <button
              type="button"
              className="hb-day-agenda-add"
              onClick={() => onNavigate('planning')}
            >
              + Ajouter un événement
            </button>
          </section>


          {/* Colonne droite : ce qui ne doit pas se perdre */}
          <div className="hb-dash-side">
            <WaitingDecisionCarousel
                            user={user}
enAttente={enAttenteTest}
              projets={projets}
              top3={top3}
              idees={idees}
              evenements={evenements}
              onNavigate={onNavigate}
              />

            <section className="hb-dash-card hb-dash-resume-card">
              <div className="hb-dash-resume-head">
                <p className="hb-dash-kicker">Là où tu t’es arrêtée</p>
                {reprise?.item?.est_top3 && <span className="hb-dash-resume-badge">TOP 3</span>}
              </div>

              {reprise ? (
                <>
                  <strong className="hb-dash-resume-title">{reprise.titre}</strong>
                  <p className="hb-dash-resume-detail">{reprise.detail}</p>

                  <button
                    type="button"
                    className="hb-dash-resume-action"
                    onClick={reprise.action}
                  >
                    {reprise.terminee ? 'Continuer' : 'Reprendre'} →
                  </button>
                </>
              ) : (
                <>
                  <strong className="hb-dash-resume-title">Rien à reprendre pour l’instant.</strong>
                  <p className="hb-dash-resume-detail">
                    Dès que tu avanceras sur un sujet, HB+ gardera ton point d’arrêt ici.
                  </p>
                </>
              )}
            </section>
                    </div>

  

        </div>

        <div className="hb-imprevu-trigger-wrap">
          <button
            type="button"
            className="hb-imprevu-trigger"
            onClick={() => setImprevuOpen(true)}
          >
            <span>+</span>
            Un imprévu ?
          </button>
        </div>

        <DashboardLiveStrip
          top3={top3}
          enAttente={enAttente}
          projets={projets}
          prochaineBascule={prochaineBascule}
          onNavigate={onNavigate}
        />

        {/* ── Pied ── */}
      <footer className="hb-dash-foot">
        <span className="hb-dash-foot-phrase">
          {piedPhrase(completees)}
        </span>

        <span className="hb-dash-foot-line" />
      </footer>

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