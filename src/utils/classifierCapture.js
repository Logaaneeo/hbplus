import { detecterDecision } from './detecterDecision.js'
import { detecterEvenement } from './detecterEvenement.js'

export function classifierCapture(texte, reference = new Date()) {
  const evenement = detecterEvenement(texte, reference)
  const decision = detecterDecision(texte)

  // Un rendez-vous explicite garde la priorité sur une formulation interrogative.
  if (evenement.estEvenement && (evenement.date || evenement.heure)) {
    return {
      destination: 'evenement',
      confiance: evenement.date && evenement.heure ? 'haute' : 'moyenne',
      evenement,
      decision,
    }
  }

  if (decision.estDecision) {
    return {
      destination: 'decision',
      confiance: decision.score >= 6 ? 'haute' : 'moyenne',
      evenement,
      decision,
    }
  }

  if (evenement.estEvenement) {
    return {
      destination: 'evenement',
      confiance: 'moyenne',
      evenement,
      decision,
    }
  }

  return {
    destination: 'idee',
    confiance: 'standard',
    evenement,
    decision,
  }
}
