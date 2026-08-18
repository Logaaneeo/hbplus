import { supabase } from '../supabase/client.js'

export async function genererClotureBrain({
  contexte = {},
  journee = {},
  priorites = [],
  termines = [],
  ouverts = [],
  pensee = '',
}) {
  try {
    const { data, error } =
      await supabase.functions.invoke(
        'brain',
        {
          body: {
            mode: 'cloture',
            contexte,
            journee,
            priorites,
            termines,
            ouverts,
            pensee,
          },
        }
      )

    if (error) {
      console.error(
        '[HB+] Brain clôture indisponible :',
        error
      )
      return null
    }

    const resultat = data?.data || data

    if (
      !resultat ||
      typeof resultat !== 'object'
    ) {
      return null
    }

    return {
      synthese:
        typeof resultat.synthese === 'string'
          ? resultat.synthese
          : null,

      avancee:
        typeof resultat.avancee === 'string'
          ? resultat.avancee
          : null,

      reste_ouvert:
        typeof resultat.reste_ouvert === 'string'
          ? resultat.reste_ouvert
          : null,

      passage_relais:
        typeof resultat.passage_relais === 'string'
          ? resultat.passage_relais
          : null,

      elements_a_conserver:
        Array.isArray(resultat.elements_a_conserver)
          ? resultat.elements_a_conserver
          : [],

      message_cloture:
        typeof resultat.message_cloture === 'string'
          ? resultat.message_cloture
          : null,
    }
  } catch (error) {
    console.error(
      '[HB+] Erreur Brain clôture :',
      error
    )

    return null
  }
}
