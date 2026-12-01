import Stripe from 'npm:stripe@^22'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
}

const supabaseUrl =
  Deno.env.get('SUPABASE_URL')

const supabaseAnonKey =
  Deno.env.get('SUPABASE_ANON_KEY')

const supabaseServiceKey =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

const stripeSecret =
  Deno.env.get('STRIPE_SECRET_KEY')

const stripe =
  new Stripe(stripeSecret || '')


Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(
      'ok',
      {
        headers: corsHeaders,
      }
    )
  }


  if (req.method !== 'POST') {
    return Response.json(
      {
        error:
          'Méthode non autorisée.',
      },
      {
        status: 405,
        headers: corsHeaders,
      }
    )
  }


  try {
    if (
      !supabaseUrl ||
      !supabaseAnonKey ||
      !supabaseServiceKey ||
      !stripeSecret
    ) {
      throw new Error(
        'Configuration serveur incomplète.'
      )
    }


    const authHeader =
      req.headers.get(
        'Authorization'
      )

    if (!authHeader) {
      return Response.json(
        {
          error:
            'Authentification requise.',
        },
        {
          status: 401,
          headers: corsHeaders,
        }
      )
    }


    const supabaseUser =
      createClient(
        supabaseUrl,
        supabaseAnonKey,
        {
          global: {
            headers: {
              Authorization:
                authHeader,
            },
          },
        }
      )


    const {
      data: { user },
      error: userError,
    } =
      await supabaseUser
        .auth
        .getUser()


    if (
      userError ||
      !user
    ) {
      return Response.json(
        {
          error:
            'Session invalide.',
        },
        {
          status: 401,
          headers: corsHeaders,
        }
      )
    }


    const supabaseAdmin =
      createClient(
        supabaseUrl,
        supabaseServiceKey,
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
          'stripe_subscription_id, cancel_at_period_end, current_period_end'
        )
        .eq(
          'utilisateur_id',
          user.id
        )
        .maybeSingle()


    if (abonnementError) {
      throw abonnementError
    }


    if (
      !abonnement
        ?.stripe_subscription_id
    ) {
      return Response.json(
        {
          error:
            'Aucun abonnement Stripe actif.',
          code:
            'no_subscription',
        },
        {
          status: 409,
          headers: corsHeaders,
        }
      )
    }


    if (
      abonnement
        .cancel_at_period_end
    ) {
      return Response.json(
        {
          ok: true,
          already_scheduled:
            true,
          current_period_end:
            abonnement
              .current_period_end,
        },
        {
          headers: corsHeaders,
        }
      )
    }


    const subscription =
      await stripe
        .subscriptions
        .update(
          abonnement
            .stripe_subscription_id,
          {
            cancel_at_period_end:
              true,
          }
        )


    const item =
      subscription
        .items
        ?.data?.[0]


    const periodEndUnix =
      item
        ?.current_period_end ||
      subscription
        .current_period_end ||
      null


    const currentPeriodEnd =
      periodEndUnix
        ? new Date(
            periodEndUnix * 1000
          ).toISOString()
        : null


    const {
      error: updateError,
    } =
      await supabaseAdmin
        .from('subscriptions')
        .update({
          cancel_at_period_end:
            true,

          current_period_end:
            currentPeriodEnd,

          updated_at:
            new Date().toISOString(),
        })
        .eq(
          'utilisateur_id',
          user.id
        )


    if (updateError) {
      throw updateError
    }


    return Response.json(
      {
        ok: true,

        cancel_at_period_end:
          true,

        current_period_end:
          currentPeriodEnd,
      },
      {
        headers: corsHeaders,
      }
    )
  } catch (error) {
    console.error(
      '[HB+] cancel-subscription :',
      error
    )

    return Response.json(
      {
        error:
          'Impossible de résilier l’abonnement pour le moment.',
      },
      {
        status: 500,
        headers: corsHeaders,
      }
    )
  }
})
