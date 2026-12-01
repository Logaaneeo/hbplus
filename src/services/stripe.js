// src/services/stripe.js
import { supabase } from './supabase/client.js'

/*
 * Lance Stripe Checkout.
 *
 * La session Stripe est créée exclusivement côté serveur.
 * L'utilisatrice est identifiée par son JWT Supabase.
 */
export async function demarrerCheckout() {
  try {
    const {
      data,
      error,
    } = await supabase.functions.invoke(
      'create-checkout',
      {
        body: {
          origin: window.location.origin,
        },
      }
    )

    /*
     * Une Edge Function peut renvoyer une réponse HTTP
     * non-2xx tout en fournissant un code métier dans
     * le corps de la réponse.
     *
     * On essaie donc de récupérer ce corps avant
     * d'afficher une erreur générique.
     */
    let payload = data || null

    if (error && !payload) {
      try {
        const response =
          error?.context

        if (
          response &&
          typeof response.json === 'function'
        ) {
          payload =
            await response.clone().json()
        }
      } catch (parseError) {
        console.warn(
          '[HB+] Réponse Checkout illisible :',
          parseError
        )
      }
    }

    const code =
      payload?.code || null

    if (
      code === 'already_subscribed'
    ) {
      window.alert(
        'Ton abonnement HB+ est déjà actif.'
      )

      return false
    }

    if (
      code === 'legal_not_accepted'
    ) {
      window.alert(
        'Les CGV doivent être acceptées avant de continuer.'
      )

      return false
    }

    if (
      code === 'legal_check_failed'
    ) {
      window.alert(
        "HB+ n'a pas pu vérifier l'acceptation des CGV. Réessaie dans un instant."
      )

      return false
    }

    /*
     * Les erreurs techniques ne sont traitées
     * qu'après les erreurs métier ci-dessus.
     */
    if (error) {
      throw error
    }

    if (!payload?.url) {
      throw new Error(
        'URL Checkout absente.'
      )
    }

    /*
     * assign() est volontairement utilisé :
     * Stripe Checkout s'ouvre comme une vraie
     * navigation, ce qui fonctionne également
     * depuis une PWA installée.
     */
    window.location.assign(
      payload.url
    )

    return true
  } catch (error) {
    console.error(
      '[HB+] Checkout Stripe :',
      error
    )

    window.alert(
      "Le paiement n'a pas pu démarrer. Réessaie dans un instant."
    )

    return false
  }
}
