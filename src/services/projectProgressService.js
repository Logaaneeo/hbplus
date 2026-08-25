import { supabase } from './supabase/client.js'

import {
  getElementsProjet,
  getEtapesProjet,
  mettreAJourEtapeProjet,
  mettreAJourProjet,
  getProjetIdsPourIdee,
  mettreAJourIdee,
  terminerIdeeAvecSynchronisationTop3,
  archiverIdeeAvecSynchronisation,
  supprimerIdeeDefinitivement,
  rangerElementDansEtapeProjet,
  delierElementDeProjet,
  lierElementAProjet,
} from '../db.js'


/*
 * ============================================================
 * HB+ — MOTEUR CENTRAL DE PROGRESSION PROJET
 * ============================================================
 *
 * SOURCE DE VÉRITÉ
 *
 * idees
 *   → état réel des actions
 *
 * idees_projets
 *   → rattachement action → projet → étape
 *
 * etapes_projet
 *   → structure du Chemin
 *
 * projets.progression
 *   → progression consolidée
 *
 * Ce service ne dépend d'aucune page React.
 * Il peut donc être appelé depuis :
 *
 * - Projet
 * - Dashboard
 * - Briefing
 * - Banque à idées
 * - future application mobile
 */


/*
 * Une action est considérée terminée si au moins
 * l'un des états métier centraux l'indique.
 */

function actionEstTerminee(action) {
  return (
    action?.traite === true ||
    action?.completee === true ||
    action?.statut === 'Terminée' ||
    action?.statut === 'Terminé'
  )
}


/*
 * ============================================================
 * SYNCHRONISER UN PROJET
 * ============================================================
 */

