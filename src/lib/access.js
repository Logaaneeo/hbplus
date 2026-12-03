/*
 * HB+ - CONTRÔLE D'ACCÈS
 *
 * IMPORTANT :
 * - aucune décision Premium ne vient de user_metadata ;
 * - `subscriptions` est la source de vérité abonnement ;
 * - ce fichier ne persiste aucune donnée.
 */

export const PAGES_GRATUITES = [
  'decharge',
  'idees',
  'premium',
  'settings',
]

export const PAGES_PREMIUM = [
  'dashboard',
  'cloture',
  'projets',
  'projet',
  'crm',
  'of',
  'planning',
  'reseau',
  'parcours',
]

export const PAGES = [
  ...PAGES_GRATUITES,
  ...PAGES_PREMIUM,
]

export function essaiApplicatifActif(
  abonnement
) {
  if (!abonnement?.trial_ends_at) {
    return false
  }

  const fin =
    Date.parse(abonnement.trial_ends_at)

  return (
    Number.isFinite(fin) &&
    fin > Date.now()
  )
}


export function abonnementPayantActif(
  abonnement
) {
  if (!abonnement) return false

  const statut =
    String(
      abonnement.statut || ''
    ).toLowerCase()

  return (
    abonnement.plan === 'pro' &&
    abonnement.stripe_subscription_id &&
    ['active', 'trialing'].includes(
      statut
    )
  )
}


export function estPremium(
  abonnement
) {
  return abonnementPayantActif(
    abonnement
  )
}


/*
 * Pendant l'essai HB+ :
 *
 * accessibles :
 * dashboard
 * decharge
 * idees
 * projets / projet
 * cloture
 * settings
 *
 * verrouilles :
 * planning
 * reseau
 * parcours
 */
export const PAGES_ESSAI = [
  'dashboard',
  'decharge',
  'idees',
  'projets',
  'projet',
  'cloture',
  'settings',
  'premium',
]

export function pageNecessitePremium(page) {
  return PAGES_PREMIUM.includes(page)
}

export function pageAutorisee(
  page,
  abonnement
) {
  if (
    abonnementPayantActif(
      abonnement
    )
  ) {
    return true
  }

  if (
    essaiApplicatifActif(
      abonnement
    )
  ) {
    return true
  }

  return [
    'premium',
    'settings',
  ].includes(page)
}
