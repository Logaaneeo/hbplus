import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.108.2'
import nodemailer from 'npm:nodemailer@6.9.16'
import { Buffer } from 'node:buffer'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function cleanHeader(value: unknown) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').trim()
}

function isEmail(value: unknown) {
  const email = String(value ?? '').trim()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function escHtml(value: unknown) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

async function sha256(value: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}

function randomToken() {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('')
}

function resolveResponseBaseUrl(value: unknown) {
  const fallback = 'https://app.stratplus.fr'
  const raw = String(value || '').trim()
  if (!raw) return fallback

  try {
    const url = new URL(raw)
    const allowed =
      url.hostname === 'app.stratplus.fr' ||
      url.hostname === 'localhost' ||
      url.hostname === '127.0.0.1'

    if (!allowed) return fallback
    if (!['http:', 'https:'].includes(url.protocol)) return fallback

    return url.origin
  } catch {
    return fallback
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405)

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Authentification requise' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!supabaseUrl || !supabaseAnonKey) throw new Error('Configuration Supabase indisponible')

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData?.user) return json({ error: 'Session utilisateur invalide' }, 401)

    const body = await req.json().catch(() => null)
    const quoteId = Number(body?.quote_id)
    const requestedSubject = cleanHeader(body?.subject)
    const message = String(body?.message ?? '').trim()
    const responseBaseUrl = resolveResponseBaseUrl(body?.response_base_url)

    if (!Number.isFinite(quoteId) || quoteId <= 0) return json({ error: 'quote_id invalide' }, 400)
    if (!message) return json({ error: 'Le message de l’email est vide.' }, 400)
    if (message.length > 10000) return json({ error: 'Le message de l’email est trop long.' }, 400)

    const { data: quote, error: quoteError } = await supabase
      .from('crm_devis')
      .select('id,numero,statut,relation_id,opportunite_id,date_echeance,client_snapshot,vendeur_snapshot,metadata,sent_at')
      .eq('id', quoteId)
      .eq('utilisateur_id', userData.user.id)
      .single()

    if (quoteError || !quote) return json({ error: 'Devis introuvable' }, 404)
    if (!quote.numero) return json({ error: 'Le devis doit être émis avant envoi.' }, 409)
    if (['accepted', 'refused', 'expired'].includes(String(quote.statut || ''))) {
      return json({ error: 'Ce devis est finalisé et ne peut plus être envoyé depuis cet écran.' }, 409)
    }

    const client = quote.client_snapshot || {}
    const seller = quote.vendeur_snapshot || {}
    let recipient = String(client.email || '').trim()

    if (!isEmail(recipient) && quote.relation_id) {
      const { data: relation, error: relationError } = await supabase
        .from('crm_relations')
        .select('id,contact_id')
        .eq('id', quote.relation_id)
        .eq('utilisateur_id', userData.user.id)
        .maybeSingle()
      if (relationError) throw relationError

      if (relation?.contact_id) {
        const { data: contact, error: contactError } = await supabase
          .from('contacts')
          .select('id,email')
          .eq('id', relation.contact_id)
          .eq('utilisateur_id', userData.user.id)
          .maybeSingle()
        if (contactError) throw contactError
        const currentContactEmail = String(contact?.email || '').trim()
        if (isEmail(currentContactEmail)) recipient = currentContactEmail
      }
    }

    if (!isEmail(recipient)) {
      return json({ error: 'Aucune adresse email client valide n’est disponible pour ce devis ou son contact.' }, 409)
    }

    const pdfResponse = await fetch(`${supabaseUrl}/functions/v1/generate-quote-pdf`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        apikey: supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ quote_id: quoteId }),
    })

    if (!pdfResponse.ok) {
      let pdfMessage = 'Le PDF du devis n’a pas pu être généré.'
      try {
        const raw = await pdfResponse.text()
        if (raw) {
          try {
            const payload = JSON.parse(raw)
            pdfMessage = payload?.error || payload?.message || raw
          } catch { pdfMessage = raw }
        }
      } catch {}
      return json({ error: pdfMessage }, pdfResponse.status || 500)
    }

    const pdfBuffer = Buffer.from(await pdfResponse.arrayBuffer())
    if (!pdfBuffer.length) return json({ error: 'Le PDF généré est vide.' }, 500)

    const SMTP_HOST = Deno.env.get('SMTP_HOST')
    const SMTP_PORT = Number(Deno.env.get('SMTP_PORT') || '465')
    const SMTP_USER = Deno.env.get('SMTP_USER')
    const SMTP_PASS = Deno.env.get('SMTP_PASS')
    if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) throw new Error('Configuration SMTP IONOS incomplète')

    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    })

    const sellerName = cleanHeader(seller.nom_commercial || seller.raison_sociale || 'HB+') || 'HB+'
    const replyTo = isEmail(seller.email) ? String(seller.email).trim() : SMTP_USER
    const subject = requestedSubject || `Votre devis ${quote.numero}`
    const safeNumber = cleanHeader(quote.numero).replace(/[^a-zA-Z0-9_-]/g, '-')

    const acceptanceToken = randomToken()
    const acceptanceTokenHash = await sha256(acceptanceToken)
    const responseUrl = `${responseBaseUrl}/devis/reponse?token=${encodeURIComponent(acceptanceToken)}`

    let acceptanceExpiresAt: string
    if (quote.date_echeance) {
      acceptanceExpiresAt = new Date(`${quote.date_echeance}T23:59:59.999Z`).toISOString()
    } else {
      acceptanceExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    }

    const htmlMessage = `
      <div style="font-family:Arial,sans-serif;color:#241c31;line-height:1.6">
        ${escHtml(message).replaceAll('\n', '<br>')}
        <div style="margin:30px 0 12px">
          <a href="${escHtml(responseUrl)}" style="display:inline-block;background:#2e2440;color:#fff;text-decoration:none;font-size:15px;font-weight:700;padding:14px 22px;border-radius:12px;margin-right:10px">Accepter le devis</a>
          <a href="${escHtml(responseUrl)}" style="display:inline-block;background:#f2edf6;color:#765d84;text-decoration:none;font-size:15px;font-weight:700;padding:13px 21px;border:1px solid #ded2e8;border-radius:12px">Refuser le devis</a>
        </div>
        <p style="font-size:12px;color:#81768a;margin-top:18px">Vous pourrez confirmer votre choix sur la page sécurisée HB+.</p>
      </div>`

    const info = await transporter.sendMail({
      from: `${sellerName} <${SMTP_USER}>`,
      to: recipient,
      replyTo,
      subject,
      text: `${message}\n\nRépondre au devis : ${responseUrl}`,
      html: htmlMessage,
      attachments: [{
        filename: `devis-${safeNumber}.pdf`,
        content: pdfBuffer,
        contentType: 'application/pdf',
      }],
    })

    const now = new Date().toISOString()
    const metadata = {
      ...(quote.metadata || {}),
      acceptance_token_hash: acceptanceTokenHash,
      acceptance_expires_at: acceptanceExpiresAt,
      email_message_id: info.messageId,
      email_sent_at: now,
    }

    const { error: updateError } = await supabase
      .from('crm_devis')
      .update({
        statut: 'sent',
        sent_at: quote.sent_at || now,
        updated_at: now,
        metadata,
        acceptance_token_hash: acceptanceTokenHash,
      })
      .eq('id', quote.id)
      .eq('utilisateur_id', userData.user.id)

    if (updateError) throw updateError

    console.log('[send-crm-quote-email] email envoyé', {
      quoteId,
      userId: userData.user.id,
      messageId: info.messageId,
      responseBaseUrl,
    })

    return json({
      success: true,
      provider: 'ionos-smtp',
      messageId: info.messageId,
      recipient,
      quoteNumber: quote.numero,
      acceptanceEnabled: true,
      responseBaseUrl,
    })
  } catch (error) {
    console.error('[send-crm-quote-email]', error)
    return json({
      success: false,
      error: error instanceof Error ? error.message : 'Erreur lors de l’envoi de l’email',
    }, 500)
  }
})