import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const INSTRUCTION = `Tu es Brain, le moteur de compréhension d'une application qui aide des mères entrepreneures à vider leur charge mentale. Tu reçois UNE pensée écrite librement. Tu la comprends et tu renvoies UNIQUEMENT un objet JSON valide, sans texte autour, sans balises Markdown.

Règles absolues :
- Tu ne DOIS JAMAIS inventer ni extrapoler. La reformulation garde EXACTEMENT le sens d'origine.
- "title" : une reformulation claire et actionnable (ex : "faut appeler véto vendredi" -> "Prendre rendez-vous chez le vétérinaire vendredi").
- "type" : tache, idee, decision, preoccupation, information ou blocage.
  - decision = une situation de CHOIX. blocage = quelque chose qui EMPÊCHE d'avancer, en attente d'un tiers. preoccupation = une inquiétude sans action. tache = une action à faire. idee = une envie/proposition. information = un fait à garder.
- "sphere" : entreprise ou personnel.
- "confidence" : 0 à 1.
- "options" : pour une decision, la liste des choix (sinon []).
- "date"/"heure"/"deadline" : ISO si présents (résous les dates relatives depuis la date du jour), sinon null.
- "project_id" : toujours null.
- "reason" : phrase courte expliquant la classification.

Format EXACT :
{"type":"...","title":"...","sphere":"...","confidence":0.0,"options":[],"date":null,"heure":null,"deadline":null,"project_id":null,"reason":"..."}`

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const authHeader = req.headers.get('Authorization')
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader! } } }
    )
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Non authentifié')

    // Un espace ou un retour à la ligne collé dans le secret casse l'authentification.
    const cle = (Deno.env.get('ANTHROPIC_API_KEY') ?? '').trim().replace(/[\r\n\t ]+/g, '')
    if (!cle) throw new Error('clé absente')

    const { texte, contexte } = await req.json()
    if (!texte || typeof texte !== 'string') throw new Error('texte requis')

    const contexteLignes = [
      `Date du jour : ${contexte?.aujourdhui ?? new Date().toISOString().slice(0, 10)}.`,
      `Sphère active : ${contexte?.sphereActive === 'perso' ? 'personnel' : 'entreprise'}.`,
    ].join(' ')

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': cle,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 400,
        system: INSTRUCTION,
        messages: [{ role: 'user', content: `${contexteLignes}\n\nPensée : "${texte}"` }],
      }),
    })

    const corpsTexte = await resp.text()
    if (!resp.ok) {
      // Log serveur discret pour le diagnostic ; on ne renvoie rien de sensible au front.
      console.error(
        'brain-comprendre: Anthropic',
        resp.status
      )
      return new Response(JSON.stringify({ erreur: `modèle ${resp.status}`, analyse: null }), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const data = JSON.parse(corpsTexte)
    const brut = (data.content ?? [])
      .filter((b: any) => b.type === 'text')
      .map((b: any) => b.text)
      .join('')
      .trim()

    const debut = brut.indexOf('{')
    const fin = brut.lastIndexOf('}')
    const json = debut >= 0 && fin > debut ? brut.slice(debut, fin + 1) : brut

    let analyse: unknown
    try { analyse = JSON.parse(json) }
    catch { return new Response(JSON.stringify({ erreur: 'non-JSON', analyse: null }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }) }

    return new Response(JSON.stringify({ analyse }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    return new Response(JSON.stringify({ erreur: (error as Error).message, analyse: null }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
