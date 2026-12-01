import {
  joursRestantsLocal,
  dateLocaleDepuisValeur,
  formatDateLocale,
  } from '../../utils/dateLocal.js'
import { useState,
  useEffect,
  useRef } from 'react'
import { useTempsReel } from '../../hooks/useTempsReel.js'
import {
  creerProjet,
  getProjets,
  mettreAJourProjet,
  supprimerProjet,
  getElementsProjet,
  sauvegarderIdee,
  getContacts,
  getDocumentsProjet,
  uploadDocumentProjet,
  ajouterLienProjet,
  supprimerDocumentProjet,
  getNotesProjet,
  ajouterNoteProjet,
  supprimerNoteProjet,
  getContactsProjet,
  setContactsProjet as sauvegarderContactsProjet,
  setObjectifsProjet,
  getObjectifsEntreprise,
  getEtapesProjet,
  creerEtapeProjet,
  mettreAJourEtapeProjet,
  supprimerEtapeProjet,
  remplacerEtapesProjet,
  } from '../../db.js'

import {
  genererCheminProjetBrain,
  } from '../../services/brain/projectPathService.js'

import {
  synchroniserProgressionProjet,
  mettreAJourIdeeEtSynchroniserProjet,
  supprimerIdeeEtSynchroniserProjet,
  terminerIdeeEtSynchroniserProjet,
  lierIdeeEtSynchroniserProjet,
  rangerIdeeDansEtapeEtSynchroniserProjet,
} from '../../services/projectProgressService.js'
import { Button } from '../../components/ui/index.js'
import MonEntreprisePage from '../entreprise/MonEntreprisePage.jsx'
import FicheIdeeHB from '../idees/FicheIdeeHB.jsx'
import ProjectWorkspaceV2 from './components/ProjectWorkspaceV2.jsx'
import {
  scorePrioriteProjet,
} from '../../services/projectPriorityService.js'
import { dateLocaleKey } from '../../utils/dateLocal.js'

// ──────────────────────────────────────────────────────────────
// HB+ · Page Projets
// Design : podium (TOP 3) posé sur un panneau effet verre + classement
// transparent, puis la liste horizontale de tous les autres projets.
// Un clic sur une carte ouvre la fiche projet (cockpit) via onNavigate.
// ──────────────────────────────────────────────────────────────

// Le score utilise un champ `impact` (1-5) sur `projets`. Tant que la
// colonne n'existe pas côté Supabase, on retombe sur cette valeur médiane
// (ni sous- ni sur-évalué) · voir creerNouveauProjet() pour le filet de
// sécurité côté écriture.
const IMPACT_PAR_DEFAUT = 3

const ETATS_PROJET = [
  { id: 'naissante', label: 'Idée naissante', min: 0 },
  { id: 'forme', label: 'Prend forme', min: 20 },
  { id: 'construction', label: 'En construction', min: 45 },
  { id: 'lancement', label: 'Prêt au lancement', min: 75 },
  { id: 'lance', label: 'Lancé', min: 95 },
]






function joursRestants(deadline) {
  return joursRestantsLocal(deadline)
}

