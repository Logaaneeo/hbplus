import { supabase } from '../supabase/client.js'

export async function analyserImprevu({
  imprevu,
  dureeMin,
  prioritaire,
  priorites = [],
}) {
  try {
    const { data, error } = await supabase.functions.invoke(
      'brain-imprevu',
      {
        body: {
          imprevu,
          dureeMin,
          prioritaire,
          priorites,
        },
      }
    )

    if (error || data?.erreur || !data?.message) return null

    return {
      message: data.message,
      reporter: Array.isArray(data.reporter)
        ? data.reporter
        : [],
    }
  } catch {
    return null
  }
}
