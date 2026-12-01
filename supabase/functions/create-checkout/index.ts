import Stripe from 'npm:stripe@^22'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
}

const stripeSecret =
  Deno.env.get('STRIPE_SECRET_KEY')

const stripePriceId =
  Deno.env.get('STRIPE_PRICE_ID')

const LEGAL_VERSION =
  '2026-08-26'

const supabaseUrl =
  Deno.env.get('SUPABASE_URL')

const supabaseAnonKey =
  Deno.env.get('SUPABASE_ANON_KEY')

const supabaseServiceKey =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

if (
  !stripeSecret ||
  !stripePriceId ||
  !supabaseUrl ||
  !supabaseAnonKey ||
  !supabaseServiceKey
) {
  console.error(
    '[HB+] Variables Stripe / Supabase manquantes.'
  )
}

const stripe =
  new Stripe(stripeSecret || '')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: corsHeaders,
    })
  }

  try {
    if (req.method !== 'POST') {
      return Response.json(
        {
          error: 'Méthode non autorisée.',
        },
        {
          status: 405,
          headers: corsHeaders,
        }
      )
    }

    const authHeader =
      req.headers.get('Authorization')

    if (!authHeader) {
      return Response.json(
        {
          error: 'Authentification requise.',
        },
        {
          status: 401,
          headers: corsHeaders,
        }
      )
    }

    /*
     * Client Supabase représentant l'utilisatrice.
     *
     * getUser() permet de ne jamais faire confiance
     * à un userId envoyé depuis le navigateur.
     */
    const supabaseUser =
      createClient(
        supabaseUrl!,
        supabaseAnonKey!,
        {
          global: {
            headers: {
              Authorization: authHeader,
            },
          },
        }
      )

    const {
      data: { user },
      error: userError,
    } =
      await supabaseUser.auth.getUser()

    if (userError || !user) {
      return Response.json(
        {
          error: 'Session invalide.',
        },
        {
          status: 401,
          headers: corsHeaders,
        }
      )
    }

    const body =
      await req.json().catch(() => ({}))

    const origin =
      String(
        body?.origin ||
        req.headers.get('origin') ||
        ''
      ).replace(/\/$/, '')

    if (!origin) {
      return Response.json(
        {
          error:
            'Origine de retour absente.',
        },
        {
          status: 400,
          headers: corsHeaders,
        }
      )
    }

    /*
     * Client admin uniquement côté serveur.
     */
    const supabaseAdmin =
      createClient(
        supabaseUrl!,
        supabaseServiceKey!,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        }
      )

    const {
      data: abonnement,
      error: abonnementError,
    } =
      await supabaseAdmin
        .from('subscriptions')
        .select(
          'stripe_customer_id, stripe_subscription_id, plan, statut'
        )
        .eq('utilisateur_id', user.id)
        .maybeSingle()

    if (abonnementError) {
      console.error(
        '[HB+] Lecture abonnement :',
        abonnementError
      )
    }

    /*
     * Vérification serveur de l'acceptation
     * de la version actuelle des CGV.
     */
    const {
      data: acceptationLegale,
      error: acceptationError,
    } =
      await supabaseAdmin
        .from('legal_acceptances')
        .select('id, accepted_at')
        .eq(
          'utilisateur_id',
          user.id
        )
        .eq(
          'document_type',
          'cgv'
        )
        .eq(
          'version',
          LEGAL_VERSION
        )
        .maybeSingle()

    if (acceptationError) {
      console.error(
        '[HB+] Vérification CGV :',
        acceptationError
      )

      return Response.json(
        {
          error:
            'Impossible de vérifier les CGV.',
          code:
            'legal_check_failed',
        },
        {
          status: 500,
          headers: corsHeaders,
        }
      )
    }

    if (!acceptationLegale) {
      return Response.json(
        {
          error:
            'Les CGV doivent être acceptées avant la souscription.',
          code:
            'legal_not_accepted',
        },
        {
          status: 409,
          headers: corsHeaders,
        }
      )
    }


    /*
     * Si un abonnement actif existe déjà,
     * on ne crée pas de second abonnement Stripe.
     */
    if (
      abonnement?.plan === 'pro' &&
      ['active', 'trialing'].includes(
        abonnement?.statut
      )
    ) {
      return Response.json(
        {
          error:
            'Un abonnement actif existe déjà.',
          code: 'already_subscribed',
        },
        {
          status: 409,
          headers: corsHeaders,
        }
      )
    }

    const sessionParams = {
      mode: 'subscription',

      line_items: [
        {
          price: stripePriceId!,
          quantity: 1,
        },
      ],

      client_reference_id:
        user.id,

      metadata: {
        utilisateur_id:
          user.id,
      },

      subscription_data: {
        metadata: {
          utilisateur_id:
            user.id,
        },
      },

      allow_promotion_codes: true,

      success_url:
        `${origin}/?checkout=success`,

      cancel_url:
        `${origin}/?checkout=cancel`,
    }

    /*
     * Réutiliser le Customer Stripe existant
     * évite de créer plusieurs clients pour
     * la même utilisatrice.
     */
    if (abonnement?.stripe_customer_id) {
      sessionParams.customer =
        abonnement.stripe_customer_id
    } else if (user.email) {
      sessionParams.customer_email =
        user.email
    }

    const session =
      await stripe.checkout.sessions.create(
        sessionParams
      )

    if (!session.url) {
      throw new Error(
        'Stripe n’a retourné aucune URL Checkout.'
      )
    }

    /*
     * Historique local de la tentative Checkout.
     */
    const {
      error: checkoutError,
    } =
      await supabaseAdmin
        .from('checkout_sessions')
        .upsert(
          {
            id:
              session.id,

            utilisateur_id:
              user.id,

            statut:
              'pending',
          },
          {
            onConflict: 'id',
          }
        )

    if (checkoutError) {
      console.error(
        '[HB+] Sauvegarde session Checkout :',
        checkoutError
      )
    }

    return Response.json(
      {
        url:
          session.url,
      },
      {
        headers: corsHeaders,
      }
    )
  } catch (error) {
    console.error(
      '[HB+] create-checkout :',
      error
    )

    return Response.json(
      {
        error:
          'Impossible de créer la session de paiement.',
      },
      {
        status: 500,
        headers: corsHeaders,
      }
    )
  }
})
