import { supabase } from '../supabase/client.js'

export async function analyserImprevu({
  imprevu,
  dureeMin,
  prioritaire,
  priorites = [],
}) {
  try {
    const { data, error } = await supabase.functions.invoke(
      'brain',
      {
        body: {
          mode: 'imprevu',
          imprevu,
          dureeMin,
          prioritaire,
          priorites,
        },
      }
    )

    if (error) {
      console.error(
        '[HB+] Brain imprévu indisponible :',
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
      message: resultat.message || '',
      impact: resultat.impact || null,
      reporter: Array.isArray(resultat.reporter)
        ? resultat.reporter
        : [],
      raison: resultat.raison || null,
      recommandation:
        resultat.recommandation || null,
    }
  } catch {
    return null
  }
}
