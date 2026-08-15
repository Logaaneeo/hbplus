import { createThought } from '../models/Thought.js'
import { trierParScore } from '../utils/scoring5S.js'
import { saveThoughts } from './supabase/thoughtService.js'

/**
 * Analyse une liste de textes bruts issus de la décharge.
 * Applique le scoring 5S sur chaque pensée, trie par score décroissant,
 * puis persiste via thoughtService (Supabase quand branché).
 *
 * @param {string[]} thoughts — tableau de textes bruts
 * @returns {Promise<import('../models/Thought').Thought[]>}
 */
export async function analyseMentalDump(thoughts) {
  // Simulation du temps d'analyse (à retirer quand l'IA sera branchée)
  await new Promise((resolve) => setTimeout(resolve, 1400))

  const analysed = thoughts.map(createThought)
  const sorted = trierParScore(analysed)

  await saveThoughts(sorted)

  return sorted
}
