// ============================================================
// HB+ · SÉLECTEUR « ÉTAT DU JOUR » (Phase 0)
// ------------------------------------------------------------
// Compose, à partir de ce qui existe déjà (blocs de contexte,
// événements, priorités), UN seul objet lisible et SÉRIALISABLE.
// Consommé par : le Briefing, le Cockpit (dashboard) et le futur
// widget mobile. Fonction PURE : on lui passe l'instant et la date,
// elle ne lit jamais l'horloge elle-même (déterministe, testable).
// ============================================================

import { maintenant, contexteActif, prochaineBascule, blocsDuJour } from './contexteEngine.js'
import { dateLocaleKey } from './dateLocal.js'

// Seuils calibrables (le « ton de la journée »).
const CHARGE_MOMENTS = 3        // >= n moments clés → journée chargée
const CHARGE_MOMENTS_AVEC_BASCULE = 2

const pad = (n) => String(n).padStart(2, '0')
export const minEnHeure = (m) => (Number.isFinite(m) ? `${pad(Math.floor(m / 60))}:${pad(m % 60)}` : null)
const heureEnMin = (h) => {
  if (typeof h !== 'string') return null
  const [hh, mm] = h.split(':').map(Number)
  return Number.isFinite(hh) && Number.isFinite(mm) ? hh * 60 + mm : null
}
const titreEv = (e) => e?.titre || e?.nom || e?.title || 'Rendez-vous'
const nonTraite = (i) => !i?.traite

const REASSURANCE = {
  chargee: "C'est dense, mais tout est là. Tu n'as pas à le porter dans ta tête.",
  calme: 'Une journée posée. Le peu qui compte est déjà noté.',
  vide: 'Journée libre. Rien de prévu · savoure, HB+ garde le reste.',
}

export function etatDuJour(
  { contextes = [], evenements = [], top3 = [], prenom = 'toi' } = {},
  now = maintenant(),
  dateISO = dateLocaleKey(),
) {
  const { min, jour } = now || {}

  const blocs = blocsDuJour(contextes, jour)
  const contexteActuel = contexteActif(contextes, jour, min)
  const bascule = prochaineBascule(contextes, jour, min)

  // Événements du jour, triés par heure.
  const evJour = (Array.isArray(evenements) ? evenements : [])
    .filter((e) => e && e.date === dateISO)
    .map((e) => ({ ...e, _min: heureEnMin(e.heure) }))
    .sort((a, b) => (a._min ?? 1e9) - (b._min ?? 1e9))

  const momentsCles = evJour.map((e) => ({
    heure: e.heure || null,
    heure_min: e._min,
    titre: titreEv(e),
    passe: Number.isFinite(e._min) && Number.isFinite(min) && e._min < min,
  }))

  // Priorité du moment : d'abord un item du contexte actif non traité,
  // sinon n'importe quelle priorité non traitée.
  const priosNonTraitees = (Array.isArray(top3) ? top3 : []).filter(nonTraite)
  const prioriteDuMoment =
    (contexteActuel &&
      priosNonTraitees.find((i) => (i.sphere ?? 'pro') === contexteActuel.sphere)) ||
    priosNonTraitees[0] ||
    null

  // Journée « en une lecture » : changements de mode + moments clés, chronologiques.
  const etapes = []
  let labelPrec = null
  blocs.forEach((b, i) => {
    if (b.label !== labelPrec) {
      etapes.push({
        min: b.debut_min,
        heure: minEnHeure(b.debut_min),
        texte: i === 0 ? `Tu commences en ${b.label}` : `Passage en ${b.label}`,
        type: 'mode',
      })
      labelPrec = b.label
    }
  })
  momentsCles.forEach((m) => {
    if (Number.isFinite(m.heure_min)) {
      etapes.push({ min: m.heure_min, heure: m.heure, texte: m.titre, type: 'evenement' })
    }
  })
  const resumeJournee = etapes.sort((a, b) => a.min - b.min)

  // Ton de la journée · réassurance honnête.
  let tonJournee
  if (momentsCles.length === 0 && priosNonTraitees.length === 0) {
    tonJournee = 'vide'
  } else if (
    momentsCles.length >= CHARGE_MOMENTS ||
    (momentsCles.length >= CHARGE_MOMENTS_AVEC_BASCULE && bascule)
  ) {
    tonJournee = 'chargee'
  } else {
    tonJournee = 'calme'
  }

  return {
    prenom,
    now: { min, jour },
    salutation: `Bonjour ${prenom}.`,
    contexteActuel,          // { sphere, label } | null
    prochaineBascule: bascule, // { from, to, at, mins } | null
    resumeJournee,           // [{ heure, texte, type }] chronologique
    momentsCles,             // [{ heure, titre, passe }]
    prioriteDuMoment,        // item | null
    tonJournee,              // 'chargee' | 'calme' | 'vide'
    reassurance: REASSURANCE[tonJournee],
  }
}