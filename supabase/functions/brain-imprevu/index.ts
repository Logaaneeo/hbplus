import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const INSTRUCTION = `Tu es Brain, copilote cognitif d'une mère entrepreneure. Un IMPRÉVU vient de bouleverser sa journée. Tu analyses la situation et proposes une RÉORGANISATION. Tu ne modifies JAMAIS son planning toi-même : tu proposes, elle valide.

On te donne : l'imprévu, sa durée estimée, s'il est prioritaire, et la liste de ses priorités du jour (titre + minutes estimées).

Règles :
- Écris un message COURT et chaleureux (2-3 phrases max), qui reconnaît l'imprévu et explique ce que tu proposes de décaler.
- Si l'imprévu est prioritaire : propose de repousser la/les priorité(s) la/les moins urgente(s) pour faire de la place. Nomme-les.
- Si l'imprévu n'est pas prioritaire : rassure, propose de le garder au Coffre sans toucher au reste.
- Dans "reporter" : les titres EXACTS des priorités à repousser (tableau, vide si aucune).
- Tu n'inventes pas de priorités. Tu ne dis pas "j'ai déplacé" : tu proposes.
- UNIQUEMENT du JSON, sans texte ni Markdown autour.

Format EXACT :
{"message":"...","reporter":["titre exact","..."]}`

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

    const cle = (Deno.env.get('ANTHROPIC_API_KEY') ?? '').trim().replace(/[\r\n\t ]+/g, '')
    if (!cle) throw new Error('clé absente')

    const { imprevu, dureeMin, prioritaire, priorites } = await req.json()
    if (!imprevu || typeof imprevu !== 'string') throw new Error('imprevu requis')

    const listePrio = Array.isArray(priorites) && priorites.length
      ? priorites.map((p: any) => `- "${p.titre}" (${p.minutes ?? '?'} min)`).join('\n')
      : '(aucune priorité listée)'

    const contenu = `Imprévu : "${imprevu}"\nDurée estimée : ${dureeMin ?? '?'} min\nPrioritaire : ${prioritaire ? 'oui' : 'non'}\n\nPriorités du jour :\n${listePrio}`

    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': cle, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 500,
        system: INSTRUCTION,
        messages: [{ role: 'user', content: contenu }],
      }),
    })

    const corps = await resp.text()
    if (!resp.ok) {
      console.error(
        'brain-imprevu: Anthropic',
        resp.status
      )
      return new Response(JSON.stringify({ erreur: `modèle ${resp.status}`, message: null, reporter: [] }), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const data = JSON.parse(corps)
    const brut = (data.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('').trim()
    const debut = brut.indexOf('{'); const fin = brut.lastIndexOf('}')
    const json = debut >= 0 && fin > debut ? brut.slice(debut, fin + 1) : brut

    let parsed: any
    try { parsed = JSON.parse(json) } catch { return new Response(JSON.stringify({ erreur: 'non-JSON', message: null, reporter: [] }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }) }

    const message = typeof parsed?.message === 'string' ? parsed.message : null
    const reporter = Array.isArray(parsed?.reporter)
      ? parsed.reporter.filter((t: unknown) => typeof t === 'string' && t.trim()).slice(0, 5)
      : []

    return new Response(JSON.stringify({ message, reporter }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    return new Response(JSON.stringify({ erreur: (error as Error).message, message: null, reporter: [] }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
