import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(data: unknown, status = 200) {
  return new Response(
    JSON.stringify(data, null, 2),
    {
      status,
      headers: {
        ...corsHeaders,
        'Content-Type':
          'application/json; charset=utf-8',
        'Content-Disposition':
          'attachment; filename="hbplus-export.json"',
      },
    }
  )
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: corsHeaders,
    })
  }

  if (req.method !== 'POST') {
    return json(
      {
        ok: false,
        erreur: 'Méthode non autorisée',
      },
      405
    )
  }

  try {
    /*
     * ========================================================
     * 1. CONFIGURATION
     * ========================================================
     */

    const supabaseUrl =
      Deno.env.get('SUPABASE_URL')

    const supabaseAnonKey =
      Deno.env.get('SUPABASE_ANON_KEY')

    const serviceRoleKey =
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (
      !supabaseUrl ||
      !supabaseAnonKey ||
      !serviceRoleKey
    ) {
      console.error(
        '[HB+] export-account-data : configuration manquante'
      )

      return json(
        {
          ok: false,
          erreur: 'Configuration serveur incomplète',
        },
        500
      )
    }

    /*
     * ========================================================
     * 2. AUTHENTIFICATION
     * ========================================================
     *
     * Aucun user_id n'est accepté depuis le body.
     * L'utilisateur est déterminé uniquement par son JWT.
     */

    const authorization =
      req.headers.get('Authorization')

    if (!authorization?.startsWith('Bearer ')) {
      return json(
        {
          ok: false,
          erreur: 'Authentification requise',
        },
        401
      )
    }

    const token =
      authorization.slice(7).trim()

    if (!token) {
      return json(
        {
          ok: false,
          erreur: 'Authentification requise',
        },
        401
      )
    }

    const authClient =
      createClient(
        supabaseUrl,
        supabaseAnonKey,
        {
          global: {
            headers: {
              Authorization:
                `Bearer ${token}`,
            },
          },

          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        }
      )

    const {
      data: { user },
      error: userError,
    } =
      await authClient.auth.getUser(token)

    if (userError || !user) {
      console.error(
        '[HB+] export-account-data : JWT invalide'
      )

      return json(
        {
          ok: false,
          erreur: 'Session invalide ou expirée',
        },
        401
      )
    }

    const userId = user.id

    /*
     * ========================================================
     * 3. CLIENT ADMIN
     * ========================================================
     */

    const admin =
      createClient(
        supabaseUrl,
        serviceRoleKey,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        }
      )

    /*
     * ========================================================
     * 4. OUTIL DE LECTURE
     * ========================================================
     */

    async function lire(
      table: string,
      colonneUtilisateur = 'utilisateur_id',
      colonnes = '*'
    ) {
      const { data, error } =
        await admin
          .from(table)
          .select(colonnes)
          .eq(colonneUtilisateur, userId)

      if (error) {
        /*
         * Diagnostic technique uniquement :
         * aucune donnée utilisateur n'est journalisée
         * ou renvoyée.
         */
        console.error(
          `[HB+] export-account-data : échec table ${table}`,
          error.code || 'code inconnu'
        )

        throw new Error(
          `TABLE:${table}|CODE:${error.code || 'inconnu'}`
        )
      }

      return data || []
    }

    /*
     * ========================================================
     * 5. DONNEES HB+
     * ========================================================
     *
     * Les colonnes techniques sensibles sont volontairement
     * absentes des SELECT correspondants.
     */

    const [
      assistanceMessages,
      brainMessages,
      cloturesJournalieres,
      consentements,
      contacts,
      contextesDeVie,
      decisions,
      documentsProjet,
      etapesProjet,
      etatsQuotidiens,
      evenements,
      feedbacks,
      googleCalendarSync,
      historiqueGlobal,
      historiqueIdees,
      ideeHistorique,
      ideeNotes,
      idees,
      ideesHistorique,
      listeAttente,
      memoireBrain,
      notesProjet,
      objectifsEntreprise,
      projets,
      streaks,
      top3Journalier,
      userSettings,
    ] = await Promise.all([
      lire('assistance_messages'),
      lire('brain_messages'),
      lire('clotures_journalieres'),
      lire('consentements'),
      lire('contacts'),
      lire('contextes_de_vie'),
      lire('decisions'),
      lire('documents_projet'),
      lire('etapes_projet'),
      lire('etats_quotidiens'),
      lire('evenements'),
      lire('feedbacks'),

      /*
       * On exporte les informations de synchronisation,
       * mais PAS les access_token / refresh_token.
       *
       * La table google_tokens est donc volontairement
       * absente de l'export.
       */
      lire('google_calendar_sync'),

      lire('historique_global'),
      lire('historique_idees'),
      lire('idee_historique'),
      lire('idee_notes'),
      lire('idees'),
      lire('idees_historique'),

      lire(
        'liste_attente',
        'user_id'
      ),

      lire('memoire_brain'),
      lire('notes_projet'),
      lire('objectifs_entreprise'),
      lire('projets'),

      /*
       * push_subscriptions est volontairement exclue :
       * subscription contient les informations techniques
       * de souscription Push.
       */
      lire(
        'streaks',
        'user_id'
      ),

      lire('top3_journalier'),

      /*
       * webcal_token volontairement exclu.
       */
      lire(
        'user_settings',
        'utilisateur_id',
        [
          'utilisateur_id',
          'onboarding_termine',
          'heure_debut',
          'created_at',
          'tour_termine',
          'derniere_popup_decharge',
          'pages_tour_vues',
          'upgrade_popup_vu',
          'notifs_popup_vu',
        ].join(',')
      ),
    ])

    /*
     * ========================================================
     * 6. PROFIL AUTH
     * ========================================================
     *
     * On ne retourne que les informations utilisateur
     * pertinentes. Aucun token/session n'est exporté.
     */

    const profil = {
      id: user.id,
      email: user.email ?? null,
      created_at: user.created_at ?? null,
      updated_at: user.updated_at ?? null,

      metadata: {
        prenom:
          user.user_metadata?.prenom ?? null,

        nom:
          user.user_metadata?.nom ?? null,

        onboarding_vu:
          user.user_metadata?.onboarding_vu ?? null,

        metier:
          user.user_metadata?.metier ?? null,
      },
    }

    /*
     * ========================================================
     * 7. EXPORT FINAL
     * ========================================================
     */

    const exportData = {
      export: {
        application: 'HB+',
        version: 1,
        genere_le:
          new Date().toISOString(),
      },

      profil,

      donnees: {
        assistance_messages:
          assistanceMessages,

        brain_messages:
          brainMessages,

        clotures_journalieres:
          cloturesJournalieres,

        consentements,

        contacts,

        contextes_de_vie:
          contextesDeVie,

        decisions,

        documents_projet:
          documentsProjet,

        etapes_projet:
          etapesProjet,

        etats_quotidiens:
          etatsQuotidiens,

        evenements,

        feedbacks,

        google_calendar_sync:
          googleCalendarSync,

        historique_global:
          historiqueGlobal,

        historique_idees:
          historiqueIdees,

        idee_historique:
          ideeHistorique,

        idee_notes:
          ideeNotes,

        idees,

        idees_historique:
          ideesHistorique,

        liste_attente:
          listeAttente,

        memoire_brain:
          memoireBrain,

        notes_projet:
          notesProjet,

        objectifs_entreprise:
          objectifsEntreprise,

        projets,

        streaks,

        top3_journalier:
          top3Journalier,

        user_settings:
          userSettings,
      },
    }

    /*
     * Aucun contenu utilisateur n'est journalisé.
     */

    console.log(
      '[HB+] export-account-data : export généré'
    )

    return json({
      ok: true,
      export: exportData,
    })
  } catch (error) {
    console.error(
      '[HB+] export-account-data :',
      error instanceof Error
        ? error.message
        : 'Erreur serveur'
    )

    return json(
      {
        ok: false,
        erreur: 'Impossible de générer l’export des données.',
      },
      500
    )
  }
})
