// src/services/stripe.js
import { supabase } from './supabase/client.js'

// Lance le checkout Stripe via ton Edge Function Supabase.
//
// ⚠️ À ADAPTER à TON intégration existante :
//   1. Remplace 'create-checkout' par le NOM EXACT de ta fonction Edge Stripe.
//   2. Adapte le `body` à ce que ta fonction attend (price id, urls de retour…).
//   3. Ta fonction doit renvoyer { url } (l'URL de la session Stripe Checkout).
//
// Le webhook Stripe, lui, doit poser user_metadata.estPremium = true
// une fois le paiement confirmé (voir src/lib/access.js).
export async function demarrerCheckout(user) {
  try {
    const { data, error } = await supabase.functions.invoke('create-checkout', {
      body: {
        userId: user?.id,
        email: user?.email,
        // priceId: 'price_xxx', // ← ton price Stripe (l'abonnement 12€/mois)
        successUrl: `${window.location.origin}/?checkout=success`,
        cancelUrl: `${window.location.origin}/?checkout=cancel`,
      },
    })

    if (error) throw error

    if (data?.url) {
      window.location.href = data.url
      return
    }

    throw new Error('URL de checkout absente de la réponse Edge Function')
  } catch (e) {
    console.error('Checkout Stripe :', e)
    alert("Le paiement n'a pas pu démarrer. Réessaie dans un instant.")
  }
}