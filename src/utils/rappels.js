export const JALONS_RAPPEL = [7, 3, 1]

const pad = (n) => String(n).padStart(2, '0')

export function isoJour(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function joursAvant(dateISO, reference = new Date()) {
  if (!dateISO) return Infinity

  const [annee, mois, jour] = String(dateISO).split('-').map(Number)
  const cible = new Date(annee, mois - 1, jour)
  const base = new Date(
    reference.getFullYear(),
    reference.getMonth(),
    reference.getDate()
  )

  return Math.round((cible.getTime() - base.getTime()) / 86400000)
}

function libelle(jours) {
  if (jours === 0) return "aujourd'hui"
  if (jours === 1) return 'demain'
  if (jours === 7) return 'dans une semaine'
  return `dans ${jours} jours`
}

export function rappelsBriefing(evenements = [], reference = new Date()) {
  return evenements
    .map((evenement) => ({
      ...evenement,
      jours: joursAvant(evenement.date, reference),
    }))
    .filter((evenement) => JALONS_RAPPEL.includes(evenement.jours))
    .sort((a, b) => a.jours - b.jours)
    .map((evenement) => ({
      ...evenement,
      echeance: libelle(evenement.jours),
    }))
}

export function evenementsDuJour(evenements = [], reference = new Date()) {
  const today = isoJour(reference)

  return evenements
    .filter((evenement) => evenement.date === today)
    .sort((a, b) =>
      String(a.heure || '99:99').localeCompare(String(b.heure || '99:99'))
    )
}

export function clePopupJour(userId, reference = new Date()) {
  return `hbplus-rdv-${userId || 'anonymous'}-${isoJour(reference)}`
}
