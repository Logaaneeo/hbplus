// ============================================================
// HB+ · Brain Strategic Attention
// Mémoire temporelle et réveil stratégique des idées / tâches
// ============================================================

const JOUR_MS = 24 * 60 * 60 * 1000

function debutJour(date = new Date()) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

export function joursAvant(date, maintenant = new Date()) {
  if (!date) return null

  const cible = debutJour(date)
  const aujourdHui = debutJour(maintenant)

  if (Number.isNaN(cible.getTime())) return null

  return Math.ceil(
    (cible.getTime() - aujourdHui.getTime()) / JOUR_MS
  )
}


// ------------------------------------------------------------
// Détermine l'état temporel d'un élément
// ------------------------------------------------------------

export function determinerStatutAttention(
  idee,
  maintenant = new Date()
) {
  /*
   * 1. Pression temporelle réelle.
   *
   * Une deadline ou un événement proche
   * peut devenir urgent même si attention_at
   * a déjà été atteint.
   */

  const dateCible =
    idee?.deadline ||
    idee?.date_evenement

  if (dateCible) {
    const joursCible =
      joursAvant(
        dateCible,
        maintenant
      )

    if (
      joursCible !== null &&
      joursCible <= 7
    ) {
      return 'urgent'
    }
  }

  /*
   * 2. Date de réveil Brain.
   *
   * attention_at n'est jamais une deadline.
   */

  if (idee?.attention_at) {
    const joursAttention =
      joursAvant(
        idee.attention_at,
        maintenant
      )

    if (joursAttention !== null) {
      if (joursAttention <= 0) {
        return 'maintenant'
      }

      if (joursAttention <= 14) {
        return 'fenetre_approche'
      }

      if (joursAttention <= 45) {
        return 'a_surveiller'
      }

      return 'plus_tard'
    }
  }

  /*
   * 3. Date cible sans attention_at.
   */

  if (dateCible) {
    const joursCible =
      joursAvant(
        dateCible,
        maintenant
      )

    if (joursCible !== null) {
      if (joursCible <= 21) {
        return 'maintenant'
      }

      if (joursCible <= 45) {
        return 'fenetre_approche'
      }

      return 'a_surveiller'
    }
  }

  /*
   * Aucun signal temporel.
   */

  return (
    idee?.statut_attention ||
    'maintenant'
  )
}


// ------------------------------------------------------------
// Bonus temporel progressif
//
// Plus la fenêtre stratégique approche,
// plus Brain augmente naturellement le poids de l'élément.
// ------------------------------------------------------------

export function bonusTemporel(
  idee,
  maintenant = new Date()
) {
  const statut =
    determinerStatutAttention(idee, maintenant)

  switch (statut) {
    case 'urgent':
      return 40

    case 'maintenant':
      return 28

    case 'fenetre_approche':
      return 16

    case 'a_surveiller':
      return 6

    case 'plus_tard':
      return 0

    default:
      return 0
  }
}


// ------------------------------------------------------------
// Score stratégique
//
// IMPORTANT : ce score n'impose PAS le TOP 3.
// Il détermine seulement combien Brain doit porter
// attention à cet élément aujourd'hui.
// ------------------------------------------------------------

function bonusProjetParent(
  idee,
  maintenant = new Date()
) {
  const projet = idee?.projet_contexte

  if (!projet) return 0

  if (
    projet.archive === true ||
    ['terminé', 'terminée'].includes(
      String(projet.statut || '').toLowerCase()
    )
  ) {
    return 0
  }

  let bonus = 0

  /*
   * IMPACT DU PROJET
   *
   * Le projet influence l'action sans écraser
   * les signaux propres de l'action.
   */
  const impactProjet =
    Number(projet.impact) || 0

  if (impactProjet >= 5) {
    bonus += 12
  } else if (impactProjet >= 4) {
    bonus += 8
  } else if (impactProjet >= 3) {
    bonus += 4
  }

  /*
   * PRESSION TEMPORELLE DU PROJET
   */
  const joursProjet =
    joursAvant(
      projet.deadline,
      maintenant
    )

  if (joursProjet !== null) {
    if (joursProjet <= 0) {
      bonus += 20
    } else if (joursProjet <= 3) {
      bonus += 16
    } else if (joursProjet <= 7) {
      bonus += 12
    } else if (joursProjet <= 14) {
      bonus += 7
    } else if (joursProjet <= 30) {
      bonus += 3
    }
  }

  /*
   * PROJET PROCHE DE LA FIN
   */
  const progression =
    Number(projet.progression) || 0

  if (progression >= 90) {
    bonus += 6
  } else if (progression >= 75) {
    bonus += 3
  }

  return bonus
}


