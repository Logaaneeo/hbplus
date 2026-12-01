import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(data: unknown, status = 200) {
  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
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
        '[HB+] delete-account : configuration Supabase manquante'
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
     * Le user_id n'est JAMAIS accepté depuis le body.
     * L'identité provient uniquement du JWT.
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
        '[HB+] delete-account : JWT utilisateur invalide',
        userError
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
     * 4. STORAGE
     * ========================================================
     *
     * Convention HB+ :
     *
     * documents-projets/
     *   <user_id>/
     *     <projet_id>/
     *       fichier
     *
     * On supprime récursivement uniquement le dossier
     * appartenant à l'utilisateur authentifié.
     */

    const bucket =
      'documents-projets'

    async function listerRecursivement(
      prefix: string
    ): Promise<string[]> {
      const fichiers: string[] = []

      let offset = 0
      const limit = 100

      while (true) {
        const { data, error } =
          await admin.storage
            .from(bucket)
            .list(prefix, {
              limit,
              offset,
              sortBy: {
                column: 'name',
                order: 'asc',
              },
            })

        if (error) {
          throw new Error(
            `Impossible de lire le Storage : ${error.message}`
          )
        }

        const elements =
          data || []

        for (const element of elements) {
          const chemin =
            prefix
              ? `${prefix}/${element.name}`
              : element.name

          /*
           * Les fichiers Storage possèdent un id.
           * Les dossiers virtuels n'en possèdent pas.
           */
          if (element.id) {
            fichiers.push(chemin)
          } else {
            const enfants =
              await listerRecursivement(
                chemin
              )

            fichiers.push(...enfants)
          }
        }

        if (elements.length < limit) {
          break
        }

        offset += limit
      }

      return fichiers
    }

    const fichiersUtilisateur =
      await listerRecursivement(userId)

    /*
     * Supabase Storage accepte une liste de chemins.
     * On procède par lots pour éviter une requête énorme.
     */

    const tailleLot = 100

    for (
      let i = 0;
      i < fichiersUtilisateur.length;
      i += tailleLot
    ) {
      const lot =
        fichiersUtilisateur.slice(
          i,
          i + tailleLot
        )

      const { error } =
        await admin.storage
          .from(bucket)
          .remove(lot)

      if (error) {
        throw new Error(
          `Impossible de supprimer les fichiers : ${error.message}`
        )
      }
    }

    /*
     * ========================================================
     * 5. SUPPRESSION AUTH
     * ========================================================
     *
     * Les FK ON DELETE CASCADE auditées dans HB+
     * supprimeront les données public liées au compte.
     */

    const { error: deleteError } =
      await admin.auth.admin.deleteUser(
        userId
      )

    if (deleteError) {
      throw new Error(
        `Impossible de supprimer le compte : ${deleteError.message}`
      )
    }

    console.log(
      `[HB+] Compte supprimé : ${userId} — ${fichiersUtilisateur.length} fichier(s) Storage`
    )

    return json({
      ok: true,
      fichiers_supprimes:
        fichiersUtilisateur.length,
    })
  } catch (error) {
    console.error(
      '[HB+] delete-account :',
      error
    )

    return json(
      {
        ok: false,
        erreur:
          error instanceof Error
            ? error.message
            : 'Erreur serveur',
      },
      500
    )
  }
})
