import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabaseUrl =
  Deno.env.get('SUPABASE_URL')

const serviceRoleKey =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

const workerSecret =
  Deno.env.get('BRAIN_WORKER_SECRET')

if (!supabaseUrl) {
  throw new Error(
    'SUPABASE_URL manquante.'
  )
}

if (!serviceRoleKey) {
  throw new Error(
    'SUPABASE_SERVICE_ROLE_KEY manquante.'
  )
}

if (!workerSecret) {
  throw new Error(
    'BRAIN_WORKER_SECRET manquant.'
  )
}

const supabase =
  createClient(
    supabaseUrl,
    serviceRoleKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  )

serve(async req => {
  const suppliedSecret =
    req.headers.get(
      'x-brain-worker-secret'
    )

  if (
    !suppliedSecret ||
    suppliedSecret !== workerSecret
  ) {
    return new Response(
      JSON.stringify({
        error: 'Non autorisé.',
      }),
      {
        status: 401,
        headers: {
          'Content-Type':
            'application/json',
        },
      }
    )
  }

  if (
    req.method !== 'POST' &&
    req.method !== 'GET'
  ) {
    return new Response(
      JSON.stringify({
        error: 'Méthode non autorisée.',
      }),
      {
        status: 405,
        headers: {
          'Content-Type':
            'application/json',
        },
      }
    )
  }

  const startedAt =
    new Date().toISOString()

  try {
    const now =
      new Date().toISOString()

    const {
      data: candidates,
      error: candidatesError,
    } =
      await supabase
        .from('crm_opportunites')
        .select(`
          id,
          utilisateur_id,
          prochaine_action_at,
          prochaine_action_type
        `)
        .eq(
          'prochaine_action_type',
          'quote_followup'
        )
        .not(
          'prochaine_action_at',
          'is',
          null
        )
        .lte(
          'prochaine_action_at',
          now
        )
        .order(
          'prochaine_action_at',
          {
            ascending: true,
          }
        )

    if (candidatesError) {
      throw candidatesError
    }

    const results: Array<{
      opportunityId: number
      userId: string
      applied: boolean
      reason: string | null
      actionId: string | null
      error: string | null
    }> = []

    for (
      const candidate
      of candidates || []
    ) {
      try {
        const {
          data,
          error,
        } =
          await supabase.rpc(
            'prepare_due_crm_quote_followup',
            {
              p_utilisateur_id:
                candidate.utilisateur_id,

              p_opportunity_id:
                candidate.id,

              p_now:
                now,
            }
          )

        if (error) {
          throw error
        }

        results.push({
          opportunityId:
            candidate.id,

          userId:
            candidate.utilisateur_id,

          applied:
            data?.applied === true,

          reason:
            data?.reason || null,

          actionId:
            data?.action?.id || null,

          error:
            null,
        })
      } catch (error) {
        console.error(
          '[brain-worker] préparation impossible',
          candidate.id,
          error
        )

        results.push({
          opportunityId:
            candidate.id,

          userId:
            candidate.utilisateur_id,

          applied:
            false,

          reason:
            'worker_error',

          actionId:
            null,

          error:
            error instanceof Error
              ? error.message
              : String(error),
        })
      }
    }

    const preparedCount =
      results.filter(
        item =>
          item.reason === 'prepared'
      ).length

    const alreadyPreparedCount =
      results.filter(
        item =>
          item.reason ===
          'already_prepared'
      ).length

    const failedCount =
      results.filter(
        item =>
          item.error != null
      ).length

    return new Response(
      JSON.stringify({
        ok: true,
        startedAt,
        finishedAt:
          new Date().toISOString(),

        candidateCount:
          candidates?.length || 0,

        preparedCount,
        alreadyPreparedCount,
        failedCount,

        results,
      }),
      {
        status: 200,
        headers: {
          'Content-Type':
            'application/json',
        },
      }
    )
  } catch (error) {
    console.error(
      '[brain-worker] erreur fatale',
      error
    )

    return new Response(
      JSON.stringify({
        ok: false,
        startedAt,
        finishedAt:
          new Date().toISOString(),

        error:
          error instanceof Error
            ? error.message
            : String(error),
      }),
      {
        status: 500,
        headers: {
          'Content-Type':
            'application/json',
        },
      }
    )
  }
})