export function calculerScoreStrategique(
  idee,
  maintenant = new Date()
) {
  const scoreActuel =
    Number(idee?.score) || 0

  const bonusTemps =
    bonusTemporel(idee, maintenant)

  const urgence =
    Number(idee?.urgence) || 0

  const impact =
    Number(idee?.impact) || 0

  const confiance =
    Number(idee?.confiance_temporelle) || 0

  const bonusConfiance =
    confiance >= 0.8
      ? 5
      : confiance >= 0.6
        ? 2
        : 0

  const bonusProjet =
    bonusProjetParent(
      idee,
      maintenant
    )

  return Math.round(
    scoreActuel +
    bonusTemps +
    urgence * 2 +
    impact +
    bonusConfiance +
    bonusProjet
  )
}


// ------------------------------------------------------------
// Explique pourquoi Brain réveille l'élément
// ------------------------------------------------------------

export function expliquerAttention(
  idee,
  maintenant = new Date()
) {
  const statut =
    determinerStatutAttention(idee, maintenant)

  const attentionAt =
    idee?.attention_at ||
    idee?.date_evenement ||
    idee?.deadline

  const jours =
    joursAvant(attentionAt, maintenant)

  const projet =
    idee?.projet_contexte

  const joursProjet =
    projet?.deadline
      ? joursAvant(
          projet.deadline,
          maintenant
        )
      : null

  /*
   * Le contexte projet peut expliquer pourquoi une action
   * mérite davantage d'attention.
   */
  if (
    projet &&
    joursProjet !== null &&
    joursProjet <= 7
  ) {
    return `Cette action fait avancer « ${
      projet.nom || 'un projet important'
    } », dont l’échéance est proche.`
  }

  if (
    projet &&
    Number(projet.impact || 0) >= 4
  ) {
    return `Cette action contribue à « ${
      projet.nom || 'un projet important'
    } », actuellement stratégique.`
  }

  if (statut === 'urgent') {
    return "Cette action est arrivée dans sa fenêtre d'action."
  }

  if (statut === 'maintenant') {
    if (jours !== null) {
      return `Le bon moment approche : ${jours} jour${jours > 1 ? 's' : ''} avant la fenêtre identifiée.`
    }

    return "Cette action mérite ton attention maintenant."
  }

  if (statut === 'fenetre_approche') {
    return "Brain commence à faire remonter cette action : sa fenêtre stratégique approche."
  }

  if (statut === 'a_surveiller') {
    return "Pas besoin de t'en occuper maintenant. Brain la garde sous surveillance."
  }

  if (statut === 'plus_tard') {
    return "Ce n'est pas le moment. Brain garde cette action en mémoire pour plus tard."
  }

  return "Brain garde cette action sous surveillance."
}


// ------------------------------------------------------------
// Analyse locale d'une idée déjà enrichie temporellement
// ------------------------------------------------------------

export function analyserAttentionStrategique(
  idee,
  maintenant = new Date()
) {
  const statut_attention =
    determinerStatutAttention(idee, maintenant)

  const score_strategique =
    calculerScoreStrategique(idee, maintenant)

  const raison_strategique =
    expliquerAttention(idee, maintenant)

  return {
    ...idee,
    statut_attention,
    score_strategique,
    raison_strategique,
  }
}


// ------------------------------------------------------------
// Classe une liste complète selon l'attention Brain
// ------------------------------------------------------------

export function classerParAttentionStrategique(
  idees = [],
  maintenant = new Date()
) {
  return (idees || [])
    .filter(
      (idee) =>
        !idee?.archive &&
        !['terminé', 'terminée'].includes(
          String(idee?.statut || '').toLowerCase()
        )
    )
    .map((idee) =>
      analyserAttentionStrategique(
        idee,
        maintenant
      )
    )
    .sort(
      (a, b) =>
        Number(b.score_strategique || 0) -
        Number(a.score_strategique || 0)
    )
}


// ------------------------------------------------------------
// Éléments qui peuvent réellement concourir au TOP 3
// ------------------------------------------------------------

export function candidatsTop3Strategiques(
  idees = [],
  maintenant = new Date()
) {
  return classerParAttentionStrategique(
    idees,
    maintenant
  ).filter((idee) =>
    [
      'urgent',
      'maintenant',
      'fenetre_approche',
    ].includes(idee.statut_attention)
  )
}


// ------------------------------------------------------------
// Détecte si l'état stratégique doit être persisté
// ------------------------------------------------------------

export function attentionStrategiqueAChange(
  original,
  analyse
) {
  return (
    String(original?.statut_attention || '') !==
      String(analyse?.statut_attention || '') ||

    Number(original?.score_strategique || 0) !==
      Number(analyse?.score_strategique || 0) ||

    String(original?.raison_strategique || '') !==
      String(analyse?.raison_strategique || '')
  )
}
