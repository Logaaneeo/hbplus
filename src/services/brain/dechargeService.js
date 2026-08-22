import { supabase } from '../supabase/client.js'
import { dateLocaleKey } from '../../utils/dateLocal.js'

export async function analyserDechargeAvecBrain({
  texte,
  sphereActive = 'pro',
}) {
  if (!texte?.trim()) return null

  try {
    const { data, error } =
      await supabase.functions.invoke(
        'brain',
        {
          body: {
            mode: 'decharge',
            texte,
            contexte: {
              aujourdHui:
                dateLocaleKey(),

              aujourdhui:
                dateLocaleKey(),

              sphereActive:
                sphereActive === 'perso'
                  ? 'perso'
                  : 'pro',
            },
          },
        }
      )

    if (error) {
      console.error(
        '[HB+] Brain Décharge indisponible :',
        error
      )

      try {
        if (error.context) {
          const details =
            await error.context.json()

          console.error(
            '[HB+] Réponse exacte Brain Décharge :',
            details
          )
        }
      } catch {
        /* Réponse d'erreur non lisible — on conserve le fallback prévu. */
      }

      return null
    }

    const resultat =
      data?.data || data

    if (
      !Array.isArray(resultat?.elements)
    ) {
      console.warn(
        '[HB+] Brain Décharge : format inattendu',
        resultat
      )

      return null
    }

    return resultat.elements

  } catch (error) {
    console.error(
      '[HB+] Brain Décharge erreur :',
      error
    )

    return null
  }
}
