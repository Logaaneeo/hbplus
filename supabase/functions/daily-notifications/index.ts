import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import webpush from 'npm:web-push'

serve(async (req) => {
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

    // 🔧 Lecture du type morning/afternoon
    let type = 'morning'
    try {
      const body = await req.json()
      type = body.type || 'morning'
    } catch { /* body vide = morning par défaut */ }

    const today = new Date().toISOString().split('T')[0]
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0]
    const results: string[] = []

    const { data: abonnements, error: errAbo } = await supabase
      .from('push_subscriptions')
      .select('user_id, subscription')

    if (!abonnements || abonnements.length === 0) {
      return new Response(JSON.stringify({ message: 'Aucun abonné', errAbo }), { status: 200 })
    }

    for (const abo of abonnements) {
      const userId = abo.user_id
      const subscription = JSON.parse(abo.subscription)
      const notifs: { title: string; body: string; url: string }[] = []

      if (type === 'morning') {
        // ── 1. DÉCHARGE MENTALE ──
        notifs.push({
          title: '🧠 HB+ — C\'est l\'heure !',
          body: 'Vide ton esprit en 5 minutes et pose tes priorités du jour.',
          url: '/decharge',
        })

        // ── 2. STREAK ──
        const { data: streakData } = await supabase
          .from('streaks')
          .select('streak_actuel')
          .eq('utilisateur_id', userId)
          .single()
        const streak = streakData?.streak_actuel || 0
        if (streak >= 3) {
          notifs.push({
            title: `🔥 ${streak} jours de suite !`,
            body: 'Tu es en feu — continue sur ta lancée aujourd\'hui.',
            url: '/dashboard',
          })
        }
      }

      if (type === 'afternoon') {
        // ── 3. TOP 3 EN ATTENTE ──
        const { data: top3 } = await supabase
          .from('idees')
          .select('id, texte, traite')
          .eq('utilisateur_id', userId)
          .eq('est_top3', true)
        const top3NonTraitees = (top3 || []).filter((i: any) => !i.traite)
        if (top3NonTraitees.length > 0) {
          notifs.push({
            title: `⚡ ${top3NonTraitees.length} priorité${top3NonTraitees.length > 1 ? 's' : ''} t'attendent`,
            body: top3NonTraitees[0].texte,
            url: '/dashboard',
          })
        }

        // ── 4. DEADLINES DEMAIN tâches ──
        const { data: tachesDemain } = await supabase
          .from('taches_projet')
          .select('texte, deadline')
          .eq('utilisateur_id', userId)
          .eq('deadline', tomorrow)
          .eq('completee', false)
        for (const t of (tachesDemain || [])) {
          notifs.push({
            title: '📅 Deadline demain',
            body: t.texte,
            url: '/projets',
          })
        }

        // ── 5. DEADLINES DEMAIN idées ──
        const { data: ideesDemain } = await supabase
          .from('idees')
          .select('texte, deadline')
          .eq('utilisateur_id', userId)
          .eq('deadline', tomorrow)
        for (const i of (ideesDemain || [])) {
          notifs.push({
            title: '💡 Deadline idée demain',
            body: i.texte,
            url: '/idees',
          })
        }

        // ── 6. PROJETS EN RETARD ──
        const { data: projetsRetard } = await supabase
          .from('projets')
          .select('nom, deadline')
          .eq('utilisateur_id', userId)
          .lt('deadline', today)
          .neq('statut', 'Archivé')
        for (const p of (projetsRetard || [])) {
          notifs.push({
            title: '⚠️ Projet en retard',
            body: `"${p.nom}" a dépassé sa deadline.`,
            url: '/projets',
          })
        }
      }

      // ── ENVOI (max 3) ──
      const notisAEnvoyer = notifs.slice(0, 3)
      for (const notif of notisAEnvoyer) {
        try {
          const payload = JSON.stringify({
            title: notif.title,
            body: notif.body,
            icon: '/hbplus/icons/icon-192.png',
            url: notif.url,
          })
          await webpush.sendNotification(subscription, payload)
          results.push(`✅ ${userId} — ${notif.title}`)
        } catch (e: any) {
          results.push(`❌ ${userId} — ${notif.title} : ${e.message}`)
        }
      }
    }

    return new Response(
      JSON.stringify({ success: true, type, sent: results }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  } catch (err: any) {
    console.error('Erreur daily-notifications:', err)
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
})