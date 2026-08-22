// HB+ · Clé de date CALENDAIRE locale (YYYY-MM-DD).
// Ne jamais utiliser toISOString().slice(0, 10) pour représenter "aujourd'hui" :
// toISOString() bascule en UTC et peut donc renvoyer la veille en France autour de minuit.

export function dateLocaleKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)

  if (Number.isNaN(d.getTime())) return ''

  const annee = d.getFullYear()
  const mois = String(d.getMonth() + 1).padStart(2, '0')
  const jour = String(d.getDate()).padStart(2, '0')

  return `${annee}-${mois}-${jour}`
}

export function estMemeJourLocal(a, b) {
  const ka = dateLocaleKey(a)
  const kb = dateLocaleKey(b)
  return Boolean(ka && kb && ka === kb)
}

/**
 * Parse une DATE METIER HB+ en calendrier local.
 *
 * Une valeur "2026-09-07" signifie :
 * 7 septembre 2026 dans le calendrier de l'utilisatrice.
 *
 * Elle ne doit jamais être interprétée comme minuit UTC.
 */
export function dateLocaleDepuisValeur(value) {
  if (!value) return null

  if (value instanceof Date) {
    const copie = new Date(value.getTime())
    return Number.isNaN(copie.getTime()) ? null : copie
  }

  const texte = String(value).trim()

  const match = texte.match(/^(\d{4})-(\d{2})-(\d{2})$/)

  if (match) {
    const [, annee, mois, jour] = match

    const date = new Date(
      Number(annee),
      Number(mois) - 1,
      Number(jour),
      12,
      0,
      0,
      0
    )

    return Number.isNaN(date.getTime())
      ? null
      : date
  }

  const date = new Date(value)

  return Number.isNaN(date.getTime())
    ? null
    : date
}


/**
 * Nombre de jours CALENDAIRES locaux entre aujourd'hui
 * et une deadline.
 *
 * Aujourd'hui => 0
 * Demain      => 1
 * Hier        => -1
 */
export function joursRestantsLocal(
  deadline,
  maintenant = new Date()
) {
  const cible = dateLocaleDepuisValeur(deadline)

  if (!cible) return null

  const aujourd = new Date(
    maintenant.getFullYear(),
    maintenant.getMonth(),
    maintenant.getDate(),
    12,
    0,
    0,
    0
  )

  const dateCible = new Date(
    cible.getFullYear(),
    cible.getMonth(),
    cible.getDate(),
    12,
    0,
    0,
    0
  )

  return Math.round(
    (dateCible.getTime() - aujourd.getTime()) /
      86400000
  )
}


/**
 * Valeur numérique stable pour trier les deadlines.
 * Les dates absentes/invalides passent à la fin.
 */
export function timestampDeadlineLocale(value) {
  const date = dateLocaleDepuisValeur(value)

  return date
    ? date.getTime()
    : Number.POSITIVE_INFINITY
}


/**
 * Formatage d'une date métier sans conversion UTC.
 */
export function formatDateLocale(
  value,
  options = {
    day: 'numeric',
    month: 'short',
  }
) {
  const date = dateLocaleDepuisValeur(value)

  if (!date) return ''

  return date.toLocaleDateString(
    'fr-FR',
    options
  )
}

