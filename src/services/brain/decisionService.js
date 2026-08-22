import { supabase } from '../supabase/client.js'

function fallbackAnalyse(question) {
  return {
    resume: question,
    enjeu:
      'Brain ne peut pas analyser davantage cette décision pour le moment.',
    impact: null,
    urgence: null,
    options: [],
    criteres: [],
    informations_manquantes: [],
    recommandation: null,
    suggestions: [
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
    ],
    source: 'fallback',
  }
}

function normaliserSuggestions(items = []) {
  if (!Array.isArray(items)) return []

  return items
    .filter(
      (item) =>
        typeof item === 'string' ||
        item?.texte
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

export async function analyserDecision({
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
          const details =
            await error.context.json()

          console.error(
            '[HB+] Réponse exacte de Brain :',
            details
          )
        }
      } catch {
        /* Réponse d'erreur non lisible — on conserve le fallback prévu. */
      }

      return fallbackAnalyse(question)
    }

    const resultat =
      data?.data || data

    if (!resultat) {
      return fallbackAnalyse(question)
    }

    const suggestions =
      normaliserSuggestions(
        resultat.suggestions
      )

    return {
      resume:
        resultat.resume ||
        question,

      enjeu:
        resultat.enjeu ||
        null,

      impact:
        resultat.impact ||
        null,

      urgence:
        resultat.urgence ||
        null,

      options:
        Array.isArray(resultat.options)
          ? resultat.options
          : [],

      criteres:
        Array.isArray(resultat.criteres)
          ? resultat.criteres
          : [],

      informations_manquantes:
        Array.isArray(
          resultat.informations_manquantes
        )
          ? resultat.informations_manquantes
          : [],

      recommandation:
        resultat.recommandation ||
        null,

      suggestions:
        suggestions.length
          ? suggestions
          : fallbackAnalyse(question).suggestions,

      source: 'brain',
    }
  } catch (error) {
    console.error(
      '[HB+] Brain décision erreur :',
      error
    )

    return fallbackAnalyse(question)
  }
}

/*
 * Compatibilité avec l'ancien code.
 */
export async function suggererActionsDecision(args) {
  const analyse =
    await analyserDecision(args)

  return analyse.suggestions
}