export async function synchroniserProgressionProjet(
  projetId,
  {
    listeTaches = null,
  } = {}
) {
  if (!projetId) {
    return null
  }


  /*
   * On peut recevoir les tâches déjà chargées par une vue
   * afin d'éviter une requête Supabase supplémentaire.
   *
   * Sinon le moteur les recharge lui-même.
   */

  const actions =
    Array.isArray(listeTaches)
      ? listeTaches
      : await getElementsProjet(projetId)


  const dataEtapes =
    await getEtapesProjet(
      projetId
    )


  const etapes =
    [...(dataEtapes || [])].sort(
      (a, b) =>
        Number(a.ordre || 0) -
        Number(b.ordre || 0)
    )


  /*
   * Sans Chemin, il n'y a rien à synchroniser.
   *
   * On ne remplace volontairement pas la progression
   * existante par 0.
   */

  if (!etapes.length) {
    return {
      projetId,
      progression: null,
      etapes: [],
      changements: [],
    }
  }


  /*
   * ----------------------------------------------------------
   * ANALYSE DES ÉTAPES
   * ----------------------------------------------------------
   */

  const analyse =
    etapes.map((etape) => {

      const actionsEtape =
        (actions || []).filter(
          (action) =>
            String(action.etape_id || '') ===
            String(etape.id)
        )


      const terminees =
        actionsEtape.filter(
          actionEstTerminee
        ).length


      const total =
        actionsEtape.length


      /*
       * Une étape vide n'est jamais automatiquement terminée.
       */

      const complete =
        total > 0 &&
        terminees === total


      return {
        etape,
        total,
        terminees,
        complete,
      }
    })


  /*
   * La première étape non terminée devient l'étape active.
   */

  const indexActive =
    analyse.findIndex(
      (item) =>
        !item.complete
    )


  /*
   * ----------------------------------------------------------
   * STATUTS DU CHEMIN
   * ----------------------------------------------------------
   */

  const nouveauxStatuts =
    analyse.map(
      (item, index) => {

        let statut =
          'a_faire'


        if (item.complete) {

          statut =
            'terminee'

        } else if (
          index === indexActive
        ) {

          statut =
            'en_cours'

        }


        return {
          ...item,
          statut,
        }
      }
    )


  /*
   * On n'écrit que les changements réellement nécessaires.
   */

  const changements =
    nouveauxStatuts.filter(
      (item) =>
        item.etape.statut !==
        item.statut
    )


  for (
    const item
    of changements
  ) {
    await mettreAJourEtapeProjet(
      item.etape.id,
      {
        statut:
          item.statut,
      }
    )
  }


  /*
   * ----------------------------------------------------------
   * PROGRESSION
   * ----------------------------------------------------------
   *
   * Chaque étape représente la même fraction du projet.
   *
   * Exemple :
   *
   * Étape 1 : 100 %
   * Étape 2 : 2/4 = 50 %
   * Étape 3 : 0 %
   *
   * => 1,5 étape / 3
   * => 50 %
   */

  let equivalentEtapesTerminees =
    0


  nouveauxStatuts.forEach(
    (item) => {

      if (item.complete) {

        equivalentEtapesTerminees +=
          1

        return
      }


      if (item.total > 0) {

        equivalentEtapesTerminees +=
          item.terminees /
          item.total
      }
    }
  )


  /*
   * ----------------------------------------------------------
   * ACTIONS LIÉES MAIS PAS ENCORE RANGÉES
   * ----------------------------------------------------------
   *
   * Une action peut appartenir au projet sans avoir encore
   * été affectée à une étape du Chemin.
   *
   * Elle reste volontairement "À organiser" :
   * le moteur ne lui invente donc jamais une étape.
   *
   * En revanche, une action non terminée sans étape signifie
   * que le projet possède encore du travail réel à accomplir.
   *
   * RÈGLE MÉTIER :
   * un projet ne peut jamais être considéré terminé à 100 %
   * tant qu'une action active non rangée existe.
   */
  const actionsSansEtapeOuvertes =
    (actions || []).filter(
      (action) =>
        !action.etape_id &&
        !actionEstTerminee(action)
    )

  const progressionCalculee =
    Math.max(
      0,
      Math.min(
        100,
        Math.round(
          (
            equivalentEtapesTerminees /
            nouveauxStatuts.length
          ) * 100
        )
      )
    )

  /*
   * Si le Chemin est mathématiquement terminé mais qu'il reste
   * des actions ouvertes "À organiser", on maintient le projet
   * sous 100 %.
   *
   * 99 % est volontaire :
   * - le travail des étapes reste correctement représenté ;
   * - 100 % conserve une signification métier stricte :
   *   absolument plus aucune action ouverte dans le projet.
   */
  const progression =
    progressionCalculee === 100 &&
    actionsSansEtapeOuvertes.length > 0
      ? 99
      : progressionCalculee


  /*
   * On lit uniquement la progression actuelle.
   *
   * Ça évite de réécrire projets à chaque synchronisation
   * lorsque rien n'a changé.
   */

  const {
    data: projetActuel,
    error: projetError,
  } =
    await supabase
      .from('projets')
      .select('id, progression')
      .eq('id', projetId)
      .maybeSingle()


  if (projetError) {
    console.error(
      '[HB+] Lecture progression projet impossible :',
      projetError
    )
  }


  if (
    !projetError &&
    Number(projetActuel?.progression || 0) !==
      progression
  ) {
    await mettreAJourProjet(
      projetId,
      {
        progression,
      }
    )
  }


  const etapesSynchronisees =
    nouveauxStatuts.map(
      (item) => ({
        ...item.etape,
        statut:
          item.statut,
      })
    )


  console.log(
    '[HB+] Progression projet synchronisée',
    {
      projetId,
      progression,

      etapes:
        nouveauxStatuts.map(
          (item) => ({
            id:
              item.etape.id,

            titre:
              item.etape.titre,

            statut:
              item.statut,

            actions:
              `${item.terminees}/${item.total}`,
          })
        ),
    }
  )


  return {
    projetId,
    progression,
    etapes:
      etapesSynchronisees,
    changements:
      changements.map(
        (item) => ({
          id:
            item.etape.id,

          statut:
            item.statut,
        })
      ),
  }
}


/*
 * ============================================================
 * SYNCHRONISER TOUS LES PROJETS TOUCHÉS PAR UNE ACTION
 * ============================================================
 *
 * `projetIdsSupplementaires` sert notamment pour :
 *
 * - archivage ;
 * - suppression ;
 * - déliaison.
 *
 * Dans ces opérations, la liaison peut déjà avoir disparu
 * lorsque le recalcul est lancé.
 */

export async function synchroniserProjetsPourIdee(
  ideeId,
  {
    projetIdsSupplementaires = [],
  } = {}
) {
  const projetIdsActuels =
    await getProjetIdsPourIdee(
      ideeId
    )


  const projetIds =
    [
      ...new Set([
        ...projetIdsActuels,
        ...(projetIdsSupplementaires || []),
      ].filter(Boolean)),
    ]


  const resultats = []


  for (
    const projetId
    of projetIds
  ) {
    const resultat =
      await synchroniserProgressionProjet(
        projetId
      )

    if (resultat) {
      resultats.push(
        resultat
      )
    }
  }


  return resultats
}


/*
 * ============================================================
 * HB+ — MUTATIONS ACTION ↔ PROJET
 * ============================================================
 *
 * Ces fonctions deviennent la porte d'entrée métier lorsqu'une
 * action peut appartenir à un projet.
 */


