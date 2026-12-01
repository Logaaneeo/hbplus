import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import webpush from 'npm:web-push'

type NotificationCandidate = {
  title: string
  body: string
  url: string
}

function parisDayKey(value: Date | string) {
  const date =
    value instanceof Date
      ? value
      : new Date(value)

  if (Number.isNaN(date.getTime())) {
    return null
  }

  return new Intl.DateTimeFormat(
    'en-CA',
    {
      timeZone: 'Europe/Paris',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }
  ).format(date)
}

serve(async (_req) => {
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    webpush.setVapidDetails(
      Deno.env.get('VAPID_MAILTO')!,
      Deno.env.get('VAPID_PUBLIC_KEY')!,
      Deno.env.get('VAPID_PRIVATE_KEY')!,
    )

    const now = new Date()
    const todayKey = parisDayKey(now)

    if (!todayKey) {
      throw new Error(
        'Impossible de déterminer la date du jour'
      )
    }

    const results: string[] = []

    const {
      data: abonnements,
      error: errAbo,
    } = await supabase
      .from('push_subscriptions')
      .select('user_id, subscription')

    if (errAbo) {
      throw errAbo
    }

    if (
      !abonnements ||
      abonnements.length === 0
    ) {
      return new Response(
        JSON.stringify({
          message: 'Aucun abonné',
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        }
      )
    }

    for (const abo of abonnements) {
      const userId = abo.user_id

      let subscription

      try {
        subscription =
          typeof abo.subscription === 'string'
            ? JSON.parse(abo.subscription)
            : abo.subscription
      } catch {
        results.push(
          `❌ ${userId} — abonnement push invalide`
        )
        continue
      }

      let notification:
        NotificationCandidate | null = null

      /*
       * ========================================================
       * 1. ACTIONS COMMERCIALES
       * ========================================================
       *
       * crm_actions est la source canonique du travail
       * commercial restant.
       *
       * Politique Push V1 :
       * - action en retard > action du jour ;
       * - aucune action future ;
       * - aucune action sans échéance ;
       * - aucune action done/cancelled ;
       * - une seule interruption maximum.
       */

      const {
        data: crmActions,
        error: crmActionsError,
      } = await supabase
        .from('crm_actions')
        .select(
          'id, opportunite_id, title, status, due_at, has_time, action_type'
        )
        .eq('utilisateur_id', userId)
        .eq('status', 'pending')
        .not('due_at', 'is', null)
        .order('due_at', {
          ascending: true,
        })

      if (crmActionsError) {
        console.error(
          '[HB+ Push] Lecture crm_actions impossible',
          userId,
          crmActionsError.message
        )
      } else {
        const actionsDated = (
          crmActions || []
        )
          .map((action: any) => ({
            ...action,
            dayKey:
              parisDayKey(action.due_at),
          }))
          .filter(
            (action: any) =>
              action.dayKey != null &&
              action.dayKey <= todayKey
          )

        const overdueAction =
          actionsDated.find(
            (action: any) =>
              action.dayKey < todayKey
          )

        const todayAction =
          actionsDated.find(
            (action: any) =>
              action.dayKey === todayKey
          )

        if (overdueAction) {
          notification = {
            title:
              '⚠️ Action commerciale en retard',
            body:
              String(
                overdueAction.title || ''
              ).trim() ||
              'Une action commerciale attend ton attention.',
            url: `/crm?opportunityId=${encodeURIComponent(
              String(
                overdueAction.opportunite_id
              )
            )}`,
          }
        } else if (todayAction) {
          notification = {
            title:
              '📌 À ne pas laisser passer aujourd’hui',
            body:
              String(
                todayAction.title || ''
              ).trim() ||
              'Une action commerciale est prévue aujourd’hui.',
            url: `/crm?opportunityId=${encodeURIComponent(
              String(
                todayAction.opportunite_id
              )
            )}`,
          }
        }
      }

      /*
       * ========================================================
       * 2. TOP 3
       * ========================================================
       *
       * Le TOP 3 ne devient le candidat Push que lorsqu'aucune
       * action commerciale temporelle ne justifie l'interruption.
       */

      if (!notification) {
        const {
          data: top3,
          error: top3Error,
        } = await supabase
          .from('idees')
          .select('id, texte, traite')
          .eq('utilisateur_id', userId)
          .eq('est_top3', true)

        if (top3Error) {
          console.error(
            '[HB+ Push] Lecture TOP 3 impossible',
            userId,
            top3Error.message
          )
        } else {
          const top3NonTraitees =
            (top3 || []).filter(
              (item: any) =>
                !item.traite
            )

          if (
            top3NonTraitees.length > 0
          ) {
            const first =
              top3NonTraitees[0]

            notification = {
              title:
                top3NonTraitees.length > 1
                  ? `⚡ ${top3NonTraitees.length} priorités encore en cours`
                  : '⚡ Une priorité encore en cours',
              body:
                String(
                  first?.texte || ''
                ).trim() ||
                'Ton TOP 3 contient encore une priorité ouverte.',
              url: '/dashboard',
            }
          }
        }
      }

      /*
       * ========================================================
       * 3. SILENCE SI RIEN NE JUSTIFIE UN PUSH
       * ========================================================
       */

      if (!notification) {
        results.push(
          `ℹ️ ${userId} — aucun push nécessaire`
        )
        continue
      }

      try {
        const payload =
          JSON.stringify({
            title:
              notification.title,
            body:
              notification.body,
            icon:
              '/hbplus/icons/icon-192.png',
            url:
              notification.url,
          })

        await webpush.sendNotification(
          subscription,
          payload
        )

        results.push(
          `✅ ${userId} — ${notification.title}`
        )
      } catch (error: any) {
        results.push(
          `❌ ${userId} — ${notification.title} : ${
            error?.message ||
            'erreur push'
          }`
        )
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        policy:
          'crm_overdue > crm_today > top3 > silence',
        sent: results,
      }),
      {
        status: 200,
        headers: {
          'Content-Type':
            'application/json',
        },
      }
    )
  } catch (error: any) {
    console.error(
      'Erreur afternoon-notifications:',
      error
    )

    return new Response(
      JSON.stringify({
        error:
          error?.message ||
          'Erreur interne',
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
