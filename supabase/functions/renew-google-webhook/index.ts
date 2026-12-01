import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

async function refreshAccessToken(refreshToken: string): Promise<string> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: Deno.env.get('GOOGLE_CLIENT_ID')!,
      client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET')!,
      grant_type: 'refresh_token',
    })
  })
  const data = await res.json()
  if (data.error) throw new Error(data.error_description || data.error)
  return data.access_token
}

serve(async () => {
  try {
    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    // Trouver tous les channels qui expirent dans moins de 48h
    const in48h = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
    const { data: channels } = await sb
      .from('google_webhook_channels')
      .select('*')
      .lt('expiration', in48h)

    if (!channels || channels.length === 0) {
      return new Response(JSON.stringify({ message: 'Aucun channel à renouveler' }), { status: 200 })
    }

    // Dédupliquer par utilisateur_id (un seul renouvellement par user)
    const usersTraites = new Set<string>()
    const results: string[] = []

    for (const channel of channels) {
      if (usersTraites.has(channel.utilisateur_id)) continue
      usersTraites.add(channel.utilisateur_id)

      try {
        // Récupérer les tokens Google
        const { data: tokenData } = await sb
          .from('google_tokens')
          .select('*')
          .eq('utilisateur_id', channel.utilisateur_id)
          .single()

        if (!tokenData) {
          results.push(`❌ ${channel.utilisateur_id} — pas de tokens`)
          continue
        }

        // Rafraîchir le token si expiré
        let accessToken = tokenData.access_token
        if (new Date(tokenData.expires_at) <= new Date()) {
          accessToken = await refreshAccessToken(tokenData.refresh_token)
          await sb.from('google_tokens').update({
            access_token: accessToken,
            expires_at: new Date(Date.now() + 3600 * 1000).toISOString(),
            updated_at: new Date().toISOString()
          }).eq('utilisateur_id', channel.utilisateur_id)
        }

        const calendarId = tokenData.google_calendar_id || 'primary'
        const newChannelId = crypto.randomUUID()
        const webhookUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/google-calendar-webhook`

        // Créer un nouveau channel webhook Google (7 jours max)
        const watchRes = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/watch`,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              id: newChannelId,
              type: 'web_hook',
              address: webhookUrl,
              expiration: String(Date.now() + 7 * 24 * 60 * 60 * 1000),
            })
          }
        )

        const watchData = await watchRes.json()
        if (watchData.error) throw new Error(watchData.error.message)

        // Sauvegarder le nouveau channel en base
        await sb.from('google_webhook_channels').insert({
          id: newChannelId,
          utilisateur_id: channel.utilisateur_id,
          resource_id: watchData.resourceId,
          expiration: new Date(Number(watchData.expiration)).toISOString(),
        })

        // Supprimer les anciens channels expirés de ce user
        await sb.from('google_webhook_channels')
          .delete()
          .eq('utilisateur_id', channel.utilisateur_id)
          .neq('id', newChannelId)

        results.push(`✅ ${channel.utilisateur_id} — renouvelé jusqu'au ${new Date(Number(watchData.expiration)).toLocaleDateString('fr-FR')}`)

      } catch (e: any) {
        results.push(`❌ ${channel.utilisateur_id} — ${e.message}`)
      }
    }

    return new Response(JSON.stringify({ success: true, results }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    })

  } catch (err: any) {
    console.error('renew-google-webhook error:', err.message)
    return new Response(JSON.stringify({ error: err.message }), { status: 500 })
  }
})