import { supabase } from '../supabase/client.js'

export async function genererBriefingBrain({
  contexte = {},
  journee = {},
}) {
  try {
    const { data, error } = await supabase.functions.invoke(
      'brain',
      {
        body: {
          mode: 'briefing',
          contexte,
          journee,
        },
      }
    )

    if (error) {
      console.error(
        '[HB+] Brain briefing indisponible :',
        error
      )

      try {
        if (error.context) {
          const details = await error.context.json()

          console.error(
            '[HB+] Réponse exacte Brain briefing :',
            details
          )
        }
      } catch (lectureError) {
        console.error(
          '[HB+] Impossible de lire Brain briefing :',
          lectureError
        )
      }

      return null
    }

    const resultat = data?.data || data

    if (!resultat || typeof resultat !== 'object') {
      return null
    }

    return {
      ...resultat,

      // Normalisation du contrat Brain pour l'interface HB+.
      rythme:
        resultat.rythme_recommande === 'allege'
          ? 'allegee'
          : 'normale',

      proposer_allegement:
        resultat.proposer_allegement === true,

      raison_rythme:
        resultat.proposer_allegement === true
          ? resultat.raison_allegement || null
          : null,
    }
  } catch (error) {
    console.error(
      '[HB+] Erreur Brain briefing :',
      error
    )

    return null
  }
}

export async function genererPropositionJourneeAllegee({
  contexte = {},
  journee = {},
  priorites = [],
}) {
  try {
    const { data, error } = await supabase.functions.invoke(
      'brain',
      {
        body: {
          mode: 'briefing_allege',
          contexte,
          journee,
          priorites,
        },
      }
    )

    if (error) {
      console.error(
        '[HB+] Proposition journée allégée indisponible :',
        error
      )
      return null
    }

    const resultat = data?.data || data

    if (!resultat || typeof resultat !== 'object') {
      return null
    }

    return {
      resume: resultat.resume || '',
      a_proteger: Array.isArray(resultat.a_proteger)
        ? resultat.a_proteger
        : [],
      a_reduire: Array.isArray(resultat.a_reduire)
        ? resultat.a_reduire
        : [],
      peut_attendre: Array.isArray(resultat.peut_attendre)
        ? resultat.peut_attendre
        : [],
      attention: resultat.attention || null,
    }
  } catch (error) {
    console.error(
      '[HB+] Erreur proposition journée allégée :',
      error
    )
    return null
  }
}
