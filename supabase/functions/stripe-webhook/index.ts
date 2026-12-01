import Stripe from 'npm:stripe@^22'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const stripeSecret =
  Deno.env.get('STRIPE_SECRET_KEY')

const webhookSecret =
  Deno.env.get('STRIPE_WEBHOOK_SECRET')

const webhookSecretTest =
  Deno.env.get('STRIPE_WEBHOOK_SECRET_TEST')

const supabaseUrl =
  Deno.env.get('SUPABASE_URL')

const supabaseServiceKey =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

const stripe =
  new Stripe(stripeSecret || '')

const cryptoProvider =
  Stripe.createSubtleCryptoProvider()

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


function statutHbDepuisStripe(
  statutStripe: string
) {
  if (statutStripe === 'active') {
    return 'active'
  }

  if (statutStripe === 'trialing') {
    return 'trialing'
  }

  if (
    statutStripe === 'past_due' ||
    statutStripe === 'unpaid' ||
    statutStripe === 'incomplete'
  ) {
    return 'past_due'
  }

  return 'cancelled'
}


async function trouverUtilisateurParCustomer(
  customerId: string
) {
  const {
    data,
  } =
    await supabaseAdmin
      .from('subscriptions')
      .select('utilisateur_id')
      .eq(
        'stripe_customer_id',
        customerId
      )
      .maybeSingle()

  return data?.utilisateur_id || null
}


async function synchroniserSubscription(
  subscription: Stripe.Subscription
) {
  const customerId =
    typeof subscription.customer === 'string'
      ? subscription.customer
      : subscription.customer?.id

  let utilisateurId =
    subscription.metadata?.utilisateur_id ||
    null

  if (
    !utilisateurId &&
    customerId
  ) {
    utilisateurId =
      await trouverUtilisateurParCustomer(
        customerId
      )
  }

  console.log(
    '[HB+] DEBUG SUBSCRIPTION',
    {
      subscriptionId:
        subscription.id,
      status:
        subscription.status,
      customerId:
        customerId || null,
      utilisateurIdMetadata:
        subscription.metadata?.utilisateur_id || null,
      utilisateurIdResolved:
        utilisateurId,
      priceId:
        subscription.items?.data?.[0]?.price?.id || null,
    }
  )

  if (!utilisateurId) {
    console.error(
      '[HB+] Aucun utilisateur associé à la subscription Stripe',
      subscription.id
    )

    return
  }

  const item =
    subscription.items?.data?.[0]

  const prixId =
    item?.price?.id || null

  const periodEndUnix =
    item?.current_period_end ||
    subscription.current_period_end ||
    null

  const currentPeriodEnd =
    periodEndUnix
      ? new Date(
          periodEndUnix * 1000
        ).toISOString()
      : null

  const statut =
    statutHbDepuisStripe(
      subscription.status
    )

  const abonnementActif =
    ['active', 'trialing'].includes(
      statut
    )

  const {
    error,
  } =
    await supabaseAdmin
      .from('subscriptions')
      .upsert(
        {
          utilisateur_id:
            utilisateurId,

          plan:
            abonnementActif
              ? 'pro'
              : 'free',

          statut,

          stripe_customer_id:
            customerId || null,

          stripe_subscription_id:
            subscription.id,

          stripe_price_id:
            prixId,

          cancel_at_period_end:
            Boolean(
              subscription.cancel_at_period_end
            ),

          current_period_end:
            currentPeriodEnd,

          date_fin:
            abonnementActif
              ? null
              : new Date().toISOString(),

          updated_at:
            new Date().toISOString(),
        },
        {
          onConflict:
            'utilisateur_id',
        }
      )

  if (error) {
    console.error(
      '[HB+] UPSERT SUBSCRIPTION ECHEC',
      {
        code:
          error.code,
        message:
          error.message,
        details:
          error.details,
        hint:
          error.hint,
        utilisateurId,
        subscriptionId:
          subscription.id,
        customerId:
          customerId || null,
        prixId,
        statut,
        currentPeriodEnd,
      }
    )

    throw error
  }

  console.log(
    '[HB+] SUBSCRIPTION SYNCHRONISEE',
    {
      utilisateurId,
      subscriptionId:
        subscription.id,
      customerId:
        customerId || null,
      prixId,
      statut,
      plan:
        abonnementActif
          ? 'pro'
          : 'free',
    }
  )
}


Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(
      'Method not allowed',
      {
        status: 405,
      }
    )
  }

  const signature =
    req.headers.get(
      'stripe-signature'
    )

  if (!signature) {
    return new Response(
      'Signature Stripe absente',
      {
        status: 400,
      }
    )
  }

  const body =
    await req.text()

  let event

  try {
    try {
      event =
        await stripe.webhooks.constructEventAsync(
          body,
          signature,
          webhookSecret!,
          undefined,
          cryptoProvider
        )
    } catch (liveError) {
      if (!webhookSecretTest) {
        throw liveError
      }

      event =
        await stripe.webhooks.constructEventAsync(
          body,
          signature,
          webhookSecretTest,
          undefined,
          cryptoProvider
        )
    }
  } catch (error) {
    const err =
      error instanceof Error
        ? error
        : new Error(String(error))

    console.error(
      '[HB+] SIGNATURE WEBHOOK INVALIDE',
      {
        name: err.name,
        message: err.message,
        hasStripeSignature:
          Boolean(signature),
        hasWebhookSecret:
          Boolean(webhookSecret),
        webhookSecretPrefixOk:
          Boolean(
            webhookSecret?.startsWith('whsec_')
          ),
        bodyLength:
          body.length,
      }
    )

    return Response.json(
      {
        error:
          'signature_webhook_invalide',
        message:
          err.message,
      },
      {
        status: 400,
      }
    )
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session =
          event.data.object as Stripe.Checkout.Session

        const utilisateurId =
          session.client_reference_id ||
          session.metadata?.utilisateur_id ||
          null

        if (utilisateurId) {
          const {
            error,
          } =
            await supabaseAdmin
              .from('checkout_sessions')
              .update({
                statut:
                  'complete',
              })
              .eq(
                'id',
                session.id
              )

          if (error) {
            console.error(
              '[HB+] Mise à jour checkout_sessions :',
              error
            )
          }
        }

        /*
         * L'abonnement est synchronisé via
         * customer.subscription.created/updated.
         */
        break
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        await synchroniserSubscription(
          event.data.object as Stripe.Subscription
        )
        break
      }

      case 'customer.subscription.deleted': {
        await synchroniserSubscription(
          event.data.object as Stripe.Subscription
        )
        break
      }

      case 'checkout.session.expired': {
        const session =
          event.data.object as Stripe.Checkout.Session

        await supabaseAdmin
          .from('checkout_sessions')
          .update({
            statut:
              'expired',
          })
          .eq(
            'id',
            session.id
          )

        break
      }

      default:
        break
    }

    return Response.json({
      received: true,
    })
  } catch (error) {
    console.error(
      '[HB+] Traitement webhook Stripe :',
      error
    )

    return Response.json(
      {
        error:
          'Webhook non traité.',
      },
      {
        status: 500,
      }
    )
  }
})
