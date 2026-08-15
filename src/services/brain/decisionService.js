import { supabase } from '../supabase/client.js'

const FALLBACK = (question) => [
  {
    texte: `Lister les options possibles pour : ${question}`,
    valide: true,
  },
  {
    texte:
      'Identifier le critère qui compte le plus pour trancher',
    valide: true,
  },
  {
    texte:
      'Identifier l’information qui manque avant de décider',
    valide: true,
  },
]

export async function suggererActionsDecision({
  question,
  sphere = 'pro',
  contexte = {},
}) {
  try {
    const { data, error } =
      await supabase.functions.invoke(
        'brain',
        {
          body: {
            mode: 'decision',
            question,
            sphere,
            contexte,
          },
        }
      )

    if (error) {
      console.error(
        '[HB+] Brain décision indisponible :',
        error
      )

      try {
        if (error.context) {
          const details = await error.context.json()

          console.error(
            '[HB+] Réponse exacte de Brain :',
            details
          )
        }
      } catch (lectureError) {
        console.error(
          '[HB+] Impossible de lire la réponse Brain :',
          lectureError
        )
      }

      return FALLBACK(question)
    }

    const resultat =
      data?.data || data

    if (
      Array.isArray(
        resultat?.suggestions
      ) &&
      resultat.suggestions.length
    ) {
      return resultat.suggestions
        .filter(
          (item) =>
            item?.texte ||
            typeof item === 'string'
        )
        .slice(0, 4)
        .map((item) => ({
          texte:
            typeof item === 'string'
              ? item
              : item.texte,

          valide:
            typeof item === 'string'
              ? true
              : item.valide !== false,
        }))
    }

    return FALLBACK(question)
  } catch (error) {
    console.error(
      '[HB+] Brain décision erreur :',
      error
    )

    return FALLBACK(question)
  }
}