function badgeDeadline(deadline) {
  const j = joursRestants(deadline)

  if (j === null) return null
  if (j < 0) return { label: 'En retard', tone: 'danger' }
  if (j === 0) return { label: "Aujourd’hui", tone: 'danger' }
  if (j <= 7) return { label: `${j}j`, tone: 'warning' }

  return {
    label: formatDateLocale(deadline, { day: 'numeric', month: 'short' }),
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



// Priorité projet centralisée dans projectPriorityService.
// ProjetsPage n'invente plus son propre moteur.
const scoreProjet =
  scorePrioriteProjet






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


function projetDraftKey(userId, projetId) {
  return `hbplus_projet_draft_${userId}_${projetId}`
}

function lireBrouillonProjet(userId, projetId) {
  if (!userId || !projetId) return {}

  try {
    const raw = localStorage.getItem(
      projetDraftKey(userId, projetId)
    )

    return raw ? JSON.parse(raw) : {}
  } catch (error) {
    console.error('[HB+] Lecture brouillon Projet :', error)
    return {}
  }
}

function sauvegarderBrouillonProjet(
  userId,
  projetId,
  brouillon
) {
  if (!userId || !projetId) return

  try {
    const vide =
      !brouillon?.nouvelleEtape &&
      !brouillon?.nouvelleNote &&
      !brouillon?.lienNom &&
      !brouillon?.lienUrl

    const key = projetDraftKey(userId, projetId)

    if (vide) {
      localStorage.removeItem(key)
      return
    }

    localStorage.setItem(
      key,
      JSON.stringify({
        ...brouillon,
        updatedAt: new Date().toISOString(),
      })
    )
  } catch (error) {
    console.error('[HB+] Sauvegarde brouillon Projet :', error)
  }
}

function nouveauProjetDraftKey(userId) {
  return `hbplus_nouveau_projet_draft_${userId}`
}

function lireBrouillonNouveauProjet(userId) {
  if (!userId) return null

  try {
    const raw = localStorage.getItem(
      nouveauProjetDraftKey(userId)
    )

    return raw ? JSON.parse(raw) : null
  } catch (error) {
    console.error(
      '[HB+] Lecture brouillon nouveau projet :',
      error
    )
    return null
  }
}

function sauvegarderBrouillonNouveauProjet(
  userId,
  brouillon
) {
  if (!userId) return

  try {
    const key = nouveauProjetDraftKey(userId)

    const vide =
      !brouillon?.nom?.trim() &&
      !brouillon?.description?.trim() &&
      !brouillon?.deadline

    if (vide) {
      localStorage.removeItem(key)
      return
    }

    localStorage.setItem(
      key,
      JSON.stringify({
        ...brouillon,
        updatedAt: new Date().toISOString(),
      })
    )
  } catch (error) {
    console.error(
      '[HB+] Sauvegarde brouillon nouveau projet :',
      error
    )
  }
}

function ProjetDetail({
  projet: projetInitial,
  user,
  onRetour,
  onMiseAJour,
  onOpenIdee,
}) {
  const uid = user?.id || projetInitial.utilisateur_id
  const prenom = user?.user_metadata?.prenom || 'toi'

  const brouillonProjetInitial =
    lireBrouillonProjet(uid, projetInitial.id)

  const [projet, setProjet] = useState(projetInitial)
  const [taches, setTaches] = useState([])
  const [nouvelleTacheProjet, setNouvelleTacheProjet] = useState('')
  const [ajoutTacheProjetEnCours, setAjoutTacheProjetEnCours] = useState(false)

  const [etapesProjet, setEtapesProjet] = useState([])
  const [nouvelleEtape, setNouvelleEtape] =
    useState(
      () => brouillonProjetInitial.nouvelleEtape || ''
    )
  const [ajoutEtapeOuvert, setAjoutEtapeOuvert] = useState(false)

  const [cheminBrain, setCheminBrain] = useState(null)
  const [brainCheminCharge, setBrainCheminCharge] = useState(false)

  /*
   * ==========================================================
   * ÉDITION DU CONTEXTE DIRECTEUR DU PROJET
   * ==========================================================
   */
  const [
    editionProjetOuverte,
    setEditionProjetOuverte,
  ] = useState(false)

  const [
    sauvegardeProjetEnCours,
    setSauvegardeProjetEnCours,
  ] = useState(false)

  const [
    brouillonEditionProjet,
    setBrouillonEditionProjet,
  ] = useState({
    nom:
      projetInitial.nom || '',
    description:
      projetInitial.description || '',
    objectif:
      projetInitial.objectifs || '',
    deadline:
      projetInitial.deadline || '',
    statut:
      projetInitial.statut || 'En cours',
    impact:
      Number(projetInitial.impact || 3),
  })

  // ── Ressources (atelier fusionné) ──
  const [objectifs, setObjectifs] = useState(projetInitial.objectifs || '')
  const [documents, setDocuments] = useState([])
  const [notesProjet, setNotesProjet] = useState([])
  const [nouvelleNote, setNouvelleNote] =
    useState(
      () => brouillonProjetInitial.nouvelleNote || ''
    )
  const [objectifEdition, setObjectifEdition] = useState(false)
  const [contactsProjet, setContactsProjet] = useState([])
  const [tousContacts, setTousContacts] = useState([])
  const [ajoutContactOuvert, setAjoutContactOuvert] = useState(false)
  const [uploadEnCours, setUploadEnCours] = useState(false)
  const [ajoutLienOuvert, setAjoutLienOuvert] = useState(false)
  const [lienNom, setLienNom] =
    useState(
      () => brouillonProjetInitial.lienNom || ''
    )
  const [lienUrl, setLienUrl] =
    useState(
      () => brouillonProjetInitial.lienUrl || ''
    )

  // ── Aperçu ressource (overlay) ──
  const [apercu, setApercu] = useState(null)
  const [contactPopup, setContactPopup] = useState(null)
  const [ressourcesPopup, setRessourcesPopup] = useState(false)

  // Suggestions Brain : propositions seulement.
  // Elles deviennent de vraies tâches uniquement après validation.
  const [suggestionEnCours, setSuggestionEnCours] = useState(null)

  const timerObjectifs = useRef(null)

  /*
   * ==========================================================
   * PROJET INITIAL → FICHE PROJET OUVERTE
   * ==========================================================
   *
   * Le parent peut recevoir une version plus récente du projet
   * après une mutation provenant du Dashboard, du Briefing,
   * du moteur de progression ou du Realtime Supabase.
   *
   * On diffère la synchronisation d'un tick afin d'éviter
   * une cascade de rendu synchrone dans l'effet.
   */
  useEffect(() => {
    if (!projetInitial?.id) return

    const timer =
      window.setTimeout(() => {
        setProjet((actuel) => {
          if (
            actuel &&
            String(actuel.id) !==
              String(projetInitial.id)
          ) {
            return projetInitial
          }

          return {
            ...actuel,
            ...projetInitial,
          }
        })

        if (!objectifEdition) {
          setObjectifs(
            projetInitial.objectifs || ''
          )
        }

        if (!editionProjetOuverte) {
          setBrouillonEditionProjet({
            nom:
              projetInitial.nom || '',
            description:
              projetInitial.description || '',
            objectif:
              projetInitial.objectifs || '',
            deadline:
              projetInitial.deadline || '',
            statut:
              projetInitial.statut || 'En cours',
            impact:
              Number(
                projetInitial.impact || 3
              ),
          })
        }
      }, 0)

    return () => {
      window.clearTimeout(timer)
    }
  }, [
    projetInitial,
    editionProjetOuverte,
    objectifEdition,
  ])


  useEffect(() => {
    sauvegarderBrouillonProjet(
      uid,
      projet.id,
      {
        nouvelleEtape,
        nouvelleNote,
        lienNom,
        lienUrl,
      }
    )
  }, [
    uid,
    projet.id,
    nouvelleEtape,
    nouvelleNote,
    lienNom,
    lienUrl,
  ])

  useEffect(() => {
    chargerTaches()
    chargerRessources()
    chargerEtapesProjet()
    return () => { if (timerObjectifs.current) clearTimeout(timerObjectifs.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projet.id])

  // Synchronisation temps réel de la fiche Projet.
  // Les éléments restent les mêmes objets centraux de `idees`.
  useTempsReel(
    uid,
    (table) => {

      /*
       * ======================================================
       * SYNCHRONISATION TEMPS RÉEL DE LA FICHE PROJET
       * ======================================================
       *
       * idees
       *   → une action est modifiée / terminée / rouverte
       *
       * idees_projets
       *   → une action est ajoutée, retirée ou déplacée
       *     dans une étape
       *
       * etapes_projet
       *   → le Chemin lui-même est modifié
       *
       * On recharge toujours les données depuis Supabase :
       * aucune copie métier parallèle dans l'interface.
       */

      if (
        table === 'idees' ||
        table === 'idees_projets'
      ) {
        chargerTaches()
        return
      }

      if (table === 'etapes_projet') {
        chargerEtapesProjet()
        return
      }

      /*
       * La progression consolidée du projet peut avoir été
       * recalculée depuis une autre vue de HB+.
       *
       * On recharge alors le projet courant depuis Supabase
       * via le mécanisme déjà utilisé par la page Projet.
       *
       * IMPORTANT :
       * `projets.progression` reste une donnée dérivée du
       * moteur central. Aucun calcul métier n'est effectué ici.
       */
      if (table === 'projets') {
        onMiseAJour?.()
      }
    },
    [
      'idees',
      'idees_projets',
      'etapes_projet',
      'projets',
    ]
  )

  async function supprimerProjetActuel() {
    const nom =
      projet?.nom ||
      projet?.titre ||
      'ce projet'

    const confirmation =
      window.confirm(
        `Supprimer définitivement « ${nom} » ?

Cette action est irréversible.`
      )

    if (!confirmation) return

    try {
      console.log(
        '[HB+] Suppression depuis ProjetDetail :',
        projet.id
      )

      await supprimerProjet(
        user.id,
        projet.id
      )

      /*
       * On sort d'abord du projet supprimé.
       * Sinon projetSelectionne garde l'ancien objet
       * pendant le rechargement.
       */
      onRetour?.()

      await onMiseAJour?.()

      console.log(
        '[HB+] Projet supprimé et liste rechargée'
      )

    } catch (error) {
      console.error(
        '[HB+] Suppression projet :',
        error
      )

      window.alert(
        `Le projet n’a pas pu être supprimé.

${error?.message || 'Erreur inconnue'}`
      )
    }
  }


  async function chargerEtapesProjet() {
    const data =
      await getEtapesProjet(
        projet.id
      )

    setEtapesProjet(
      data || []
    )
  }


  async function ajouterEtapeManuelle() {
    const titre =
      nouvelleEtape.trim()

    if (!titre) return

    if (etapesProjet.length >= 8) {
      return
    }

    const etape =
      await creerEtapeProjet({
        utilisateur_id: uid,
        projet_id: projet.id,
        titre,
        ordre:
          etapesProjet.length,
        statut:
          etapesProjet.length === 0
            ? 'en_cours'
            : 'a_faire',
        source:
          'utilisatrice',
      })

    if (!etape) return

    setNouvelleEtape('')
    setAjoutEtapeOuvert(false)

    /*
     * Une nouvelle étape modifie la structure réelle
     * du Chemin du projet.
     *
     * On recharge d'abord les étapes pour l'interface,
     * puis le moteur central recalcule immédiatement
     * les statuts et la progression du projet.
     */
    await chargerEtapesProjet()

    await synchroniserProgressionProjet(
      projet.id
    )

    /*
     * On recharge ensuite les actions :
     * chargerTaches() récupère la source de vérité
     * et reflète immédiatement la nouvelle progression
     * dans le projet ouvert.
     */
    await chargerTaches()
  }


  async function modifierDeadlineEtape(
    etape,
    deadline
  ) {
    if (!etape?.id) {
      return
    }

    const valeur =
      deadline || null

    const resultat =
      await mettreAJourEtapeProjet(
        etape.id,
        {
          deadline: valeur,
        }
      )

    if (!resultat) {
      console.error(
        '[HB+] Modification de la deadline de l’étape impossible.'
      )
      return
    }

    await chargerEtapesProjet()
  }


  async function modifierTitreEtape(
    etape,
    nouveauTitre
  ) {
    const titre =
      nouveauTitre?.trim()

    if (
      !etape?.id ||
      !titre ||
      titre === etape.titre
    ) {
      return
    }

    const resultat =
      await mettreAJourEtapeProjet(
        etape.id,
        {
          titre,
        }
      )

    if (!resultat) {
      console.error(
        '[HB+] Modification du titre de l’étape impossible.'
      )
      return
    }

    await chargerEtapesProjet()
  }


  async function retirerEtape(etape) {
    if (!etape?.id || !projet?.id) {
      return
    }

    const suppression =
      await supprimerEtapeProjet(
        etape.id
      )

    if (!suppression) {
      console.error(
        '[HB+] Suppression de l’étape impossible.'
      )
      return
    }

    /*
     * Supprimer une étape modifie immédiatement
     * la structure mathématique du projet.
     *
     * Les actions éventuellement concernées restent
     * gérées par la source de vérité en base.
     * Le moteur central doit donc recalculer le projet
     * avant de refléter le résultat dans l'interface.
     */
    await synchroniserProgressionProjet(
      projet.id
    )

    await chargerEtapesProjet()
    await chargerTaches()
  }


  async function demanderCheminBrain() {
    setBrainCheminCharge(true)

    try {
      const resultat =
        await genererCheminProjetBrain({
          projet,

          objectif:
            objectifs,

          taches,

          etapesActuelles:
            etapesProjet,

          mode:
            'generation',
        })


      if (
        resultat?.etapes?.length
      ) {
        setCheminBrain(
          resultat
        )
      }

    } finally {
      setBrainCheminCharge(false)
    }
  }


  async function validerCheminBrain() {
    if (
      !cheminBrain?.etapes?.length
    ) {
      return
    }

    /*
     * On mémorise les rattachements AVANT
     * de remplacer les étapes.
     */
    const titreEtapeParId =
      new Map(
        etapesProjet.map(
          (etape) => [
            String(etape.id),
            String(etape.titre || '').trim(),
          ]
        )
      )

    const rattachementsAvant =
      taches
        .filter(
          (tache) => tache.etape_id
        )
        .map(
          (tache) => ({
            id: tache.id,
            titreEtape:
              titreEtapeParId.get(
                String(tache.etape_id)
              ) || '',
          })
        )

    /*
     * IMPORTANT :
     * on détache avant suppression des anciennes étapes.
     * Ainsi aucun etape_id obsolète ne peut survivre.
     */
    for (
      const rattachement
      of rattachementsAvant
    ) {
      await rangerIdeeDansEtapeEtSynchroniserProjet(
        rattachement.id,
        projet.id,
        null
      )
    }

    const nouvellesEtapes =
      await remplacerEtapesProjet({
        utilisateur_id: uid,
        projet_id: projet.id,

        etapes:
          cheminBrain.etapes.map(
            (etape, index) => ({
              titre:
                etape.titre,

              statut:
                index === 0
                  ? 'en_cours'
                  : 'a_faire',

              source:
                'brain',

              deadline:
                etape.deadline ||
                null,
            })
          ),
      })

    if (
      !Array.isArray(nouvellesEtapes) ||
      !nouvellesEtapes.length
    ) {
      console.error(
        '[HB+] Remplacement du Chemin Brain impossible'
      )

      await chargerTaches()
      return
    }

    /*
     * Une étape portant toujours exactement le même titre
     * représente le même jalon en V1.
     *
     * Sinon la tâche reste volontairement À organiser.
     */
    const normaliserTitreEtape =
      (value) =>
        String(value || '')
          .trim()
          .toLocaleLowerCase('fr-FR')
          .replace(/\\s+/g, ' ')

    const nouvelleEtapeParTitre =
      new Map(
        nouvellesEtapes.map(
          (etape) => [
            normaliserTitreEtape(
              etape.titre
            ),
            etape,
          ]
        )
      )

    for (
      const rattachement
      of rattachementsAvant
    ) {
      const titreNormalise =
        normaliserTitreEtape(
          rattachement.titreEtape
        )

      if (!titreNormalise) {
        continue
      }

      const nouvelleEtape =
        nouvelleEtapeParTitre.get(
          titreNormalise
        )

      if (!nouvelleEtape?.id) {
        continue
      }

      await rangerIdeeDansEtapeEtSynchroniserProjet(
        rattachement.id,
        projet.id,
        nouvelleEtape.id
      )
    }

    setCheminBrain(null)

    /*
     * Recharge finale depuis Supabase.
     * chargerTaches déclenche ensuite
     * synchroniserProgressionProjet().
     */
    await chargerTaches()
  }


  async function chargerTaches() {
    const data = await getElementsProjet(projet.id)
    const liste = data || []


    setTaches(liste)

    /*
     * Les actions viennent d'être rechargées.
     * On synchronise maintenant :
     *
     * ACTIONS
     *    ↓
     * ÉTAPES
     *    ↓
     * ÉTAPE ACTIVE
     *    ↓
     * PROGRESSION PROJET
     */
    const synchronisation =
      await synchroniserProgressionProjet(
        projet.id,
        {
          listeTaches:
            liste,
        }
      )


    /*
     * Le service métier a déjà persisté
     * la source de vérité.
     *
     * Ici on ne fait que refléter immédiatement
     * son résultat dans l'interface ouverte.
     */

    if (
      synchronisation?.etapes
    ) {
      setEtapesProjet(
        synchronisation.etapes
      )
    }


    if (
      Number.isFinite(
        synchronisation?.progression
      ) &&
      Number(projet.progression || 0) !==
        synchronisation.progression
    ) {

      const projetMisAJour = {
        ...projet,

        progression:
          synchronisation.progression,
      }


      setProjet(
        projetMisAJour
      )


      onMiseAJour?.(
        projetMisAJour
      )
    }
  }

  /*
   * ==========================================================
   * TÂCHE → ÉTAPE DU CHEMIN
   * ==========================================================
   *
   * La tâche reste l'objet central de `idees`.
   * On modifie uniquement sa liaison `idees_projets.etape_id`.
   */

  // Utilisée par le bloc Organiser les actions (étape suivante).
  async function rangerTacheDansEtape(
    tache,
    etapeId
  ) {
    if (!tache?.id || !projet?.id) return

    const ancienneEtapeId =
      tache.etape_id || null

    const nouvelleEtapeId =
      etapeId || null

    if (
      String(ancienneEtapeId || '') ===
      String(nouvelleEtapeId || '')
    ) {
      return
    }

    /*
     * Mise à jour optimiste :
     * le déplacement est immédiatement visible.
     */
    setTaches((actuelles) =>
      actuelles.map((item) =>
        String(item.id) === String(tache.id)
          ? {
              ...item,
              etape_id: nouvelleEtapeId,
            }
          : item
      )
    )

    const resultat =
      await rangerIdeeDansEtapeEtSynchroniserProjet(
        tache.id,
        projet.id,
        nouvelleEtapeId
      )

    if (!resultat) {
      /*
       * Si Supabase refuse la modification,
       * on recharge la source de vérité.
       */
      await chargerTaches()
    }
  }


  const tachesParEtape =
    new Map(
      etapesProjet.map((etape) => [
        String(etape.id),
        taches.filter(
          (tache) =>
            String(tache.etape_id || '') ===
            String(etape.id)
        ),
      ])
    )



  function tacheEstTerminee(tache) {
    return (
      tache?.traite === true ||
      tache?.completee === true ||
      tache?.statut === 'Terminée' ||
      tache?.statut === 'Terminé'
    )
  }


  async function chargerRessources() {
    const [docs, notes, contactsLies, allContacts] = await Promise.all([
      getDocumentsProjet(projet.id),
      getNotesProjet(projet.id),
      getContactsProjet(projet, uid),
      getContacts(uid),
    ])
    setDocuments(Array.isArray(docs) ? docs : [])
    setNotesProjet(Array.isArray(notes) ? notes : [])
    setContactsProjet(Array.isArray(contactsLies) ? contactsLies : [])
    setTousContacts(Array.isArray(allContacts) ? allContacts : [])
  }

  /*
   * ==========================================================
   * MODIFIER LE PROJET
   * ==========================================================
   */

  function ouvrirEditionProjet() {
    setBrouillonEditionProjet({
      nom:
        projet.nom || '',

      description:
        projet.description || '',

      objectif:
        objectifs || '',

      deadline:
        projet.deadline || '',

      statut:
        projet.statut || 'En cours',

      impact:
        Number(
          projet.impact || 3
        ),
    })

    setEditionProjetOuverte(true)
  }


  async function sauvegarderEditionProjet() {
    const nom =
      brouillonEditionProjet.nom.trim()

    if (!nom || sauvegardeProjetEnCours) {
      return
    }


    const nouveauContexte = {
      nom,

      description:
        brouillonEditionProjet.description.trim(),

      deadline:
        brouillonEditionProjet.deadline || null,

      statut:
        brouillonEditionProjet.statut || 'En cours',

      impact:
        Number(
          brouillonEditionProjet.impact || 3
        ),
    }


    const nouvelObjectif =
      brouillonEditionProjet.objectif.trim()


    /*
     * Brain n'est relancé que si le CONTEXTE
     * directeur a réellement changé.
     */
    const contexteModifie =
      nouveauContexte.nom !==
        (projet.nom || '') ||

      nouveauContexte.description !==
        (projet.description || '') ||

      nouveauContexte.deadline !==
        (projet.deadline || null) ||

      nouvelObjectif !==
        String(objectifs || '').trim()


    const ancienContexteBrain = {
      nom:
        projet.nom || '',

      description:
        projet.description || '',

      objectif:
        String(objectifs || '').trim(),

      deadline:
        projet.deadline || null,
    }


    setSauvegardeProjetEnCours(true)

    try {

      /*
       * 1. SUPABASE = source de vérité.
       */
      const resultat =
        await mettreAJourProjet(
          projet.id,
          nouveauContexte
        )


      if (!resultat) {
        throw new Error(
          'Modification du projet impossible'
        )
      }


      /*
       * 2. OBJECTIF.
       *
       * Il possède déjà son mécanisme Supabase
       * dédié.
       */
      if (
        nouvelObjectif !==
        String(objectifs || '').trim()
      ) {
        await setObjectifsProjet(
          projet.id,
          nouvelObjectif
        )

        setObjectifs(
          nouvelObjectif
        )
      }


      /*
       * 3. Mise à jour immédiate de l'objet
       * affiché.
       */
      const projetMisAJour = {
        ...projet,
        ...nouveauContexte,
        objectifs:
          nouvelObjectif,
      }


      setProjet(
        projetMisAJour
      )

      onMiseAJour?.(
        projetMisAJour
      )

      setEditionProjetOuverte(false)


      /*
       * ======================================================
       * 4. RÉANALYSE BRAIN
       * ======================================================
       *
       * IMPORTANT :
       *
       * Brain ne modifie RIEN ici.
       *
       * Il génère uniquement une proposition qui sera affichée
       * dans le Chemin existant et devra ensuite être validée
       * par l'utilisatrice.
       */
      if (contexteModifie) {
        setBrainCheminCharge(true)

        try {
          const proposition =
            await genererCheminProjetBrain({
              projet:
                projetMisAJour,

              objectif:
                nouvelObjectif,

              taches,

              etapesActuelles:
                etapesProjet,

              mode:
                'reconciliation',

              ancienContexte:
                ancienContexteBrain,
            })



          if (
            proposition?.etapes?.length
          ) {
            setCheminBrain({
              ...proposition,

              contexte_reanalyse:
                true,
            })
          }

        } catch (error) {
          console.error(
            '[HB+] Réanalyse Brain après modification projet :',
            error
          )

        } finally {
          setBrainCheminCharge(false)
        }
      }

    } catch (error) {
      console.error(
        '[HB+] Modification projet :',
        error
      )

      window.alert(
        'Le projet n’a pas pu être modifié.'
      )

    } finally {
      setSauvegardeProjetEnCours(false)
    }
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
  async function modifierTacheProjet(tache, nouveauTexte) {
    const texte = nouveauTexte?.trim()

    if (
      !tache?.id ||
      !texte ||
      texte === tache.texte
    ) {
      return
    }

    const resultat =
      await mettreAJourIdeeEtSynchroniserProjet(
        tache.id,
        {
          texte,
        }
      )

    if (!resultat) {
      console.error(
        '[HB+] Modification de l’action impossible.'
      )
      return
    }

    await chargerTaches()
  }


  async function supprimerTacheProjet(tache) {
    if (!tache?.id || !uid) return

    const ok =
      window.confirm(
        `Supprimer définitivement l’action « ${
          tache.texte ||
          tache.titre ||
          'Action'
        } » ?`
      )

    if (!ok) return

    const resultat =
      await supprimerIdeeEtSynchroniserProjet(
        uid,
        tache.id
      )

    if (!resultat) {
      console.error(
        '[HB+] Suppression de l’action impossible.'
      )
      return
    }

    await chargerTaches()
  }


  async function toggleTache(tache) {
    const estTerminee =
      tache.traite === true ||
      tache.statut === 'Terminée' ||
      tache.statut === 'Terminé' ||
      tache.completee === true

    const modifications = estTerminee
      ? {
          statut: 'Active',
          traite: false,
          est_top3: false,
        }
      : {
          statut: 'Terminée',
          traite: true,
        }

    if (estTerminee) {
      await mettreAJourIdeeEtSynchroniserProjet(
        tache.id,
        modifications
      )
    } else {
      await terminerIdeeEtSynchroniserProjet(
        uid,
        tache.id,
        {
          raison_sortie:
            'Priorité terminée depuis le projet - place libérée dans le TOP 3 actif.',
        }
      )
    }

    await chargerTaches()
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
    const listeActuelle =
      Array.isArray(contactsProjet)
        ? contactsProjet
        : []

    const ids = [
      ...listeActuelle.map((c) => c.id),
      contact.id,
    ]

    const projetMisAJour = await sauvegarderContactsProjet(projet.id, ids)

    if (!projetMisAJour) {
      console.error('Impossible de sauvegarder la liaison contact/projet.')
      return
    }

    setContactsProjet((current) => {
      const liste =
        Array.isArray(current)
          ? current
          : []

      if (
        liste.some(
          (item) =>
            String(item.id) ===
            String(contact.id)
        )
      ) {
        return liste
      }

      return [...liste, contact]
    })

    setAjoutContactOuvert(false)
  }

  async function delierContact(id) {
    const listeActuelle =
      Array.isArray(contactsProjet)
        ? contactsProjet
        : []

    const ids =
      listeActuelle
        .filter(
          (c) =>
            String(c.id) !== String(id)
        )
        .map((c) => c.id)

    const projetMisAJour = await sauvegarderContactsProjet(projet.id, ids)

    if (!projetMisAJour) {
      console.error('Impossible de sauvegarder la suppression de liaison contact/projet.')
      return
    }

    setContactsProjet((current) => {
      const liste =
        Array.isArray(current)
          ? current
          : []

      return liste.filter(
        (item) =>
          String(item.id) !== String(id)
      )
    })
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
  const contactsProjetListe =
    Array.isArray(contactsProjet)
      ? contactsProjet
      : []

  const tousContactsListe =
    Array.isArray(tousContacts)
      ? tousContacts
      : []

  const contactsDispo =
    tousContactsListe.filter(
      (c) =>
        !contactsProjetListe.some(
          (cp) => cp.id === c.id
        )
    )

  const completees = taches.filter((t) => t.statut === 'Terminée' || t.statut === 'Terminé' || t.completee).length
  const badge = badgeDeadline(projet.deadline)
  const etat = etatProjet(projet)
  const couleur = couleurEtat(projet)
  const impact = Number.isFinite(projet.impact) ? projet.impact : IMPACT_PAR_DEFAUT

  const progression = Number(projet.progression || 0)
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


  /* ==========================================================
     PROCHAINES ÉTAPES · BRAIN

     V1 :
     Brain produit des suggestions à partir du contexte réel
     du projet. Une suggestion reste virtuelle jusqu'au clic
     "Ajouter".
     ========================================================== */

  const tachesOuvertes =
    taches.filter((tache) => !(
      tache.traite === true ||
      tache.completee === true ||
      tache.statut === 'Terminée' ||
      tache.statut === 'Terminé'
    ))

  const textesTaches =
    new Set(
      taches.map((tache) =>
        String(
          tache.texte ||
          tache.titre ||
          ''
        )
          .trim()
          .toLowerCase()
      )
    )


  function suggestionsBrainProjet() {
    const suggestions = []

    const objectif =
      String(objectifs || '').trim()

    const description =
      String(projet?.description || '').trim()

    const progression =
      Number(projet?.progression || 0)

    const joursDeadline =
      joursRestantsLocal(
        projet?.deadline
      )


    if (!objectif) {
      suggestions.push({
        id: 'brain-objective',
        texte:
          'Définir clairement le résultat attendu de ce projet',
        raison:
          'Le projet n’a pas encore d’objectif explicite.',
      })
    }


    if (
      objectif &&
      tachesOuvertes.length === 0
    ) {
      suggestions.push({
        id: 'brain-first-action',
        texte:
          `Définir la prochaine action concrète pour : ${objectif}`,
        raison:
          'Aucune tâche ouverte ne traduit encore l’objectif en action.',
      })
    }


    if (
      joursDeadline !== null &&
      joursDeadline >= 0 &&
      joursDeadline <= 14
    ) {
      suggestions.push({
        id: 'brain-deadline',
        texte:
          'Sécuriser ce qui doit absolument être terminé avant l’échéance',
        raison:
          `L’échéance est dans ${joursDeadline} jour${joursDeadline > 1 ? 's' : ''}.`,
      })
    }


    if (
      progression >= 70 &&
      progression < 100
    ) {
      suggestions.push({
        id: 'brain-finish',
        texte:
          'Lister les derniers éléments nécessaires pour terminer le projet',
        raison:
          'Le projet est déjà bien avancé : Brain privilégie la finalisation.',
      })
    }


    if (
      contactsProjetListe.length === 0 &&
      /client|partenaire|prestataire|équipe|collab/i.test(
        `${objectif} ${description}`
      )
    ) {
      suggestions.push({
        id: 'brain-contact',
        texte:
          'Identifier la prochaine personne à impliquer dans le projet',
        raison:
          'Le projet semble dépendre d’une interaction extérieure.',
      })
    }


    if (
      documents.length === 0 &&
      /site|landing|offre|lancement|contenu|design|maquette/i.test(
        `${projet?.nom || ''} ${objectif} ${description}`
      )
    ) {
      suggestions.push({
        id: 'brain-resource',
        texte:
          'Rassembler les ressources nécessaires pour la prochaine étape',
        raison:
          'Aucune ressource n’est encore attachée au projet.',
      })
    }


    const uniques =
      suggestions.filter(
        (suggestion) =>
          !textesTaches.has(
            suggestion.texte
              .trim()
              .toLowerCase()
          )
      )

    return uniques.slice(0, 3)
  }


  const suggestionsBrain =
    suggestionsBrainProjet()


  async function ajouterTacheAuProjet(etapeId = null) {
    const texte = nouvelleTacheProjet.trim()

    if (
      !uid ||
      !projet?.id ||
      !texte ||
      ajoutTacheProjetEnCours
    ) {
      return
    }

    setAjoutTacheProjetEnCours(true)

    try {
      const cree =
        await sauvegarderIdee({
          utilisateur_id: uid,
          texte,
          type: 'Tâche',
          statut: 'Active',
          archive: false,
          traite: false,
          est_top3: false,
          date_creation:
            dateLocaleKey(),
        })

      const nouvelleIdee =
        Array.isArray(cree)
          ? cree[0]
          : cree

      if (!nouvelleIdee?.id) {
        throw new Error(
          'Création de la tâche impossible'
        )
      }

      /*
       * 1. L'objet central est lié au projet.
       */
      const lien =
        await lierIdeeEtSynchroniserProjet(
          nouvelleIdee.id,
          projet.id
        )

      if (!lien) {
        throw new Error(
          'Rattachement au projet impossible'
        )
      }

      /*
       * 2. Déterminer le jalon auquel appartient
       *    immédiatement la nouvelle action.
       *
       * Priorité :
       * - étape demandée explicitement ;
       * - étape actuellement en cours ;
       * - dernière étape terminée si le projet
       *   était déjà arrivé au bout ;
       * - première étape disponible en secours.
       */
      const etapeDemandee =
        etapeId
          ? etapesProjet.find(
              (etape) =>
                String(etape.id) ===
                String(etapeId)
            ) || null
          : null

      const etapeEnCours =
        etapesProjet.find(
          (etape) =>
            etape.statut === 'en_cours'
        ) || null

      const derniereEtapeTerminee =
        [...etapesProjet]
          .reverse()
          .find(
            (etape) =>
              etape.statut === 'terminee'
          ) || null

      const etapeCible =
        etapeDemandee ||
        etapeEnCours ||
        derniereEtapeTerminee ||
        etapesProjet[0] ||
        null

      /*
       * 3. Le rangement passe impérativement
       *    par le moteur central de progression.
       *
       * Une action Active dans une étape auparavant
       * terminée doit donc provoquer sa réouverture
       * et faire redescendre la progression.
       */
      if (etapeCible?.id) {
        const rangement =
          await rangerIdeeDansEtapeEtSynchroniserProjet(
            nouvelleIdee.id,
            projet.id,
            etapeCible.id
          )

        if (!rangement) {
          console.error(
            '[HB+] Nouvelle action créée mais rangement dans étape impossible'
          )
        }
      }


      setNouvelleTacheProjet('')

      /*
       * Recharge de la source de vérité.
       * chargerTaches() relance également
       * synchroniserProgressionProjet().
       */
      await chargerTaches()
    } catch (error) {
      console.error(
        '[HB+] Ajout tâche au projet :',
        error
      )
    } finally {
      setAjoutTacheProjetEnCours(false)
    }
  }


  async function accepterSuggestionBrain(suggestion) {
    if (!uid || !projet?.id || !suggestion?.texte) return

    setSuggestionEnCours(suggestion.id)

    try {
      /*
       * Création dans la Banque à idées.
       * Ce n'est PAS une tâche locale au projet.
       */
      const cree =
        await sauvegarderIdee({
          utilisateur_id: uid,
          texte: suggestion.texte,
          type: 'Tâche',
          statut: 'Active',
          archive: false,
          traite: false,
          est_top3: false,
          date_creation:
            dateLocaleKey(),
        })

      const nouvelleIdee =
        Array.isArray(cree)
          ? cree[0]
          : cree

      if (!nouvelleIdee?.id) {
        throw new Error(
          'Création de la tâche impossible'
        )
      }

      /*
       * Même objet central, simplement lié au projet.
       */
      const lien =
        await lierIdeeEtSynchroniserProjet(
          nouvelleIdee.id,
          projet.id
        )

      if (!lien) {
        throw new Error(
          'Rattachement au projet impossible'
        )
      }

      await chargerTaches()

    } catch (error) {
      console.error(
        '[HB+] Suggestion Brain → tâche :',
        error
      )
    } finally {
      setSuggestionEnCours(null)
    }
  }


  /* ==========================================================
     ACTIVITÉ RÉCENTE

     V1 sans nouvelle table :
     on agrège les événements que les données actuelles
     permettent de dater réellement.
     ========================================================== */

  function dateActivite(value) {
    if (!value) return null

    const date = new Date(value)

    return Number.isNaN(date.getTime())
      ? null
      : date
  }


  const activiteRecente = [

    ...documents.map((document) => ({
      id: `document-${document.id}`,
      type:
        document.type_fichier === 'lien'
          ? 'lien'
          : 'document',

      titre:
        document.type_fichier === 'lien'
          ? 'Lien ajouté'
          : 'Pièce jointe ajoutée',

      detail:
        document.nom_fichier ||
        document.nom ||
        'Ressource',

      date:
        dateActivite(
          document.created_at
        ),
    })),


    ...contactsProjetListe.map((contact) => ({
      id: `contact-${contact.id}`,
      type: 'contact',
      titre: 'Contact lié au projet',
      detail:
        `${contact.prenom || ''} ${contact.nom || ''}`.trim() ||
        'Contact',
      date:
        dateActivite(
          contact.updated_at ||
          contact.created_at
        ),
    })),


    ...taches
      .filter((tache) => (
        tache.traite === true ||
        tache.completee === true ||
        tache.statut === 'Terminée' ||
        tache.statut === 'Terminé'
      ))
      .map((tache) => ({
        id: `task-${tache.id}`,
        type: 'task',
        titre: 'Tâche terminée',
        detail:
          tache.texte ||
          tache.titre ||
          'Tâche',
        date:
          dateActivite(
            tache.updated_at ||
            tache.created_at ||
            tache.date_creation
          ),
          tache,
      })),

  ]
    .filter((item) => item.date)
    .sort(
      (a, b) =>
        b.date.getTime() -
        a.date.getTime()
    )
    .slice(0, 8)


  function formatActivite(date) {
    if (!date) return ''

    const now = new Date()

    const memeJour =
      date.toDateString() ===
      now.toDateString()

    if (memeJour) {
      return `Aujourd’hui · ${date.toLocaleTimeString(
        'fr-FR',
        {
          hour: '2-digit',
          minute: '2-digit',
        }
      )}`
    }

    return date.toLocaleDateString(
      'fr-FR',
      {
        day: 'numeric',
        month: 'short',
      }
    )
  }


  return (
    <div className={`hb-cockpit-shell ${couleur} hb-lift-in-down hb-project-visual-v2`}>
      <div className="hb-floor-inner hb-fiche-inner">

        <button
          className="hb-cockpit-remonter hb-project-v2-back"
          onClick={onRetour}
          type="button"
        >
          <span aria-hidden="true">←</span>
          Tous les projets
        </button>


        {/* ==================================================
            HERO
            ================================================== */}

        <section
          className="hb-project-v2-hero"
          data-tour="projet-header"
        >

          <div
            className="hb-project-v2-hero-orb hb-project-v2-hero-orb--one"
            aria-hidden="true"
          />

          <div
            className="hb-project-v2-hero-orb hb-project-v2-hero-orb--two"
            aria-hidden="true"
          />


          <div className="hb-project-v2-top">

            <span className="hb-project-v2-badge">
              PROJET
            </span>


            <div className="hb-project-v2-actions">

              <div className="hb-project-v2-team">

                <span className="hb-project-v2-action-label">
                  Équipe
                </span>

                <div className="hb-project-v2-avatars">

                  {contactsProjetListe.slice(0, 4).map((contact) => (
                    <button
                      key={contact.id}
                      type="button"
                      className="hb-project-v2-avatar"
                      title={`${contact.prenom || ''} ${contact.nom || ''}`.trim()}
                      onClick={() => setContactPopup(contact)}
                    >
                      {initiales(contact)}
                    </button>
                  ))}

                  {contactsProjetListe.length > 4 && (
                    <span className="hb-project-v2-avatar hb-project-v2-avatar-more">
                      +{contactsProjetListe.length - 4}
                    </span>
                  )}

                  <button
                    type="button"
                    className="hb-project-v2-avatar hb-project-v2-avatar-add"
                    onClick={() => setAjoutContactOuvert(true)}
                  >
                    +
                  </button>

                </div>

              </div>


              <button
                type="button"
                className="hb-project-v2-resource-button"
                onClick={() => setRessourcesPopup(true)}
                title="Pièces jointes"
                aria-label="Pièces jointes"
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M8.2 12.8l6.9-6.9a3.1 3.1 0 0 1 4.4 4.4l-8.4 8.4a5 5 0 0 1-7.1-7.1l8-8" />
                  <path d="M6.9 14.1l7.2-7.2a1.6 1.6 0 1 1 2.3 2.3l-7.2 7.2a2.4 2.4 0 0 1-3.4-3.4l6.8-6.8" />
                </svg>

                {documents.length > 0 && (
                  <strong>
                    {documents.length}
                  </strong>
                )}
              </button>


              <button
                type="button"
                className="hb-project-v2-edit-project"
                onClick={ouvrirEditionProjet}
                title="Modifier le projet"
                aria-label="Modifier le projet"
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" />
                  <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21H9.6v-.1A1.7 1.7 0 0 0 8.5 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3V9.6h.1A1.7 1.7 0 0 0 4.6 8.5a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3h4v.1A1.7 1.7 0 0 0 15.5 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.1.37.3.72.6 1 .3.28.68.42 1.1.4h.1v4h-.1a1.7 1.7 0 0 0-1.7.6Z" />
                </svg>
              </button>


              <button
                type="button"
                className="hb-project-v2-delete-project"
                onClick={supprimerProjetActuel}
                title="Supprimer le projet"
                aria-label="Supprimer le projet"
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M4 7h16" />
                  <path d="M9 7V4h6v3" />
                  <path d="M7 7l1 13h8l1-13" />
                  <path d="M10 11v5" />
                  <path d="M14 11v5" />
                </svg>
              </button>

            </div>

          </div>


          <div className="hb-project-v2-title">

            <span className="hb-project-v2-state">
              <i />
              {etat.label}
            </span>

            <h1>
              {projet.nom}
            </h1>

            <p>
              {projet.description ||
                'Donne une intention claire à ce projet pour toujours savoir pourquoi tu le fais avancer.'}
            </p>

          </div>


          <div className="hb-project-v2-hero-meta">

            <div>
              <small>STATUT</small>
              <strong>
                {projet.statut || 'En cours'}
              </strong>
            </div>

            <div>
              <small>ÉCHÉANCE</small>
              <strong>
                {projet.deadline
                  ? dateLocaleDepuisValeur(projet.deadline).toLocaleDateString(
                      'fr-FR',
                      {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      }
                    )
                  : 'Sans échéance'}
              </strong>
            </div>

            <div>
              <small>ÉTAPES</small>
              <strong>
                {completees}/{taches.length}
              </strong>
            </div>

          </div>

        </section>



        {/* ==================================================
            MÉTRIQUES
            ================================================== */}

        <section className="hb-project-v2-metrics">

          <div className="hb-project-v2-metric">
            <span>AVANCEMENT</span>

            <strong>
              {progression}%
            </strong>

            <div className="hb-project-v2-progress">
              <i
                style={{
                  width: `${progression}%`,
                }}
              />
            </div>
          </div>


          <div className="hb-project-v2-metric">
            <span>IMPACT</span>

            <strong>
              {impact}/5
            </strong>

            <ImpactSelect
              valeur={impact}
              onChange={changerImpact}
            />
          </div>


          <div className="hb-project-v2-metric">
            <span>PRIORITÉ</span>

            <div className="hb-project-v2-priority">
              {[1, 2, 3].map((item) => (
                <i
                  key={item}
                  className={
                    item <= Math.ceil(impact / 2)
                      ? 'is-active'
                      : ''
                  }
                />
              ))}
            </div>

            <small>
              selon l’impact actuel
            </small>
          </div>


          <div className="hb-project-v2-metric">
            <span>PROCHAIN JALON</span>

            <strong className="hb-project-v2-jalon">
              {badge?.label || 'À définir'}
            </strong>

            <small>
              {projet.deadline
                ? 'échéance projet'
                : 'aucune date posée'}
            </small>
          </div>

        </section>



        {/* ==================================================
            ROADMAP
            ================================================== */}

                {/* ==================================================
            ÉTAPES + ACTIVITÉ
            ================================================== */}

        <ProjectWorkspaceV2
          projet={projet}

          progression={progression}

          objectifs={objectifs}
          setObjectifs={setObjectifs}
          objectifEdition={objectifEdition}
          setObjectifEdition={setObjectifEdition}
          mettreAJourObjectifs={mettreAJourObjectifs}

          etapesProjet={etapesProjet}

          cheminBrain={cheminBrain}
          setCheminBrain={setCheminBrain}
          brainCheminCharge={brainCheminCharge}

          ajoutEtapeOuvert={ajoutEtapeOuvert}
          setAjoutEtapeOuvert={setAjoutEtapeOuvert}

          nouvelleEtape={nouvelleEtape}
          setNouvelleEtape={setNouvelleEtape}

          modifierTitreEtape={modifierTitreEtape}
          modifierDeadlineEtape={modifierDeadlineEtape}
          retirerEtape={retirerEtape}
          ajouterEtapeManuelle={ajouterEtapeManuelle}
          demanderCheminBrain={demanderCheminBrain}
          validerCheminBrain={validerCheminBrain}

          taches={taches}
          tacheEstTerminee={tacheEstTerminee}
          toggleTache={toggleTache}
          rangerTacheDansEtape={rangerTacheDansEtape}
          modifierTacheProjet={modifierTacheProjet}
          supprimerTacheProjet={supprimerTacheProjet}
          onOpenIdee={onOpenIdee}

          nouvelleTacheProjet={nouvelleTacheProjet}
          setNouvelleTacheProjet={setNouvelleTacheProjet}
          ajoutTacheProjetEnCours={ajoutTacheProjetEnCours}
          ajouterTacheAuProjet={ajouterTacheAuProjet}

          activiteRecente={activiteRecente}

          nouvelleNote={nouvelleNote}
          setNouvelleNote={setNouvelleNote}
          ajouterNote={ajouterNote}
          retirerNote={retirerNote}

          dateNote={dateNote}
          formatActivite={formatActivite}
        />


        {/*
          Ancien workspace conservé temporairement comme filet
          de sécurité pendant la validation de la nouvelle fiche.
        */}
        <div
          className="hb-project-v2-workspace-legacy"
        >

          <div className="hb-project-v2-workspace-main">

            <div className="hb-project-v2-main-grid">

          {/* ==================================================
              PROCHAINES ÉTAPES
              ================================================== */}

          <section
              className="hb-project-v2-card hb-project-actions-panel"
              data-tour="projet-taches"
            >

              <div className="hb-project-v2-section-head">

                <div>
                  <span>ACTIONS DU PROJET</span>

                  <h2>
                    Faire avancer le projet
                  </h2>

                  <p className="hb-project-actions-intro">
                    Organise les actions selon les étapes du chemin.
                  </p>
                </div>

                <small>
                  {taches.length}
                </small>

              </div>


              <div className="hb-project-action-create">

                <input
                  type="text"
                  value={nouvelleTacheProjet}
                  onChange={(event) =>
                    setNouvelleTacheProjet(
                      event.target.value
                    )
                  }
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter' &&
                      nouvelleTacheProjet.trim()
                    ) {
                      ajouterTacheAuProjet()
                    }
                  }}
                  placeholder="Ajouter une action à ce projet..."
                  disabled={ajoutTacheProjetEnCours}
                />

                <button
                  type="button"
                  onClick={ajouterTacheAuProjet}
                  disabled={
                    !nouvelleTacheProjet.trim() ||
                    ajoutTacheProjetEnCours
                  }
                >
                  {ajoutTacheProjetEnCours
                    ? 'Ajout...'
                    : '+ Ajouter'}
                </button>

              </div>


              <div className="hb-project-actions-list">

                {taches.length ? (

                  taches.map((tache) => {

                    const terminee =
                      tacheEstTerminee(tache)

                    const indexEtape =
                      etapesProjet.findIndex(
                        (etape) =>
                          String(etape.id) ===
                          String(tache.etape_id || '')
                      )

                    const etapeLiee =
                      indexEtape >= 0
                        ? etapesProjet[indexEtape]
                        : null

                    return (

                      <article
                        key={`project-action-${tache.id}`}
                        className={`hb-project-action-row ${
                          terminee ? 'is-done' : ''
                        } ${
                          !etapeLiee
                            ? 'is-unassigned'
                            : ''
                        }`}
                      >

                        <button
                          type="button"
                          className="hb-project-action-check"
                          onClick={() =>
                            toggleTache(tache)
                          }
                        >
                          {terminee ? '✓' : ''}
                        </button>


                        <button
                          type="button"
                          className="hb-project-action-content"
                          onClick={() =>
                            onOpenIdee?.(tache)
                          }
                        >

                          <strong>
                            {tache.texte ||
                              tache.titre ||
                              'Action'}
                          </strong>

                          <span>
                            {etapeLiee
                              ? `Étape ${String(
                                  indexEtape + 1
                                ).padStart(
                                  2,
                                  '0'
                                )} · ${etapeLiee.titre}`
                              : 'À organiser'}
                          </span>

                        </button>


                        <select
                          value={
                            tache.etape_id || ''
                          }
                          onChange={(event) =>
                            rangerTacheDansEtape(
                              tache,
                              event.target.value ||
                                null
                            )
                          }
                        >

                          <option value="">
                            À organiser
                          </option>

                          {etapesProjet.map(
                            (etape, index) => (
                              <option
                                key={etape.id}
                                value={etape.id}
                              >
                                {String(
                                  index + 1
                                ).padStart(
                                  2,
                                  '0'
                                )}
                                {' · '}
                                {etape.titre}
                              </option>
                            )
                          )}

                        </select>

                      </article>

                    )
                  })

                ) : (

                  <div className="hb-project-v2-empty">
                    Aucune action liée à ce projet.
                  </div>

                )}

              </div>

            </section>


            <section className="hb-project-v2-notes hb-project-history">

              <div className="hb-project-v2-section-head">

                <div>
                  <span>MÉMOIRE DU PROJET</span>

                  <h2>
                    Historique
                  </h2>

                  <p className="hb-project-actions-intro">
                    Notes, décisions et avancées au même endroit.
                  </p>
                </div>

                <small>
                  {notesProjet.length +
                    activiteRecente.length}
                </small>

              </div>


              <div className="hb-project-v2-note-input">

                <input
                  value={nouvelleNote}
                  onChange={(event) =>
                    setNouvelleNote(
                      event.target.value
                    )
                  }
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      ajouterNote()
                    }
                  }}
                  placeholder="Ajouter une note, une décision, un contexte..."
                />

                <button
                  type="button"
                  onClick={ajouterNote}
                  disabled={!nouvelleNote.trim()}
                >
                  Ajouter
                </button>

              </div>


              <div className="hb-project-history-list">

                {(() => {

                  const historique = [
                    ...activiteRecente.map(
                      (item) => ({
                        id: `activity-${item.id}`,
                        kind: 'activity',
                        date: item.date,
                        item,
                      })
                    ),

                    ...notesProjet.map(
                      (note) => ({
                        id: `note-${note.id}`,
                        kind: 'note',
                        date: note.created_at,
                        note,
                      })
                    ),
                  ].sort((a, b) => {

                    const aTime =
                      new Date(a.date || 0).getTime()

                    const bTime =
                      new Date(b.date || 0).getTime()

                    return (
                      (Number.isFinite(bTime)
                        ? bTime
                        : 0) -
                      (Number.isFinite(aTime)
                        ? aTime
                        : 0)
                    )
                  })


                  if (!historique.length) {
                    return (
                      <div className="hb-project-v2-empty">
                        L’historique du projet apparaîtra ici.
                      </div>
                    )
                  }


                  return historique.map(
                    (entry) => {

                      if (entry.kind === 'note') {

                        const note =
                          entry.note

                        return (
                          <article
                            key={entry.id}
                            className="hb-project-history-item is-note"
                          >

                            <div className="hb-project-history-marker">
                              N
                            </div>

                            <div className="hb-project-history-content">

                              <header>
                                <small>
                                  {dateNote(
                                    note.created_at
                                  )}
                                  {note.auteur_nom
                                    ? ` · ${note.auteur_nom}`
                                    : ''}
                                </small>

                                <button
                                  type="button"
                                  onClick={() =>
                                    retirerNote(note.id)
                                  }
                                >
                                  ×
                                </button>
                              </header>

                              <p>
                                {note.contenu}
                              </p>

                            </div>

                          </article>
                        )
                      }


                      const item =
                        entry.item

                      return (
                        <article
                          key={entry.id}
                          className="hb-project-history-item is-activity"
                        >

                          <div className="hb-project-history-marker">
                            {item.type === 'task'
                              ? '✓'
                              : '•'}
                          </div>

                          <div className="hb-project-history-content">

                            <strong>
                              {item.titre}
                            </strong>

                            {item.detail && (
                              <p>
                                {item.detail}
                              </p>
                            )}

                            <small>
                              {formatActivite(
                                item.date
                              )}
                            </small>

                            {item.type === 'task' &&
                              item.tache && (
                                <button
                                  type="button"
                                  className="hb-project-history-reactivate"
                                  onClick={() =>
                                    toggleTache(
                                      item.tache
                                    )
                                  }
                                >
                                  ↺ Réactiver
                                </button>
                              )}

                          </div>

                        </article>
                      )
                    }
                  )

                })()}

              </div>

            </section>

          </div>

        </div>


            <aside className="hb-project-v2-workspace-side">

<section className="hb-project-v2-roadmap">

          <div className="hb-project-v2-section-head hb-project-v2-roadmap-head">

            <div>

              <span>
                PROGRESSION
              </span>

              {!objectifEdition ? (

                <h2 className="hb-project-v2-roadmap-title">
                  Chemin du projet :
                  {' '}

                  <button
                    type="button"
                    className={`hb-project-v2-inline-objective ${
                      objectifs?.trim()
                        ? 'has-objective'
                        : 'is-empty'
                    }`}
                    onClick={() =>
                      setObjectifEdition(true)
                    }
                  >
                    {objectifs?.trim()
                      ? objectifs
                      : 'Ajouter un objectif'}
                  </button>
                </h2>

              ) : (

                <div className="hb-project-v2-inline-objective-editor">

                  <span className="hb-project-v2-inline-prefix">
                    Chemin du projet :
                  </span>

                  <input
                    autoFocus
                    value={objectifs}
                    onChange={(event) =>
                      mettreAJourObjectifs(
                        event.target.value
                      )
                    }
                    placeholder="Ton objectif..."
                    onKeyDown={(event) => {
                      if (
                        event.key === 'Enter' &&
                        objectifs?.trim()
                      ) {
                        setObjectifEdition(false)
                      }

                      if (event.key === 'Escape') {
                        setObjectifEdition(false)
                      }
                    }}
                  />

                  <button
                    type="button"
                    className="hb-project-v2-inline-objective-validate"
                    disabled={!objectifs?.trim()}
                    onClick={() =>
                      setObjectifEdition(false)
                    }
                  >
                    Valider
                  </button>

                </div>

              )}

            </div>

            <strong>
              {progression}%
            </strong>

          </div>


          <div className="hb-project-v2-roadmap-line">

            {etapesProjet.length && !cheminBrain ? (

              <>
                <div
                  className="hb-path-v4"
                  style={{
                    '--hb-path-count':
                      Math.max(
                        1,
                        etapesProjet.length
                      ),
                  }}
                >

                  <div className="hb-path-v4-track" />


                  {etapesProjet.map(
                    (etape, index) => {

                      const done =
                        etape.statut ===
                        'terminee'

                      const current =
                        etape.statut ===
                        'en_cours'

                      const actions =
                        tachesParEtape.get(
                          String(etape.id)
                        ) || []

                      const actionsTerminees =
                        actions.filter(
                          tacheEstTerminee
                        ).length

                      return (
                        <div
                          key={etape.id}
                          className={`hb-path-v4-step ${
                            done
                              ? 'is-done'
                              : current
                                ? 'is-current'
                                : ''
                          }`}
                        >

                          <button
                            type="button"
                            className="hb-path-v4-dot"
                            title="Statut calculé automatiquement à partir des actions"
                            disabled
                          >
                            {done
                              ? '✓'
                              : index + 1}
                          </button>


                          <div className="hb-path-v4-copy">

                            <strong>
                              {etape.titre}
                            </strong>


                            <small>
                              {current
                                ? 'TU ES ICI'
                                : done
                                  ? 'TERMINÉE'
                                  : 'À VENIR'}
                            </small>


                            {actions.length > 0 && (
                              <span>
                                {actionsTerminees}
                                /
                                {actions.length}
                                {' '}
                                action
                                {actions.length > 1
                                  ? 's'
                                  : ''}
                              </span>
                            )}

                          </div>


                          <button
                            type="button"
                            className="hb-path-v4-delete"
                            onClick={() =>
                              retirerEtape(
                                etape
                              )
                            }
                            aria-label={`Supprimer ${etape.titre}`}
                            title="Supprimer cette étape"
                          >
                            ×
                          </button>

                        </div>
                      )
                    }
                  )}

                </div>


                {suggestionsBrain.length > 0 && (
                  <div className="hb-project-roadmap-brain">

                    <div className="hb-project-roadmap-brain-head">
                      <span className="hb-project-v2-brain-mark">
                        ✦
                      </span>

                      <div>
                        <span>
                          BRAIN · SUGGESTIONS
                        </span>

                        <strong>
                          Pour faire avancer le projet
                        </strong>
                      </div>
                    </div>

                    <div className="hb-project-roadmap-brain-list">
                      {suggestionsBrain.map(
                        (suggestion) => (
                          <div
                            key={`roadmap-${suggestion.id}`}
                            className="hb-project-roadmap-brain-item"
                          >
                            <div>
                              <strong>
                                {suggestion.texte}
                              </strong>

                              <small>
                                {suggestion.raison}
                              </small>
                            </div>

                            <button
                              type="button"
                              disabled={
                                suggestionEnCours ===
                                suggestion.id
                              }
                              onClick={() =>
                                accepterSuggestionBrain(
                                  suggestion
                                )
                              }
                            >
                              {suggestionEnCours ===
                              suggestion.id
                                ? '…'
                                : '+ Ajouter'}
                            </button>
                          </div>
                        )
                      )}
                    </div>

                  </div>
                )}


                {!ajoutEtapeOuvert ? (

                  <>
                  <button
                    type="button"
                    className="hb-project-path-add"
                    onClick={() =>
                      setAjoutEtapeOuvert(true)
                    }
                  >
                    + Ajouter une étape
                  </button>

                    <button
                      type="button"
                      className="hb-project-path-add hb-project-path-brain-trigger"
                      disabled={brainCheminCharge}
                      onClick={demanderCheminBrain}
                    >
                      {brainCheminCharge
                        ? 'Brain réfléchit…'
                        : '✦ Brain me propose un nouveau chemin'}
                    </button>

                  </>
                ) : (

                  <div className="hb-project-path-add-form">

                    <input
                      autoFocus
                      value={nouvelleEtape}
                      onChange={(event) =>
                        setNouvelleEtape(
                          event.target.value
                        )
                      }
                      placeholder="Nouvelle étape..."
                      onKeyDown={(event) => {

                        if (event.key === 'Enter') {
                          ajouterEtapeManuelle()
                        }

                        if (event.key === 'Escape') {
                          setAjoutEtapeOuvert(false)
                          setNouvelleEtape('')
                        }

                      }}
                    />

                    <button
                      type="button"
                      disabled={!nouvelleEtape.trim()}
                      onClick={ajouterEtapeManuelle}
                    >
                      Ajouter
                    </button>

                  </div>

                )}

              </>

            ) : cheminBrain ? (

              <div className="hb-project-path-brain-preview">

                <span>
                  PROPOSITION DE BRAIN
                </span>


                {cheminBrain.resume && (
                  <p>
                    {cheminBrain.resume}
                  </p>
                )}


                <div className="hb-project-path-brain-list">

                  {cheminBrain.etapes.map(
                    (etape, index) => (

                      <div key={index}>

                        <b>
                          {String(index + 1).padStart(2, '0')}
                        </b>

                        <strong>
                          {etape.titre}
                        </strong>

                      </div>

                    )
                  )}

                </div>


                <small>
                  Rien ne change tant que tu n’as pas validé ce chemin.
                </small>


                <div className="hb-project-path-brain-actions">

                  <button
                    type="button"
                    className="is-secondary"
                    disabled={brainCheminCharge}
                    onClick={demanderCheminBrain}
                  >
                    {brainCheminCharge
                      ? 'Brain réfléchit…'
                      : 'Régénérer'}
                  </button>


                  <button
                    type="button"
                    className="is-primary"
                    onClick={validerCheminBrain}
                  >
                    Valider ce chemin
                  </button>

                </div>

              </div>

            ) : (

              <div className="hb-project-path-empty">

                <strong>
                  Ton chemin n’est pas encore défini.
                </strong>

                <p>
                  Construis-le toi-même ou demande à Brain
                  de te proposer les grandes étapes.
                </p>


                {!ajoutEtapeOuvert && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setAjoutEtapeOuvert(true)
                      }
                    >
                      + Ajouter une étape
                    </button>


                    <button
                      type="button"
                      className="is-brain"
                      disabled={brainCheminCharge}
                      onClick={demanderCheminBrain}
                    >
                      {brainCheminCharge
                        ? 'Brain réfléchit…'
                        : '✦ Brain me propose un chemin'}
                    </button>
                  </>
                )}


                {ajoutEtapeOuvert && (

                  <div className="hb-project-path-add-form">

                    <input
                      autoFocus
                      value={nouvelleEtape}
                      onChange={(event) =>
                        setNouvelleEtape(
                          event.target.value
                        )
                      }
                      placeholder="Première étape..."
                      onKeyDown={(event) => {

                        if (event.key === 'Enter') {
                          ajouterEtapeManuelle()
                        }

                        if (event.key === 'Escape') {
                          setAjoutEtapeOuvert(false)
                          setNouvelleEtape('')
                        }

                      }}
                    />

                    <button
                      type="button"
                      disabled={!nouvelleEtape.trim()}
                      onClick={ajouterEtapeManuelle}
                    >
                      Ajouter
                    </button>

                  </div>

                )}

              </div>

            )}

          </div>

        </section>

          </aside>

        </div>


      </div>

      {editionProjetOuverte && (

        <div
          className="hb-project-edit-backdrop"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              setEditionProjetOuverte(false)
            }
          }}
        >

          <section
            className="hb-project-edit-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Modifier le projet"
          >

            <header className="hb-project-edit-head">

              <div>
                <span>
                  PARAMÈTRES DU PROJET
                </span>

                <h2>
                  Modifier le projet
                </h2>

                <p>
                  Brain réanalysera le chemin si le contexte du projet change.
                </p>
              </div>


              <button
                type="button"
                className="hb-project-edit-close"
                onClick={() =>
                  setEditionProjetOuverte(false)
                }
              >
                ×
              </button>

            </header>


            <div className="hb-project-edit-form">

              <label>
                <span>Nom du projet</span>

                <input
                  type="text"
                  value={
                    brouillonEditionProjet.nom
                  }
                  onChange={(event) =>
                    setBrouillonEditionProjet(
                      (actuel) => ({
                        ...actuel,
                        nom:
                          event.target.value,
                      })
                    )
                  }
                />
              </label>


              <label className="is-full">
                <span>Description</span>

                <textarea
                  rows={3}
                  value={
                    brouillonEditionProjet.description
                  }
                  onChange={(event) =>
                    setBrouillonEditionProjet(
                      (actuel) => ({
                        ...actuel,
                        description:
                          event.target.value,
                      })
                    )
                  }
                />
              </label>


              <label className="is-full">
                <span>Objectif</span>

                <textarea
                  rows={2}
                  value={
                    brouillonEditionProjet.objectif
                  }
                  onChange={(event) =>
                    setBrouillonEditionProjet(
                      (actuel) => ({
                        ...actuel,
                        objectif:
                          event.target.value,
                      })
                    )
                  }
                />
              </label>


              <label>
                <span>Échéance</span>

                <input
                  type="date"
                  value={
                    brouillonEditionProjet.deadline
                  }
                  onChange={(event) =>
                    setBrouillonEditionProjet(
                      (actuel) => ({
                        ...actuel,
                        deadline:
                          event.target.value,
                      })
                    )
                  }
                />
              </label>


              <label>
                <span>Statut</span>

                <select
                  value={
                    brouillonEditionProjet.statut
                  }
                  onChange={(event) =>
                    setBrouillonEditionProjet(
                      (actuel) => ({
                        ...actuel,
                        statut:
                          event.target.value,
                      })
                    )
                  }
                >
                  <option value="En cours">
                    En cours
                  </option>

                  <option value="En attente">
                    En attente
                  </option>

                  <option value="Terminé">
                    Terminé
                  </option>
                </select>
              </label>


              <div className="hb-project-edit-impact is-full">

                <span>
                  Impact
                </span>

                <div>
                  {[1, 2, 3, 4, 5].map(
                    (niveau) => (

                      <button
                        type="button"
                        key={niveau}
                        className={
                          niveau <=
                          Number(
                            brouillonEditionProjet.impact
                          )
                            ? 'is-active'
                            : ''
                        }
                        onClick={() =>
                          setBrouillonEditionProjet(
                            (actuel) => ({
                              ...actuel,
                              impact:
                                niveau,
                            })
                          )
                        }
                      />

                    )
                  )}
                </div>

              </div>

            </div>


            <footer className="hb-project-edit-footer">

              <button
                type="button"
                className="is-secondary"
                onClick={() =>
                  setEditionProjetOuverte(false)
                }
              >
                Annuler
              </button>


              <button
                type="button"
                className="is-primary"
                disabled={
                  !brouillonEditionProjet.nom.trim() ||
                  sauvegardeProjetEnCours
                }
                onClick={
                  sauvegarderEditionProjet
                }
              >
                {sauvegardeProjetEnCours
                  ? 'Enregistrement…'
                  : 'Enregistrer'}
              </button>

            </footer>

          </section>

        </div>

      )}


      <style>{`
        .hb-project-v2-edit-project {
          display: grid;
          place-items: center;
          width: 36px;
          height: 36px;
          padding: 0;
          border: 1px solid rgba(255,255,255,.28);
          border-radius: 50%;
          background: rgba(255,255,255,.13);
          color: inherit;
          cursor: pointer;
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
        }

        .hb-project-v2-edit-project:hover {
          background: rgba(255,255,255,.22);
        }

        .hb-project-v2-edit-project svg {
          width: 17px;
          height: 17px;
          fill: none;
          stroke: currentColor;
          stroke-width: 1.6;
          stroke-linecap: round;
          stroke-linejoin: round;
        }

        .hb-project-edit-backdrop {
          position: fixed;
          inset: 0;
          z-index: 500;
          display: grid;
          place-items: center;
          padding: 22px;
          background: rgba(44,31,49,.22);
          backdrop-filter: blur(15px);
          -webkit-backdrop-filter: blur(15px);
        }

        .hb-project-edit-modal {
          width: min(650px, 95vw);
          max-height: 90vh;
          overflow-y: auto;
          padding: 25px;
          border: 1px solid rgba(166,80,195,.17);
          border-radius: 25px;
          background:
            linear-gradient(
              145deg,
              rgba(255,255,255,.91),
              rgba(249,242,252,.82)
            );
          box-shadow:
            0 35px 100px rgba(54,35,62,.22);
          backdrop-filter: blur(28px);
          -webkit-backdrop-filter: blur(28px);
        }

        .hb-project-edit-head {
          display: flex;
          justify-content: space-between;
          gap: 20px;
        }

        .hb-project-edit-head > div > span {
          color: #9d4aba;
          font-size: 8px;
          font-weight: 850;
          letter-spacing: .12em;
        }

        .hb-project-edit-head h2 {
          margin: 5px 0 0;
          color: #493c4d;
          font-size: 24px;
        }

        .hb-project-edit-head p {
          margin: 6px 0 0;
          color: rgba(73,60,77,.53);
          font-size: 10px;
        }

        .hb-project-edit-close {
          width: 34px;
          height: 34px;
          border: 0;
          border-radius: 11px;
          background: rgba(166,80,195,.08);
          color: #9343b1;
          font-size: 20px;
          cursor: pointer;
        }

        .hb-project-edit-form {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 13px;
          margin-top: 23px;
        }

        .hb-project-edit-form label {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }

        .hb-project-edit-form .is-full {
          grid-column: 1 / -1;
        }

        .hb-project-edit-form label > span,
        .hb-project-edit-impact > span {
          color: rgba(73,60,77,.57);
          font-size: 8px;
          font-weight: 800;
          letter-spacing: .08em;
          text-transform: uppercase;
        }

        .hb-project-edit-form input,
        .hb-project-edit-form textarea,
        .hb-project-edit-form select {
          width: 100%;
          box-sizing: border-box;
          padding: 11px 13px;
          border: 1px solid rgba(73,60,77,.09);
          border-radius: 12px;
          outline: 0;
          background: rgba(255,255,255,.68);
          color: #493c4d;
          font: inherit;
          font-size: 12px;
        }

        .hb-project-edit-form input:focus,
        .hb-project-edit-form textarea:focus,
        .hb-project-edit-form select:focus {
          border-color: rgba(166,80,195,.30);
          box-shadow: 0 0 0 3px rgba(166,80,195,.055);
        }

        .hb-project-edit-impact {
          display: flex;
          flex-direction: column;
          gap: 9px;
        }

        .hb-project-edit-impact > div {
          display: flex;
          gap: 9px;
        }

        .hb-project-edit-impact button {
          width: 14px;
          height: 14px;
          padding: 0;
          border: 1px solid rgba(166,80,195,.20);
          border-radius: 50%;
          background: rgba(166,80,195,.07);
          cursor: pointer;
        }

        .hb-project-edit-impact button.is-active {
          background: #a650c3;
          border-color: #a650c3;
          box-shadow: 0 0 0 3px rgba(166,80,195,.07);
        }

        .hb-project-edit-footer {
          display: flex;
          justify-content: flex-end;
          gap: 8px;
          margin-top: 24px;
          padding-top: 16px;
          border-top: 1px solid rgba(73,60,77,.07);
        }

        .hb-project-edit-footer button {
          min-height: 38px;
          padding: 0 15px;
          border-radius: 11px;
          font: inherit;
          font-size: 10px;
          font-weight: 750;
          cursor: pointer;
        }

        .hb-project-edit-footer .is-secondary {
          border: 1px solid rgba(73,60,77,.09);
          background: rgba(255,255,255,.65);
          color: #66566a;
        }

        .hb-project-edit-footer .is-primary {
          border: 0;
          background:
            linear-gradient(
              135deg,
              #b64d87,
              #984cb1
            );
          color: white;
        }

        .hb-project-edit-footer .is-primary:disabled {
          opacity: .45;
          cursor: default;
        }

        @media(max-width: 620px) {
          .hb-project-edit-form {
            grid-template-columns: 1fr;
          }

          .hb-project-edit-form .is-full {
            grid-column: auto;
          }
        }
      `}</style>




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


