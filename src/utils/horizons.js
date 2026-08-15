export const HORIZONS = [
  {
    cle: 'aujourdhui',
    titre: "Aujourd'hui",
    sous: 'Ce qui ne peut pas attendre demain.',
  },
  {
    cle: 'semaine',
    titre: 'Cette semaine',
    sous: 'Ça arrive, mais tu as encore de la marge.',
  },
  {
    cle: 'programmer',
    titre: 'À programmer',
    sous: 'Une date existe, mais elle est plus loin.',
  },
  {
    cle: 'surveiller',
    titre: 'À surveiller',
    sous: 'Ça dépend de quelqu’un ou de quelque chose.',
  },
  {
    cle: 'plus-tard',
    titre: 'Plus tard',
    sous: 'HB+ garde ça au chaud.',
  },
]

export const SCORE_SEMAINE = 7

function joursEntre(base, cible) {
  const a = new Date(base.getFullYear(), base.getMonth(), base.getDate())
  const b = new Date(cible.getFullYear(), cible.getMonth(), cible.getDate())
  return Math.round((b.getTime() - a.getTime()) / 86400000)
}

export function horizonDe(element, reference = new Date()) {
  const statut = String(element?.statut || '').toLowerCase()

  if (
    statut.includes('attente') ||
    statut.includes('bloqu') ||
    statut === 'a_surveiller'
  ) {
    return 'surveiller'
  }

  if (element?.deadline) {
    const cible = new Date(`${element.deadline}T12:00:00`)

    if (Number.isFinite(cible.getTime())) {
      const jours = joursEntre(reference, cible)

      if (jours <= 0) return 'aujourdhui'
      if (jours <= 7) return 'semaine'
      return 'programmer'
    }
  }

  return Number(element?.score || 0) >= SCORE_SEMAINE
    ? 'semaine'
    : 'plus-tard'
}

export function rangerParHorizon(elements = [], reference = new Date()) {
  return HORIZONS
    .map((horizon) => ({
      ...horizon,
      elements: elements
        .filter((element) => horizonDe(element, reference) === horizon.cle)
        .sort((a, b) => Number(b?.score || 0) - Number(a?.score || 0)),
    }))
    .filter((groupe) => groupe.elements.length > 0)
}
