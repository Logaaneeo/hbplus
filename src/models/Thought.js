import { analyserPensee } from '../utils/scoring5S.js'

/**
 * Crée un Thought enrichi à partir d'un texte brut.
 * Le scoring 5S est appliqué immédiatement.
 */
export function createThought(text) {
  const analyse = analyserPensee(text)

  return {
    id: crypto.randomUUID(),
    title: text,
    description: analyse.description,
    category: analyse.category,
    priority: analyse.priority,
    score: analyse.score,
    clarte: analyse.clarte,       // 0 | 1 | 2 — smallint Supabase
    transformed: false,
    createdAt: new Date().toISOString(),
  }
}
