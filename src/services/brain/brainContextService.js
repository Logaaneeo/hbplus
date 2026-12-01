import {
  getIdees,
  getTop3,
  getProjets,
  getElementsProjets,
  getObjectifsEntreprise,
} from '../../db.js'
import { timestampDeadlineLocale } from '../../utils/dateLocal.js'

function estTermine(item) {
  const statut = String(item?.statut || '').toLowerCase()

  return (
    statut === 'terminé' ||
    statut === 'terminée' ||
    item?.completee === true
  )
}

function estEnAttente(item) {
  const statut = String(item?.statut || '').toLowerCase()

  return (
    statut === 'en attente' ||
    statut === 'bloqué' ||
    statut === 'bloquee' ||
    statut === 'bloquée'
  )
}

function joursAvant(date) {
  if (!date) return null

  const cible = new Date(date)
  const maintenant = new Date()

  cible.setHours(23, 59, 59, 999)

  const diff =
    cible.getTime() -
    maintenant.getTime()

  return Math.ceil(
    diff / 86400000
  )
}

function nettoyerObjectifEntreprise(objectif) {
  return {
    id:
      objectif?.id ?? null,

    titre:
      objectif?.titre ||
      objectif?.nom ||
      objectif?.objectif ||
      '',

    description:
      objectif?.description ||
      null,

    statut:
      objectif?.statut ||
      null,

    principal:
      objectif?.principal === true,

    deadline:
      objectif?.deadline ||
      objectif?.date_cible ||
      null,
  }
}


function nettoyerIdee(idee) {
  return {
    id: idee.id,

    texte:
      idee.texte ||
      idee.titre ||
      '',

    type:
      idee.type ||
      null,

    sphere:
      idee.sphere ||
      null,

    statut:
      idee.statut ||
      null,

    score:
      Number(
        idee.score || 0
      ),

    deadline:
      idee.deadline ||
      null,

    est_top3:
      Boolean(
        idee.est_top3
      ),

    pourquoi:
      idee.pourquoi ||
      null,

    prochaine_action:
      idee.prochaine_action ||
      null,
  }
}

function nettoyerProjet(
  projet,
  elements = []
) {
  /*
   * MINIMISATION DONNEES BRAIN
   *
   * Brain n'a pas besoin de recevoir l'intégralité
   * de l'historique opérationnel d'un projet.
   *
   * On conserve uniquement les éléments actifs
   * et on limite leur nombre.
   */
  const elementsPropres =
    (elements || [])
      .filter(
        (item) => !estTermine(item)
      )
      .map(nettoyerIdee)
      .slice(0, 15)

  const actifs =
    elementsPropres

  const bloques =
    actifs.filter(estEnAttente)

  const prochaineAction =
    [...actifs]
      .sort((a, b) => {
        const aAvecAction =
          Boolean(a.prochaine_action)

        const bAvecAction =
          Boolean(b.prochaine_action)

        if (aAvecAction !== bAvecAction) {
          return (
            Number(bAvecAction) -
            Number(aAvecAction)
          )
        }

        if (
          Boolean(a.est_top3) !==
          Boolean(b.est_top3)
        ) {
          return (
            Number(b.est_top3) -
            Number(a.est_top3)
          )
        }

        const aDeadline =
          timestampDeadlineLocale(
            a.deadline
          )

        const bDeadline =
          timestampDeadlineLocale(
            b.deadline
          )

        if (aDeadline !== bDeadline) {
          return aDeadline - bDeadline
        }

        return (
          Number(b.score || 0) -
          Number(a.score || 0)
        )
      })[0] || null

  return {
    id: projet.id,

    nom:
      projet.nom ||
      '',

    statut:
      projet.statut ||
      'En cours',

    progression:
      Number(
        projet.progression || 0
      ),

    deadline:
      projet.deadline ||
      null,

    objectifs:
      projet.objectifs ||
      null,

    jours_restants:
      joursAvant(
        projet.deadline
      ),

    elements:
      elementsPropres,

    nb_elements:
      elementsPropres.length,

    nb_elements_actifs:
      actifs.length,

    nb_bloques:
      bloques.length,

    elements_bloques:
      bloques,

    prochaine_action:
      prochaineAction,
  }
}

export async function construireContexteBrain(
  utilisateurId
) {
  if (!utilisateurId) {
    return {
      date: new Date()
        .toISOString()
        .slice(0, 10),

      top3: [],
      projets_actifs: [],
      en_attente: [],
      deadlines_proches: [],
      charge_active: 0,
    }
  }

  try {
    const [
      idees,
      top3,
      projets,
        objectifsEntreprise,
    ] = await Promise.all([
      getIdees(utilisateurId),
      getTop3(utilisateurId),
      getProjets(utilisateurId),
        getObjectifsEntreprise(utilisateurId),
    ])

      const objectifsActifs =
        (objectifsEntreprise || []).filter(
          (objectif) =>
            objectif.statut !== 'archive'
        )

      const objectifPrincipal =
        objectifsActifs.find(
          (objectif) => objectif.principal === true
        ) || null

    const ideesActives =
      (idees || []).filter(
        (idee) =>
          !idee.archive &&
          !estTermine(idee)
      )

    const projetsActifs =
      (projets || []).filter(
        (projet) => {
          const statut =
            String(
              projet.statut || ''
            ).toLowerCase()

          return (
            !projet.archive &&
            statut !== 'terminé' &&
            statut !== 'terminée'
          )
        }
      )

    const elementsParProjet =
      await getElementsProjets(
        projetsActifs.map(
          (projet) => projet.id
        )
      )

    const nettoyerProjetAvecElements =
      (projet) =>
        nettoyerProjet(
          projet,
          elementsParProjet[
            String(projet.id)
          ] || []
        )

    const enAttente =
      ideesActives
        .filter(estEnAttente)
        .slice(0, 10)
        .map(nettoyerIdee)

    const deadlinesProches =
      projetsActifs
        .map(nettoyerProjetAvecElements)
        .filter((projet) => {
          if (
            projet.jours_restants === null
          ) {
            return false
          }

          return (
            projet.jours_restants >= 0 &&
            projet.jours_restants <= 30
          )
        })
        .sort(
          (a, b) =>
            a.jours_restants -
            b.jours_restants
        )
        .slice(0, 8)

    return {
      date:
        new Date()
          .toISOString()
          .slice(0, 10),

      top3:
        (top3 || [])
          .filter(
            (item) =>
              !estTermine(item)
          )
          .map(nettoyerIdee),

      projets_actifs:
        projetsActifs
          .map(nettoyerProjetAvecElements)
          .slice(0, 12),

      objectif_principal:
        objectifPrincipal
          ? nettoyerObjectifEntreprise(
              objectifPrincipal
            )
          : null,

      objectifs_entreprise:
        objectifsActifs
          .map(
            nettoyerObjectifEntreprise
          )
          .slice(0, 10),

      en_attente:
        enAttente,

      deadlines_proches:
        deadlinesProches,

      charge_active:
        ideesActives.length,
    }
  } catch (error) {
    console.error(
      '[HB+] Impossible de construire le contexte Brain :',
      error
    )

    return {
      date: new Date()
        .toISOString()
        .slice(0, 10),

      top3: [],
      projets_actifs: [],
      en_attente: [],
      deadlines_proches: [],
      charge_active: 0,
    }
  }
}
