import { supabase } from '../supabase/client.js'


async function lireErreurFunction(error) {
  if (!error) return null

  try {
    const response =
      error?.context

    if (!response) {
      return {
        message:
          error?.message ||
          String(error),
      }
    }

    const status =
      response?.status ?? null

    let details = null

    try {
      details =
        await response
          .clone()
          .json()
    } catch {
      try {
        details =
          await response
            .clone()
            .text()
      } catch {
        details = null
      }
    }

    return {
      status,
      details,

      message:
        error?.message ||
        'Erreur Edge Function',
    }

  } catch (lectureError) {
    return {
      message:
        error?.message ||
        String(error),

      lectureError:
        lectureError?.message ||
        String(lectureError),
    }
  }
}


export async function genererCheminProjetBrain({
  projet,
  objectif = '',
  taches = [],

  /*
   * Chemin déjà enregistré dans Supabase.
   *
   * Brain doit le connaître afin de pouvoir
   * distinguer :
   *
   * - ce qui reste pertinent ;
   * - ce qui doit être adapté ;
   * - ce qui appartient à un ancien contexte.
   */
  etapesActuelles = [],

  /*
   * generation
   *   → demande normale d'un chemin
   *
   * reconciliation
   *   → le contexte directeur du projet vient
   *     d'être modifié.
   */
  mode = 'generation',

  /*
   * Utilisé uniquement lors d'une réconciliation.
   *
   * Permet à Brain de comparer l'ancien projet
   * avec sa nouvelle définition.
   */
  ancienContexte = null,
}) {

  try {

    /*
     * ========================================================
     * CONTEXTE UTILISATRICE → BRAIN
     * ========================================================
     *
     * Source de vérité :
     * auth.users.user_metadata.metier
     *
     * Le métier n'est PAS une règle métier.
     * Il sert uniquement de contexte d'interprétation :
     * vocabulaire, contraintes et formulations.
     */
    const {
      data: authData,
    } =
      await supabase.auth.getUser()

    const metier =
      String(
        authData?.user?.user_metadata?.metier ||
        ''
      ).trim()

    const contexteUtilisateur = {
      metier:
        metier || null,
    }


    const { data, error } =
      await supabase.functions.invoke(
        'brain-project-path',
        {
          body: {
            projet,
            objectif,
            taches,

            etapesActuelles,
            mode,
            ancienContexte,

            /*
             * Contexte transversal Brain.
             * Il aide à interpréter le projet
             * mais ne remplace jamais ses données.
             */
            contexteUtilisateur,
          },
        }
      )


    if (error) {

      const diagnostic =
        await lireErreurFunction(
          error
        )

      console.error(
        '[HB+] brain-project-path erreur serveur :',
        diagnostic
      )

      return null
    }


    if (data?.erreur) {

      console.error(
        '[HB+] brain-project-path erreur métier :',
        data.erreur
      )

      return null
    }


    /*
     * ========================================================
     * RÉPONSE BRAIN
     * ========================================================
     *
     * On conserve le chemin proposé comme avant.
     *
     * Les nouvelles informations de diagnostic sont
     * également remontées afin que l'interface puisse
     * ensuite les exploiter.
     */

    return {

      resume:
        data?.resume || '',


      diagnostic:
        data?.diagnostic || null,


      actions:
        Array.isArray(
          data?.actions
        )
          ? data.actions
          : [],


      etapes_actuelles:
        Array.isArray(
          data?.etapes_actuelles
        )
          ? data.etapes_actuelles
          : [],


      bruit_ignore:
        Array.isArray(
          data?.bruit_ignore
        )
          ? data.bruit_ignore
          : [],


      etapes:
        Array.isArray(
          data?.etapes
        )
          ? data.etapes
          : [],
    }


  } catch (error) {

    console.error(
      '[HB+] Brain chemin projet exception :',
      error
    )

    return null
  }
}
