const IMPACT_PAR_DEFAUT = 3

function joursRestants(deadline) {
  if (!deadline) return null

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const date = new Date(deadline)

  if (Number.isNaN(date.getTime())) {
    return null
  }

  date.setHours(0, 0, 0, 0)

  return Math.ceil(
    (date - today) /
      (1000 * 60 * 60 * 24)
  )
}

export function urgenceProjetDepuisDeadline(
  deadline
) {
  const jours =
    joursRestants(deadline)

  if (jours === null) return 0
  if (jours <= 0) return 30
  if (jours <= 3) return 26
  if (jours <= 7) return 20
  if (jours <= 14) return 12
  if (jours <= 30) return 6

  return 3
}

export function scorePrioriteProjet(
  projet,
  nombreIdeesLiees = 0
) {
  const impact =
    Number.isFinite(
      Number(projet?.impact)
    )
      ? Number(projet.impact)
      : IMPACT_PAR_DEFAUT

  const attention =
    Math.min(
      Number(nombreIdeesLiees) || 0,
      12
    ) * 3.2

  const urgence =
    urgenceProjetDepuisDeadline(
      projet?.deadline ||
      projet?.echeance
    )

  return Math.round(
    impact * 20 +
    attention +
    urgence
  )
}

export function raisonPrioriteProjet(
  projet,
  nombreIdeesLiees = 0
) {
  const impact =
    Number.isFinite(
      Number(projet?.impact)
    )
      ? Number(projet.impact)
      : IMPACT_PAR_DEFAUT

  const nombreIdees =
    Number(nombreIdeesLiees) || 0

  const raisons = []

  if (impact >= 5) {
    raisons.push('impact majeur')
  } else if (impact >= 4) {
    raisons.push('fort impact')
  }

  if (nombreIdees >= 10) {
    raisons.push(
      'ton cerveau y revient souvent'
    )
  } else if (nombreIdees >= 5) {
    raisons.push(
      'ton cerveau y revient'
    )
  }

  const jours =
    joursRestants(
      projet?.deadline ||
      projet?.echeance
    )

  if (
    jours !== null &&
    jours <= 7
  ) {
    raisons.push(
      'échéance proche'
    )
  }

  if (
    Number(
      projet?.progression || 0
    ) >= 80
  ) {
    raisons.push(
      'à deux doigts du bout'
    )
  }

  return (
    raisons
      .slice(0, 2)
      .join(' · ') ||
    'avance régulièrement'
  )
}

export function classerProjets(
  projets = [],
  ideesParProjet = {}
) {
  return (projets || [])
    .filter(
      (projet) =>
        !projet?.archive &&
        !['terminé', 'terminée'].includes(
          String(
            projet?.statut || ''
          ).toLowerCase()
        )
    )
    .map((projet) => {
      const nombreIdees =
        Number(
          ideesParProjet?.[
            projet.id
          ] || 0
        )

      return {
        ...projet,

        nbIdees:
          nombreIdees,

        score:
          scorePrioriteProjet(
            projet,
            nombreIdees
          ),

        raison_priorite:
          raisonPrioriteProjet(
            projet,
            nombreIdees
          ),
      }
    })
    .sort(
      (a, b) =>
        b.score -
        a.score
    )
}
