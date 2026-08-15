const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
}

function extraireJSON(texte: string) {
  const brut = String(texte || '').trim()

  try {
    return JSON.parse(brut)
  } catch {}

  const bloc =
    brut.match(/```json\s*([\s\S]*?)```/i)?.[1] ||
    brut.match(/```\s*([\s\S]*?)```/i)?.[1]

  if (bloc) {
    try {
      return JSON.parse(bloc.trim())
    } catch {}
  }

  const debut = brut.indexOf('{')
  const fin = brut.lastIndexOf('}')

  if (debut !== -1 && fin > debut) {
    try {
      return JSON.parse(
        brut.slice(debut, fin + 1)
      )
    } catch {}
  }

  return null
}

function promptDecision(body: any) {
  return `
Tu es Brain, le copilote décisionnel de HB+.

Ta mission est d'aider une entrepreneure à comprendre une décision et à avancer vers un choix.
Tu ne prends jamais la décision à sa place.

DÉCISION :
${body?.question || ''}

SPHÈRE :
${body?.sphere || 'pro'}

CONTEXTE :
${JSON.stringify(body?.contexte || {}, null, 2)}

Retourne UNIQUEMENT un JSON valide :

{
  "resume": "phrase courte expliquant ce qui doit être décidé",
  "enjeu": "ce qui est réellement en jeu",
  "impact": "faible | moyen | fort",
  "urgence": "faible | moyenne | forte",
  "options": [
    {
      "nom": "option",
      "avantages": ["avantage"],
      "risques": ["risque"]
    }
  ],
  "criteres": [
    "critère concret à regarder"
  ],
  "informations_manquantes": [
    "information réellement utile avant de trancher"
  ],
  "suggestions": [
    {
      "texte": "action concrète permettant d'avancer vers la décision",
      "valide": true
    }
  ],
  "recommandation": "orientation prudente et argumentée"
}

RÈGLES :
- maximum 4 suggestions.
- suggestions très concrètes.
- ne décide jamais à la place de l'utilisatrice.
- ne fabrique pas de données.
- si une information manque, signale-la.
- pas de discours motivationnel générique.
`
}

function promptDecharge(body: any) {
  const contexte = body?.contexte || {}

  return `
Tu es Brain, le moteur de compréhension de HB+.

HB+ aide des femmes entrepreneures à vider leur charge mentale
sans avoir ensuite à ranger elles-mêmes ce qu'elles viennent de déposer.

Tu reçois PLUSIEURS pensées écrites librement.

Ta mission :
comprendre CHAQUE pensée séparément sans jamais en modifier le sens.

DATE DU JOUR :
${contexte?.aujourdhui || new Date().toISOString().slice(0, 10)}

SPHÈRE ACTIVE :
${contexte?.sphereActive === 'perso' ? 'personnel' : 'entreprise'}

PENSÉES :
${body?.texte || ''}

Retourne UNIQUEMENT du JSON valide.

FORMAT EXACT :

{
  "elements": [
    {
      "texte_original": "texte exactement fourni par l'utilisatrice",
      "title": "reformulation claire et courte",
      "type": "tache | idee | decision | preoccupation | information | blocage | evenement",
      "sphere": "pro | perso",
      "confidence": 0.0,
      "options": [],
      "date": null,
      "heure": null,
      "deadline": null,
      "reason": "explication courte",
      "project_id": null
    }
  ]
}

DÉFINITIONS :

- tache :
  une action concrète à effectuer.

- idee :
  une piste, envie ou possibilité à explorer,
  sans obligation immédiate.

- decision :
  une situation où l'utilisatrice doit réellement choisir
  entre plusieurs possibilités ou arbitrer.

- preoccupation :
  une inquiétude ou charge mentale,
  sans action clairement définie.

- information :
  un fait qu'il est utile de conserver.

- blocage :
  quelque chose qui empêche d'avancer,
  notamment lorsqu'on attend une personne,
  une réponse, une validation ou une ressource.

- evenement :
  un rendez-vous, une réunion, une visio,
  une consultation, une activité, une réservation
  ou quelque chose qui doit avoir lieu à une date
  ou une heure précise.

RÈGLES ABSOLUES :

- Tu ne dois jamais inventer.
- Garde exactement le sens d'origine.
- Une décision n'est PAS une tâche.
- Un rendez-vous daté est un evenement,
  même si une action préparatoire existe autour.
- Résous les dates relatives à partir de DATE DU JOUR.
- Si aucune date n'est présente ou déductible : null.
- Pour une décision :
  remplis "options" avec les choix détectés.
- Pour les autres types :
  "options": [].
- "confidence" est compris entre 0 et 1.
- "project_id" reste toujours null :
  HB+ fera lui-même le rattachement projet.
- Une pensée d'entrée = exactement un élément de sortie.
- Ne fusionne jamais deux pensées.
- Ne crée jamais une pensée qui n'existe pas.
`
}

