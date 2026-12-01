import { supabase } from '../supabase/client.js'

export async function demanderAssistantBrain({
  question,
  contexte = {},
  historique = [],
}) {
  const texte = String(question || '').trim()

  if (!texte) return null

  try {
    const { data, error } =
      await supabase.functions.invoke(
        'brain',
        {
          body: {
            mode: 'assistant',
            question: texte,
            contexte,
            historique:
              historique
                .slice(-6)
                .map((item) => ({
                  role:
                    item.role === 'brain'
                      ? 'assistant'
                      : 'user',

                  texte:
                    String(
                      item.texte || ''
                    ).slice(0, 1200),
                })),
          },
        }
      )

    if (error) {
      console.error(
        '[HB+] Assistant Brain indisponible :',
        error
      )

      try {
        if (error.context) {
          const details =
            await error.context.json()

          console.error(
            '[HB+] Réponse exacte Brain assistant :',
            details
          )
        }
      } catch (lectureError) {
        console.error(
          '[HB+] Impossible de lire la réponse Brain :',
          lectureError
        )
      }

      return null
    }

    const resultat =
      data?.data || data

    if (
      !resultat ||
      typeof resultat.reponse !== 'string' ||
      !['consultation', 'action'].includes(
        resultat.intent
      )
    ) {
      console.warn(
        '[HB+] Réponse Assistant inattendue :',
        resultat
      )

      return null
    }

    return {
      intent: resultat.intent,
      reponse: resultat.reponse.trim(),
    }
  } catch (error) {
    console.error(
      '[HB+] Erreur Assistant Brain :',
      error
    )

    return null
  }
}
