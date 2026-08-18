import { supabase } from '../supabase/client.js'

export async function analyserSuitePriorite({
  prioriteTerminee,
  heure,
  prioritesOuvertes = [],
  rendezVousRestants = [],
  candidats = [],
  contexte = {},
}) {
  try {
    const { data, error } =
      await supabase.functions.invoke(
        'brain',
        {
          body: {
            mode: 'priorite_terminee',

            priorite_terminee:
              prioriteTerminee,

            heure,

            priorites_ouvertes:
              prioritesOuvertes,

            rendez_vous_restants:
              rendezVousRestants,

            candidats,

            contexte,
          },
        }
      )

    if (error) {
      console.error(
        '[HB+] Brain continuité indisponible :',
        error
      )
      return null
    }

    const resultat =
      data?.data || data

    if (
      !resultat ||
      typeof resultat !== 'object'
    ) {
      return null
    }

    const candidat =
      resultat?.candidat &&
      typeof resultat.candidat === 'object'
        ? resultat.candidat
        : null

    return {
      decision:
        resultat.decision === 'proposer_remontee'
          ? 'proposer_remontee'
          : 'garder_espace',

      message:
        resultat.message || '',

      raison:
        resultat.raison || null,

      candidat,
    }
  } catch (error) {
    console.error(
      '[HB+] Erreur Brain continuité :',
      error
    )

    return null
  }
}
