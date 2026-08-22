import { supabase } from '../supabase/client.js'

export async function genererCheminProjetBrain({
  projet,
  objectif = '',
  taches = [],
}) {
  try {
    const { data, error } =
      await supabase.functions.invoke(
        'brain-project-path',
        {
          body: {
            projet,
            objectif,
            taches,
          },
        }
      )

    if (
      error ||
      data?.erreur
    ) {
      console.error(
        '[HB+] Brain chemin projet indisponible :',
        error ||
        data?.erreur
      )

      return null
    }

    return {
      resume:
        data?.resume || '',

      etapes:
        Array.isArray(
          data?.etapes
        )
          ? data.etapes
          : [],
    }

  } catch (error) {

    console.error(
      '[HB+] Brain chemin projet :',
      error
    )

    return null
  }
}
