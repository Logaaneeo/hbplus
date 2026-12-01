import { supabase } from '../supabase/client.js'

const CONFIRMATION_STATUSES =
  new Set([
    'confirmed',
    'rejected',
    'correction',
    'unclear',
  ])

export async function classifyBrainActionConfirmation({
  answer,
  pendingAction,
}) {
  const texte =
    String(answer || '').trim()

  if (!texte || !pendingAction) {
    return 'unclear'
  }

  try {
    const { data, error } =
      await supabase.functions.invoke(
        'brain',
        {
          body: {
            mode: 'action_confirmation',
            answer: texte,
            pendingAction,
          },
        }
      )

    if (error) {
      console.error(
        '[HB+] Confirmation Brain indisponible :',
        error
      )

      return 'unclear'
    }

    const result =
      data?.data || data

    if (
      !result ||
      !CONFIRMATION_STATUSES.has(
        result.status
      )
    ) {
      console.warn(
        '[HB+] Confirmation Brain invalide :',
        result
      )

      return 'unclear'
    }

    return result.status
  } catch (error) {
    console.error(
      '[HB+] Erreur confirmation Brain :',
      error
    )

    return 'unclear'
  }
}
