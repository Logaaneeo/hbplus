// ============================================================
// HB+ · Brain Memory Wake
//
// Décide quoi faire d'une mémoire Brain lorsque son moment
// d'attention est arrivé.
//
// IMPORTANT :
// - une mémoire n'est PAS une tâche
// - une mémoire n'entre JAMAIS directement dans le TOP 3
// - attention_at indique quand Brain doit la réexaminer
// ============================================================

import {
  joursAvant,
} from './strategicAttentionService.js'


// ------------------------------------------------------------
// La mémoire est-elle arrivée dans sa fenêtre de réveil ?
// ------------------------------------------------------------

export function memoireDoitEtreReveillee(
  memoire,
  maintenant = new Date()
) {
  if (
    !memoire ||
    memoire.archive ||
    !memoire.attention_at
  ) {
    return false
  }

  const jours =
    joursAvant(
      memoire.attention_at,
      maintenant
    )

  return (
    jours !== null &&
    jours <= 0
  )
}


// ------------------------------------------------------------
// Détermine la nature du réveil.
//
// Cette première version reste volontairement déterministe.
// Brain IA pourra ensuite réévaluer les cas ambigus.
// ------------------------------------------------------------

export function determinerActionMemoire(
  memoire,
  maintenant = new Date()
) {
  if (
    !memoireDoitEtreReveillee(
      memoire,
      maintenant
    )
  ) {
    return 'dormir'
  }

  const type =
    String(
      memoire?.type_source || ''
    )
      .toLowerCase()
      .trim()

  const dateEvenement =
    memoire?.date_evenement

  /*
   * Une mémoire dont l'événement cible est déjà
   * largement passé ne doit pas déranger.
   */
  if (dateEvenement) {
    const joursEvenement =
      joursAvant(
        dateEvenement,
        maintenant
      )

    if (
      joursEvenement !== null &&
      joursEvenement < -1
    ) {
      return 'ignorer'
    }
  }

  /*
   * Une information pure revient d'abord
   * comme rappel discret.
   *
   * Brain ne fabrique pas artificiellement
   * une tâche à partir d'un simple fait.
   */
  if (
    type === 'information' ||
    type === 'souvenir'
  ) {
    return 'rappel_discret'
  }

  /*
   * Une information explicitement temporelle
   * peut également revenir discrètement.
   */
  if (
    type === 'information_temporelle'
  ) {
    return 'rappel_discret'
  }

  /*
   * Types susceptibles de nécessiter désormais
   * une action.
   *
   * Cela ne crée PAS encore la tâche :
   * HB+ devra la proposer à l'utilisatrice.
   */
  if (
    type === 'action_future' ||
    type === 'a_revoir' ||
    type === 'suivi'
  ) {
    return 'proposer_action'
  }

  /*
   * Par défaut :
   * Brain reste non intrusif.
   */
  return 'rappel_discret'
}


// ------------------------------------------------------------
// Analyse complète d'une mémoire
// ------------------------------------------------------------

export function analyserReveilMemoire(
  memoire,
  maintenant = new Date()
) {
  const action =
    determinerActionMemoire(
      memoire,
      maintenant
    )

  return {
    ...memoire,

    reveillee:
      action !== 'dormir',

    action_reveil:
      action,

    jours_avant_evenement:
      memoire?.date_evenement
        ? joursAvant(
            memoire.date_evenement,
            maintenant
          )
        : null,
  }
}


// ------------------------------------------------------------
// Analyse l'ensemble de la mémoire Brain
// ------------------------------------------------------------

export function analyserMemoiresBrain(
  memoires = [],
  maintenant = new Date()
) {
  return (memoires || [])
    .filter(
      (memoire) =>
        !memoire?.archive
    )
    .map(
      (memoire) =>
        analyserReveilMemoire(
          memoire,
          maintenant
        )
    )
}


// ------------------------------------------------------------
// Mémoire qui mérite réellement d'être considérée aujourd'hui
// ------------------------------------------------------------

export function memoiresActivesAujourdHui(
  memoires = [],
  maintenant = new Date()
) {
  return analyserMemoiresBrain(
    memoires,
    maintenant
  ).filter(
    (memoire) =>
      memoire.action_reveil !== 'dormir' &&
      memoire.action_reveil !== 'ignorer'
  )
}


// ------------------------------------------------------------
// Sépare les mémoires selon le niveau d'intervention HB+
// ------------------------------------------------------------

export function repartirMemoiresActives(
  memoires = [],
  maintenant = new Date()
) {
  const actives =
    memoiresActivesAujourdHui(
      memoires,
      maintenant
    )

  return {
    rappels:
      actives.filter(
        (memoire) =>
          memoire.action_reveil ===
          'rappel_discret'
      ),

    propositionsAction:
      actives.filter(
        (memoire) =>
          memoire.action_reveil ===
          'proposer_action'
      ),
  }
}
