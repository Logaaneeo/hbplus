import { normaliserTexte } from './normaliserTexte.js'

const MARQUEURS_TACHE = [
  'modifier', 'creer', 'repondre', 'envoyer', 'appeler', 'rappeler',
  'preparer', 'acheter', 'reserver', 'ecrire', 'rediger', 'payer',
  'finir', 'terminer', 'ranger',
]

const MARQUEURS_PEUR = [
  'peur que', 'angoisse', 'stresse', 'inquiet', 'inquiete', 'j ai peur',
]

const SIGNAUX = [
  {
    nom: 'alternative',
    poids: 3,
    detecte: (_brut, t) =>
      /\b\w[\w'-]*\s+(ou|vs|versus)\s+\w[\w'-]*/.test(t) &&
      t.split(' ').length <= 14,
  },
  {
    nom: 'liste-options',
    poids: 3,
    detecte: (brut) => {
      const lignes = String(brut)
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)

      return lignes.filter((l) => /^([-•*–]|\d+[.)])\s+/.test(l)).length >= 2
    },
  },
  {
    nom: 'question-choix',
    poids: 3,
    detecte: (brut, t) =>
      String(brut).includes('?') &&
      /\b(ou|quel|quelle|quels|quelles|combien|lequel|laquelle)\b/.test(t),
  },
  {
    nom: 'question',
    poids: 1,
    detecte: (brut) => String(brut).trim().endsWith('?'),
  },
  {
    nom: 'hesitation',
    poids: 3,
    detecte: (_brut, t) =>
      [
        'je ne sais pas si',
        'j hesite',
        'hesite entre',
        'je me demande si',
        'est ce que je dois',
        'faut il que je',
        'il faut que je choisisse',
        'plutot',
        'voir si je',
        'savoir si je',
        'si je garde',
        'si je change',
        'si je prends',
      ].some((m) => t.includes(normaliserTexte(m))),
  },
  {
    nom: 'verbe-choix',
    poids: 3,
    detecte: (_brut, t) =>
      [
        'choisir', 'choix', 'decider', 'trancher',
        'arbitrer', 'opter', 'garder ou',
      ].some((m) => t.includes(m)),
  },
  {
    nom: 'choix-bloquant',
    poids: 3,
    detecte: (_brut, t) => {
      const blocage =
        /(impossible|tant que|avant que|avant de|en attendant|bloque|coince)/.test(t)

      const nonTranche =
        /(pas|non)\s+(\w+\s+){0,2}(choisi|decide|tranche|fixe|valide|defini|arrete|determine)/.test(t) ||
        (
          /(choisir|decider|trancher|fixer|definir)/.test(t) &&
          /(tant que|avant de|avant que)/.test(t)
        )

      return blocage && nonTranche
    },
  },
]

export const SEUIL_DECISION = 3

export function detecterDecision(texte = '') {
  const brut = String(texte)
  const t = normaliserTexte(brut)

  const tournureBlocage =
    /(impossible|tant que|avant que|avant de|bloque|coince)/.test(t)

  const estTacheFranche =
    MARQUEURS_TACHE.some((m) => t.startsWith(m) || t.includes(` ${m} `)) &&
    !/\bou\b|\bvs\b/.test(t) &&
    !brut.includes('?') &&
    !tournureBlocage

  const actifs = estTacheFranche
    ? []
    : SIGNAUX.filter((signal) => signal.detecte(brut, t))

  const score = actifs.reduce((total, signal) => total + signal.poids, 0)

  return {
    estDecision: score >= SEUIL_DECISION,
    score,
    signaux: actifs.map((signal) => signal.nom),
    depuisPreoccupation: MARQUEURS_PEUR.some((m) =>
      t.includes(normaliserTexte(m))
    ),
  }
}
