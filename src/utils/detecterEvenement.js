import { normaliserTexte } from './normaliserTexte.js'

const MOTS_RDV = [
  'rdv',
  'rendez vous',
  'reunion',
  'appel',
  'call',
  'visio',
  'point avec',
  'rencontre',
  'entretien',
  'consultation',
  'seance',
  'atelier',
  'demo',
  'dejeuner avec',
  'diner avec',
  'cafe avec',
  'reservation',
]

const JOURS = {
  lundi: 1,
  mardi: 2,
  mercredi: 3,
  jeudi: 4,
  vendredi: 5,
  samedi: 6,
  dimanche: 0,
}

const pad = (n) => String(n).padStart(2, '0')

function iso(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function lireHeure(texte = '') {
  const match = String(texte).match(/(\d{1,2})\s*(?:h|:)\s*(\d{2})?/)
  if (!match) return null

  const h = Number(match[1])
  const min = match[2] ? Number(match[2]) : 0

  if (h > 23 || min > 59) return null
  return `${pad(h)}:${pad(min)}`
}

export function lireDate(texte = '', reference = new Date()) {
  const t = normaliserTexte(texte)
  const base = new Date(
    reference.getFullYear(),
    reference.getMonth(),
    reference.getDate()
  )

  const relatif = t.match(
    /dans\s+(\d{1,3})\s*(jour|jours|semaine|semaines|mois|an|ans)/
  )

  if (relatif) {
    const nombre = Number(relatif[1])
    const unite = relatif[2]

    if (unite.startsWith('jour')) base.setDate(base.getDate() + nombre)
    else if (unite.startsWith('semaine')) base.setDate(base.getDate() + nombre * 7)
    else if (unite === 'mois') base.setMonth(base.getMonth() + nombre)
    else base.setFullYear(base.getFullYear() + nombre)

    return iso(base)
  }

  if (t.includes('apres demain')) {
    base.setDate(base.getDate() + 2)
    return iso(base)
  }

  if (t.includes('demain')) {
    base.setDate(base.getDate() + 1)
    return iso(base)
  }

  if (t.includes('aujourd hui')) return iso(base)

  if (t.includes('semaine prochaine')) {
    base.setDate(base.getDate() + 7)
    return iso(base)
  }

  if (t.includes('mois prochain')) {
    base.setMonth(base.getMonth() + 1)
    return iso(base)
  }

  if (t.includes('ce week end') || t.includes('ce weekend')) {
    const delta = (6 - base.getDay() + 7) % 7 || 7
    base.setDate(base.getDate() + delta)
    return iso(base)
  }

  for (const [nom, jour] of Object.entries(JOURS)) {
    if (t.includes(nom)) {
      const delta = (jour - base.getDay() + 7) % 7 || 7
      base.setDate(base.getDate() + delta)
      return iso(base)
    }
  }

  return null
}

export function detecterEvenement(texte = '', reference = new Date()) {
  const t = normaliserTexte(texte)
  const heure = lireHeure(texte)
  const date = lireDate(texte, reference)

  const motRdv = MOTS_RDV.some((mot) =>
    t.includes(normaliserTexte(mot))
  )

  return {
    estEvenement: motRdv || heure !== null,
    titre: String(texte).trim(),
    date,
    heure,
  }
}
