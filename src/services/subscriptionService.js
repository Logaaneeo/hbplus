import { supabase } from './supabase/client.js'

export async function getAbonnementUtilisateur(
  utilisateurId
) {
  if (!utilisateurId) return null

  const {
    data,
    error,
  } =
    await supabase
      .from('subscriptions')
      .select(
        [
          'plan',
          'statut',
          'cancel_at_period_end',
          'current_period_end',
          'date_debut',
          'date_fin',
          'trial_started_at',
          'trial_ends_at',
          'trial_decharges_used',
          'stripe_subscription_id',
        ].join(',')
      )
      .eq(
        'utilisateur_id',
        utilisateurId
      )
      .maybeSingle()

  if (error) {
    console.error(
      '[HB+] Lecture abonnement :',
      error
    )

    return null
  }

  return data || null
}


export function abonnementEstActif(
  abonnement
) {
  return Boolean(
    abonnement &&
    abonnement.plan === 'pro' &&
    ['active', 'trialing'].includes(
      String(
        abonnement.statut || ''
      ).toLowerCase()
    )
  )
}