function projetNavigationStorageKey(userId) {
  return `hbplus_projet_navigation_${userId}`
}

function sauvegarderNavigationProjet(
  userId,
  projetId = null,
  ideeId = null
) {
  if (!userId) return

  try {
    if (!projetId) {
      localStorage.removeItem(
        projetNavigationStorageKey(userId)
      )
      return
    }

    localStorage.setItem(
      projetNavigationStorageKey(userId),
      JSON.stringify({
        projetId,
        ideeId: ideeId || null,
        updatedAt: new Date().toISOString(),
      })
    )
  } catch (error) {
    console.error(
      '[HB+] Sauvegarde navigation Projet :',
      error
    )
  }
}

export default function ProjetsPage({ user, projetOuvert, onNavigate }) {
  const [projets, setProjets] = useState([])
  const [contacts, setContacts] = useState([])
  const [objectifsEntreprise, setObjectifsEntreprise] = useState([])
  const [ideesParProjet] = useState({})
  const [, setChargement] = useState(true)
  const [initialisationTerminee, setInitialisationTerminee] = useState(false)
  const [projetSelectionne, setProjetSelectionne] = useState(projetOuvert || null)

  /*
   * Une tâche ouverte depuis un projet reste dans le contexte Projet.
   * On ne passe plus par la route "idees".
   */
  const [ideeProjetOuverte, setIdeeProjetOuverte] =
    useState(null)

  const [afficherFormulaire, setAfficherFormulaire] = useState(false)
  const [nouveauProjet, setNouveauProjet] = useState(() => {
    const brouillon =
      lireBrouillonNouveauProjet(user?.id)

    return brouillon
      ? {
          nom: brouillon.nom || '',
          description: brouillon.description || '',
          deadline: brouillon.deadline || '',
          impact:
            Number(brouillon.impact) ||
            IMPACT_PAR_DEFAUT,
        }
      : {
          nom: '',
          description: '',
          deadline: '',
          impact: IMPACT_PAR_DEFAUT,
        }
  })
  const [creation, setCreation] = useState(false)

  useEffect(() => {
    sauvegarderBrouillonNouveauProjet(
      user?.id,
      nouveauProjet
    )
  }, [user?.id, nouveauProjet])

  // ── Ascenseur bibliothèque ↔ projet. La fiche projet n'est PAS une route
  // du Router (qui ne connaît que decharge/idees/dashboard/projets/...) : elle
  // est rendue localement dès que projetSelectionne est posé. On garde une
  // ref sur le timer plutôt qu'une garde bloquante sur phaseAscenseur, pour
  // qu'un clic ne puisse jamais rester bloqué si une animation précédente
  // n'est pas allée à son terme (unmount, double-clic, etc.) : chaque appel
  // annule le timer en cours et reprogramme le sien, qui ramène toujours la
  // phase à 'idle'.
  const [, setPhaseAscenseur] = useState('idle')
  const timerAscenseur = useRef(null)

  useEffect(() => {
    chargerProjets()
    return () => { if (timerAscenseur.current) clearTimeout(timerAscenseur.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (
      !projetOuvert ||
      !initialisationTerminee
    ) {
      return
    }

    const idDemande =
      Number(projetOuvert?.id)

    const projetValide =
      projets.find(
        (item) =>
          Number(item?.id) === idDemande
      )

    /*
     * IMPORTANT :
     * Un objet "idée" ne doit jamais pouvoir être
     * interprété comme un projet.
     */
    if (!projetValide) {
      console.error(
        '[HB+] Objet rejeté : ce n’est pas un projet valide :',
        projetOuvert
      )

      setProjetSelectionne(null)
      setIdeeProjetOuverte(null)

      sauvegarderNavigationProjet(
        user?.id,
        null,
        null
      )

      /*
       * Le projet demandé n'existe pas dans la liste réelle.
       * On reste simplement sur la liste des projets.
       */
      return
    }

    setProjetSelectionne(
      projetValide
    )

    setIdeeProjetOuverte(null)

    sauvegarderNavigationProjet(
      user?.id,
      projetValide.id,
      null
    )

  }, [
    projetOuvert,
    projets,
    initialisationTerminee,
    user?.id,
  ])

  async function chargerProjets() {
    setChargement(true)

    const [
      data,
      contactsData,
      objectifsData,
    ] = await Promise.all([
      getProjets(user.id),
      getContacts(user.id),
      getObjectifsEntreprise(user.id),
    ])

    const liste = data || []

    setProjets(liste)
    setContacts(contactsData || [])
    setObjectifsEntreprise(objectifsData || [])

    /*
     * ========================================================
     * NAVIGATION ENTREPRISE / PROJET
     * ========================================================
     *
     * IMPORTANT :
     *
     * La restauration d'un projet après un vrai refresh
     * est déjà gérée par le Router via `projetOuvert`.
     *
     * Ici, lorsque `projetOuvert` est null, cela signifie
     * qu'on entre normalement dans "Mon entreprise".
     *
     * On NE restaure donc jamais le dernier projet
     * depuis le stockage local à cet endroit.
     *
     * Résultat :
     * - refresh dans un projet → projet restauré par Router ;
     * - retour sidebar Mon entreprise → vue entreprise ;
     * - aucun ancien projet ne ressuscite tout seul.
     */
    if (!projetOuvert) {
      setProjetSelectionne(null)
      setIdeeProjetOuverte(null)
    }

    setInitialisationTerminee(true)
  }

  useTempsReel(
    user?.id,
    () => {
      chargerProjets()
    },
    ['projets', 'idees', 'idees_projets']
  )

  function descendreDansProjet(projet) {
    const idDemande =
      Number(projet?.id)

    const projetValide =
      projets.find(
        (item) =>
          Number(item?.id) === idDemande
      )

    if (!projetValide) {
      console.error(
        '[HB+] Ouverture refusée : projet inexistant :',
        projet
      )

      return
    }

    if (timerAscenseur.current) {
      clearTimeout(
        timerAscenseur.current
      )
    }

    setPhaseAscenseur('descente')

    timerAscenseur.current =
      setTimeout(() => {
        setProjetSelectionne(
          projetValide
        )

        setIdeeProjetOuverte(null)

        sauvegarderNavigationProjet(
          user?.id,
          projetValide.id,
          null
        )

        onNavigate?.(
          'projets',
          projetValide
        )

        setPhaseAscenseur('idle')
        timerAscenseur.current =
          null

        window.scrollTo(0, 0)
      }, 320)
  }

  function remonterAuxProjets() {
    if (timerAscenseur.current) clearTimeout(timerAscenseur.current)

    setPhaseAscenseur('remontee')

    timerAscenseur.current = setTimeout(() => {
      setProjetSelectionne(null)
      setIdeeProjetOuverte(null)

      sauvegarderNavigationProjet(
        user?.id,
        null,
        null
      )

      onNavigate?.('projets')

      setPhaseAscenseur('idle')
      timerAscenseur.current = null
      window.scrollTo(0, 0)
    }, 320)
  }

  async function creerNouveauProjet() {
    const nom =
      nouveauProjet.nom.trim()

    if (!nom || creation) return

    setCreation(true)

    try {
      const payload = {
        utilisateur_id: user.id,
        nom,
        description:
          nouveauProjet.description?.trim() || '',
        emoji: '🎯',
        deadline:
          nouveauProjet.deadline || null,
        statut: 'En cours',
        progression: 0,
        archive: false,
        impact:
          Number(nouveauProjet.impact) ||
          IMPACT_PAR_DEFAUT,
      }

      console.log(
        '[HB+] Création projet :',
        payload
      )

      let cree

      try {
        cree =
          await creerProjet(payload)
      } catch (error) {
        /*
         * Compatibilité avec une ancienne base
         * sans colonne impact.
         */
        const message =
          String(
            error?.message ||
            error?.details ||
            ''
          ).toLowerCase()

        if (
          message.includes('impact') &&
          message.includes('column')
        ) {
          const sansImpact = {
            ...payload,
          }

          delete sansImpact.impact

          cree =
            await creerProjet(
              sansImpact
            )
        } else {
          throw error
        }
      }

      if (!cree?.id) {
        throw new Error(
          'Supabase n’a retourné aucun projet.'
        )
      }

      await chargerProjets()

      setNouveauProjet({
        nom: '',
        description: '',
        deadline: '',
        impact:
          IMPACT_PAR_DEFAUT,
      })

      setAfficherFormulaire(false)

      console.log(
        '[HB+] Création terminée :',
        cree.id
      )

    } catch (error) {
      console.error(
        '[HB+] Création projet impossible :',
        error
      )

      if (
        error?.message !==
        'HB_DEMO_PROJECT_LIMIT'
      ) {
        window.alert(
          `Impossible de créer le projet.

${error?.message || 'Erreur inconnue'}`
        )
      }

    } finally {
      setCreation(false)
    }
  }

  if (!initialisationTerminee) {
    return (
      <div
        style={{
          minHeight: '100svh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div className="hb-brain-loader" />
      </div>
    )
  }

  if (
    projetSelectionne &&
    ideeProjetOuverte
  ) {
    return (
      <>
        <style>{CSS}</style>

        <FicheIdeeHB
          user={user}
          ideeInitiale={ideeProjetOuverte}
          projets={projets}

          onBack={async () => {
            setIdeeProjetOuverte(null)

            sauvegarderNavigationProjet(
              user?.id,
              projetSelectionne?.id,
              null
            )

            await chargerProjets()
          }}

          onUpdated={(updated) => {
            setIdeeProjetOuverte(updated)
          }}

          onDeleted={async () => {
            setIdeeProjetOuverte(null)

            sauvegarderNavigationProjet(
              user?.id,
              projetSelectionne?.id,
              null
            )

            await chargerProjets()
          }}
        />
      </>
    )
  }

  if (projetSelectionne) {
    return (
      <>
        <style>{CSS}</style>

        <ProjetDetail
          projet={projetSelectionne}
          user={user}
          onRetour={remonterAuxProjets}
          onMiseAJour={chargerProjets}
          onOpenIdee={(idee) => {
            setIdeeProjetOuverte(idee)

            sauvegarderNavigationProjet(
              user?.id,
              projetSelectionne.id,
              idee.id
            )
          }}
        />
      </>
    )
  }

  const projetsActifs = projets.filter((p) => !p.archive && p.statut !== 'Terminé')

  const avecScore = projetsActifs.map((p) => {
    const nbIdees = ideesParProjet[p.id] || 0
    return { ...p, nbIdees, score: scoreProjet(p, nbIdees) }
  })

  return (
    <div className="hb-root">
      <style>{CSS}</style>

      <MonEntreprisePage
        user={user}

        entreprise={{
          nom:
            user?.user_metadata?.nom_entreprise?.trim() ||
            'Mon entreprise',
        }}

        projets={avecScore}

        onNavigate={onNavigate}

        objectifs={objectifsEntreprise}

        contacts={contacts}

        onOpenProject={
          descendreDansProjet
        }

        onCreateProject={() =>
          setAfficherFormulaire(true)
        }

        onOpenGoals={() => {}}

        onGoalsChanged={chargerProjets}
      />

      {/* ── Création d'un projet ── */}
      {afficherFormulaire && (
        <div
          className="hb-overlay"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              setAfficherFormulaire(false)
            }
          }}
        >
          <div
            className="hb-popup hb-project-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Créer un nouveau projet"
          >
            <div className="hb-popup-header">
              <div>
                <p className="hb-kicker">
                  Création
                </p>

                <h2>
                  Nouveau projet
                </h2>
              </div>

              <button
                className="hb-popup-close"
                onClick={() =>
                  setAfficherFormulaire(false)
                }
                type="button"
                aria-label="Fermer"
              >
                ×
              </button>
            </div>

            <div className="hb-popup-body">
              <div className="hb-field">
                <label className="hb-field-label">
                  Nom du projet
                </label>

                <input
                  className="hb-field-input"
                  value={nouveauProjet.nom}
                  onChange={(event) =>
                    setNouveauProjet(
                      (current) => ({
                        ...current,
                        nom:
                          event.target.value,
                      })
                    )
                  }
                  placeholder="Ex : Lancer HB+"
                  autoFocus
                />
              </div>

              <div className="hb-field">
                <label className="hb-field-label">
                  Description
                </label>

                <textarea
                  className="hb-field-textarea"
                  value={
                    nouveauProjet.description
                  }
                  onChange={(event) =>
                    setNouveauProjet(
                      (current) => ({
                        ...current,
                        description:
                          event.target.value,
                      })
                    )
                  }
                  placeholder="Objectif, contexte, intention..."
                  rows={3}
                />
              </div>

              <div className="hb-field">
                <label className="hb-field-label">
                  Deadline
                </label>

                <input
                  className="hb-field-input"
                  type="date"
                  value={
                    nouveauProjet.deadline
                  }
                  onChange={(event) =>
                    setNouveauProjet(
                      (current) => ({
                        ...current,
                        deadline:
                          event.target.value,
                      })
                    )
                  }
                />
              </div>

              <div className="hb-field">
                <label className="hb-field-label">
                  Impact (1-5)
                </label>

                <ImpactSelect
                  valeur={
                    nouveauProjet.impact
                  }
                  onChange={(valeur) =>
                    setNouveauProjet(
                      (current) => ({
                        ...current,
                        impact: valeur,
                      })
                    )
                  }
                />
              </div>
            </div>

            <div className="hb-popup-footer">
              <Button
                variant="ghost"
                onClick={() =>
                  setAfficherFormulaire(false)
                }
              >
                Annuler
              </Button>

              <Button
                variant="primary"
                onClick={creerNouveauProjet}
                disabled={
                  !nouveauProjet.nom.trim() ||
                  creation
                }
              >
                {creation
                  ? 'Création...'
                  : 'Créer le projet'}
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


/* ============================================================
   HB+ - FICHE PROJET VISUELLE V2
   Prototype carte visuelle
   ============================================================ */

.hb-project-visual-v2 {
  background:
    radial-gradient(
      circle at 50% -20%,
      rgba(190, 115, 220, .07),
      transparent 36%
    ),
    #fbfafc;
}

.hb-project-visual-v2 .hb-fiche-inner {
  max-width: 1220px;
}


/* RETOUR */

.hb-project-v2-back {
  margin-bottom: 18px !important;
}


/* ============================================================
   HERO
   ============================================================ */

.hb-project-v2-hero {
  position: relative;

  overflow: hidden;

  min-height: 310px;

  padding:
    27px 32px 30px;

  border-radius: 24px 24px 0 0;

  color: white;

  background:
    linear-gradient(
      135deg,
      #AA3BFF 0%,
      #8B35E8 50%,
      #6F27C9 100%
    );

  box-shadow:
    0 22px 60px
    rgba(92, 39, 150, .16);
}

.hb-project-v2-hero::after {
  content: "";

  position: absolute;

  inset: 0;

  opacity: .18;

  background:
    repeating-linear-gradient(
      130deg,
      transparent 0,
      transparent 44px,
      rgba(255,255,255,.055) 45px,
      transparent 46px
    );

  pointer-events: none;
}

.hb-project-v2-hero-orb {
  position: absolute;

  border-radius: 50%;

  border:
    1px solid rgba(255,255,255,.14);

  pointer-events: none;
}

.hb-project-v2-hero-orb--one {
  width: 220px;
  height: 220px;

  right: 7%;
  top: 12%;
}

.hb-project-v2-hero-orb--two {
  width: 100px;
  height: 100px;

  right: 21%;
  top: -30px;
}


/* TOP */

.hb-project-v2-top {
  position: relative;
  z-index: 2;

  display: flex;
  align-items: flex-start;
  justify-content: space-between;

  gap: 20px;
}

.hb-project-v2-badge {
  display: inline-flex;

  padding: 6px 9px;

  border:
    1px solid rgba(255,255,255,.18);

  border-radius: 8px;

  background:
    rgba(255,255,255,.12);

  font-size: 8px;
  font-weight: 800;

  letter-spacing: .1em;

  backdrop-filter: blur(10px);
}


.hb-project-v2-actions {
  display: flex;
  align-items: center;

  gap: 16px;
}

.hb-project-v2-action-label {
  display: block;

  margin-bottom: 5px;

  color:
    rgba(255,255,255,.6);

  font-size: 7px;

  text-transform: uppercase;
}

.hb-project-v2-avatars {
  display: flex;
}

.hb-project-v2-avatar {
  display: grid;
  place-items: center;

  width: 31px;
  height: 31px;

  margin-left: -5px;

  border:
    2px solid rgba(255,255,255,.82);

  border-radius: 50%;

  background:
    rgba(255,255,255,.87);

  color: #7e438d;

  font-size: 8px;
  font-weight: 800;

  cursor: pointer;
}

.hb-project-v2-avatar:first-child {
  margin-left: 0;
}

.hb-project-v2-avatar-add,
.hb-project-v2-avatar-more {
  background:
    rgba(255,255,255,.17);

  color: white;
}


.hb-project-v2-resource-button {
  display: inline-flex;
  align-items: center;

  gap: 7px;

  padding: 9px 11px;

  border:
    1px solid rgba(255,255,255,.18);

  border-radius: 10px;

  background:
    rgba(255,255,255,.11);

  color: white;

  font-size: 8px;
  font-weight: 650;

  cursor: pointer;

  backdrop-filter: blur(10px);
}

.hb-project-v2-resource-button strong {
  display: grid;
  place-items: center;

  min-width: 18px;
  height: 18px;

  padding: 0 4px;

  border-radius: 99px;

  background:
    rgba(255,255,255,.16);

  font-size: 7px;
}


/* TITRE */

.hb-project-v2-title {
  position: relative;
  z-index: 2;

  max-width: 700px;

  margin-top: 56px;
}

.hb-project-v2-state {
  display: inline-flex;
  align-items: center;

  gap: 6px;

  margin-bottom: 9px;

  color:
    rgba(255,255,255,.72);

  font-size: 8px;
  font-weight: 650;

  text-transform: uppercase;

  letter-spacing: .08em;
}

.hb-project-v2-state i {
  width: 6px;
  height: 6px;

  border-radius: 50%;

  background: white;
}

.hb-project-v2-title h1 {
  margin: 0;

  color: white;

  font-size:
    clamp(29px, 3vw, 43px);

  font-weight: 620;

  letter-spacing: -.045em;
}

.hb-project-v2-title p {
  max-width: 630px;

  margin: 11px 0 0;

  color:
    rgba(255,255,255,.78);

  font-size: 11px;
  line-height: 1.65;
}


/* HERO META */

.hb-project-v2-hero-meta {
  position: relative;
  z-index: 2;

  display: flex;

  gap: 38px;

  margin-top: 29px;
}

.hb-project-v2-hero-meta div {
  display: flex;
  flex-direction: column;

  gap: 3px;
}

.hb-project-v2-hero-meta small {
  color:
    rgba(255,255,255,.5);

  font-size: 6px;
  font-weight: 800;

  letter-spacing: .09em;
}

.hb-project-v2-hero-meta strong {
  color: white;

  font-size: 9px;
  font-weight: 650;
}


/* ============================================================
   MÉTRIQUES
   ============================================================ */

.hb-project-v2-metrics {
  display: grid;

  grid-template-columns:
    repeat(4, 1fr);

  overflow: hidden;

  margin-bottom: 18px;

  border:
    1px solid rgba(76, 55, 86, .07);

  border-top: 0;

  border-radius:
    0 0 18px 18px;

  background:
    rgba(255,255,255,.9);
}

.hb-project-v2-metric {
  min-height: 115px;

  padding: 20px 22px;
}

.hb-project-v2-metric +
.hb-project-v2-metric {
  border-left:
    1px solid rgba(76,55,86,.065);
}

.hb-project-v2-metric > span {
  display: block;

  color:
    rgba(67,54,72,.38);

  font-size: 6.5px;
  font-weight: 800;

  letter-spacing: .09em;
}

.hb-project-v2-metric > strong {
  display: block;

  margin-top: 9px;

  color: #60324f;

  font-size: 25px;
  font-weight: 600;

  letter-spacing: -.04em;
}

.hb-project-v2-progress {
  height: 4px;

  margin-top: 13px;

  overflow: hidden;

  border-radius: 99px;

  background:
    rgba(184,87,146,.08);
}

.hb-project-v2-progress i {
  display: block;

  height: 100%;

  border-radius: inherit;

  background:
    linear-gradient(
      90deg,
      #a74d8b,
      #d06d9c
    );
}

.hb-project-v2-priority {
  display: flex;

  gap: 7px;

  margin-top: 17px;
}

.hb-project-v2-priority i {
  width: 10px;
  height: 10px;

  border-radius: 50%;

  background:
    rgba(187,85,147,.10);
}

.hb-project-v2-priority i.is-active {
  background: #b7508b;
}

.hb-project-v2-metric small {
  display: block;

  margin-top: 8px;

  color:
    rgba(67,54,72,.36);

  font-size: 7px;
}

.hb-project-v2-jalon {
  font-size:
    15px !important;
}


/* ============================================================
   ROADMAP
   ============================================================ */

.hb-project-v2-roadmap,
.hb-project-v2-card,
.hb-project-v2-resource-card,
.hb-project-v2-notes {
  border:
    1px solid rgba(76,55,86,.07);

  border-radius: 17px;

  background:
    rgba(255,255,255,.88);

  box-shadow:
    0 10px 35px
    rgba(48,34,55,.025);
}

.hb-project-v2-roadmap {
  padding: 24px 27px;

  margin-bottom: 16px;
}

.hb-project-v2-section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;

  gap: 20px;
}

.hb-project-v2-section-head span {
  display: block;

  margin-bottom: 4px;

  color:
    rgba(74,59,79,.36);

  font-size: 6.5px;
  font-weight: 800;

  letter-spacing: .1em;
}

.hb-project-v2-section-head h2 {
  margin: 0;

  color: #45384a;

  font-size: 15px;
  font-weight: 620;
}

.hb-project-v2-section-head > strong,
.hb-project-v2-section-head > small {
  color: #aa4d87;

  font-size: 9px;
  font-weight: 750;
}

.hb-project-v2-roadmap-line {
  display: grid;

  grid-template-columns:
    repeat(6, 1fr);

  margin-top: 26px;
}

.hb-project-v2-roadmap-step {
  position: relative;

  text-align: center;
}

.hb-project-v2-roadmap-step::before {
  content: "";

  position: absolute;

  top: 14px;
  left: 0;
  right: 0;

  height: 1px;

  background:
    rgba(83,65,89,.08);
}

.hb-project-v2-roadmap-step:first-child::before {
  left: 50%;
}

.hb-project-v2-roadmap-step:last-child::before {
  right: 50%;
}

.hb-project-v2-roadmap-dot {
  position: relative;
  z-index: 2;

  display: grid;
  place-items: center;

  width: 29px;
  height: 29px;

  margin: 0 auto 9px;

  border:
    1px solid rgba(86,66,92,.10);

  border-radius: 50%;

  background: #f8f5f8;

  color:
    rgba(72,56,77,.4);

  font-size: 7px;
}

.hb-project-v2-roadmap-step.is-done
.hb-project-v2-roadmap-dot {
  background: #b84f88;

  color: white;
}

.hb-project-v2-roadmap-step.is-current
.hb-project-v2-roadmap-dot {
  border-color: #bd568d;

  background:
    rgba(189,86,141,.09);

  color: #ad4b82;

  box-shadow:
    0 0 0 4px
    rgba(189,86,141,.06);
}

.hb-project-v2-roadmap-step strong {
  display: block;

  color:
    rgba(64,52,69,.72);

  font-size: 7px;
  font-weight: 650;
}

.hb-project-v2-roadmap-step small {
  display: block;

  margin-top: 4px;

  color: #ae4e84;

  font-size: 6px;
}


/* ============================================================
   2 COLONNES
   ============================================================ */

.hb-project-v2-main-grid {
  display: grid;

  grid-template-columns:
    1fr 1fr;

  gap: 16px;

  margin-bottom: 16px;
}

.hb-project-v2-card {
  min-height: 280px;

  padding: 24px 26px;
}


/* TÂCHES */

.hb-project-v2-task-list,
.hb-project-v2-activity {
  margin-top: 18px;
}

.hb-project-v2-task {
  display: grid;

  grid-template-columns:
    27px minmax(0,1fr);

  align-items: center;

  gap: 10px;

  padding: 10px 0;

  border-top:
    1px solid rgba(71,57,76,.055);
}

.hb-project-v2-task-check {
  display: grid;
  place-items: center;

  width: 20px;
  height: 20px;

  border:
    1px solid rgba(184,78,135,.20);

  border-radius: 50%;

  color: #b64e86;

  font-size: 8px;
}

.hb-project-v2-task.is-done
.hb-project-v2-task-check {
  background: #b74d86;

  color: white;
}

.hb-project-v2-task strong,
.hb-project-v2-activity-row strong {
  display: block;

  color: #4a3e4d;

  font-size: 9px;
  font-weight: 650;
}

.hb-project-v2-task small,
.hb-project-v2-activity-row small {
  display: block;

  margin-top: 3px;

  color:
    rgba(64,52,69,.37);

  font-size: 7px;
}


/* ACTIVITY */

.hb-project-v2-activity-row {
  display: grid;

  grid-template-columns:
    8px minmax(0,1fr);

  gap: 10px;

  padding: 10px 0;

  border-top:
    1px solid rgba(71,57,76,.055);
}

.hb-project-v2-activity-row > span {
  width: 6px;
  height: 6px;

  margin-top: 4px;

  border-radius: 50%;

  background: #b85188;
}


/* ============================================================
   RESSOURCES 3 COLONNES
   ============================================================ */

.hb-project-v2-resources {
  display: grid;

  grid-template-columns:
    repeat(3, 1fr);

  gap: 16px;

  margin-bottom: 16px;
}

.hb-project-v2-resource-card {
  min-width: 0;

  padding: 23px 24px;
}

.hb-project-v2-resource-icon {
  display: grid;
  place-items: center;

  width: 29px;
  height: 29px;

  margin-bottom: 13px;

  border-radius: 9px;

  background:
    rgba(185,79,137,.07);

  color: #aa4b82;
}

.hb-project-v2-resource-card > span,
.hb-project-v2-resource-head span {
  color:
    rgba(69,55,74,.36);

  font-size: 6.5px;
  font-weight: 800;

  letter-spacing: .09em;
}

.hb-project-v2-resource-card h3 {
  margin:
    5px 0 15px;

  color: #493d4c;

  font-size: 11px;
  font-weight: 650;
}

.hb-project-v2-resource-card textarea {
  width: 100%;

  min-height: 105px;

  box-sizing: border-box;

  resize: vertical;

  padding: 11px;

  border:
    1px solid rgba(75,58,80,.07);

  border-radius: 10px;

  outline: none;

  background:
    rgba(249,247,250,.8);

  color: #4b3e4e;

  font: inherit;

  font-size: 8px;

  line-height: 1.55;
}

.hb-project-v2-resource-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;

  gap: 12px;
}

.hb-project-v2-resource-head button,
.hb-project-v2-resource-add,
.hb-project-v2-see-resources {
  padding: 0;

  border: 0;

  background: transparent;

  color: #aa4e84;

  font-size: 8px;
  font-weight: 700;

  cursor: pointer;
}


/* CONTACTS */

.hb-project-v2-contact-list {
  display: flex;
  flex-direction: column;
}

.hb-project-v2-contact {
  display: grid;

  grid-template-columns:
    28px 1fr;

  align-items: center;

  gap: 9px;

  width: 100%;

  padding: 8px 0;

  border: 0;
  border-top:
    1px solid rgba(71,57,76,.05);

  background: transparent;

  text-align: left;

  cursor: pointer;
}

.hb-project-v2-contact > span,
.hb-project-v2-contact-picker button > span {
  display: grid;
  place-items: center;

  width: 25px;
  height: 25px;

  border-radius: 50%;

  background:
    rgba(181,76,132,.08);

  color: #a74b80;

  font-size: 7px;
  font-weight: 750;
}

.hb-project-v2-contact strong {
  display: block;

  color: #4c404f;

  font-size: 8px;
}

.hb-project-v2-contact small {
  display: block;

  margin-top: 2px;

  color:
    rgba(69,56,74,.36);

  font-size: 6px;
}

.hb-project-v2-contact-picker {
  display: flex;
  flex-direction: column;

  gap: 4px;

  margin-bottom: 12px;
}

.hb-project-v2-contact-picker button {
  display: flex;
  align-items: center;

  gap: 8px;

  padding: 7px;

  border: 0;
  border-radius: 8px;

  background:
    rgba(180,79,136,.04);

  color: #594b5d;

  font-size: 8px;

  cursor: pointer;
}


/* DOCUMENTS */

.hb-project-v2-document {
  display: grid;

  grid-template-columns:
    31px minmax(0,1fr);

  align-items: center;

  gap: 9px;

  width: 100%;

  padding: 8px 0;

  border: 0;
  border-top:
    1px solid rgba(71,57,76,.05);

  background: transparent;

  text-align: left;

  cursor: pointer;
}

.hb-project-v2-document > span {
  display: grid;
  place-items: center;

  width: 27px;
  height: 27px;

  border-radius: 7px;

  background:
    rgba(180,79,136,.07);

  color: #a84c81;

  font-size: 6px;
  font-weight: 800;
}

.hb-project-v2-document strong {
  display: block;

  overflow: hidden;

  color: #4b3f4e;

  font-size: 8px;

  text-overflow: ellipsis;
  white-space: nowrap;
}

.hb-project-v2-document small {
  display: block;

  margin-top: 2px;

  color:
    rgba(69,56,74,.35);

  font-size: 6px;
}

.hb-project-v2-see-resources {
  margin-top: 12px;
}


/* ============================================================
   NOTES
   ============================================================ */

.hb-project-v2-notes {
  padding: 24px 26px;

  margin-bottom: 50px;
}

.hb-project-v2-note-input {
  display: grid;

  grid-template-columns:
    minmax(0,1fr) auto;

  gap: 8px;

  margin-top: 17px;
}

.hb-project-v2-note-input input {
  min-width: 0;

  padding: 10px 12px;

  border:
    1px solid rgba(75,58,80,.075);

  border-radius: 10px;

  outline: none;

  background: #faf8fa;

  color: #4b3e4e;

  font: inherit;

  font-size: 8px;
}

.hb-project-v2-note-input button {
  padding:
    8px 12px;

  border: 0;
  border-radius: 9px;

  background: #ae4f85;

  color: white;

  font-size: 8px;
  font-weight: 700;

  cursor: pointer;
}

.hb-project-v2-notes-list {
  display: grid;

  grid-template-columns:
    repeat(2, 1fr);

  gap: 9px;

  margin-top: 16px;
}

.hb-project-v2-note {
  padding: 12px;

  border:
    1px solid rgba(75,58,80,.06);

  border-radius: 10px;

  background:
    rgba(250,248,250,.65);
}

.hb-project-v2-note header {
  display: flex;
  justify-content: space-between;

  gap: 10px;
}

.hb-project-v2-note header small {
  color:
    rgba(67,54,72,.35);

  font-size: 6px;
}

.hb-project-v2-note header button {
  border: 0;

  background: transparent;

  color:
    rgba(67,54,72,.3);

  cursor: pointer;
}

.hb-project-v2-note p {
  margin: 8px 0 0;

  color: #554757;

  font-size: 8px;
  line-height: 1.55;
}

.hb-project-v2-empty {
  padding: 20px 0;

  color:
    rgba(70,57,75,.4);

  font-size: 8px;
}


/* ============================================================
   RESPONSIVE
   ============================================================ */

@media(max-width:900px) {

  .hb-project-v2-metrics {
    grid-template-columns:
      repeat(2,1fr);
  }

  .hb-project-v2-metric:nth-child(3) {
    border-left: 0;
    border-top:
      1px solid rgba(76,55,86,.065);
  }

  .hb-project-v2-metric:nth-child(4) {
    border-top:
      1px solid rgba(76,55,86,.065);
  }

  .hb-project-v2-main-grid,
  .hb-project-v2-resources {
    grid-template-columns:
      1fr;
  }

  .hb-project-v2-roadmap-line {
    overflow-x: auto;

    grid-template-columns:
      repeat(6,130px);
  }
}


@media(max-width:650px) {

  .hb-project-v2-hero {
    padding: 23px 20px;
  }

  .hb-project-v2-top {
    flex-direction: column;
  }

  .hb-project-v2-actions {
    width: 100%;

    justify-content:
      space-between;
  }

  .hb-project-v2-title {
    margin-top: 35px;
  }

  .hb-project-v2-hero-meta {
    flex-wrap: wrap;

    gap: 18px;
  }

  .hb-project-v2-metrics {
    grid-template-columns: 1fr;
  }

  .hb-project-v2-metric +
  .hb-project-v2-metric {
    border-left: 0;

    border-top:
      1px solid rgba(76,55,86,.065);
  }

  .hb-project-v2-notes-list {
    grid-template-columns: 1fr;
  }
}



/* ============================================================
   HB+ - METRICS BANDEAU CHEVAUCHEMENT
   ============================================================ */

.hb-project-v2-hero {
  margin-bottom: 0 !important;
  padding-bottom: 72px !important;
}


/* BANDEAU */

.hb-project-v2-metrics {
  position: relative !important;
  z-index: 20 !important;

  width:
    calc(100% - 72px) !important;

  max-width:
    1040px !important;

  margin:
    -46px auto 24px !important;

  display: grid !important;

  grid-template-columns:
    repeat(4, minmax(0, 1fr)) !important;

  overflow: hidden !important;

  border:
    1px solid rgba(76, 55, 86, .08) !important;

  border-radius:
    16px !important;

  background:
    rgba(255, 255, 255, .94) !important;

  box-shadow:
    0 18px 45px
    rgba(62, 42, 70, .10) !important;

  backdrop-filter:
    blur(18px) !important;
}


/* UNE CELLULE */

.hb-project-v2-metric {
  position: relative;

  min-height:
    82px !important;

  padding:
    15px 18px !important;

  display: flex !important;

  flex-direction: column !important;

  justify-content: center !important;

  background:
    transparent !important;
}


.hb-project-v2-metric +
.hb-project-v2-metric {
  border-left:
    1px solid rgba(76, 55, 86, .065) !important;
}


/* LABEL */

.hb-project-v2-metric > span {
  margin: 0 0 6px !important;

  color:
    rgba(67, 54, 72, .38) !important;

  font-size:
    6.5px !important;

  font-weight:
    800 !important;

  letter-spacing:
    .09em !important;
}


/* VALEUR */

.hb-project-v2-metric > strong {
  margin: 0 !important;

  color:
    #4f3b50 !important;

  font-size:
    18px !important;

  font-weight:
    650 !important;

  line-height:
    1.1 !important;
}


/* AVANCEMENT */

.hb-project-v2-progress {
  height:
    3px !important;

  margin-top:
    9px !important;

  background:
    rgba(184, 87, 146, .08) !important;
}


/* IMPACT */

.hb-project-v2-metric
.hb-impact-row {
  margin-top:
    9px !important;

  gap:
    4px !important;
}


.hb-project-v2-metric
.hb-impact-dot {
  width:
    18px !important;

  height:
    18px !important;

  font-size:
    7px !important;
}


/* PRIORITÉ */

.hb-project-v2-priority {
  margin-top:
    8px !important;

  gap:
    5px !important;
}


.hb-project-v2-priority i {
  width:
    7px !important;

  height:
    7px !important;
}


/* SOUS TEXTE */

.hb-project-v2-metric small {
  margin-top:
    5px !important;

  color:
    rgba(67, 54, 72, .33) !important;

  font-size:
    6.5px !important;

  line-height:
    1.25 !important;
}


/* PROCHAIN JALON */

.hb-project-v2-jalon {
  font-size:
    12px !important;

  line-height:
    1.25 !important;
}


/* ============================================================
   MOBILE
   ============================================================ */

@media(max-width: 850px) {

  .hb-project-v2-metrics {
    width:
      calc(100% - 28px) !important;

    grid-template-columns:
      repeat(2, 1fr) !important;

    margin-top:
      -34px !important;
  }

  .hb-project-v2-metric:nth-child(3) {
    border-left:
      0 !important;

    border-top:
      1px solid rgba(76,55,86,.065) !important;
  }

  .hb-project-v2-metric:nth-child(4) {
    border-top:
      1px solid rgba(76,55,86,.065) !important;
  }
}


@media(max-width: 560px) {

  .hb-project-v2-metrics {
    grid-template-columns:
      1fr !important;
  }

  .hb-project-v2-metric +
  .hb-project-v2-metric {
    border-left:
      0 !important;

    border-top:
      1px solid rgba(76,55,86,.065) !important;
  }
}



/* ============================================================
   HB+ - HEADER PROJET COMPACT V3
   Header réduit + bandeau remonté
   ============================================================ */

.hb-project-v2-hero {
  min-height: 220px !important;

  padding:
    22px 28px 56px !important;

  border-radius:
    20px 20px 0 0 !important;
}


/* TITRE PLUS HAUT */

.hb-project-v2-title {
  margin-top:
    28px !important;

  max-width:
    680px !important;
}


.hb-project-v2-title h1 {
  font-size:
    clamp(25px, 2.5vw, 36px) !important;

  line-height:
    1.05 !important;
}


.hb-project-v2-title p {
  max-width:
    580px !important;

  margin-top:
    8px !important;

  font-size:
    9px !important;

  line-height:
    1.5 !important;
}


/* TOP DU HEADER */

.hb-project-v2-top {
  align-items:
    center !important;
}


.hb-project-v2-badge {
  padding:
    5px 8px !important;

  font-size:
    7px !important;
}


/* META DU HEADER */

.hb-project-v2-hero-meta {
  gap:
    28px !important;

  margin-top:
    18px !important;
}


.hb-project-v2-hero-meta small {
  font-size:
    5.5px !important;
}


.hb-project-v2-hero-meta strong {
  font-size:
    8px !important;
}


/* ============================================================
   BANDEAU MÉTRIQUES PLUS HAUT
   ============================================================ */

.hb-project-v2-metrics {
  width:
    calc(100% - 110px) !important;

  max-width:
    980px !important;

  margin:
    -58px auto 20px !important;

  border-radius:
    15px !important;

  box-shadow:
    0 16px 42px
    rgba(62, 42, 70, .11) !important;
}


/* CELLULES PLUS COMPACTES */

.hb-project-v2-metric {
  min-height:
    72px !important;

  padding:
    13px 16px !important;
}


.hb-project-v2-metric > strong {
  font-size:
    16px !important;
}


.hb-project-v2-progress {
  margin-top:
    7px !important;
}


/* IMPACT */

.hb-project-v2-metric
.hb-impact-row {
  margin-top:
    7px !important;
}


.hb-project-v2-metric
.hb-impact-dot {
  width:
    16px !important;

  height:
    16px !important;

  font-size:
    6.5px !important;
}


/* ============================================================
   ESPACE APRÈS BANDEAU
   ============================================================ */

.hb-project-v2-roadmap {
  margin-top:
    0 !important;
}


/* ============================================================
   MOBILE
   ============================================================ */

@media(max-width: 850px) {

  .hb-project-v2-hero {
    min-height:
      240px !important;

    padding:
      20px 20px 58px !important;
  }

  .hb-project-v2-metrics {
    width:
      calc(100% - 28px) !important;

    margin-top:
      -44px !important;
  }

}


@media(max-width: 560px) {

  .hb-project-v2-title {
    margin-top:
      22px !important;
  }

  .hb-project-v2-title h1 {
    font-size:
      27px !important;
  }

}



/* ============================================================
   HB+ - OBJECTIF INTERACTIF V2
   ============================================================ */

.hb-project-v2-roadmap-objective {
  margin-top: 20px;
  margin-bottom: 25px;

  padding: 15px 17px;

  border:
    1px solid rgba(170, 75, 132, .07);

  border-radius: 12px;

  background:
    linear-gradient(
      135deg,
      rgba(177,79,137,.026),
      rgba(255,255,255,.4)
    );
}


/* HEADER */

.hb-project-v2-roadmap-objective-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;

  gap: 20px;

  margin-bottom: 10px;
}


.hb-project-v2-roadmap-objective-head > div > span {
  display: block;

  margin-bottom: 3px;

  color:
    rgba(71,56,76,.34);

  font-size: 6px;
  font-weight: 800;

  letter-spacing: .1em;
}


.hb-project-v2-roadmap-objective-head > div > strong {
  color:
    rgba(69,56,74,.66);

  font-size: 8.5px;
  font-weight: 620;
}


/* MODIFIER */

.hb-project-v2-objective-edit {
  padding: 0;

  border: 0;

  background: transparent;

  color: #aa4d83;

  font-size: 7px;
  font-weight: 700;

  cursor: pointer;
}


/* ============================================================
   OBJECTIF VIDE
   ============================================================ */

.hb-project-v2-objective-empty {
  display: grid;

  grid-template-columns:
    25px minmax(0,1fr);

  column-gap: 10px;

  width: 100%;

  padding: 11px 12px;

  border:
    1px dashed rgba(171,77,133,.15);

  border-radius: 9px;

  background:
    rgba(255,255,255,.44);

  text-align: left;

  cursor: pointer;

  transition:
    background .16s ease,
    border-color .16s ease;
}


.hb-project-v2-objective-empty:hover {
  border-color:
    rgba(171,77,133,.27);

  background:
    rgba(255,255,255,.75);
}


.hb-project-v2-objective-empty > span {
  grid-row:
    1 / 3;

  display: grid;
  place-items: center;

  width: 23px;
  height: 23px;

  border-radius: 7px;

  background:
    rgba(174,76,133,.07);

  color: #a94c82;

  font-size: 13px;
}


.hb-project-v2-objective-empty strong {
  color: #a34a7e;

  font-size: 8.5px;
  font-weight: 700;
}


.hb-project-v2-objective-empty small {
  margin-top: 2px;

  color:
    rgba(69,56,74,.36);

  font-size: 7px;
}


/* ============================================================
   OBJECTIF EXISTANT
   ============================================================ */

.hb-project-v2-objective-value {
  display: grid;

  grid-template-columns:
    27px minmax(0,1fr);

  align-items: center;

  gap: 10px;

  width: 100%;

  padding: 10px 11px;

  border: 0;
  border-radius: 9px;

  background:
    rgba(255,255,255,.53);

  text-align: left;

  cursor: pointer;
}


.hb-project-v2-objective-target {
  display: grid;
  place-items: center;

  width: 25px;
  height: 25px;

  border-radius: 8px;

  background:
    rgba(177,75,132,.07);

  color: #aa4d83;
}


.hb-project-v2-objective-value strong {
  color: #4c3e50;

  font-size: 9px;
  font-weight: 620;

  line-height: 1.5;
}


/* ============================================================
   ÉDITION
   ============================================================ */

.hb-project-v2-objective-editor textarea {
  width: 100%;

  box-sizing: border-box;

  min-height: 70px;

  padding: 10px 11px;

  resize: vertical;

  border:
    1px solid rgba(171,77,133,.16);

  border-radius: 9px;

  outline: none;

  background: white;

  color: #4c3e50;

  font: inherit;

  font-size: 8.5px;
  line-height: 1.55;
}


.hb-project-v2-objective-editor textarea:focus {
  border-color:
    rgba(171,77,133,.32);

  box-shadow:
    0 0 0 3px
    rgba(171,77,133,.04);
}


.hb-project-v2-objective-editor-actions {
  display: flex;
  justify-content: flex-end;

  gap: 6px;

  margin-top: 8px;
}


.hb-project-v2-objective-editor-actions button {
  padding: 6px 10px;

  border-radius: 7px;

  font-size: 7px;
  font-weight: 700;

  cursor: pointer;
}


.hb-project-v2-objective-editor-actions .is-secondary {
  border:
    1px solid rgba(71,56,76,.08);

  background: white;

  color:
    rgba(69,56,74,.56);
}


.hb-project-v2-objective-editor-actions .is-primary {
  border:
    1px solid #ab4e84;

  background: #ab4e84;

  color: white;
}


.hb-project-v2-objective-editor-actions .is-primary:disabled {
  opacity: .35;

  cursor: default;
}



/* ============================================================
   HB+ - OBJECTIF INLINE DANS CHEMIN
   ============================================================ */

.hb-project-v2-roadmap-title {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;

  gap: 4px;

  margin: 0 !important;
}


/* TEXTE CLIQUABLE */

.hb-project-v2-inline-objective {
  display: inline;

  padding: 0;

  border: 0;

  background: transparent;

  font: inherit;
  font-weight: inherit;

  cursor: pointer;

  text-align: left;

  transition:
    color .15s ease,
    opacity .15s ease;
}


.hb-project-v2-inline-objective.is-empty {
  color: #aa4d83;

  font-weight: 620;
}


.hb-project-v2-inline-objective.is-empty:hover {
  text-decoration: underline;

  text-underline-offset: 3px;
}


.hb-project-v2-inline-objective.has-objective {
  color: #5a4557;

  font-weight: 620;
}


.hb-project-v2-inline-objective.has-objective:hover {
  color: #aa4d83;
}


/* ============================================================
   MODE ÉDITION
   ============================================================ */

.hb-project-v2-inline-objective-editor {
  display: flex;
  align-items: center;

  gap: 7px;

  margin-top: 2px;
}


.hb-project-v2-inline-prefix {
  flex: 0 0 auto;

  color: #45384a;

  font-size: 15px;
  font-weight: 620;
}


.hb-project-v2-inline-objective-editor input {
  min-width: 220px;
  width: min(420px, 42vw);

  padding: 5px 8px;

  border: 0;
  border-bottom:
    1px solid rgba(170,77,131,.25);

  outline: none;

  background: transparent;

  color: #5a4557;

  font: inherit;

  font-size: 15px;
  font-weight: 620;
}


.hb-project-v2-inline-objective-editor input::placeholder {
  color:
    rgba(77,61,81,.28);
}


.hb-project-v2-inline-objective-editor input:focus {
  border-bottom-color:
    #aa4d83;
}


.hb-project-v2-inline-objective-validate {
  padding: 5px 8px;

  border:
    1px solid rgba(170,77,131,.14);

  border-radius: 7px;

  background:
    rgba(170,77,131,.06);

  color: #a64a80;

  font-size: 7px;
  font-weight: 700;

  cursor: pointer;
}


.hb-project-v2-inline-objective-validate:disabled {
  opacity: .3;

  cursor: default;
}


@media(max-width:650px) {

  .hb-project-v2-inline-objective-editor {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .hb-project-v2-inline-objective-editor input {
    min-width: 0;
    width: 100%;
  }
}



/* ============================================================
   HB+ - NEXT STEPS + ACTIVITY V1
   ============================================================ */

.hb-project-v2-next-list {
  margin-top: 17px;
}


/* ============================================================
   UNE PROCHAINE ÉTAPE
   ============================================================ */

.hb-project-v2-next-row {
  display: grid;

  grid-template-columns:
    22px minmax(0,1fr) auto;

  align-items: center;

  gap: 10px;

  width: 100%;

  padding: 11px 2px;

  border: 0;
  border-top:
    1px solid rgba(71,57,76,.055);

  background: transparent;

  text-align: left;
}


button.hb-project-v2-next-row {
  cursor: pointer;
}


button.hb-project-v2-next-row:hover
.hb-project-v2-next-copy strong {
  color: #a64c81;
}


.hb-project-v2-next-check {
  display: block;

  width: 17px;
  height: 17px;

  box-sizing: border-box;

  border:
    1px solid rgba(170,76,130,.20);

  border-radius: 50%;
}


.hb-project-v2-next-copy {
  min-width: 0;
}


.hb-project-v2-next-copy strong {
  display: block;

  overflow: hidden;

  color: #4b3f4e;

  font-size: 8.7px;
  font-weight: 650;

  line-height: 1.4;

  text-overflow: ellipsis;
}


.hb-project-v2-next-copy small {
  display: block;

  margin-top: 3px;

  color:
    rgba(69,56,74,.35);

  font-size: 6.5px;

  line-height: 1.4;
}


.hb-project-v2-next-trash {
  display: grid;
  place-items: center;

  width: 22px;
  height: 22px;

  padding: 0;

  border: 0;
  border-radius: 7px;

  background: transparent;

  color: rgba(69,56,74,.28);

  font-size: 11px;
  line-height: 1;

  cursor: pointer;

  transition:
    color .15s ease,
    background .15s ease;
}

.hb-project-v2-next-trash:hover {
  color: #a74b80;

  background:
    rgba(167,75,128,.07);
}


.hb-project-v2-next-arrow {
  color:
    rgba(171,77,132,.38);

  font-size: 10px;
}


/* ============================================================
   BRAIN
   ============================================================ */

.hb-project-v2-next-row--brain {
  margin-top: 5px;

  padding:
    10px 10px;

  border:
    1px solid rgba(172,77,133,.08);

  border-radius: 10px;

  background:
    linear-gradient(
      135deg,
      rgba(172,77,133,.035),
      rgba(255,255,255,.25)
    );
}


.hb-project-v2-brain-mark {
  display: grid;
  place-items: center;

  width: 20px;
  height: 20px;

  border-radius: 7px;

  background:
    rgba(172,77,133,.08);

  color: #a74b80;

  font-size: 8px;
}


.hb-project-v2-brain-add {
  padding:
    5px 7px;

  border:
    1px solid rgba(169,75,128,.12);

  border-radius: 7px;

  background:
    rgba(255,255,255,.72);

  color: #a64a7f;

  font-size: 6.5px;
  font-weight: 750;

  cursor: pointer;
}


.hb-project-v2-brain-add:hover {
  background:
    rgba(169,75,128,.08);
}


.hb-project-v2-brain-add:disabled {
  opacity: .45;
}


/* ============================================================
   ACTIVITÉ
   ============================================================ */

.hb-project-v2-activity {
  position: relative;

  margin-top: 17px;
}


.hb-project-v2-activity-row {
  position: relative;

  display: grid;

  grid-template-columns:
    9px minmax(0,1fr);

  gap: 10px;

  padding:
    10px 0;

  border-top:
    1px solid rgba(71,57,76,.05);
}


.hb-project-v2-activity-row:not(:last-child)::after {
  content: "";

  position: absolute;

  left: 3px;
  top: 22px;
  bottom: -11px;

  width: 1px;

  background:
    rgba(171,77,132,.08);
}


.hb-project-v2-activity-dot {
  position: relative;
  z-index: 2;

  display: block;

  width: 7px;
  height: 7px;

  margin-top: 4px;

  border-radius: 50%;

  background: #b55087;

  box-shadow:
    0 0 0 3px
    rgba(181,80,135,.06);
}


.hb-project-v2-activity-row strong {
  display: block;

  color: #4c404f;

  font-size: 8.5px;
  font-weight: 680;
}


.hb-project-v2-activity-row p {
  margin:
    3px 0 0;

  overflow: hidden;

  color:
    rgba(71,57,76,.58);

  font-size: 7.5px;
  line-height: 1.45;

  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}


.hb-project-v2-activity-row small {
  display: block;

  margin-top: 4px;

  color:
    rgba(69,56,74,.31);

  font-size: 6.3px;
}



/* ============================================================
   HB+ - PROJECT DESKTOP FULL WIDTH
   La fiche projet exploite réellement l'écran desktop.
   ============================================================ */

@media (min-width: 1100px) {

  /* ---------- PAGE ---------- */

  .hb-cockpit-shell {
    width: 100% !important;
    max-width: none !important;
  }

  .hb-project-v2,
  .hb-project-v2-page,
  .hb-project-v2-content,
  .hb-project-v2-shell {
    width: 100% !important;
    max-width: none !important;
  }


  /* ---------- CONTENU PRINCIPAL ---------- */

  .hb-project-v2-main {
    width: 100% !important;
    max-width: none !important;

    padding-left: 32px !important;
    padding-right: 32px !important;
  }


  /* ---------- HEADER PROJET ---------- */

  .hb-project-v2-hero {
    width: 100% !important;
    max-width: none !important;

    padding: 30px 34px !important;
  }


  /* ---------- TITRE ---------- */

  .hb-project-v2-hero h1,
  .hb-project-v2-title {
    font-size: 34px !important;
    line-height: 1.12 !important;
  }


  /* ---------- LABELS ---------- */

  .hb-project-v2-section-head span {
    font-size: 11px !important;
    letter-spacing: .12em !important;
  }


  /* ---------- TITRES DES BLOCS ---------- */

  .hb-project-v2-section-head h2 {
    margin-top: 7px !important;

    font-size: 20px !important;
    line-height: 1.25 !important;
  }


  /* ---------- GRID PRINCIPALE ---------- */

  .hb-project-v2-main-grid {
    display: grid !important;

    grid-template-columns:
      minmax(0, 1.35fr)
      minmax(360px, .65fr) !important;

    gap: 24px !important;

    width: 100% !important;
    max-width: none !important;

    margin-top: 24px !important;
  }


  /* ---------- CARTES ---------- */

  .hb-project-v2-card {
    width: 100% !important;

    padding: 24px !important;

    border-radius: 18px !important;
  }


  /* ==========================================================
     PROCHAINES ÉTAPES
     ========================================================== */

  .hb-project-v2-next-list {
    margin-top: 20px !important;
  }


  .hb-project-v2-next-row {
    grid-template-columns:
      28px minmax(0,1fr) auto !important;

    gap: 14px !important;

    min-height: 68px !important;

    padding:
      15px 8px !important;
  }


  .hb-project-v2-next-check {
    width: 20px !important;
    height: 20px !important;
  }


  .hb-project-v2-next-copy strong {
    font-size: 14px !important;
    line-height: 1.4 !important;
  }


  .hb-project-v2-next-copy small {
    margin-top: 5px !important;

    font-size: 11px !important;
    line-height: 1.45 !important;
  }


  .hb-project-v2-next-arrow {
    font-size: 18px !important;
  }


  /* ---------- BRAIN ---------- */

  .hb-project-v2-next-row--brain {
    margin-top: 9px !important;

    padding:
      15px 16px !important;

    border-radius: 13px !important;
  }


  .hb-project-v2-brain-mark {
    width: 26px !important;
    height: 26px !important;

    border-radius: 8px !important;

    font-size: 12px !important;
  }


  .hb-project-v2-brain-add {
    padding:
      8px 12px !important;

    border-radius: 8px !important;

    font-size: 11px !important;
  }


  /* ==========================================================
     ACTIVITÉ RÉCENTE
     ========================================================== */

  .hb-project-v2-activity {
    margin-top: 20px !important;
  }


  .hb-project-v2-activity-row {
    grid-template-columns:
      12px minmax(0,1fr) !important;

    gap: 14px !important;

    padding:
      15px 0 !important;
  }


  .hb-project-v2-activity-dot {
    width: 9px !important;
    height: 9px !important;

    margin-top: 5px !important;
  }


  .hb-project-v2-activity-row strong {
    font-size: 13px !important;
    line-height: 1.4 !important;
  }


  .hb-project-v2-activity-row p {
    margin-top: 5px !important;

    font-size: 12px !important;
    line-height: 1.5 !important;
  }


  .hb-project-v2-activity-row small {
    margin-top: 6px !important;

    font-size: 10px !important;
  }


  /* ==========================================================
     AUTRES TEXTES DE LA FICHE
     ========================================================== */

  .hb-project-v2-card p {
    font-size: 13px;
    line-height: 1.55;
  }


  .hb-project-v2-card button {
    min-height: 34px;
  }


  .hb-project-v2-empty {
    padding: 22px !important;

    font-size: 12px !important;
    line-height: 1.5 !important;
  }

}


/* ============================================================
   GRAND ÉCRAN
   ============================================================ */

@media (min-width: 1500px) {

  .hb-project-v2-main {
    padding-left: 42px !important;
    padding-right: 42px !important;
  }

  .hb-project-v2-main-grid {
    grid-template-columns:
      minmax(0, 1.45fr)
      minmax(420px, .55fr) !important;

    gap: 28px !important;
  }

}



/* ============================================================
   HB+ - VERTICAL PROJECT ROADMAP V1
   ============================================================ */


/* ============================================================
   WORKSPACE
   ============================================================ */

.hb-project-v2-workspace {
  display: grid;

  grid-template-columns:
    minmax(0, 1fr)
    minmax(280px, 340px);

  align-items: start;

  gap: 26px;

  width: 100%;

  margin-top: 26px;
}


.hb-project-v2-workspace-main {
  min-width: 0;
}


.hb-project-v2-workspace-side {
  position: relative;

  min-width: 0;
}


/* ============================================================
   GAUCHE
   ============================================================ */

.hb-project-v2-workspace-main
.hb-project-v2-main-grid {
  width: 100% !important;

  margin-top: 0 !important;

  grid-template-columns:
    minmax(0, 1.35fr)
    minmax(300px, .65fr) !important;
}


/* ============================================================
   CHEMIN DU PROJET
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap {
  position: sticky;

  top: 24px;

  width: 100%;

  box-sizing: border-box;

  margin: 0 !important;

  padding: 24px 22px 26px !important;

  border:
    1px solid rgba(75,57,79,.075);

  border-radius: 20px;

  background:
    rgba(255,255,255,.78);

  box-shadow:
    0 18px 50px
    rgba(64,43,71,.055);

  backdrop-filter:
    blur(18px);
}


/* ============================================================
   HEADER ROADMAP
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-head {
  display: block !important;

  margin-bottom: 26px !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap-head > div {
  width: 100%;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap-head > strong {
  display: inline-flex;

  margin-top: 13px;

  padding:
    6px 9px;

  border-radius: 8px;

  background:
    rgba(170,76,130,.065);

  color: #a84c80;

  font-size: 12px !important;
  font-weight: 750;
}


/* PROGRESSION */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-head > div > span {
  font-size: 10px !important;

  letter-spacing: .12em;
}


/* ============================================================
   TITRE + OBJECTIF
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-title {
  display: block !important;

  margin-top: 7px !important;

  font-size: 18px !important;
  line-height: 1.35 !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-inline-objective {
  display: inline !important;

  margin-top: 0;

  font-size: inherit !important;

  line-height: inherit !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-inline-objective.is-empty {
  color: #aa4d83;
}


/* ============================================================
   ÉDITION OBJECTIF
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-inline-objective-editor {
  display: block !important;

  margin-top: 8px;
}


.hb-project-v2-workspace-side
.hb-project-v2-inline-prefix {
  display: block;

  margin-bottom: 8px;

  font-size: 17px !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-inline-objective-editor input {
  width: 100% !important;
  min-width: 0 !important;

  box-sizing: border-box;

  font-size: 13px !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-inline-objective-validate {
  margin-top: 8px;

  font-size: 11px !important;
}


/* ============================================================
   TIMELINE VERTICALE
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line {
  position: relative;

  display: flex !important;

  flex-direction: column !important;

  align-items: stretch !important;

  gap: 0 !important;

  width: 100%;

  padding: 0 !important;

  margin: 0 !important;
}


/* GRANDE LIGNE VERTICALE */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line::before {
  content: "";

  position: absolute;

  top: 18px;
  bottom: 18px;

  left: 17px;

  width: 1px;

  background:
    rgba(92,72,97,.11);
}


/* ============================================================
   ÉTAPE
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step {
  position: relative;

  display: grid !important;

  grid-template-columns:
    36px minmax(0,1fr);

  grid-template-rows:
    auto auto;

  column-gap: 13px;

  align-items: center !important;

  width: 100% !important;

  min-height: 66px;

  padding:
    9px 0 !important;

  text-align: left !important;
}


/* ============================================================
   POINT
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-dot {
  position: relative;

  z-index: 2;

  grid-column: 1;
  grid-row: 1 / 3;

  display: grid;
  place-items: center;

  width: 34px !important;
  height: 34px !important;

  box-sizing: border-box;

  margin: 0 !important;

  border:
    1px solid rgba(87,69,92,.10);

  border-radius: 50%;

  background: #fff;

  color:
    rgba(74,59,79,.45);

  font-size: 11px !important;
  font-weight: 700;
}


/* ============================================================
   LABEL
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step > strong {
  grid-column: 2;

  align-self: end;

  color: #4c3e50;

  font-size: 13px !important;
  font-weight: 650;

  line-height: 1.35;
}


/* TU ES ICI */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step > small {
  grid-column: 2;

  align-self: start;

  margin-top: 3px;

  color: #aa4d83;

  font-size: 10px !important;
  font-weight: 650;
}


/* ============================================================
   TERMINÉ
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step.is-done
.hb-project-v2-roadmap-dot {
  border-color:
    rgba(169,76,129,.18);

  background:
    rgba(169,76,129,.08);

  color: #a94c81;
}


/* ============================================================
   ÉTAPE ACTUELLE
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step.is-current {
  margin:
    3px 0;

  padding:
    12px 10px 12px 0 !important;

  border-radius:
    12px;

  background:
    linear-gradient(
      90deg,
      rgba(174,78,133,.045),
      transparent
    );
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step.is-current
.hb-project-v2-roadmap-dot {
  border-color:
    rgba(171,76,130,.30);

  background: #aa4d83;

  color: white;

  box-shadow:
    0 0 0 5px
    rgba(170,77,131,.06);
}


/* ============================================================
   TABLETTE
   ============================================================ */

@media(max-width: 1150px) {

  .hb-project-v2-workspace {
    grid-template-columns:
      minmax(0,1fr)
      280px;

    gap: 18px;
  }

}


/* ============================================================
   MOBILE / PETIT ÉCRAN
   ============================================================ */

@media(max-width: 900px) {

  .hb-project-v2-workspace {
    display: flex;

    flex-direction: column;

    gap: 20px;
  }


  .hb-project-v2-workspace-side {
    width: 100%;
  }


  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap {
    position: relative;

    top: auto;

    width: 100%;
  }


  .hb-project-v2-workspace-main
  .hb-project-v2-main-grid {
    grid-template-columns:
      1fr !important;
  }

}




/* ============================================================
   HB+ - PROJECT WORKSPACE HORIZONTAL V2
   ============================================================ */


/* ------------------------------------------------------------
   STRUCTURE GÉNÉRALE
   Chemin pleine largeur en premier.
   Notes + activité dessous.
   ------------------------------------------------------------ */

.hb-project-v2-workspace {
  display: flex !important;
  flex-direction: column !important;
  align-items: stretch !important;

  width: 100% !important;

  gap: 18px !important;
}


.hb-project-v2-workspace-side {
  order: -1 !important;

  position: relative !important;

  width: 100% !important;
  min-width: 0 !important;
}


.hb-project-v2-workspace-main {
  order: 2 !important;

  display: grid !important;

  grid-template-columns:
    minmax(0, 1fr)
    minmax(0, 1fr) !important;

  align-items: stretch !important;

  gap: 16px !important;

  width: 100% !important;
  min-width: 0 !important;
}


/*
 * Le wrapper main-grid ne doit plus créer
 * une grille supplémentaire.
 *
 * Ses enfants deviennent directement des éléments
 * de workspace-main.
 */
.hb-project-v2-workspace-main
.hb-project-v2-main-grid {
  display: contents !important;
}


/* ------------------------------------------------------------
   ANCIEN BLOC "PROCHAINES ÉTAPES"
   Les tâches sont désormais dans le chemin.
   ------------------------------------------------------------ */

.hb-project-v2-card[data-tour="projet-taches"] {
  display: none !important;
}


/* ------------------------------------------------------------
   NOTES + ACTIVITÉ
   ------------------------------------------------------------ */

.hb-project-v2-workspace-main
.hb-project-v2-card:not([data-tour="projet-taches"]),
.hb-project-v2-workspace-main
.hb-project-v2-notes {
  width: 100% !important;
  min-width: 0 !important;

  box-sizing: border-box !important;

  margin: 0 !important;

  min-height: 300px !important;
}


.hb-project-v2-notes-list,
.hb-project-v2-activity {
  max-height: 340px !important;

  overflow-y: auto !important;
  overflow-x: hidden !important;

  padding-right: 5px;
}


/* ============================================================
   CHEMIN PLEINE LARGEUR
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap {
  position: relative !important;

  top: auto !important;

  width: 100% !important;
  max-width: none !important;

  box-sizing: border-box !important;

  margin: 0 !important;

  padding:
    27px 28px 29px !important;

  border-radius:
    22px !important;
}


/* ------------------------------------------------------------
   HEADER DU CHEMIN
   ------------------------------------------------------------ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-head {
  display: flex !important;

  align-items: flex-start !important;
  justify-content: space-between !important;

  gap: 24px !important;

  margin-bottom: 24px !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap-head > div {
  width: auto !important;
  min-width: 0 !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap-head > strong {
  flex: none !important;

  margin-top: 0 !important;

  padding:
    7px 11px !important;

  font-size:
    12px !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap-title {
  display: flex !important;

  flex-wrap: wrap !important;

  align-items: baseline !important;

  gap: 5px !important;

  margin-top: 6px !important;

  font-size:
    19px !important;

  line-height:
    1.35 !important;
}


/* ============================================================
   TIMELINE HORIZONTALE
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line {
  position: relative !important;

  display: flex !important;
  flex-direction: row !important;

  align-items: stretch !important;

  gap: 14px !important;

  width: 100% !important;

  box-sizing: border-box !important;

  margin: 0 !important;

  padding:
    4px 2px 15px !important;

  overflow-x: auto !important;
  overflow-y: hidden !important;

  scroll-snap-type:
    x proximity;

  scrollbar-width:
    thin;
}


/* ancienne ligne verticale */
.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line::before {
  display: none !important;
}


/* ============================================================
   CARTE D'UNE ÉTAPE
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step {
  position: relative !important;

  flex:
    0 0 285px !important;

  display: grid !important;

  grid-template-columns:
    38px minmax(0,1fr) 24px !important;

  grid-template-rows:
    auto auto !important;

  column-gap:
    10px !important;

  align-items:
    center !important;

  width:
    285px !important;

  min-width:
    285px !important;

  min-height:
    0 !important;

  box-sizing:
    border-box !important;

  padding:
    14px !important;

  border:
    1px solid rgba(75,57,79,.075);

  border-radius:
    17px !important;

  background:
    rgba(255,255,255,.58);

  text-align:
    left !important;

  scroll-snap-align:
    start;
}


.hb-project-v2-roadmap-step::before {
  display: none !important;
}


/* numéro */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-dot {
  position: relative !important;

  grid-column:
    1 !important;

  grid-row:
    1 !important;

  width:
    34px !important;

  height:
    34px !important;

  margin:
    0 !important;

  font-size:
    11px !important;
}


/* wrapper titre + progression de l'étape */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step
> div:not(.hb-project-path-tasks) {
  grid-column:
    2 !important;

  grid-row:
    1 !important;

  min-width:
    0 !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step
> div:not(.hb-project-path-tasks)
> strong {
  display: block !important;

  color:
    var(--hb-text-strong) !important;

  font-size:
    13px !important;

  font-weight:
    700 !important;

  line-height:
    1.35 !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step
> div:not(.hb-project-path-tasks)
> small {
  display: block !important;

  margin-top:
    4px !important;

  color:
    var(--hb-text-muted) !important;

  font-size:
    10px !important;
}


/* ------------------------------------------------------------
   ÉTAPE ACTIVE
   ------------------------------------------------------------ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step.is-current {
  margin: 0 !important;

  padding:
    14px !important;

  border-color:
    rgba(171,76,130,.20);

  background:
    linear-gradient(
      180deg,
      rgba(174,78,133,.065),
      rgba(255,255,255,.66)
    );
}


/* ------------------------------------------------------------
   SUPPRIMER ÉTAPE
   ------------------------------------------------------------ */

.hb-project-v2-workspace-side
.hb-project-path-delete {
  position: static !important;

  grid-column:
    3 !important;

  grid-row:
    1 !important;

  align-self:
    start !important;

  transform:
    none !important;

  opacity:
    0;
}


/* ============================================================
   TÂCHES DANS UNE ÉTAPE
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-path-tasks {
  grid-column:
    1 / -1 !important;

  grid-row:
    2 !important;

  width:
    100% !important;

  box-sizing:
    border-box !important;

  margin:
    12px 0 0 !important;

  padding-top:
    10px;

  border-top:
    1px solid rgba(71,57,76,.06);
}


.hb-project-v2-workspace-side
.hb-project-path-task {
  width:
    100% !important;

  box-sizing:
    border-box !important;
}


/*
 * Le select d'étape doit rester lisible
 * sans écraser le nom de la tâche.
 */
.hb-project-v2-workspace-side
.hb-project-path-task select {
  max-width:
    125px !important;

  min-width:
    100px !important;
}


/* ============================================================
   À ORGANISER
   ============================================================ */

.hb-project-path-unassigned {
  flex:
    0 0 285px !important;

  width:
    285px !important;

  min-width:
    285px !important;

  max-width:
    285px !important;

  box-sizing:
    border-box !important;

  margin:
    0 !important;

  scroll-snap-align:
    start;
}


/* ============================================================
   SUGGESTIONS BRAIN DANS LE CHEMIN
   ============================================================ */

.hb-project-roadmap-brain {
  flex:
    0 0 285px;

  width:
    285px;

  min-width:
    285px;

  box-sizing:
    border-box;

  padding:
    15px;

  border:
    1px solid rgba(170,76,130,.14);

  border-radius:
    17px;

  background:
    linear-gradient(
      145deg,
      rgba(170,76,130,.06),
      rgba(255,255,255,.70)
    );

  scroll-snap-align:
    start;
}


.hb-project-roadmap-brain-head {
  display:
    flex;

  align-items:
    center;

  gap:
    10px;

  margin-bottom:
    12px;
}


.hb-project-roadmap-brain-head > div {
  min-width: 0;
}


.hb-project-roadmap-brain-head
> div > span {
  display:
    block;

  color:
    var(--hb-accent);

  font-size:
    9px;

  font-weight:
    800;

  letter-spacing:
    .09em;
}


.hb-project-roadmap-brain-head
> div > strong {
  display:
    block;

  margin-top:
    3px;

  color:
    var(--hb-text-strong);

  font-size:
    13px;

  line-height:
    1.3;
}


.hb-project-roadmap-brain-list {
  display:
    grid;

  gap:
    8px;
}


.hb-project-roadmap-brain-item {
  display:
    grid;

  grid-template-columns:
    minmax(0,1fr) auto;

  align-items:
    center;

  gap:
    9px;

  padding:
    10px;

  border-radius:
    12px;

  background:
    rgba(255,255,255,.65);
}


.hb-project-roadmap-brain-item strong {
  display:
    block;

  color:
    var(--hb-text-strong);

  font-size:
    11px;

  line-height:
    1.35;
}


.hb-project-roadmap-brain-item small {
  display:
    block;

  margin-top:
    3px;

  color:
    var(--hb-text-muted);

  font-size:
    9px;

  line-height:
    1.4;
}


.hb-project-roadmap-brain-item button {
  padding:
    7px 9px;

  border:
    1px solid rgba(170,76,130,.16);

  border-radius:
    9px;

  background:
    rgba(170,76,130,.08);

  color:
    var(--hb-accent);

  font:
    inherit;

  font-size:
    10px;

  font-weight:
    750;

  cursor:
    pointer;
}


/* ============================================================
   AJOUT ÉTAPE / NOUVEAU CHEMIN
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-path-add {
  flex:
    0 0 auto;

  align-self:
    flex-start;

  min-height:
    42px;

  margin:
    8px 0 0 !important;
}


.hb-project-v2-workspace-side
.hb-project-path-add-form {
  flex:
    0 0 285px;

  align-self:
    flex-start;
}


/* ============================================================
   RESPONSIVE
   ============================================================ */

@media(max-width: 900px) {

  .hb-project-v2-workspace-main {
    grid-template-columns:
      1fr !important;
  }


  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-head {
    display:
      block !important;
  }


  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-head > strong {
    margin-top:
      12px !important;
  }

}


@media(max-width: 650px) {

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap {
    padding:
      20px 16px 22px !important;
  }


  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-step,
  .hb-project-path-unassigned,
  .hb-project-roadmap-brain {
    flex-basis:
      82vw !important;

    width:
      82vw !important;

    min-width:
      82vw !important;

    max-width:
      82vw !important;
  }

}




/* ============================================================
   HB+ - CUSTOM PROJECT PATH
   ============================================================ */

.hb-project-v2-roadmap-step {
  position: relative;
}


.hb-project-path-delete {
  position: absolute;

  top: 50%;
  right: 0;

  transform:
    translateY(-50%);

  width: 24px;
  height: 24px;

  border: 0;

  background: transparent;

  color:
    rgba(70,56,74,.25);

  font-size: 15px;

  cursor: pointer;

  opacity: 0;

  transition:
    opacity .15s ease;
}


.hb-project-v2-roadmap-step:hover
.hb-project-path-delete {
  opacity: 1;
}


/* AJOUT */

.hb-project-path-add {
  width: 100%;

  margin-top: 14px;
  padding: 10px 0;

  border: 0;

  background: transparent;

  color: #7c3aed;

  font-size: 12px;
  font-weight: 700;

  text-align: left;

  cursor: pointer;
}


.hb-project-path-add-form {
  display: grid;

  grid-template-columns:
    minmax(0,1fr) auto;

  gap: 7px;

  margin-top: 12px;
}


.hb-project-path-add-form input {
  min-width: 0;

  padding:
    9px 10px;

  border:
    1px solid rgba(170,76,130,.14);

  border-radius: 9px;

  outline: none;

  background: white;

  color: #4b3e4e;

  font: inherit;
  font-size: 12px;
}


.hb-project-path-add-form button {
  padding:
    8px 10px;

  border: 0;
  border-radius: 8px;

  background: #a94d82;

  color: white;

  font-size: 11px;
  font-weight: 700;

  cursor: pointer;
}


/* EMPTY */

.hb-project-path-empty {
  padding:
    18px 0 4px;
}


.hb-project-path-empty strong {
  display: block;

  color: #4b3e4e;

  font-size: 14px;
  line-height: 1.4;
}


.hb-project-path-empty p {
  margin:
    7px 0 17px;

  color:
    rgba(68,54,72,.48);

  font-size: 11px;
  line-height: 1.55;
}


.hb-project-path-empty > button {
  display: block;

  width: 100%;

  margin-top: 7px;

  padding:
    10px 12px;

  border:
    1px solid rgba(168,75,128,.11);

  border-radius: 9px;

  background:
    rgba(255,255,255,.7);

  color: #9e487a;

  font-size: 11px;
  font-weight: 700;

  cursor: pointer;
}


.hb-project-path-empty
> button.is-brain {
  background:
    rgba(167,75,128,.07);

  border-color:
    rgba(167,75,128,.13);
}


/* BRAIN PREVIEW */

.hb-project-path-brain-preview {
  padding-top: 5px;
}


.hb-project-path-brain-preview > span {
  color: #7c3aed;

  font-size: 9px;
  font-weight: 800;

  letter-spacing: .1em;
}


.hb-project-path-brain-preview > p {
  margin:
    8px 0 14px;

  color:
    rgba(67,54,71,.55);

  font-size: 11px;
  line-height: 1.5;
}


.hb-project-path-brain-list {
  display: flex;
  flex-direction: column;
}


.hb-project-path-brain-list > div {
  display: grid;

  grid-template-columns:
    30px minmax(0,1fr);

  gap: 8px;

  padding:
    10px 0;

  border-top:
    1px solid rgba(72,57,76,.055);
}


.hb-project-path-brain-list b {
  color:
    rgba(165,73,126,.45);

  font-size: 10px;
}


.hb-project-path-brain-list strong {
  color: #4b3e4e;

  font-size: 12px;
  font-weight: 650;

  line-height: 1.4;
}


.hb-project-path-brain-preview > small {
  display: block;

  margin-top: 12px;

  color:
    rgba(69,56,74,.38);

  font-size: 9px;

  line-height: 1.45;
}


.hb-project-path-brain-actions {
  display: grid;

  grid-template-columns:
    1fr 1fr;

  gap: 7px;

  margin-top: 13px;
}


.hb-project-path-brain-actions button {
  padding:
    9px;

  border-radius: 8px;

  font-size: 10px;
  font-weight: 700;

  cursor: pointer;
}


.hb-project-path-brain-actions
.is-secondary {
  border:
    1px solid rgba(71,56,76,.08);

  background: white;

  color: #69596c;
}


.hb-project-path-brain-actions
.is-primary {
  border:
    1px solid #a94d82;

  background: #a94d82;

  color: white;
}



/* ============================================================
   HB+ - FICHE PROJET
   HEADER PLUS COMPACT + TÂCHES PLUS LISIBLES
   ============================================================ */

/* Header global : moins haut */
.hb-project-v2-hero {
  min-height: 250px !important;
  padding-top: 34px !important;
  padding-bottom: 70px !important;
}

/* Contenu du header : remonte */
.hb-project-v2-hero-content {
  justify-content: flex-start !important;
  padding-top: 0 !important;
  transform: translateY(-12px);
}

/* Titre du projet */
.hb-project-v2-hero h1 {
  margin-top: 8px !important;
  margin-bottom: 12px !important;

  font-size: clamp(34px, 3.6vw, 54px) !important;
  line-height: .98 !important;
}

/* Statut / badges / méta */
.hb-project-v2-hero-meta {
  margin-top: 14px !important;
}

/* ============================================================
   TÂCHES / ÉLÉMENTS SOUS LE TITRE
   ============================================================ */

/* On augmente franchement la lisibilité */
.hb-project-v2-hero .hb-project-v2-task,
.hb-project-v2-hero .hb-project-v2-task strong,
.hb-project-v2-hero .hb-project-v2-action,
.hb-project-v2-hero .hb-project-v2-action strong {
  font-size: 16px !important;
  line-height: 1.35 !important;
}

/* Si ce sont des pills / petites cartes */
.hb-project-v2-hero button,
.hb-project-v2-hero .hb-chip,
.hb-project-v2-hero .hb-pill {
  min-height: 38px;
}

/* Texte secondaire : ne plus être microscopique */
.hb-project-v2-hero small {
  font-size: 12px !important;
  line-height: 1.35 !important;
}




/* ============================================================
   HB+ - HEADER TEAM FIX FINAL
   ============================================================ */


/* ============================================================
   HEADER PLUS COURT
   ============================================================ */

.hb-project-v2-hero {
  min-height: 185px !important;

  padding:
    20px 28px 48px !important;
}


/* TOP */

.hb-project-v2-top {
  min-height: 32px !important;

  align-items: flex-start !important;
}


/* TITRE */

.hb-project-v2-title {
  margin-top:
    15px !important;
}


.hb-project-v2-title h1 {
  margin:
    0 !important;

  font-size:
    clamp(30px, 3vw, 42px) !important;

  line-height:
    1 !important;
}


.hb-project-v2-title p {
  max-width:
    650px !important;

  margin-top:
    7px !important;

  font-size:
    12px !important;

  line-height:
    1.45 !important;
}


/* STATUTS SOUS TITRE */

.hb-project-v2-hero-meta {
  margin-top:
    13px !important;

  gap:
    30px !important;
}


.hb-project-v2-hero-meta small {
  font-size:
    9px !important;
}


.hb-project-v2-hero-meta strong {
  font-size:
    12px !important;
}


/* ============================================================
   ÉQUIPE
   ============================================================ */

.hb-project-v2-team {
  display: flex !important;
  flex-direction: column !important;

  align-items: flex-start !important;
}


.hb-project-v2-action-label {
  margin-bottom:
    6px !important;

  font-size:
    9px !important;
}


/*
 IMPORTANT :
 on annule les règles génériques du type
 ".hb-project-v2-hero button { min-height: ... }"
 qui déformaient les avatars.
*/

.hb-project-v2-hero
.hb-project-v2-avatar {
  display: grid !important;
  place-items: center !important;

  flex:
    0 0 36px !important;

  width:
    36px !important;

  min-width:
    36px !important;

  max-width:
    36px !important;

  height:
    36px !important;

  min-height:
    36px !important;

  max-height:
    36px !important;

  box-sizing:
    border-box !important;

  padding:
    0 !important;

  margin-top:
    0 !important;

  border:
    2px solid rgba(255,255,255,.88) !important;

  border-radius:
    999px !important;

  aspect-ratio:
    1 / 1 !important;

  line-height:
    1 !important;

  font-size:
    10px !important;

  overflow:
    hidden !important;
}


/* Premier avatar */

.hb-project-v2-avatars
.hb-project-v2-avatar:first-child {
  margin-left:
    0 !important;
}


/* Les suivants se chevauchent légèrement */

.hb-project-v2-avatars
.hb-project-v2-avatar {
  margin-left:
    -6px !important;
}


/* + */

.hb-project-v2-avatar-add {
  font-size:
    16px !important;
}


/* compteur +4 */

.hb-project-v2-avatar-more {
  display: grid !important;
  place-items: center !important;
}


/* ============================================================
   POPUP CONTACT
   On garantit qu'elle reste au-dessus de toute la fiche.
   ============================================================ */

.hb-apercu-overlay {
  position: fixed !important;
  inset: 0 !important;
  z-index: 9999 !important;

  display: grid !important;
  place-items: center !important;

  width: 100vw !important;
  height: 100dvh !important;
  box-sizing: border-box !important;

  padding: 24px !important;
  overflow: auto !important;

  background: rgba(20, 16, 30, 0.32) !important;
  backdrop-filter: blur(6px) !important;
  -webkit-backdrop-filter: blur(6px) !important;
}


.hb-popup-fiche {
  position: relative !important;
  z-index: 10000 !important;

  width: min(440px, 100%) !important;
  max-width: calc(100vw - 48px) !important;
  max-height: calc(100dvh - 48px) !important;

  box-sizing: border-box !important;
  overflow-y: auto !important;
  margin: auto !important;
}


/* Avatar dans la fiche contact */

.hb-popup-avatar {
  display:
    grid !important;

  place-items:
    center !important;

  width:
    48px !important;

  height:
    48px !important;

  min-width:
    48px !important;

  border-radius:
    50% !important;

  font-size:
    13px !important;

  font-weight:
    800 !important;
}



/* ============================================================
   HB+ - HEADER CONTENT UP
   Remonte titre + description + statut/échéance/étapes
   ============================================================ */

.hb-project-v2-hero {
  min-height: 165px !important;

  padding:
    16px 26px 42px !important;
}


/* bloc titre remonté */

.hb-project-v2-title {
  margin-top:
    8px !important;
}


/* statut type "IDÉE NAISSANTE" */

.hb-project-v2-state {
  margin-bottom:
    5px !important;

  font-size:
    10px !important;
}


/* titre projet */

.hb-project-v2-title h1 {
  margin:
    0 !important;

  font-size:
    clamp(30px, 3vw, 40px) !important;

  line-height:
    1 !important;
}


/* description */

.hb-project-v2-title p {
  margin-top:
    6px !important;

  margin-bottom:
    0 !important;

  font-size:
    12px !important;

  line-height:
    1.4 !important;
}


/* ============================================================
   STATUT / ÉCHÉANCE / ÉTAPES
   ============================================================ */

.hb-project-v2-hero-meta {
  display: flex !important;

  align-items:
    flex-start !important;

  gap:
    34px !important;

  margin-top:
    10px !important;
}


.hb-project-v2-hero-meta > div {
  gap:
    2px !important;
}


.hb-project-v2-hero-meta small {
  font-size:
    9px !important;

  line-height:
    1.1 !important;
}


.hb-project-v2-hero-meta strong {
  font-size:
    12px !important;

  line-height:
    1.2 !important;
}



/* ============================================================
   HB+ - HEADER REALLY UP
   ============================================================ */

/* On remonte réellement le contenu principal */
.hb-project-v2-title {
  transform: translateY(-32px) !important;
  margin-top: 0 !important;
}

/* Le bloc statut / échéance / étapes suit le titre */
.hb-project-v2-hero-meta {
  transform: translateY(-32px) !important;
  margin-top: 8px !important;
}

/* Header plus court puisque son contenu est remonté */
.hb-project-v2-hero {
  min-height: 150px !important;
  padding-top: 14px !important;
  padding-bottom: 34px !important;
}



/* ============================================================
   HB+ - PROJECT HEADER ACTIONS FINAL
   ============================================================ */


/* Groupe actions */

.hb-project-v2-actions {
  display: flex !important;
  align-items: center !important;

  gap: 10px !important;
}


/* ============================================================
   PIÈCES JOINTES = TROMBONE ROND
   ============================================================ */

.hb-project-v2-resource-button {
  position: relative !important;

  display: grid !important;
  place-items: center !important;

  flex: 0 0 40px !important;

  width: 40px !important;
  min-width: 40px !important;
  max-width: 40px !important;

  height: 40px !important;
  min-height: 40px !important;
  max-height: 40px !important;

  box-sizing: border-box !important;

  padding: 0 !important;

  border:
    1px solid rgba(255,255,255,.28) !important;

  border-radius: 50% !important;

  background:
    rgba(255,255,255,.12) !important;

  color: white !important;

  cursor: pointer;

  backdrop-filter: blur(10px);
}


/* Cache l'ancien contenu */

.hb-project-v2-resource-button > span {
  display: none !important;
}


/* Trombone */

.hb-project-v2-resource-button::before {
  content: "📎";

  display: block;

  font-size: 17px;
  line-height: 1;

  transform: rotate(-8deg);
}


/* Compteur */

.hb-project-v2-resource-button > strong {
  position: absolute !important;

  top: -5px !important;
  right: -5px !important;

  display: grid !important;
  place-items: center !important;

  min-width: 18px !important;
  height: 18px !important;

  padding: 0 4px !important;

  box-sizing: border-box;

  border:
    2px solid rgba(124,58,237,.95);

  border-radius: 999px !important;

  background: white !important;

  color: #7c3aed !important;

  font-size: 9px !important;
  font-weight: 800 !important;
}


/* ============================================================
   SUPPRIMER PROJET
   ============================================================ */

.hb-project-v2-delete-project {
  display: grid !important;
  place-items: center !important;

  flex: 0 0 40px !important;

  width: 40px !important;
  min-width: 40px !important;
  max-width: 40px !important;

  height: 40px !important;
  min-height: 40px !important;
  max-height: 40px !important;

  box-sizing: border-box !important;

  padding: 0 !important;

  border:
    1px solid rgba(255,255,255,.22) !important;

  border-radius: 50% !important;

  background:
    rgba(255,255,255,.08) !important;

  color:
    rgba(255,255,255,.72) !important;

  cursor: pointer;

  transition:
    background .15s ease,
    color .15s ease,
    border-color .15s ease;
}


.hb-project-v2-delete-project svg {
  width: 17px;
  height: 17px;

  fill: none;

  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}


.hb-project-v2-delete-project:hover {
  border-color:
    rgba(255,210,220,.35) !important;

  background:
    rgba(119,25,61,.18) !important;

  color:
    #fff !important;
}



/* ============================================================
   HB+ - HEADER ROUND ACTIONS UNIFORM
   ============================================================ */

.hb-project-v2-actions {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-end !important;

  gap: 8px !important;
}


/* ÉQUIPE sur la même ligne */

.hb-project-v2-team {
  display: flex !important;
  flex-direction: row !important;
  align-items: center !important;

  gap: 8px !important;
}


.hb-project-v2-action-label {
  margin: 0 4px 0 0 !important;

  font-size: 9px !important;
}


/* ============================================================
   TAILLE UNIQUE POUR TOUS LES RONDS
   ============================================================ */

.hb-project-v2-avatar,
.hb-project-v2-resource-button,
.hb-project-v2-delete-project {
  flex: 0 0 38px !important;

  width: 38px !important;
  min-width: 38px !important;
  max-width: 38px !important;

  height: 38px !important;
  min-height: 38px !important;
  max-height: 38px !important;

  box-sizing: border-box !important;

  padding: 0 !important;

  border-radius: 999px !important;

  aspect-ratio: 1 / 1 !important;
}


/* ============================================================
   AVATARS
   ============================================================ */

.hb-project-v2-avatar {
  display: grid !important;
  place-items: center !important;

  border:
    1.5px solid rgba(255,255,255,.72) !important;

  background:
    rgba(255,255,255,.86) !important;

  color: #7e438d !important;

  font-size: 10px !important;
  font-weight: 800 !important;

  line-height: 1 !important;
}


.hb-project-v2-avatars {
  display: flex !important;
  align-items: center !important;

  height: 38px !important;
}


.hb-project-v2-avatars
.hb-project-v2-avatar {
  margin-left: -6px !important;
}


.hb-project-v2-avatars
.hb-project-v2-avatar:first-child {
  margin-left: 0 !important;
}


/* ============================================================
   BOUTONS ACTION
   ============================================================ */

.hb-project-v2-resource-button,
.hb-project-v2-delete-project {
  position: relative !important;

  display: grid !important;
  place-items: center !important;

  border:
    1.5px solid rgba(255,255,255,.26) !important;

  background:
    rgba(255,255,255,.10) !important;

  color:
    rgba(255,255,255,.90) !important;

  cursor: pointer;

  backdrop-filter: blur(10px);
}


/* ============================================================
   ICONES TRAIT FIN / DESSIN MAIN LEVÉE
   ============================================================ */

.hb-project-v2-resource-button svg,
.hb-project-v2-delete-project svg {
  width: 18px !important;
  height: 18px !important;

  fill: none !important;

  stroke: currentColor !important;

  stroke-width: 1.55 !important;

  stroke-linecap: round !important;
  stroke-linejoin: round !important;

  overflow: visible;
}


/* Petite irrégularité volontaire */

.hb-project-v2-resource-button svg {
  transform:
    rotate(-5deg);
}


.hb-project-v2-delete-project svg {
  transform:
    rotate(2deg);
}


/* ============================================================
   COMPTEUR PJ
   ============================================================ */

.hb-project-v2-resource-button > strong {
  position: absolute !important;

  top: -5px !important;
  right: -5px !important;

  display: grid !important;
  place-items: center !important;

  min-width: 17px !important;
  height: 17px !important;

  padding: 0 4px !important;

  border:
    1.5px solid rgba(124,58,237,.85) !important;

  border-radius: 999px !important;

  background: white !important;

  color: #7c3aed !important;

  font-size: 8px !important;
  font-weight: 800 !important;
}


/* ============================================================
   HOVER
   ============================================================ */

.hb-project-v2-resource-button:hover,
.hb-project-v2-delete-project:hover {
  background:
    rgba(255,255,255,.18) !important;

  border-color:
    rgba(255,255,255,.42) !important;
}



/* ============================================================
   HB+ - PAPERCLIP CLEAN FINAL
   ============================================================ */

/* Supprime définitivement l'ancien trombone emoji */
.hb-project-v2-resource-button::before {
  content: none !important;
  display: none !important;
}


/* Centre parfaitement le bouton */
.hb-project-v2-resource-button {
  display: grid !important;
  place-items: center !important;

  padding: 0 !important;

  line-height: 1 !important;
}


/* Centre le dessin trombone */
.hb-project-v2-resource-button svg {
  display: block !important;

  width: 18px !important;
  height: 18px !important;

  margin: 0 !important;

  position: static !important;

  transform: rotate(-5deg) translate(0, 0) !important;

  transform-origin: center center !important;
}


/* Aucun ancien texte ne doit prendre de place */
.hb-project-v2-resource-button > span {
  display: none !important;
}


/* Le compteur reste indépendant */
.hb-project-v2-resource-button > strong {
  position: absolute !important;
}


/* ============================================================
   HB+ - ROADMAP CONTENUE DANS LA LARGEUR DE PAGE
   ============================================================ */

/*
 * Le chemin reste pleine largeur,
 * mais ne dépasse jamais de son panneau.
 */
.hb-project-v2-workspace-side {
  width: 100% !important;
  max-width: 100% !important;
  overflow: hidden !important;
}

.hb-project-v2-workspace-side
.hb-project-v2-roadmap {
  width: 100% !important;
  max-width: 100% !important;

  box-sizing: border-box !important;

  overflow: hidden !important;

  padding: 26px 28px 28px !important;
}


/* ============================================================
   ÉTAPES RÉPARTIES DANS LE PANNEAU
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line {
  display: grid !important;

  grid-template-columns:
    repeat(
      auto-fit,
      minmax(210px, 1fr)
    ) !important;

  grid-auto-flow: row !important;

  gap: 14px !important;

  width: 100% !important;
  max-width: 100% !important;

  box-sizing: border-box !important;

  padding: 4px 0 8px !important;

  overflow: visible !important;

  scroll-snap-type: none !important;
}


/* Chaque étape s'adapte à la place disponible */
.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step {
  flex: none !important;

  width: 100% !important;
  min-width: 0 !important;
  max-width: 100% !important;

  box-sizing: border-box !important;
}


/* À organiser suit exactement la même logique */
.hb-project-path-unassigned {
  flex: none !important;

  width: 100% !important;
  min-width: 0 !important;
  max-width: 100% !important;

  box-sizing: border-box !important;
}


/* Brain reste dans le panneau lui aussi */
.hb-project-roadmap-brain {
  flex: none !important;

  width: 100% !important;
  min-width: 0 !important;
  max-width: 100% !important;

  box-sizing: border-box !important;
}


/* Boutons d'ajout : ne créent plus une colonne supplémentaire */
.hb-project-v2-workspace-side
.hb-project-path-add {
  width: auto !important;
  max-width: 100% !important;
}


/* ============================================================
   GRAND ÉCRAN
   On privilégie une vraie ligne de projet.
   ============================================================ */

@media (min-width: 1250px) {

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-line {
    grid-template-columns:
      repeat(
        auto-fit,
        minmax(220px, 1fr)
      ) !important;
  }

}


/* ============================================================
   TABLETTE
   ============================================================ */

@media (max-width: 1000px) {

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-line {
    grid-template-columns:
      repeat(
        2,
        minmax(0, 1fr)
      ) !important;
  }

}


/* ============================================================
   MOBILE
   ============================================================ */

@media (max-width: 650px) {

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap {
    padding:
      20px 16px 22px !important;
  }

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-line {
    grid-template-columns:
      1fr !important;
  }

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-step,
  .hb-project-path-unassigned,
  .hb-project-roadmap-brain {
    width: 100% !important;
    min-width: 0 !important;
    max-width: 100% !important;
  }

}


/* ============================================================
   HB+ - ROADMAP CONTENUE DANS LA LARGEUR DE PAGE
   ============================================================ */

/*
 * Le chemin reste pleine largeur,
 * mais ne dépasse jamais de son panneau.
 */
.hb-project-v2-workspace-side {
  width: 100% !important;
  max-width: 100% !important;
  overflow: hidden !important;
}

.hb-project-v2-workspace-side
.hb-project-v2-roadmap {
  width: 100% !important;
  max-width: 100% !important;

  box-sizing: border-box !important;

  overflow: hidden !important;

  padding: 26px 28px 28px !important;
}


/* ============================================================
   ÉTAPES RÉPARTIES DANS LE PANNEAU
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line {
  display: grid !important;

  grid-template-columns:
    repeat(
      auto-fit,
      minmax(210px, 1fr)
    ) !important;

  grid-auto-flow: row !important;

  gap: 14px !important;

  width: 100% !important;
  max-width: 100% !important;

  box-sizing: border-box !important;

  padding: 4px 0 8px !important;

  overflow: visible !important;

  scroll-snap-type: none !important;
}


/* Chaque étape s'adapte à la place disponible */
.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step {
  flex: none !important;

  width: 100% !important;
  min-width: 0 !important;
  max-width: 100% !important;

  box-sizing: border-box !important;
}


/* À organiser suit exactement la même logique */
.hb-project-path-unassigned {
  flex: none !important;

  width: 100% !important;
  min-width: 0 !important;
  max-width: 100% !important;

  box-sizing: border-box !important;
}


/* Brain reste dans le panneau lui aussi */
.hb-project-roadmap-brain {
  flex: none !important;

  width: 100% !important;
  min-width: 0 !important;
  max-width: 100% !important;

  box-sizing: border-box !important;
}


/* Boutons d'ajout : ne créent plus une colonne supplémentaire */
.hb-project-v2-workspace-side
.hb-project-path-add {
  width: auto !important;
  max-width: 100% !important;
}


/* ============================================================
   GRAND ÉCRAN
   On privilégie une vraie ligne de projet.
   ============================================================ */

@media (min-width: 1250px) {

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-line {
    grid-template-columns:
      repeat(
        auto-fit,
        minmax(220px, 1fr)
      ) !important;
  }

}


/* ============================================================
   TABLETTE
   ============================================================ */

@media (max-width: 1000px) {

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-line {
    grid-template-columns:
      repeat(
        2,
        minmax(0, 1fr)
      ) !important;
  }

}


/* ============================================================
   MOBILE
   ============================================================ */

@media (max-width: 650px) {

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap {
    padding:
      20px 16px 22px !important;
  }

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-line {
    grid-template-columns:
      1fr !important;
  }

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-step,
  .hb-project-path-unassigned,
  .hb-project-roadmap-brain {
    width: 100% !important;
    min-width: 0 !important;
    max-width: 100% !important;
  }

}

/* ============================================================
   HB+ - PROJECT ROADMAP / TIMELINE HORIZONTALE FINAL V2
   ============================================================ */

/*
 * Une seule surface.
 * La roadmap ne crée jamais de largeur supérieure au projet.
 */

.hb-project-v2-workspace-side {
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  overflow: hidden !important;
}

.hb-project-v2-workspace-side
.hb-project-v2-roadmap {
  position: relative !important;
  top: auto !important;

  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;

  box-sizing: border-box !important;

  margin: 0 !important;
  padding: 28px 30px 30px !important;

  overflow: hidden !important;

  border:
    1px solid rgba(75,57,79,.08) !important;

  border-radius:
    22px !important;

  background:
    rgba(255,255,255,.76) !important;

  box-shadow:
    0 18px 50px
    rgba(64,43,71,.055) !important;

  backdrop-filter:
    blur(18px);
}


/* ============================================================
   HEADER
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-head {
  display: flex !important;

  align-items:
    flex-start !important;

  justify-content:
    space-between !important;

  gap: 20px !important;

  margin-bottom:
    34px !important;
}

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-head > div {
  width: auto !important;
  min-width: 0 !important;
}

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-title {
  margin-top:
    6px !important;

  font-size:
    19px !important;

  line-height:
    1.35 !important;
}


/* ============================================================
   TIMELINE
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line {
  position: relative !important;

  display: grid !important;

  /*
   * Chaque étape reçoit exactement
   * une fraction de la largeur disponible.
   */
  grid-template-columns:
    repeat(
      auto-fit,
      minmax(0, 1fr)
    ) !important;

  align-items:
    start !important;

  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;

  box-sizing:
    border-box !important;

  gap: 0 !important;

  padding:
    8px 0 18px !important;

  margin:
    0 !important;

  overflow:
    visible !important;
}


/* LIGNE HORIZONTALE */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line::before {
  content: "" !important;

  position:
    absolute !important;

  top:
    25px !important;

  left:
    18px !important;

  right:
    18px !important;

  bottom:
    auto !important;

  width:
    auto !important;

  height:
    2px !important;

  background:
    linear-gradient(
      90deg,
      rgba(170,76,130,.30),
      rgba(104,86,109,.13)
    ) !important;

  border-radius:
    999px !important;

  z-index:
    0 !important;

  pointer-events:
    none;
}


/* ============================================================
   JALON
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step {
  position:
    relative !important;

  display:
    grid !important;

  grid-template-columns:
    44px minmax(0,1fr) !important;

  grid-template-rows:
    auto auto auto !important;

  column-gap:
    10px !important;

  row-gap:
    0 !important;

  align-items:
    start !important;

  /*
   * IMPORTANT :
   * aucune largeur fixe.
   */
  width:
    100% !important;

  min-width:
    0 !important;

  max-width:
    none !important;

  box-sizing:
    border-box !important;

  margin:
    0 !important;

  padding:
    0 12px 0 0 !important;

  border:
    0 !important;

  background:
    transparent !important;

  text-align:
    left !important;
}


/* POINT */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-dot {
  position:
    relative !important;

  z-index:
    3 !important;

  grid-column:
    1 !important;

  grid-row:
    1 !important;

  display:
    grid !important;

  place-items:
    center !important;

  width:
    36px !important;

  height:
    36px !important;

  min-width:
    36px !important;

  box-sizing:
    border-box !important;

  margin:
    0 !important;

  border:
    2px solid
    rgba(101,83,106,.16) !important;

  border-radius:
    50% !important;

  background:
    #fff !important;

  color:
    rgba(74,59,79,.55) !important;

  box-shadow:
    0 0 0 5px
    rgba(255,255,255,.82) !important;

  font-size:
    11px !important;

  font-weight:
    800 !important;
}


/* TERMINÉ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step.is-done
.hb-project-v2-roadmap-dot {
  border-color:
    rgba(169,76,129,.25) !important;

  background:
    rgba(169,76,129,.10) !important;

  color:
    #a94c81 !important;
}


/* ÉTAPE ACTUELLE */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step.is-current
.hb-project-v2-roadmap-dot {
  border-color:
    #aa4d83 !important;

  background:
    #aa4d83 !important;

  color:
    #fff !important;

  box-shadow:
    0 0 0 6px
    rgba(170,77,131,.09) !important;
}


/* ============================================================
   TEXTE DU JALON
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step
> div:not(.hb-project-path-tasks) {
  grid-column:
    2 !important;

  grid-row:
    1 / 3 !important;

  min-width:
    0 !important;

  padding-top:
    1px !important;
}

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step
> div:not(.hb-project-path-tasks)
> strong {
  display:
    block !important;

  overflow-wrap:
    anywhere;

  color:
    #4c3e50 !important;

  font-size:
    12px !important;

  font-weight:
    700 !important;

  line-height:
    1.25 !important;
}

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-step
> div:not(.hb-project-path-tasks)
> small {
  display:
    block !important;

  margin-top:
    4px !important;

  color:
    rgba(77,62,81,.48) !important;

  font-size:
    9px !important;

  line-height:
    1.3 !important;
}


/* ============================================================
   TÂCHES DU JALON
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-path-tasks {
  grid-column:
    1 / -1 !important;

  grid-row:
    3 !important;

  width:
    calc(100% - 10px) !important;

  min-width:
    0 !important;

  box-sizing:
    border-box !important;

  margin:
    14px 10px 0 0 !important;

  padding:
    10px 0 0 12px !important;

  border-left:
    1px solid
    rgba(170,76,130,.12);

  display:
    grid !important;

  gap:
    6px !important;
}

.hb-project-v2-workspace-side
.hb-project-path-task {
  width:
    100% !important;

  min-width:
    0 !important;

  max-width:
    100% !important;

  box-sizing:
    border-box !important;

  grid-template-columns:
    20px minmax(0,1fr) !important;

  padding:
    7px 8px !important;
}

/*
 * Le select reste fonctionnel,
 * mais ne déforme plus le jalon.
 */
.hb-project-v2-workspace-side
.hb-project-path-task select {
  grid-column:
    2 !important;

  width:
    100% !important;

  min-width:
    0 !important;

  max-width:
    100% !important;

  margin-top:
    4px !important;
}


/* ============================================================
   À ORGANISER + BRAIN
   Ils deviennent une seconde ligne de la surface.
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-path-unassigned,
.hb-project-v2-workspace-side
.hb-project-roadmap-brain {
  grid-column:
    1 / -1 !important;

  width:
    100% !important;

  min-width:
    0 !important;

  max-width:
    100% !important;

  box-sizing:
    border-box !important;

  margin:
    18px 0 0 !important;
}


/* À ORGANISER */

.hb-project-v2-workspace-side
.hb-project-path-unassigned {
  padding:
    16px !important;

  border:
    1px dashed
    rgba(71,57,76,.13) !important;

  border-radius:
    14px !important;

  background:
    rgba(255,255,255,.30) !important;
}


/* BRAIN */

.hb-project-v2-workspace-side
.hb-project-roadmap-brain {
  padding:
    16px 18px !important;

  border-radius:
    14px !important;

  background:
    rgba(170,76,130,.045) !important;
}


/* ============================================================
   BOUTONS AJOUT
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-path-add {
  width:
    auto !important;

  min-width:
    0 !important;

  max-width:
    100% !important;
}


/* ============================================================
   RESPONSIVE
   ============================================================ */

@media (max-width: 1050px) {

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap {
    padding:
      24px 20px 26px !important;
  }

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-line {
    grid-template-columns:
      repeat(
        3,
        minmax(0,1fr)
      ) !important;

    row-gap:
      28px !important;
  }

  /*
   * Avec retour à la ligne,
   * on retire la grande ligne unique.
   */
  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-line::before {
    display:
      none !important;
  }
}


@media (max-width: 650px) {

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap {
    padding:
      20px 16px 22px !important;
  }

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-line {
    grid-template-columns:
      1fr !important;

    row-gap:
      18px !important;
  }

}


/* ============================================================
   HB+ - PROJECT PATH V4
   ROADMAP CHRONOLOGIQUE HORIZONTALE
   ============================================================ */


/* Le chemin repasse au-dessus du reste du workspace. */

.hb-project-v2-workspace {
  display: flex !important;

  flex-direction: column !important;

  gap: 18px !important;

  width: 100% !important;
}


.hb-project-v2-workspace-side {
  order: -1 !important;

  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
}


.hb-project-v2-workspace-main {
  order: 2 !important;

  width: 100% !important;
  min-width: 0 !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap {
  position: relative !important;

  top: auto !important;

  width: 100% !important;
  max-width: 100% !important;

  box-sizing: border-box !important;

  margin: 0 !important;

  padding:
    26px 28px 28px !important;

  overflow: hidden !important;
}


/*
 * L'ancien conteneur ne pilote plus
 * la géométrie de notre nouvelle roadmap.
 */

.hb-project-v2-roadmap-line {
  display: block !important;

  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;

  padding: 0 !important;

  overflow: visible !important;
}


/* ============================================================
   TIMELINE
   ============================================================ */

.hb-path-v4 {
  position: relative;

  display: grid;

  grid-template-columns:
    repeat(
      var(--hb-path-count),
      minmax(0, 1fr)
    );

  width: 100%;
  min-width: 0;

  box-sizing: border-box;

  margin-top: 12px;

  padding:
    18px 8px 24px;
}


/*
 * Ligne continue du premier au dernier jalon.
 */

.hb-path-v4-track {
  position: absolute;

  z-index: 0;

  top: 35px;

  left:
    calc(
      50% /
      var(--hb-path-count)
    );

  right:
    calc(
      50% /
      var(--hb-path-count)
    );

  height: 2px;

  border-radius: 999px;

  background:
    rgba(80,61,85,.11);

  pointer-events: none;
}


/* ============================================================
   ÉTAPE
   ============================================================ */

.hb-path-v4-step {
  position: relative;

  z-index: 1;

  min-width: 0;

  box-sizing: border-box;

  padding:
    0 8px;

  text-align: center;
}


/* POINT */

.hb-path-v4-dot {
  position: relative;

  z-index: 3;

  display: grid;

  place-items: center;

  width: 36px;
  height: 36px;

  box-sizing: border-box;

  margin:
    0 auto;

  padding: 0;

  border:
    2px solid
    rgba(82,63,87,.14);

  border-radius: 50%;

  background: #fff;

  color:
    rgba(69,53,74,.48);

  box-shadow:
    0 0 0 6px
    rgba(255,255,255,.92);

  font:
    inherit;

  font-size: 10px;
  font-weight: 800;

  cursor: pointer;

  transition:
    transform .16s ease,
    box-shadow .16s ease,
    background .16s ease;
}


.hb-path-v4-dot:hover {
  transform:
    scale(1.06);
}


/* TERMINÉ */

.hb-path-v4-step.is-done
.hb-path-v4-dot {
  border-color:
    rgba(170,76,130,.20);

  background:
    rgba(170,76,130,.08);

  color: #aa4d83;
}


/* EN COURS */

.hb-path-v4-step.is-current
.hb-path-v4-dot {
  border-color:
    #aa4d83;

  background:
    #aa4d83;

  color: #fff;

  box-shadow:
    0 0 0 6px
    rgba(170,76,130,.08);
}


/* ============================================================
   TITRE / STATUT
   ============================================================ */

.hb-path-v4-copy {
  display: grid;

  justify-items: center;

  gap: 3px;

  min-width: 0;

  padding:
    10px 4px 0;
}


.hb-path-v4-copy strong {
  display: block;

  width: 100%;
  max-width: 155px;

  color:
    var(--hb-text-strong);

  font-size: 11px;
  font-weight: 700;

  line-height: 1.3;

  overflow-wrap: break-word;
}


.hb-path-v4-copy small {
  margin-top: 2px;

  color:
    rgba(70,55,75,.36);

  font-size: 8px;
  font-weight: 750;

  letter-spacing: .05em;
}


.hb-path-v4-step.is-current
.hb-path-v4-copy small {
  color: #aa4d83;
}


.hb-path-v4-copy span {
  color:
    rgba(70,55,75,.38);

  font-size: 8px;
  font-weight: 600;
}


/* ============================================================
   SUPPRESSION
   ============================================================ */

.hb-path-v4-delete {
  position: absolute;

  top: -12px;
  right: 7px;

  display: grid;

  place-items: center;

  width: 21px;
  height: 21px;

  padding: 0;

  border: 0;
  border-radius: 6px;

  background:
    transparent;

  color:
    rgba(70,55,75,.22);

  font:
    inherit;

  font-size: 13px;

  opacity: 0;

  cursor: pointer;

  transition:
    opacity .15s ease,
    background .15s ease;
}


.hb-path-v4-step:hover
.hb-path-v4-delete {
  opacity: 1;
}


.hb-path-v4-delete:hover {
  background:
    rgba(170,70,80,.055);

  color:
    #a64b56;
}


/* ============================================================
   ACTIONS SOUS LE CHEMIN
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-path-add {
  margin-top: 12px !important;
}


.hb-project-v2-workspace-side
.hb-project-path-add:disabled {
  opacity: .42;

  cursor: not-allowed;
}


/* ============================================================
   MOBILE / TABLETTE
   ============================================================ */

/*
 * Desktop :
 * 1 à 8 étapes réparties sur toute la largeur.
 *
 * Petit écran :
 * on conserve la chronologie avec scroll horizontal.
 */

@media(max-width: 900px) {

  .hb-path-v4 {
    display: flex;

    gap: 0;

    overflow-x: auto;
    overflow-y: hidden;

    padding-bottom: 18px;

    scroll-snap-type:
      x proximity;
  }


  .hb-path-v4-step {
    flex:
      0 0 170px;

    scroll-snap-align:
      start;
  }


  .hb-path-v4-track {
    display: none;
  }

}


@media(max-width: 650px) {

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap {
    padding:
      21px 16px 23px !important;
  }


  .hb-path-v4-step {
    flex-basis:
      155px;
  }

}




/* ============================================================
   HB+ · PROJECT PATH V4 · ISOLATION FINALE
   ============================================================ */

/*
 * Le conteneur historique n'est plus une timeline.
 * Il sert uniquement d'enveloppe verticale aux blocs V4.
 */
.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line {
  position: relative !important;

  display: block !important;

  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;

  margin: 0 !important;
  padding: 0 !important;

  overflow: visible !important;

  scroll-snap-type: none !important;
}

/*
 * Désactivation définitive de l'ancienne ligne.
 * V4 possède sa propre track.
 */
.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line::before {
  content: none !important;
  display: none !important;
}


/* ============================================================
   TIMELINE V4
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line
.hb-path-v4 {
  position: relative !important;

  display: grid !important;

  grid-template-columns:
    repeat(
      var(--hb-path-count),
      minmax(0, 1fr)
    ) !important;

  grid-auto-flow: column !important;

  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;

  box-sizing: border-box !important;

  margin: 18px 0 0 !important;

  padding:
    18px 12px 26px !important;

  overflow: visible !important;
}


/* ============================================================
   LIGNE ENTRE LES JALONS
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line
.hb-path-v4-track {
  position: absolute !important;

  z-index: 0 !important;

  top: 35px !important;

  left:
    calc(
      50% /
      var(--hb-path-count)
    ) !important;

  right:
    calc(
      50% /
      var(--hb-path-count)
    ) !important;

  width: auto !important;
  height: 2px !important;

  border-radius: 999px !important;

  background:
    rgba(80,61,85,.12) !important;

  pointer-events: none !important;
}


/* ============================================================
   JALONS
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line
.hb-path-v4-step {
  position: relative !important;

  z-index: 1 !important;

  display: block !important;

  width: auto !important;
  max-width: none !important;
  min-width: 0 !important;

  box-sizing: border-box !important;

  margin: 0 !important;

  padding:
    0 10px !important;

  text-align: center !important;

  background: transparent !important;
  border: 0 !important;
}


/* POINT */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line
.hb-path-v4-dot {
  position: relative !important;

  z-index: 3 !important;

  display: grid !important;
  place-items: center !important;

  width: 36px !important;
  height: 36px !important;

  min-width: 36px !important;
  max-width: 36px !important;

  box-sizing: border-box !important;

  margin:
    0 auto !important;

  padding: 0 !important;

  border:
    2px solid
    rgba(82,63,87,.14) !important;

  border-radius:
    50% !important;

  background:
    #fff !important;

  color:
    rgba(69,53,74,.48) !important;
}


/* TERMINÉ */

.hb-project-v2-workspace-side
.hb-path-v4-step.is-done
.hb-path-v4-dot {
  border-color:
    rgba(170,76,130,.20) !important;

  background:
    rgba(170,76,130,.08) !important;

  color:
    #aa4d83 !important;
}


/* ÉTAPE ACTIVE */

.hb-project-v2-workspace-side
.hb-path-v4-step.is-current
.hb-path-v4-dot {
  border-color:
    #aa4d83 !important;

  background:
    #aa4d83 !important;

  color:
    #fff !important;

  box-shadow:
    0 0 0 6px
    rgba(170,76,130,.08) !important;
}


/* ============================================================
   TEXTE
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line
.hb-path-v4-copy {
  display: grid !important;

  justify-items: center !important;

  gap: 4px !important;

  width: 100% !important;
  min-width: 0 !important;

  box-sizing: border-box !important;

  padding:
    11px 4px 0 !important;

  text-align:
    center !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line
.hb-path-v4-copy strong {
  display: block !important;

  width: 100% !important;
  max-width: 150px !important;

  margin:
    0 auto !important;

  font-size:
    11px !important;

  font-weight:
    700 !important;

  line-height:
    1.35 !important;

  text-align:
    center !important;

  white-space:
    normal !important;

  overflow-wrap:
    break-word !important;

  word-break:
    normal !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line
.hb-path-v4-copy small {
  display: block !important;

  margin-top:
    2px !important;

  font-size:
    8px !important;

  font-weight:
    750 !important;

  line-height:
    1.2 !important;

  text-align:
    center !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line
.hb-path-v4-copy span {
  display: block !important;

  font-size:
    8px !important;

  line-height:
    1.25 !important;

  text-align:
    center !important;
}


/* ============================================================
   BRAIN + ACTIONS SOUS LE CHEMIN
   ============================================================ */

.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line
.hb-project-roadmap-brain {
  display: block !important;

  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;

  box-sizing:
    border-box !important;

  margin-top:
    22px !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap-line
.hb-project-path-add {
  width: auto !important;

  max-width:
    100% !important;

  margin-top:
    14px !important;
}


/* ============================================================
   RESPONSIVE
   ============================================================ */

@media(max-width: 900px) {

  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-line
  .hb-path-v4 {
    display: flex !important;

    gap: 0 !important;

    overflow-x:
      auto !important;

    overflow-y:
      hidden !important;

    padding-bottom:
      20px !important;

    scroll-snap-type:
      x proximity !important;
  }


  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-line
  .hb-path-v4-step {
    flex:
      0 0 170px !important;

    width:
      170px !important;

    scroll-snap-align:
      start;
  }


  .hb-project-v2-workspace-side
  .hb-project-v2-roadmap-line
  .hb-path-v4-track {
    display:
      none !important;
  }

}


/* ============================================================
   HB+ - FICHE PROJET · PROTOTYPE 2
   CARTE IMMERSIVE
   Couche visuelle uniquement - logique métier inchangée
   ============================================================ */


/* ============================================================
   PAGE
   ============================================================ */

.hb-project-v2 {
  --project-pink: #AA3BFF;
  --project-purple: #8d49ba;
  --project-deep: #473747;
  --project-muted: rgba(71,55,75,.52);
  --project-line: rgba(91,68,95,.09);

  width: 100% !important;
}


.hb-project-v2-main {
  width: 100% !important;
  max-width: none !important;

  box-sizing: border-box;

  padding:
    22px 30px 48px !important;
}


/* ============================================================
   HERO IMMERSIF
   ============================================================ */

.hb-project-v2-hero {
  position: relative !important;

  isolation: isolate;

  width: 100% !important;

  min-height: 250px !important;

  box-sizing: border-box;

  overflow: hidden;

  padding:
    34px 38px 72px !important;

  border: 0 !important;

  border-radius:
    24px 24px 0 0 !important;

  background:
    radial-gradient(
      circle at 76% 30%,
      rgba(229,214,255,.96) 0 4%,
      rgba(211,185,255,.34) 9%,
      transparent 20%
    ),
    linear-gradient(
      125deg,
      #6f35d5 0%,
      #8b4de8 40%,
      #a66cf2 67%,
      #c49af7 100%
    ) !important;

  color: white !important;

  box-shadow:
    0 25px 75px
    rgba(72,43,120,.14);
}


/* lumière */

.hb-project-v2-hero::before {
  content: "";

  position: absolute;

  z-index: -2;

  inset: 0;

  pointer-events: none;

  background:
    linear-gradient(
      180deg,
      rgba(255,255,255,.03),
      rgba(82,38,89,.05)
    );
}


/* paysage abstrait */

.hb-project-v2-hero::after {
  content: "";

  position: absolute;

  z-index: -1;

  left: -6%;
  right: -6%;
  bottom: -135px;

  height: 245px;

  pointer-events: none;

  border-radius: 50% 48% 0 0;

  transform:
    rotate(-2deg);

  background:
    linear-gradient(
      135deg,
      rgba(90,49,123,.23),
      rgba(180,139,245,.18)
    );

  box-shadow:
    240px -38px 0
    rgba(116,73,153,.10),
    520px -8px 0
    rgba(103,64,145,.07);
}


/* ============================================================
   TEXTES HERO
   ============================================================ */

.hb-project-v2-hero,
.hb-project-v2-hero * {
  border-color:
    rgba(255,255,255,.22);
}


.hb-project-v2-hero h1,
.hb-project-v2-title,
.hb-project-v2-title h1 {
  max-width:
    760px;

  margin-top:
    8px !important;

  color:
    #fff !important;

  font-size:
    clamp(30px, 3.1vw, 46px) !important;

  font-weight:
    720 !important;

  line-height:
    1.05 !important;

  letter-spacing:
    -.035em !important;
}


.hb-project-v2-hero p,
.hb-project-v2-hero small,
.hb-project-v2-hero span {
  color:
    rgba(255,255,255,.74);
}


.hb-project-v2-hero button {
  color: inherit;
}


/* ============================================================
   BADGES / INFOS HERO
   ============================================================ */

.hb-project-v2-status,
.hb-project-v2-badge,
.hb-project-v2-type {
  border-color:
    rgba(255,255,255,.25) !important;

  background:
    rgba(255,255,255,.12) !important;

  color:
    white !important;

  backdrop-filter:
    blur(12px);
}


/* ============================================================
   MÉTRIQUES FLOTTANTES
   ============================================================ */

.hb-project-v2-metrics {
  position: relative !important;

  z-index: 10;

  width:
    calc(100% - 76px) !important;

  max-width:
    none !important;

  box-sizing:
    border-box;

  margin:
    -48px 38px 0 !important;

  overflow: hidden;

  border:
    1px solid
    rgba(255,255,255,.62) !important;

  border-radius:
    17px !important;

  background:
    rgba(255,255,255,.91) !important;

  box-shadow:
    0 19px 52px
    rgba(71,48,77,.10) !important;

  backdrop-filter:
    blur(24px);
}


.hb-project-v2-metric {
  min-height:
    76px;

  padding:
    17px 19px !important;

  border-right:
    1px solid
    rgba(82,62,87,.065) !important;
}


.hb-project-v2-metric:last-child {
  border-right: 0 !important;
}


.hb-project-v2-metric > span {
  color:
    rgba(71,55,75,.38) !important;

  font-size:
    8px !important;

  font-weight:
    800 !important;

  letter-spacing:
    .09em !important;
}


.hb-project-v2-metric > strong {
  margin-top:
    4px !important;

  color:
    #4b3b50 !important;

  font-size:
    16px !important;

  font-weight:
    750 !important;
}


/* ============================================================
   WORKSPACE
   ============================================================ */

.hb-project-v2-workspace {
  width: 100% !important;

  margin-top:
    24px !important;

  gap:
    18px !important;
}


/* ============================================================
   ROADMAP - GRANDE CARTE BLANCHE
   ============================================================ */

.hb-project-v2-workspace-side {
  width: 100% !important;
  max-width: 100% !important;
}


.hb-project-v2-workspace-side
.hb-project-v2-roadmap,
.hb-project-v2-roadmap {
  position: relative !important;

  width: 100% !important;
  max-width: 100% !important;

  box-sizing: border-box;

  margin:
    0 !important;

  padding:
    27px 27px 25px !important;

  overflow: hidden !important;

  border:
    1px solid
    rgba(79,60,83,.075) !important;

  border-radius:
    20px !important;

  background:
    rgba(255,255,255,.93) !important;

  box-shadow:
    0 14px 48px
    rgba(66,44,72,.055) !important;

  backdrop-filter:
    blur(18px);
}


/* halo violet HB+ à droite */

.hb-project-v2-roadmap::after {
  content: "";

  position: absolute;

  top: -90px;
  right: -70px;

  width: 250px;
  height: 250px;

  border-radius:
    50%;

  pointer-events: none;

  background:
    radial-gradient(
      circle,
      rgba(199,82,147,.055),
      transparent 68%
    );
}


/* ============================================================
   HEADER ROADMAP
   ============================================================ */

.hb-project-v2-roadmap-head {
  position: relative;

  z-index: 2;

  align-items:
    flex-start !important;

  margin-bottom:
    22px !important;
}


.hb-project-v2-roadmap-head > div > span {
  color:
    #b04b82 !important;

  font-size:
    8px !important;

  font-weight:
    820 !important;

  letter-spacing:
    .12em !important;
}


.hb-project-v2-roadmap-title {
  margin-top:
    5px !important;

  color:
    #493b4d !important;

  font-size:
    17px !important;

  font-weight:
    720 !important;

  line-height:
    1.35 !important;
}


.hb-project-v2-inline-objective {
  color:
    #493b4d !important;

  font-weight:
    720 !important;
}


.hb-project-v2-inline-objective.is-empty {
  color:
    #b14d84 !important;
}


/* progression */

.hb-project-v2-roadmap-head > strong {
  display: grid !important;

  place-items: center;

  min-width:
    48px;

  height:
    32px;

  box-sizing:
    border-box;

  margin: 0 !important;

  padding:
    0 10px !important;

  border-radius:
    10px !important;

  background:
    rgba(188,77,139,.075) !important;

  color:
    #b34d84 !important;

  font-size:
    11px !important;

  font-weight:
    800 !important;
}


/* ============================================================
   CHEMIN HORIZONTAL V4
   ============================================================ */

.hb-project-v2-roadmap-line {
  width: 100% !important;
  min-width: 0 !important;

  box-sizing:
    border-box;

  overflow:
    visible !important;
}


.hb-path-v4 {
  width: 100% !important;
  max-width: 100% !important;

  box-sizing:
    border-box !important;

  margin-top:
    6px !important;

  padding:
    18px 8px 22px !important;
}


/* ligne */

.hb-path-v4-track {
  height:
    2px !important;

  background:
    linear-gradient(
      90deg,
      rgba(184,76,139,.32),
      rgba(97,76,101,.10)
    ) !important;
}


/* points */

.hb-path-v4-dot {
  width:
    38px !important;

  height:
    38px !important;

  min-width:
    38px !important;

  border:
    1px solid
    rgba(82,63,87,.13) !important;

  background:
    #fff !important;

  color:
    rgba(71,55,75,.50) !important;

  box-shadow:
    0 0 0 6px
    #fff !important;

  font-size:
    10px !important;
}


.hb-path-v4-step.is-current
.hb-path-v4-dot {
  border-color:
    #b44e87 !important;

  background:
    linear-gradient(
      135deg,
      #b44d87,
      #9349b9
    ) !important;

  color:
    white !important;

  box-shadow:
    0 0 0 6px
    rgba(183,77,137,.075) !important;
}


.hb-path-v4-step.is-done
.hb-path-v4-dot {
  border-color:
    rgba(181,76,136,.20) !important;

  background:
    rgba(181,76,136,.08) !important;

  color:
    #ad4c82 !important;
}


/* labels */

.hb-path-v4-copy {
  padding-top:
    10px !important;
}


.hb-path-v4-copy strong {
  max-width:
    145px !important;

  color:
    #493c4d !important;

  font-size:
    10px !important;

  line-height:
    1.35 !important;
}


.hb-path-v4-copy small {
  margin-top:
    3px !important;

  color:
    rgba(73,59,77,.34) !important;

  font-size:
    7px !important;

  letter-spacing:
    .04em !important;
}


.hb-path-v4-step.is-current
.hb-path-v4-copy small {
  display:
    inline-flex !important;

  width:
    fit-content;

  margin:
    5px auto 0 !important;

  padding:
    3px 6px;

  border-radius:
    6px;

  background:
    rgba(184,76,139,.075);

  color:
    #b34d84 !important;
}


/* compteur tâches */

.hb-path-v4-copy span {
  margin-top:
    2px;

  color:
    rgba(73,59,77,.34) !important;

  font-size:
    7px !important;
}


/* ============================================================
   ACTIONS ROADMAP
   ============================================================ */

.hb-project-path-add,
.hb-project-path-brain-trigger {
  min-height:
    34px;

  padding:
    0 12px !important;

  border:
    1px solid
    rgba(183,76,137,.18) !important;

  border-radius:
    10px !important;

  background:
    rgba(190,80,144,.035) !important;

  color:
    #b24d84 !important;

  font-size:
    9px !important;

  font-weight:
    740 !important;
}


.hb-project-path-add:hover,
.hb-project-path-brain-trigger:hover {
  background:
    rgba(190,80,144,.075) !important;
}


/* ============================================================
   BRAIN
   ============================================================ */

.hb-project-roadmap-brain {
  width:
    100% !important;

  max-width:
    100% !important;

  box-sizing:
    border-box !important;

  margin-top:
    19px !important;

  padding:
    14px !important;

  border:
    1px solid
    rgba(191,78,143,.11) !important;

  border-radius:
    14px !important;

  background:
    linear-gradient(
      135deg,
      rgba(250,239,247,.76),
      rgba(255,248,251,.88)
    ) !important;
}


.hb-project-roadmap-brain-head > div > span {
  color:
    #bb4d8b !important;
}


/* ============================================================
   CARTES SECONDAIRES
   NOTES / ACTIVITÉ / ETC.
   ============================================================ */

.hb-project-v2-card,
.hb-project-v2-notes {
  border:
    1px solid
    rgba(80,61,85,.07) !important;

  border-radius:
    18px !important;

  background:
    rgba(255,255,255,.91) !important;

  box-shadow:
    0 12px 38px
    rgba(65,44,71,.045) !important;
}


.hb-project-v2-card:hover,
.hb-project-v2-notes:hover {
  border-color:
    rgba(183,76,137,.10) !important;
}


/* titres */

.hb-project-v2-section-head > div > span {
  color:
    rgba(162,76,127,.62) !important;

  font-size:
    8px !important;

  font-weight:
    800 !important;

  letter-spacing:
    .11em !important;
}


.hb-project-v2-section-head h2 {
  color:
    #493c4d !important;

  font-size:
    16px !important;

  font-weight:
    710 !important;
}


/* ============================================================
   NOTES
   ============================================================ */

.hb-project-v2-note-input {
  padding:
    4px !important;

  border:
    1px solid
    rgba(77,59,81,.075) !important;

  border-radius:
    10px !important;

  background:
    rgba(250,247,250,.72) !important;
}


.hb-project-v2-note-input input {
  background:
    transparent !important;
}


.hb-project-v2-note-input button {
  border-radius:
    8px !important;

  background:
    linear-gradient(
      135deg,
      #b64d87,
      #984cb1
    ) !important;

  color:
    white !important;
}


/* ============================================================
   RESPONSIVE
   ============================================================ */

@media(max-width: 900px) {

  .hb-project-v2-main {
    padding:
      16px !important;
  }


  .hb-project-v2-hero {
    min-height:
      230px !important;

    padding:
      26px 22px 70px !important;
  }


  .hb-project-v2-metrics {
    width:
      calc(100% - 28px) !important;

    margin:
      -46px 14px 0 !important;
  }


  .hb-project-v2-roadmap {
    padding:
      22px 17px !important;
  }

}


@media(max-width: 600px) {

  .hb-project-v2-hero h1,
  .hb-project-v2-title,
  .hb-project-v2-title h1 {
    font-size:
      29px !important;
  }


  .hb-project-v2-metrics {
    overflow-x:
      auto;
  }


  .hb-project-v2-metric {
    min-width:
      145px;
  }

}





/* ============================================================
   HB+ - AJOUT ACTION PROJET
   ============================================================ */

.hb-project-action-create {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;

  margin: 4px 0 14px;
  padding: 5px;

  border: 1px solid rgba(77,59,81,.08);
  border-radius: 12px;

  background: rgba(250,247,250,.72);
}

.hb-project-action-create input {
  width: 100%;
  min-width: 0;

  padding: 10px 12px;

  border: 0;
  outline: 0;

  background: transparent;

  color: #493c4d;
  font: inherit;
  font-size: 13px;
}

.hb-project-action-create input::placeholder {
  color: rgba(73,60,77,.42);
}

.hb-project-action-create button {
  height: 36px;

  padding: 0 14px;

  border: 0;
  border-radius: 9px;

  background:
    linear-gradient(
      135deg,
      #b64d87,
      #984cb1
    );

  color: white;

  font: inherit;
  font-size: 12px;
  font-weight: 700;

  cursor: pointer;

  transition:
    transform .15s ease,
    opacity .15s ease;
}

.hb-project-action-create button:hover:not(:disabled) {
  transform: translateY(-1px);
}

.hb-project-action-create button:disabled {
  opacity: .45;
  cursor: default;
}

`