function promptImprevu(body: any) {
  return `
Tu es Brain, le copilote de journée de HB+.

IMPRÉVU :
${body?.imprevu || ''}

DURÉE :
${body?.dureeMin || 30} minutes

L'UTILISATRICE LE CONSIDÈRE PRIORITAIRE :
${body?.prioritaire ? 'oui' : 'non'}

PRIORITÉS ACTUELLES :
${JSON.stringify(body?.priorites || [], null, 2)}

Retourne UNIQUEMENT un JSON valide :

{
  "message": "analyse courte",
  "impact": "faible | moyen | fort",
  "reporter": [
    "titre exact d'une priorité à reporter si nécessaire"
  ],
  "raison": "cause à effet",
  "recommandation": "proposition concrète"
}

RÈGLES :
- ne modifie jamais la journée toi-même.
- si rien ne doit être reporté, reporter = [].
- respecte autant que possible les priorités actuelles.
`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: corsHeaders,
    })
  }

  if (req.method !== 'POST') {
    return json(
      { erreur: 'Méthode non autorisée' },
      405
    )
  }

  try {
    const apiKey =
      Deno.env.get('ANTHROPIC_API_KEY')

    if (!apiKey) {
      return json(
        {
          erreur:
            'ANTHROPIC_API_KEY absente des secrets Supabase',
        },
        500
      )
    }

    const body = await req.json()
    const mode = body?.mode

    let prompt = ''

    if (mode === 'decision') {
      prompt = promptDecision(body)
    } else if (mode === 'decharge') {
      prompt = promptDecharge(body)
    } else if (mode === 'imprevu') {
      prompt = promptImprevu(body)
    } else {
      return json(
        {
          erreur:
            'Mode inconnu : utilise decision, decharge ou imprevu.',
        },
        400
      )
    }

    const response = await fetch(
      'https://api.anthropic.com/v1/messages',
      {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },

        body: JSON.stringify({
          model: 'claude-haiku-4-5-20251001',
          max_tokens: 1600,
          temperature: 0.2,

          messages: [
            {
              role: 'user',
              content: prompt,
            },
          ],
        }),
      }
    )

    const anthropic =
      await response.json()

    if (!response.ok) {
      console.error(
        '[Brain] Anthropic error',
        anthropic
      )

      return json(
        {
          erreur:
            anthropic?.error?.message ||
            'Erreur API Claude',
        },
        response.status
      )
    }

    const texte =
      anthropic?.content
        ?.filter(
          (bloc: any) =>
            bloc?.type === 'text'
        )
        ?.map(
          (bloc: any) =>
            bloc.text
        )
        ?.join('\n')
        ?.trim() || ''

    const data = extraireJSON(texte)

    if (!data) {
      console.error(
        '[Brain] Réponse Claude non JSON',
        texte
      )

      return json(
        {
          erreur:
            "Claude n'a pas retourné un JSON exploitable.",
        },
        502
      )
    }

    return json({
      ok: true,
      mode,
      data,
    })
  } catch (error) {
    console.error('[Brain] erreur', error)

    return json(
      {
        erreur:
          error instanceof Error
            ? error.message
            : 'Erreur interne Brain',
      },
      500
    )
  }
})