/*
 * ------------------------------------------------------------
 * TERMINER UNE ACTION
 * ------------------------------------------------------------
 */

export async function terminerIdeeEtSynchroniserProjet(
  utilisateurId,
  ideeId,
  options = {}
) {
  const projetIds =
    await getProjetIdsPourIdee(
      ideeId
    )

  const resultat =
    await terminerIdeeAvecSynchronisationTop3(
      utilisateurId,
      ideeId,
      options
    )

  if (!resultat) {
    return null
  }

  for (const projetId of projetIds) {
    await synchroniserProgressionProjet(
      projetId
    )
  }

  return resultat
}


/*
 * ------------------------------------------------------------
 * MODIFIER / ROUVRIR UNE ACTION
 * ------------------------------------------------------------
 */

export async function mettreAJourIdeeEtSynchroniserProjet(
  ideeId,
  modifications = {}
) {
  const projetIds =
    await getProjetIdsPourIdee(
      ideeId
    )

  const resultat =
    await mettreAJourIdee(
      ideeId,
      modifications
    )

  if (!resultat) {
    return null
  }

  for (const projetId of projetIds) {
    await synchroniserProgressionProjet(
      projetId
    )
  }

  return resultat
}


/*
 * ------------------------------------------------------------
 * ARCHIVER UNE ACTION
 * ------------------------------------------------------------
 */

export async function archiverIdeeEtSynchroniserProjet(
  utilisateurId,
  ideeId,
  options = {}
) {
  /*
   * On mémorise les projets AVANT l'archivage,
   * car l'archivage supprime ensuite idees_projets.
   */

  const projetIds =
    await getProjetIdsPourIdee(
      ideeId
    )

  const resultat =
    await archiverIdeeAvecSynchronisation(
      utilisateurId,
      ideeId,
      options
    )

  if (!resultat) {
    return null
  }

  for (const projetId of projetIds) {
    await synchroniserProgressionProjet(
      projetId
    )
  }

  return resultat
}


/*
 * ------------------------------------------------------------
 * SUPPRIMER DÉFINITIVEMENT UNE ACTION
 * ------------------------------------------------------------
 */

export async function supprimerIdeeEtSynchroniserProjet(
  utilisateurId,
  ideeId
) {
  /*
   * Même logique :
   * mémoriser les projets avant suppression
   * de idees_projets.
   */

  const projetIds =
    await getProjetIdsPourIdee(
      ideeId
    )

  const resultat =
    await supprimerIdeeDefinitivement(
      utilisateurId,
      ideeId
    )

  if (!resultat) {
    return false
  }

  for (const projetId of projetIds) {
    await synchroniserProgressionProjet(
      projetId
    )
  }

  return true
}


/*
 * ------------------------------------------------------------
 * DÉPLACER UNE ACTION DANS UNE ÉTAPE
 * ------------------------------------------------------------
 */

export async function rangerIdeeDansEtapeEtSynchroniserProjet(
  ideeId,
  projetId,
  etapeId = null
) {
  const resultat =
    await rangerElementDansEtapeProjet(
      ideeId,
      projetId,
      etapeId
    )

  if (!resultat) {
    return null
  }

  await synchroniserProgressionProjet(
    projetId
  )

  return resultat
}


/*
 * ------------------------------------------------------------
 * DÉLIER UNE ACTION DE SON PROJET
 * ------------------------------------------------------------
 */

export async function delierIdeeEtSynchroniserProjet(
  ideeId,
  utilisateurId
) {
  const projetIds =
    await getProjetIdsPourIdee(
      ideeId
    )

  const resultat =
    await delierElementDeProjet(
      ideeId,
      utilisateurId
    )

  if (!resultat) {
    return false
  }

  for (const projetId of projetIds) {
    await synchroniserProgressionProjet(
      projetId
    )
  }

  return true
}


/*
 * ------------------------------------------------------------
 * LIER UNE ACTION À UN PROJET
 * ------------------------------------------------------------
 */

export async function lierIdeeEtSynchroniserProjet(
  ideeId,
  projetId
) {
  /*
   * Une action peut être déplacée depuis un ancien projet.
   * On mémorise donc les anciens projets avant la mutation.
   */

  const anciensProjetIds =
    await getProjetIdsPourIdee(
      ideeId
    )

  const resultat =
    await lierElementAProjet(
      ideeId,
      projetId
    )

  if (!resultat) {
    return null
  }

  const projetsARecalculer =
    [
      ...new Set([
        ...anciensProjetIds,
        projetId,
      ].filter(Boolean)),
    ]

  for (
    const idProjet
    of projetsARecalculer
  ) {
    await synchroniserProgressionProjet(
      idProjet
    )
  }

  return resultat
}

