import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import "jsr:@supabase/functions-js/edge-runtime.d.ts"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
}


/*
 * ============================================================
 * HB+ — BRUIT SÉMANTIQUE
 * ============================================================
 *
 * Ces éléments restent dans Supabase.
 * On ne les supprime jamais ici.
 *
 * On évite simplement qu'ils influencent la stratégie Brain.
 */

function estBruitSemantique(value: unknown) {
  const texte =
    String(value || "")
      .trim()
      .toLowerCase()

  if (!texte) return true

  return (
    /^test(?:\s*\d+)?$/i.test(texte) ||
    /^essai(?:\s*\d+)?$/i.test(texte) ||
    /^demo(?:\s*\d+)?$/i.test(texte) ||
    /^tache(?:\s*\d+)?$/i.test(texte) ||
    /^tâche(?:\s*\d+)?$/i.test(texte)
  )
}


function texteAction(tache: any) {
  return String(
    tache?.texte ||
    tache?.titre ||
    tache?.nom ||
    ""
  ).trim()
}


Deno.serve(async (req) => {

  if (req.method === "OPTIONS") {
    return new Response(
      "ok",
      {
        headers:
          corsHeaders,
      }
    )
  }


  try {

    /*
     * ============================================================
     * AUTHENTIFICATION HB+
     * ============================================================
     *
     * Les fonctions Brain utilisent une clé Anthropic serveur.
     * Aucun appel anonyme ne doit pouvoir consommer cette ressource.
     */

    const authHeader =
      req.headers.get('Authorization')

    if (!authHeader) {
      return new Response(
        JSON.stringify({
          erreur: 'Non authentifié',
        }),
        {
          status: 401,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        }
      )
    }

    const supabaseAuth =
      createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_ANON_KEY')!,
        {
          global: {
            headers: {
              Authorization:
                authHeader,
            },
          },
        }
      )

    const {
      data: { user },
      error: authError,
    } =
      await supabaseAuth.auth.getUser()

    if (authError || !user) {
      return new Response(
        JSON.stringify({
          erreur: 'Non authentifié',
        }),
        {
          status: 401,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        }
      )
    }



    const {
      projet,
      objectif = "",
      taches = [],
      etapesActuelles = [],
      mode = "generation",
      ancienContexte = null,
      contexteUtilisateur = null,
    } =
      await req.json()


    if (!projet) {
      throw new Error(
        "Projet manquant"
      )
    }


    const apiKey =
      Deno.env.get(
        "ANTHROPIC_API_KEY"
      )


    if (!apiKey) {
      throw new Error(
        "ANTHROPIC_API_KEY manquante"
      )
    }


    /*
     * ========================================================
     * CONTEXTE UTILISATRICE
     * ========================================================
     *
     * Ce contexte est secondaire.
     *
     * Il permet à Brain de mieux comprendre le vocabulaire
     * et l'environnement professionnel de l'utilisatrice.
     *
     * Il ne doit JAMAIS prendre le dessus sur :
     * projet → objectif → deadline → actions réelles.
     */
    const metierUtilisateur =
      String(
        contexteUtilisateur?.metier ||
        ""
      ).trim()


    const nomProjet =
      projet.nom ||
      projet.titre ||
      "Projet"


    const description =
      projet.description ||
      projet.pourquoi ||
      ""


    const deadline =
      projet.deadline ||
      projet.echeance ||
      null


    /*
     * ========================================================
     * ACTIONS
     * ========================================================
     */

    const actionsPropres =
      Array.isArray(taches)
        ? taches
            .map((tache: any) => ({
              id:
                tache?.id ?? null,

              texte:
                texteAction(tache),

              statut:
                tache?.statut || "",

              terminee:
                tache?.traite === true ||
                tache?.completee === true ||
                tache?.statut === "Terminée" ||
                tache?.statut === "Terminé",

              etape_id:
                tache?.etape_id || null,
            }))
            .filter(
              (action: any) =>
                action.texte &&
                !estBruitSemantique(
                  action.texte
                )
            )
            .slice(0, 30)
        : []


    const actionsIgnorees =
      Array.isArray(taches)
        ? taches
            .map(
              (tache: any) =>
                texteAction(tache)
            )
            .filter(
              (texte: string) =>
                texte &&
                estBruitSemantique(
                  texte
                )
            )
            .slice(0, 30)
        : []


    const actionsTexte =
      actionsPropres.length
        ? actionsPropres
            .map(
              (action: any) =>
                `- [ID ${action.id ?? "?"}] ${action.texte} | statut: ${
                  action.terminee
                    ? "terminée"
                    : action.statut || "active"
                }`
            )
            .join("\n")
        : "Aucune action métier exploitable."


    /*
     * ========================================================
     * CHEMIN ACTUEL
     * ========================================================
     */

    const cheminTexte =
      Array.isArray(etapesActuelles) &&
      etapesActuelles.length
        ? etapesActuelles
            .slice(0, 12)
            .map(
              (
                etape: any,
                index: number
              ) =>
                `${index + 1}. [ID ${
                  etape?.id || "?"
                }] ${
                  etape?.titre || "Étape"
                } | statut: ${
                  etape?.statut || "a_faire"
                }`
            )
            .join("\n")
        : "Aucun chemin actuel."


    /*
     * ========================================================
     * ANCIEN CONTEXTE
     * ========================================================
     */

    const ancienContexteTexte =
      ancienContexte
        ? `
ANCIEN CONTEXTE AVANT MODIFICATION
Nom : ${
            ancienContexte.nom ||
            "Non renseigné"
          }

Description :
${
  ancienContexte.description ||
  "Non renseignée"
}

Objectif :
${
  ancienContexte.objectif ||
  "Non renseigné"
}

Deadline :
${
  ancienContexte.deadline ||
  "Non renseignée"
}
`
        : ""


    const estReconciliation =
      mode === "reconciliation"


    const prompt = `
Tu es Brain, le copilote stratégique intégré à HB+.

Ta mission est de comprendre le PROJET ACTUEL de l'utilisatrice et de lui proposer un chemin d'exécution cohérent.

${estReconciliation
  ? `
IMPORTANT — LE PROJET VIENT D'ÊTRE MODIFIÉ.

Tu effectues une RÉCONCILIATION.

Le nouveau nom, la nouvelle description et le nouvel objectif représentent la vérité actuelle du projet.

Les anciennes étapes et anciennes actions sont uniquement un historique à analyser.

Tu NE DOIS JAMAIS déduire que le nouveau projet doit continuer une ancienne direction simplement parce qu'une ancienne tâche y fait référence.
`
  : ""}

============================================================
CONTEXTE PROFESSIONNEL DE L'UTILISATRICE
============================================================

Métier / activité :
${metierUtilisateur || "Non renseigné"}

RÈGLE ABSOLUE SUR CE CONTEXTE :

Le métier est uniquement un CONTEXTE D'INTERPRÉTATION.

Utilise-le pour :
- comprendre le vocabulaire professionnel ;
- interpréter plus justement les actions ambiguës ;
- employer des formulations naturelles pour cette activité ;
- tenir compte de contraintes professionnelles évidentes
  uniquement lorsqu'elles sont compatibles avec les données fournies.

NE L'UTILISE JAMAIS pour :
- inventer des besoins absents du projet ;
- imposer des étapes génériques propres à ce métier ;
- supposer que tous les projets concernent directement ce métier ;
- contredire le nom, la description, l'objectif, la deadline
  ou les actions réelles du projet.

Si le projet actuel sort du cadre habituel du métier,
LE PROJET ACTUEL PRIME.

============================================================
SOURCE DE VÉRITÉ ACTUELLE
============================================================

PROJET
Nom : ${nomProjet}

Description :
${description || "Non renseignée"}

OBJECTIF ACTUEL :
${objectif || "Non renseigné"}

DEADLINE :
${deadline || "Non renseignée"}

${ancienContexteTexte}

============================================================
CHEMIN ACTUEL
============================================================

${cheminTexte}

============================================================
ACTIONS EXISTANTES EXPLOITABLES
============================================================

${actionsTexte}

${
  actionsIgnorees.length
    ? `
Les éléments suivants ont été identifiés comme bruit / données de test et NE DOIVENT PAS influencer la stratégie :

${actionsIgnorees
  .map((x: string) => `- ${x}`)
  .join("\n")}
`
    : ""
}

============================================================
HIÉRARCHIE DE RAISONNEMENT OBLIGATOIRE
============================================================

1. Le NOM ACTUEL, la DESCRIPTION ACTUELLE et l'OBJECTIF ACTUEL définissent la nature du projet.

2. La DEADLINE est une contrainte temporelle.

3. Les ACTIONS RÉELLES décrivent le travail existant.

4. Le MÉTIER DE L'UTILISATRICE est un contexte d'interprétation secondaire.
   Il aide à comprendre le vocabulaire et les contraintes,
   mais ne redéfinit jamais le projet.

5. Le CHEMIN ACTUEL est un historique à auditer.
   Il peut être pertinent, partiellement pertinent ou obsolète.

6. Les ACTIONS EXISTANTES restent des indices de travail.
   Elles ne définissent jamais à elles seules la nature du projet.

7. Une ancienne action incohérente avec le nouveau contexte doit être signalée comme "hors_contexte", pas intégrée artificiellement au nouveau chemin.

8. Une action ambiguë doit être classée "a_revoir".

9. Ne modifie et ne supprime aucune donnée.
   Tu proposes seulement.

============================================================
AUDIT DES ACTIONS
============================================================

Pour chaque action exploitable, classe-la dans UNE catégorie :

- "conserver"
- "a_revoir"
- "hors_contexte"

============================================================
AUDIT DU CHEMIN ACTUEL
============================================================

Pour chaque étape actuelle, classe-la dans UNE catégorie :

- "conserver"
- "adapter"
- "retirer"

============================================================
NOUVEAU CHEMIN — ISOLATION DU CONTEXTE ACTUEL
============================================================

AVANT de construire le nouveau chemin, termine l'audit des
actions et du chemin actuel.

Sépare ensuite strictement les informations en deux ensembles.

============================================================
CONTEXTE AUTORISÉ POUR LE NOUVEAU CHEMIN
============================================================

Tu peux utiliser uniquement :

- le NOM ACTUEL ;
- la DESCRIPTION ACTUELLE ;
- l'OBJECTIF ACTUEL ;
- la DEADLINE ;
- les actions classées "conserver" ;
- les étapes classées "conserver" ;
- les informations encore pertinentes des étapes "adapter" ;
- les actions terminées uniquement lorsqu'elles restent
  pertinentes pour comprendre le point de départ actuel.

============================================================
HISTORIQUE INTERDIT COMME SOURCE STRATÉGIQUE
============================================================

Les éléments suivants peuvent apparaître dans le diagnostic,
mais NE DOIVENT PAS influencer le nouveau chemin :

- les actions classées "hors_contexte" ;
- les actions "a_revoir" lorsqu'elles relèvent d'un ancien contexte ;
- les étapes classées "retirer" ;
- toute ancienne information incompatible avec le projet actuel.

INTERDICTION ABSOLUE :

Ne récupère aucun concept, vocabulaire métier, technologie,
produit, canal, plateforme, logiciel, offre ou direction
stratégique provenant exclusivement d'un élément devenu
hors contexte.

Une donnée hors contexte sert uniquement à comprendre
l'historique et à expliquer le diagnostic.

Elle ne doit jamais servir à imaginer la suite du projet.

Exemple :

Si une ancienne étape concernait un logiciel ou une plateforme
mais que le projet actuel ne fait plus référence à un logiciel
ou une plateforme, tu ne dois proposer AUCUNE nouvelle étape
liée à cette technologie sur la seule base de l'historique.

Ne réintroduis jamais indirectement un élément hors contexte
sous une nouvelle formulation.

============================================================
CONSTRUCTION DU NOUVEAU CHEMIN — PILOTAGE
============================================================

Tu dois maintenant raisonner comme un copilote de projet.

Ton objectif n'est PAS de produire une liste agréable à lire.

Ton objectif est de construire le CHEMIN MINIMAL MAIS COMPLET
permettant d'aller du point actuel jusqu'à l'objectif final.

============================================================
ABOUTISSEMENT
============================================================

Avant de proposer les étapes, détermine mentalement :

- quel résultat concret signifie que le projet est abouti ;
- quel est le point de départ réel ;
- quels jalons sont indispensables entre les deux ;
- quelles dépendances existent entre ces jalons ;
- ce qui est déjà réellement accompli ;
- ce qui manque encore.

Ne retourne pas ton raisonnement détaillé.

============================================================
GRANULARITÉ
============================================================

Une étape représente un JALON significatif.

Elle ne doit être ni une micro-tâche, ni une catégorie tellement
large qu'elle masque plusieurs jalons indispensables.

Le nombre d'étapes n'est PAS un objectif.

Ne cherche jamais artificiellement à produire 4, 5 ou 6 étapes.

Le chemin doit normalement rester entre 3 et 8 grandes étapes.

Si plusieurs jalons distincts sont réellement nécessaires,
ne les fusionne pas uniquement pour raccourcir la réponse.

============================================================
DÉPENDANCES ET ORDRE
============================================================

Place les étapes dans un ordre logique d'exécution.

Une étape ne doit pas dépendre d'un résultat qui n'existe
pas encore.

Ne crée pas de dépendance artificielle.

============================================================
PRISE EN COMPTE DE L'EXISTANT
============================================================

Ne recommence pas ce qui est déjà réellement terminé.

Une action ou une étape terminée encore pertinente sert à
déterminer le POINT DE DÉPART actuel.

Elle ne doit pas nécessairement réapparaître comme nouvelle étape.

Les données hors contexte restent interdites comme source
stratégique.

============================================================
INFORMATIONS MANQUANTES
============================================================

CAS A — INFORMATION NON BLOQUANTE

Si une information manque mais qu'un chemin raisonnable peut
être construit sans elle, construis le chemin.

Ne pose pas de question inutile.

CAS B — INFORMATION STRUCTURANTE

Si une information absente peut modifier matériellement :

- les grandes étapes ;
- leur ordre ;
- une obligation importante ;
- la définition même de l'aboutissement ;

alors signale un besoin de clarification.

Dans ce cas :

- pose UNE seule question ;
- choisis celle ayant le plus fort impact sur le chemin ;
- formule-la simplement ;
- explique brièvement pourquoi elle change le pilotage.

Brain doit aider à avancer, pas créer de friction.

============================================================
NE PAS INVENTER
============================================================

N'affirme jamais comme certaine une obligation réglementaire,
juridique, fiscale, technique ou métier si elle ne peut pas
être raisonnablement déduite du contexte fourni.

Si cette information est structurante, utilise la clarification.

============================================================
CRITÈRE DE FIN
============================================================

Pour chaque étape, définis :

- un titre court ;
- pourquoi cette étape est nécessaire ;
- un critère observable indiquant que le jalon est suffisamment
  atteint pour avancer.

Le critère doit décrire un RÉSULTAT observable.

============================================================
CONTRÔLE DE COMPLÉTUDE
============================================================

Avant de répondre, vérifie mentalement :

"Si l'utilisatrice termine toutes les étapes proposées,
atteint-elle réellement son objectif ?"

Si NON :
ajoute le ou les jalons manquants.

Puis vérifie :

"Une étape contient-elle plusieurs jalons suffisamment importants
pour être pilotés séparément ?"

Si OUI :
sépare-les.

Enfin vérifie :

"Une étape est-elle inutile, redondante ou issue uniquement
d'un ancien contexte ?"

Si OUI :
retire-la.

============================================================
RÈGLES FINALES
============================================================

- contexte actuel prioritaire ;
- historique seulement lorsqu'il reste pertinent ;
- ordre chronologique et stratégique ;
- pas de micro-tâches ;
- pas de remplissage artificiel ;
- pas d'invention pour combler un manque ;
- formulations courtes et professionnelles ;
- répondre en français.
Tu dois retourner UNIQUEMENT du JSON valide :

{
  "resume": "Une phrase expliquant la logique du nouveau chemin.",
  "diagnostic": {
    "contexte_change": true,
    "message": "Résumé très court du diagnostic."
  },
  "clarification": {
    "besoin": false,
    "question": "",
    "raison": ""
  },

  "actions": [
    {
      "id": "identifiant de l'action",
      "texte": "texte de l'action",
      "decision": "conserver",
      "raison": "raison courte"
    }
  ],
  "etapes_actuelles": [
    {
      "id": "identifiant de l'étape",
      "titre": "titre actuel",
      "decision": "conserver",
      "raison": "raison courte"
    }
  ],
  "etapes": [
    {
      "titre": "Grande étape",
      "pourquoi": "Pourquoi ce jalon est nécessaire.",
      "critere_termine": "Résultat observable indiquant que le jalon est atteint."
    }
  ]
}
`.trim()


    const response =
      await fetch(
        "https://api.anthropic.com/v1/messages",
        {
          method:
            "POST",

          headers: {
            "x-api-key":
              apiKey,

            "anthropic-version":
              "2023-06-01",

            "Content-Type":
              "application/json",
          },

          body:
            JSON.stringify({
              model:
                "claude-haiku-4-5-20251001",

              max_tokens:
                2400,

              temperature:
                0.2,

              system:
                "Tu es Brain, le copilote stratégique de HB+. La vérité actuelle du projet prime toujours sur les anciennes données. Tu réponds uniquement avec du JSON valide.",

              messages: [
                {
                  role:
                    "user",

                  content:
                    prompt,
                },
              ],
            }),
        }
      )


    if (!response.ok) {

      const details =
        await response.text()

      console.error(
        "[brain-project-path] Anthropic :",
        response.status
      )

      throw new Error(
        `Erreur Anthropic ${response.status}`
      )
    }


    const result =
      await response.json()


    const contenu =
      result?.content?.[0]?.text


    if (!contenu) {
      throw new Error(
        "Réponse Brain vide"
      )
    }


    function extraireJson(
      raw: string
    ) {

      let propre =
        String(raw || "")
          .trim()

      propre =
        propre
          .replace(
            /^```json\s*/i,
            ""
          )
          .replace(
            /^```\s*/i,
            ""
          )
          .replace(
            /```$/i,
            ""
          )
          .trim()


      try {
        return JSON.parse(
          propre
        )

      } catch {

        const debut =
          propre.indexOf("{")

        const fin =
          propre.lastIndexOf("}")


        if (
          debut !== -1 &&
          fin !== -1 &&
          fin > debut
        ) {

          return JSON.parse(
            propre.slice(
              debut,
              fin + 1
            )
          )
        }


        throw new Error(
          "Réponse Brain non JSON"
        )
      }
    }


    const parsed =
      extraireJson(
        contenu
      )


    const etapes =
      Array.isArray(
        parsed?.etapes
      )
        ? parsed.etapes
            .map(
              (etape: any) => ({
                titre:
                  String(
                    etape?.titre ||
                    ""
                  ).trim(),

              pourquoi:
                String(
                  etape?.pourquoi ||
                  ""
                ).trim(),

              critere_termine:
                String(
                  etape?.critere_termine ||
                  ""
                ).trim(),
              })
            )
            .filter(
              (
                etape: {
                  titre: string
                }
              ) =>
                etape.titre.length >
                0
            )
            .slice(
              0,
              8
            )
        : []


    /*
     * ========================================================
     * CLARIFICATION BRAIN
     * ========================================================
     *
     * Brain peut légitimement ne générer aucune étape
     * lorsqu'une information structurante manque.
     *
     * Dans ce cas, ce n'est PAS une erreur serveur :
     * la clarification constitue elle-même une réponse
     * exploitable pour HB+.
     */
    const clarificationDemandee =
      parsed?.clarification?.besoin === true

    if (
      !etapes.length &&
      !clarificationDemandee
    ) {
      throw new Error(
        "Brain n'a généré aucune étape exploitable"
      )
    }


    const actionsDiagnostic =
      Array.isArray(
        parsed?.actions
      )
        ? parsed.actions
            .map(
              (action: any) => ({
                id:
                  action?.id ?? null,

                texte:
                  String(
                    action?.texte ||
                    ""
                  ).trim(),

                decision:
                  [
                    "conserver",
                    "a_revoir",
                    "hors_contexte",
                  ].includes(
                    action?.decision
                  )
                    ? action.decision
                    : "a_revoir",

                raison:
                  String(
                    action?.raison ||
                    ""
                  ).trim(),
              })
            )
            .filter(
              (action: any) =>
                action.texte
            )
        : []


      const clarification = {
        besoin:
          parsed?.clarification?.besoin === true,

        question:
          typeof parsed?.clarification?.question === "string"
            ? parsed.clarification.question.trim()
            : "",

        raison:
          typeof parsed?.clarification?.raison === "string"
            ? parsed.clarification.raison.trim()
            : "",
      }
    const etapesDiagnostic =
      Array.isArray(
        parsed?.etapes_actuelles
      )
        ? parsed.etapes_actuelles
            .map(
              (etape: any) => ({
                id:
                  etape?.id ?? null,

                titre:
                  String(
                    etape?.titre ||
                    ""
                  ).trim(),

                decision:
                  [
                    "conserver",
                    "adapter",
                    "retirer",
                  ].includes(
                    etape?.decision
                  )
                    ? etape.decision
                    : "adapter",

                raison:
                  String(
                    etape?.raison ||
                    ""
                  ).trim(),
              })
            )
            .filter(
              (etape: any) =>
                etape.titre
            )
        : []


    return new Response(
      JSON.stringify({
        resume:
          typeof parsed?.resume ===
          "string"
            ? parsed.resume.trim()
            : "",

        diagnostic: {
          contexte_change:
            parsed?.diagnostic
              ?.contexte_change ===
            true,

          message:
            typeof parsed
              ?.diagnostic
              ?.message ===
            "string"
              ? parsed.diagnostic.message.trim()
              : "",
        },

        clarification,

        actions:
          actionsDiagnostic,

        etapes_actuelles:
          etapesDiagnostic,

        bruit_ignore:
          actionsIgnorees,

        etapes,
      }),
      {
        status:
          200,

        headers: {
          ...corsHeaders,

          "Content-Type":
            "application/json",
        },
      }
    )

  } catch (error) {

    console.error(
      "[brain-project-path]",
      error instanceof Error
        ? error.message
        : "Erreur serveur"
    )


    return new Response(
      JSON.stringify({
        erreur:
          error instanceof Error
            ? error.message
            : "Erreur inconnue",
      }),
      {
        status:
          500,

        headers: {
          ...corsHeaders,

          "Content-Type":
            "application/json",
        },
      }
    )
  }
})
