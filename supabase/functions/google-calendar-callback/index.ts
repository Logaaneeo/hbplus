import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

serve(async (req) => {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const error = url.searchParams.get('error')
  const APP = 'https://app.stratplus.fr'

  if (error || !code || !state) {
    return Response.redirect(APP + '?google_calendar=error', 302)
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: Deno.env.get('GOOGLE_CLIENT_ID'),
        client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET'),
        redirect_uri: 'https://cqgicpvtrofzuizckfwi.supabase.co/functions/v1/google-calendar-callback',
        grant_type: 'authorization_code',
      })
    })
    const tokens = await tokenRes.json()
    if (tokens.error) return Response.redirect(APP + '?google_calendar=error', 302)

    const sb = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))
    
    // INSERT ou UPDATE avec synchro_active: true explicitement
    const upsertData = {
  utilisateur_id: state,
  access_token: tokens.access_token,
  expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
  scope: tokens.scope,
  synchro_active: true,
  updated_at: new Date().toISOString()
}

// Google ne renvoie refresh_token qu'à la première connexion
// On ne l'écrase JAMAIS s'il est absent
if (tokens.refresh_token) {
  upsertData.refresh_token = tokens.refresh_token
}

const { error: upsertError } = await sb.from('google_tokens').upsert(
  upsertData,
  { onConflict: 'utilisateur_id' }
)

    if (upsertError) {
      console.error('Upsert error:', upsertError.message)
      return Response.redirect(APP + '?google_calendar=error', 302)
    }

    return Response.redirect(APP + '?google_calendar=success', 302)
  } catch (err) {
    console.error(err.message)
    return Response.redirect(APP + '?google_calendar=error', 302)
  }
})
