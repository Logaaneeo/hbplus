import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import webpush from 'npm:web-push'

serve(async () => {
  try {
    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    webpush.setVapidDetails(
      Deno.env.get('VAPID_MAILTO')!,
      Deno.env.get('VAPID_PUBLIC_KEY')!,
      Deno.env.get('VAPID_PRIVATE_KEY')!,
    )

    const now = new Date()
    const results: string[] = []

    // Récupérer tous les streaks actifs (streak > 0)
    const { data: streaks } = await sb
      .from('streaks')
      .select('*')
      .gt('current_streak', 0)

    if (!streaks || streaks.length === 0) {
      return new Response(JSON.stringify({ message: 'Aucun streak actif' }), { status: 200 })
    }

    for (const streak of streaks) {
      if (!streak.last_connexion_at) continue

      const derniere = new Date(streak.last_connexion_at)
      const heuresEcoulees = (now.getTime() - derniere.getTime()) / (1000 * 60 * 60)

      // 🔧 Fenêtre 20h → notif "flamme en danger"
      // 🔧 Fenêtre 23h → notif "dernière chance"
      // On envoie une seule notif par fenêtre (tolérance de 1h pour le cron horaire)
      let notif: { title: string; body: string } | null = null

      if (heuresEcoulees >= 20 && heuresEcoulees < 21) {
        notif = {
          title: `🔥 Ta série de ${streak.current_streak} jour${streak.current_streak > 1 ? 's' : ''} est en danger !`,
          body: 'Ouvre HB+ maintenant pour garder ta flamme vivante.',
        }
      } else if (heuresEcoulees >= 23 && heuresEcoulees < 24) {
        notif = {
          title: `⚠️ Dernière chance — ${streak.current_streak} jour${streak.current_streak > 1 ? 's' : ''} en jeu !`,
          body: 'Ta flamme s\'éteint dans moins de 2h. Un clic suffit !',
        }
      }

      if (!notif) continue

      // Récupérer la subscription push de ce user
      const { data: abo } = await sb
        .from('push_subscriptions')
        .select('subscription')
        .eq('user_id', streak.user_id)
        .single()

      if (!abo?.subscription) {
        results.push(`⏭ ${streak.user_id} — pas de subscription push`)
        continue
      }

      try {
        const subscription = JSON.parse(abo.subscription)
        await webpush.sendNotification(subscription, JSON.stringify({
          title: notif.title,
          body: notif.body,
          icon: '/hbplus/icons/icon-192.png',
          url: '/dashboard',
        }))
        results.push(`✅ ${streak.user_id} — ${notif.title}`)
      } catch (e: any) {
        results.push(`❌ ${streak.user_id} — ${e.message}`)
      }
    }

    return new Response(
      JSON.stringify({ success: true, checked: streaks.length, results }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )

  } catch (err: any) {
    console.error('streak-reminders error:', err.message)
    return new Response(JSON.stringify({ error: err.message }), { status: 500 })
  }
})