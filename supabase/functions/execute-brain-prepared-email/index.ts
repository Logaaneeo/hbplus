import "@supabase/functions-js/edge-runtime.d.ts"
import { withSupabase } from "@supabase/server"
import nodemailer from "nodemailer"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

function json(data: unknown, status = 200) {
  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    }
  )
}

function cleanHeader(value: unknown) {
  return String(value ?? "")
    .replace(/[\r\n]+/g, " ")
    .trim()
}

function isEmail(value: unknown) {
  const email =
    String(value ?? "").trim()

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    email
  )
}

function escHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;")
}

function sameEmail(
  first: unknown,
  second: unknown
) {
  return (
    String(first ?? "")
      .trim()
      .toLowerCase() ===
    String(second ?? "")
      .trim()
      .toLowerCase()
  )
}

const authenticatedFetch =
  withSupabase(
    { auth: "user" },

    async (req, ctx) => {
      if (req.method !== "POST") {
        return json(
          {
            success: false,
            error:
              "Méthode non autorisée",
          },
          405
        )
      }

      try {
        const userId =
          String(
            ctx.userClaims?.id ??
            ""
          ).trim()

        // @supabase/server ne connaît pas le schéma métier HB+ ici.
        // Les alias évitent les faux types `never` sans modifier
        // le comportement RLS / service-role des clients fournis.
        const userDb = ctx.supabase as any
        const adminDb = ctx.supabaseAdmin as any

        if (!userId) {
          return json(
            {
              success: false,
              error:
                "Utilisateur authentifié introuvable",
            },
            401
          )
        }

        /*
         * ====================================================
         * PAYLOAD
         * ====================================================
         *
         * Le navigateur fournit UNIQUEMENT action_id.
         *
         * Il ne peut imposer ni :
         * - destinataire
         * - objet
         * - contenu
         * - opportunité
         * - devis
         * - preuve d'exécution
         */

        const requestBody =
          await req
            .json()
            .catch(() => null)

        const actionId =
          String(
            requestBody?.action_id ??
            ""
          ).trim()

        if (!actionId) {
          return json(
            {
              success: false,
              error:
                "action_id requis",
            },
            400
          )
        }

        /*
         * ====================================================
         * ACTION BRAIN
         * ====================================================
         */

        const {
          data: action,
          error: actionError,
        } =
          await userDb
            .from(
              "brain_prepared_actions"
            )
            .select(
              [
                "id",
                "utilisateur_id",
                "relation_id",
                "opportunite_id",
                "action_type",
                "title",
                "payload",
                "context",
                "status",
                "trigger_key",
                "approved_at",
                "execution_started_at",
                "executed_at",
                "failed_at",
                "execution_proof",
              ].join(",")
            )
            .eq(
              "id",
              actionId
            )
            .eq(
              "utilisateur_id",
              userId
            )
            .single()

        if (
          actionError ||
          !action
        ) {
          return json(
            {
              success: false,
              error:
                "Action Brain introuvable",
            },
            404
          )
        }

        if (
          action.action_type !==
          "email"
        ) {
          return json(
            {
              success: false,
              error:
                "Cette action Brain n’est pas une action email.",
              reason:
                "invalid_action_type",
            },
            409
          )
        }

        if (
          action.context?.source !==
          "brain_level_2"
        ) {
          return json(
            {
              success: false,
              error:
                "Cette action email n’appartient pas au moteur Brain Niveau 2.",
              reason:
                "invalid_action_source",
            },
            409
          )
        }

        if (
          action.context?.triggerKind !==
          "quote_followup_due"
        ) {
          return json(
            {
              success: false,
              error:
                "Ce type d’action Brain n’est pas encore exécutable automatiquement.",
              reason:
                "unsupported_trigger_kind",
            },
            409
          )
        }

        if (
          action.status !==
          "approved"
        ) {
          return json(
            {
              success: false,
              error:
                "Cette action Brain n’est pas dans un état exécutable.",
              reason:
                "invalid_action_status",
              status:
                action.status,
            },
            409
          )
        }

        if (
          !action.approved_at
        ) {
          return json(
            {
              success: false,
              error:
                "Cette action n’a pas de preuve de validation utilisateur.",
              reason:
                "missing_approval",
            },
            409
          )
        }

        if (
          !action.opportunite_id
        ) {
          return json(
            {
              success: false,
              error:
                "Aucune opportunité CRM n’est associée à cette action.",
              reason:
                "missing_opportunity",
            },
            409
          )
        }

        /*
         * ====================================================
         * SNAPSHOT VALIDÉ
         * ====================================================
         *
         * Ce sont EXACTEMENT les données présentées puis
         * validées par l'utilisatrice.
         *
         * Elles ne sont pas régénérées après validation.
         */

        const preparedRecipient =
          String(
            action.payload?.to ??
            ""
          ).trim()

        const subject =
          cleanHeader(
            action.payload?.subject
          )

        const message =
          String(
            action.payload?.body ??
            ""
          ).trim()

        if (
          !isEmail(
            preparedRecipient
          )
        ) {
          return json(
            {
              success: false,
              error:
                "Le destinataire préparé est invalide.",
              reason:
                "invalid_prepared_recipient",
            },
            409
          )
        }

        if (!subject) {
          return json(
            {
              success: false,
              error:
                "L’objet préparé est vide.",
              reason:
                "empty_subject",
            },
            409
          )
        }

        if (!message) {
          return json(
            {
              success: false,
              error:
                "Le message préparé est vide.",
              reason:
                "empty_message",
            },
            409
          )
        }

        if (
          subject.length > 500
        ) {
          return json(
            {
              success: false,
              error:
                "L’objet préparé est trop long.",
              reason:
                "subject_too_long",
            },
            409
          )
        }

        if (
          message.length > 10000
        ) {
          return json(
            {
              success: false,
              error:
                "Le message préparé est trop long.",
              reason:
                "message_too_long",
            },
            409
          )
        }

        /*
         * ====================================================
         * REVALIDATION MÉTIER — OPPORTUNITÉ
         * ====================================================
         *
         * Brain ne se contente pas d'un ancien snapshot :
         * juste avant l'envoi, la relance doit toujours être
         * réellement justifiée.
         */

        const {
          data: opportunity,
          error: opportunityError,
        } =
          await userDb
            .from(
              "crm_opportunites"
            )
            .select(
              [
                "id",
                "utilisateur_id",
                "relation_id",
                "prochaine_action_at",
                "prochaine_action_source",
                "prochaine_action_type",
              ].join(",")
            )
            .eq(
              "id",
              action.opportunite_id
            )
            .eq(
              "utilisateur_id",
              userId
            )
            .single()

        if (
          opportunityError ||
          !opportunity
        ) {
          return json(
            {
              success: false,
              error:
                "Le dossier CRM n’existe plus.",
              reason:
                "opportunity_not_found",
            },
            409
          )
        }

        if (
          opportunity.prochaine_action_type !==
          "quote_followup"
        ) {
          return json(
            {
              success: false,
              error:
                "La relance devis n’est plus l’action prévue sur ce dossier.",
              reason:
                "not_quote_followup_anymore",
            },
            409
          )
        }

        if (
          !opportunity.prochaine_action_at
        ) {
          return json(
            {
              success: false,
              error:
                "La relance devis n’a plus d’échéance.",
              reason:
                "missing_due_at",
            },
            409
          )
        }

        const dueAt =
          new Date(
            opportunity.prochaine_action_at
          )

        if (
          Number.isNaN(
            dueAt.getTime()
          )
        ) {
          return json(
            {
              success: false,
              error:
                "L’échéance de relance est invalide.",
              reason:
                "invalid_due_at",
            },
            409
          )
        }

        if (
          dueAt.getTime() >
          Date.now()
        ) {
          return json(
            {
              success: false,
              error:
                "La relance n’est plus arrivée à échéance.",
              reason:
                "not_due",
            },
            409
          )
        }

        /*
         * ====================================================
         * REVALIDATION MÉTIER — DEVIS
         * ====================================================
         *
         * Le devis validé lors de la préparation doit toujours
         * être le dernier devis réel du dossier ET être envoyé.
         */

        const {
          data: latestQuote,
          error: quoteError,
        } =
          await userDb
            .from(
              "crm_devis"
            )
            .select(
              "id,numero,statut,sent_at,created_at"
            )
            .eq(
              "utilisateur_id",
              userId
            )
            .eq(
              "opportunite_id",
              opportunity.id
            )
            .order(
              "created_at",
              {
                ascending: false,
              }
            )
            .order(
              "id",
              {
                ascending: false,
              }
            )
            .limit(1)
            .maybeSingle()

        if (
          quoteError ||
          !latestQuote
        ) {
          return json(
            {
              success: false,
              error:
                "Le devis à relancer n’existe plus.",
              reason:
                "quote_not_found",
            },
            409
          )
        }

        const preparedQuoteId =
          Number(
            action.context?.quoteId
          )

        if (
          !Number.isFinite(
            preparedQuoteId
          ) ||
          latestQuote.id !==
            preparedQuoteId
        ) {
          return json(
            {
              success: false,
              error:
                "Le devis du dossier a changé depuis la préparation. Brain doit préparer une nouvelle relance.",
              reason:
                "quote_changed",
            },
            409
          )
        }

        if (
          latestQuote.statut !==
            "sent" ||
          !latestQuote.sent_at
        ) {
          return json(
            {
              success: false,
              error:
                "Le devis n’est plus dans un état permettant cette relance.",
              reason:
                "latest_quote_not_sent",
            },
            409
          )
        }

        /*
         * ====================================================
         * REVALIDATION MÉTIER — RELATION
         * ====================================================
         */

        const {
          data: relation,
          error: relationError,
        } =
          await userDb
            .from(
              "crm_relations"
            )
            .select(
              "id,contact_id"
            )
            .eq(
              "id",
              opportunity.relation_id
            )
            .eq(
              "utilisateur_id",
              userId
            )
            .single()

        if (
          relationError ||
          !relation
        ) {
          return json(
            {
              success: false,
              error:
                "La relation CRM n’existe plus.",
              reason:
                "relation_not_found",
            },
            409
          )
        }

        if (
          action.relation_id !==
          relation.id
        ) {
          return json(
            {
              success: false,
              error:
                "La relation CRM a changé depuis la préparation.",
              reason:
                "relation_changed",
            },
            409
          )
        }

        if (
          !relation.contact_id
        ) {
          return json(
            {
              success: false,
              error:
                "Aucun contact n’est actuellement associé au dossier.",
              reason:
                "missing_contact",
            },
            409
          )
        }

        /*
         * ====================================================
         * REVALIDATION MÉTIER — CONTACT
         * ====================================================
         */

        const {
          data: contact,
          error: contactError,
        } =
          await userDb
            .from(
              "contacts"
            )
            .select(
              "id,email"
            )
            .eq(
              "id",
              relation.contact_id
            )
            .eq(
              "utilisateur_id",
              userId
            )
            .single()

        if (
          contactError ||
          !contact
        ) {
          return json(
            {
              success: false,
              error:
                "Le contact CRM n’existe plus.",
              reason:
                "contact_not_found",
            },
            409
          )
        }

        const preparedContactId =
          Number(
            action.context?.contactId
          )

        if (
          !Number.isFinite(
            preparedContactId
          ) ||
          contact.id !==
            preparedContactId
        ) {
          return json(
            {
              success: false,
              error:
                "Le contact du dossier a changé depuis la préparation. Brain doit préparer une nouvelle relance.",
              reason:
                "contact_changed",
            },
            409
          )
        }

        const currentRecipient =
          String(
            contact.email ??
            ""
          ).trim()

        if (
          !isEmail(
            currentRecipient
          )
        ) {
          return json(
            {
              success: false,
              error:
                "Aucune adresse email valide n’est actuellement disponible pour ce contact.",
              reason:
                "missing_recipient_email",
            },
            409
          )
        }

        /*
         * L'utilisatrice a validé une adresse précise.
         *
         * Même si la nouvelle adresse CRM est valide,
         * Brain ne change JAMAIS silencieusement le
         * destinataire après validation.
         */

        if (
          !sameEmail(
            currentRecipient,
            preparedRecipient
          )
        ) {
          return json(
            {
              success: false,
              error:
                "L’adresse email du contact a changé depuis la validation. Brain doit préparer une nouvelle relance.",
              reason:
                "recipient_changed",
            },
            409
          )
        }

        /*
         * ====================================================
         * CLAIM ATOMIQUE
         * ====================================================
         *
         * Toutes les validations pouvant être réalisées
         * AVANT tentative SMTP sont terminées.
         *
         * Une seule requête obtient le droit de poursuivre.
         */

        const {
          data: claimResult,
          error: claimError,
        } =
          await adminDb
            .rpc(
              "claim_brain_prepared_action_execution",
              {
                p_utilisateur_id:
                  userId,

                p_action_id:
                  action.id,
              }
            )

        if (claimError) {
          console.error(
            "[execute-brain-prepared-email] claim error",
            claimError
          )

          return json(
            {
              success: false,
              error:
                "Impossible de réserver l’exécution Brain.",
              reason:
                "claim_error",
            },
            500
          )
        }

        if (
          !claimResult?.applied
        ) {
          return json(
            {
              success: false,
              error:
                "Cette action Brain ne peut plus être exécutée.",
              reason:
                claimResult?.reason ??
                "claim_rejected",
              status:
                claimResult?.action?.status ??
                null,
            },
            409
          )
        }

        /*
         * ====================================================
         * SMTP IONOS
         * ====================================================
         */

        const SMTP_HOST =
          Deno.env.get(
            "SMTP_HOST"
          )

        const SMTP_PORT =
          Number(
            Deno.env.get(
              "SMTP_PORT"
            ) ||
            "465"
          )

        const SMTP_USER =
          Deno.env.get(
            "SMTP_USER"
          )

        const SMTP_PASS =
          Deno.env.get(
            "SMTP_PASS"
          )

        if (
          !SMTP_HOST ||
          !SMTP_PORT ||
          !SMTP_USER ||
          !SMTP_PASS
        ) {
          const configError =
            "Configuration SMTP IONOS incomplète"

          const {
            data:
              finalizeConfigResult,

            error:
              finalizeConfigError,
          } =
            await adminDb
              .rpc(
                "finalize_brain_prepared_action_execution_failure",
                {
                  p_utilisateur_id:
                    userId,

                  p_action_id:
                    action.id,

                  p_error_message:
                    configError,

                  p_result: {
                    provider:
                      "ionos-smtp",
                    stage:
                      "smtp_configuration",
                  },
                }
              )

          if (
            finalizeConfigError ||
            !finalizeConfigResult?.applied
          ) {
            console.error(
              "[execute-brain-prepared-email] impossible de finaliser l'échec de configuration SMTP",
              finalizeConfigError
            )
          }

          return json(
            {
              success: false,
              error:
                configError,
              reason:
                "smtp_configuration_error",
              stateUpdated:
                !finalizeConfigError &&
                Boolean(
                  finalizeConfigResult?.applied
                ),
            },
            500
          )
        }

        const transporter =
          nodemailer.createTransport({
            host:
              SMTP_HOST,

            port:
              SMTP_PORT,

            secure:
              SMTP_PORT ===
              465,

            auth: {
              user:
                SMTP_USER,

              pass:
                SMTP_PASS,
            },
          })

        const htmlMessage =
          `<div style="font-family:Arial,sans-serif;color:#241c31;line-height:1.6">${escHtml(
            message
          ).replaceAll(
            "\n",
            "<br>"
          )}</div>`

        /*
         * ====================================================
         * ENVOI SMTP
         * ====================================================
         *
         * Aucun statut "executed" n'existe encore.
         * Brain est seulement "executing".
         */

        let info

        try {
          info =
            await transporter
              .sendMail({
                from:
                  `HB+ <${SMTP_USER}>`,

                to:
                  currentRecipient,

                replyTo:
                  SMTP_USER,

                subject,

                text:
                  message,

                html:
                  htmlMessage,
              })
        } catch (smtpError) {
          /*
           * Pas de confirmation SMTP :
           * l'exécution devient failed.
           */

          const errorMessage =
            smtpError instanceof Error
              ? smtpError.message
              : "Erreur SMTP lors de l’envoi Brain."

          const {
            data:
              failureFinalizeResult,

            error:
              failureFinalizeError,
          } =
            await adminDb
              .rpc(
                "finalize_brain_prepared_action_execution_failure",
                {
                  p_utilisateur_id:
                    userId,

                  p_action_id:
                    action.id,

                  p_error_message:
                    errorMessage,

                  p_result: {
                    provider:
                      "ionos-smtp",
                    recipient:
                      currentRecipient,
                    stage:
                      "smtp_send",
                  },
                }
              )

          if (
            failureFinalizeError ||
            !failureFinalizeResult
              ?.applied
          ) {
            /*
             * Le SMTP n'a pas confirmé l'envoi,
             * mais même l'inscription de l'échec
             * n'a pas pu être garantie.
             *
             * L'action reste potentiellement "executing".
             */
            console.error(
              "[execute-brain-prepared-email] SMTP sans confirmation + finalisation failure impossible",
              {
                smtpError,
                failureFinalizeError,
                failureFinalizeResult,
              }
            )

            return json(
              {
                success: false,
                stateUpdated:
                  false,
                executionState:
                  "uncertain",
                error:
                  "L’envoi SMTP n’a pas été confirmé et Brain n’a pas pu enregistrer proprement l’échec. L’action nécessite une vérification avant toute nouvelle tentative.",
                reason:
                  "smtp_failed_finalize_uncertain",
              },
              500
            )
          }

          console.error(
            "[execute-brain-prepared-email] SMTP failure",
            {
              actionId:
                action.id,
              opportunityId:
                opportunity.id,
              userId,
              error:
                errorMessage,
            }
          )

          return json(
            {
              success: false,
              stateUpdated:
                true,
              executionState:
                "failed",
              error:
                errorMessage,
              reason:
                "smtp_failed",
            },
            500
          )
        }

        /*
         * ====================================================
         * PREUVE SMTP RÉELLE
         * ====================================================
         */

        const messageId =
          String(
            info?.messageId ??
            ""
          ).trim()

        if (!messageId) {
          /*
           * sendMail a retourné sans erreur mais sans preuve
           * exploitable.
           *
           * On NE marque surtout PAS executed.
           * On laisse executing pour réconciliation humaine.
           */
          console.error(
            "[execute-brain-prepared-email] SMTP returned without messageId",
            {
              actionId:
                action.id,
              opportunityId:
                opportunity.id,
              userId,
            }
          )

          return json(
            {
              success: true,
              stateUpdated:
                false,
              executionState:
                "uncertain",
              provider:
                "ionos-smtp",
              recipient:
                currentRecipient,
              warning:
                "Le transport SMTP a terminé sans fournir de preuve messageId. Brain ne considère pas l’action comme exécutée.",
            },
            200
          )
        }

        /*
         * ====================================================
         * FINALISATION SUCCÈS
         * ====================================================
         *
         * C'est UNIQUEMENT maintenant que Brain peut passer
         * executing → executed.
         */

        const executionProof = {
          provider:
            "ionos-smtp",

          messageId,

          recipient:
            currentRecipient,

          sentAt:
            new Date()
              .toISOString(),

          actionId:
            action.id,

          opportunityId:
            opportunity.id,

          quoteId:
            latestQuote.id,

          quoteNumber:
            latestQuote.numero ??
            null,
        }

        const executionResult = {
          provider:
            "ionos-smtp",

          messageId,

          recipient:
            currentRecipient,

          opportunityId:
            opportunity.id,

          quoteId:
            latestQuote.id,
        }

        let successFinalizeResult = null
        let successFinalizeError = null

        try {
          const finalizeResponse =
            await adminDb
              .rpc(
                "finalize_brain_prepared_action_execution_success",
                {
                  p_utilisateur_id:
                    userId,

                  p_action_id:
                    action.id,

                  p_execution_proof:
                    executionProof,

                  p_result:
                    executionResult,
                }
              )

          successFinalizeResult =
            finalizeResponse.data

          successFinalizeError =
            finalizeResponse.error
        } catch (finalizeThrownError) {
          /*
           * LE MAIL EST DÉJÀ PARTI.
           *
           * Même si l'appel de finalisation lève une exception
           * réseau/runtime, on ne doit jamais remonter un faux
           * échec d'envoi.
           */
          console.error(
            "[execute-brain-prepared-email] email envoyé mais appel de finalisation Brain interrompu",
            {
              actionId:
                action.id,
              opportunityId:
                opportunity.id,
              userId,
              messageId,
              finalizeThrownError,
            }
          )

          return json(
            {
              success: true,
              stateUpdated:
                false,
              executionState:
                "uncertain",
              provider:
                "ionos-smtp",
              messageId,
              recipient:
                currentRecipient,
              warning:
                "Email envoyé, mais Brain n’a pas pu confirmer l’enregistrement de la preuve d’exécution. Aucune nouvelle tentative automatique ne doit être effectuée.",
            },
            200
          )
        }

        if (
          successFinalizeError ||
          !successFinalizeResult
            ?.applied
        ) {
          /*
           * CRITIQUE :
           *
           * LE MAIL EST DÉJÀ PARTI.
           *
           * On ne transforme donc JAMAIS cette situation
           * en faux échec SMTP et on ne tente surtout pas
           * un deuxième envoi.
           *
           * L'action reste executing / état incertain
           * jusqu'à réconciliation.
           */
          console.error(
            "[execute-brain-prepared-email] email envoyé mais finalisation Brain impossible",
            {
              actionId:
                action.id,
              opportunityId:
                opportunity.id,
              userId,
              messageId,
              successFinalizeError,
              successFinalizeResult,
            }
          )

          return json(
            {
              success: true,
              stateUpdated:
                false,
              executionState:
                "uncertain",
              provider:
                "ionos-smtp",
              messageId,
              recipient:
                currentRecipient,
              warning:
                "Email envoyé, mais Brain n’a pas pu enregistrer définitivement la preuve d’exécution. Aucune nouvelle tentative automatique ne doit être effectuée.",
            },
            200
          )
        }

        /*
         * À ce stade :
         * - le SMTP a confirmé l'envoi ;
         * - la preuve d'exécution Brain est persistée ;
         * - l'action Brain est donc réellement "executed".
         *
         * On synchronise maintenant ce fait vers le CRM.
         * Une panne de cette synchronisation ne doit JAMAIS
         * transformer l'envoi réel en faux échec SMTP.
         */
        let crmSyncResult = null
        let crmSyncError = null

        try {
          const crmSyncResponse =
            await adminDb
              .rpc(
                "record_brain_quote_followup_sent",
                {
                  p_utilisateur_id:
                    userId,

                  p_action_id:
                    action.id,
                }
              )

          crmSyncResult =
            crmSyncResponse.data

          crmSyncError =
            crmSyncResponse.error
        } catch (crmSyncThrownError) {
          crmSyncError =
            crmSyncThrownError
        }

        if (
          crmSyncError ||
          !crmSyncResult
            ?.success
        ) {
          console.error(
            "[execute-brain-prepared-email] email exécuté mais synchronisation CRM impossible",
            {
              actionId:
                action.id,

              opportunityId:
                opportunity.id,

              userId,

              messageId,

              crmSyncError,

              crmSyncResult,
            }
          )

          return json(
            {
              success:
                true,

              stateUpdated:
                true,

              executionState:
                "executed",

              crmStateUpdated:
                false,

              provider:
                "ionos-smtp",

              messageId,

              recipient:
                currentRecipient,

              actionId:
                action.id,

              opportunityId:
                opportunity.id,

              warning:
                "Email envoyé et preuve Brain enregistrée, mais la synchronisation CRM n’a pas pu être confirmée.",
            },
            200
          )
        }

        console.log(
          "[execute-brain-prepared-email] email envoyé, exécution finalisée et CRM synchronisé",
          {
            actionId:
              action.id,

            opportunityId:
              opportunity.id,

            userId,

            messageId,

            crmSyncResult,
          }
        )

        return json({
          success:
            true,

          stateUpdated:
            true,

          executionState:
            "executed",

          crmStateUpdated:
            true,

          crmSync:
            crmSyncResult,

          provider:
            "ionos-smtp",

          messageId,

          recipient:
            currentRecipient,

          actionId:
            action.id,

          opportunityId:
            opportunity.id,
        })
      } catch (error) {
        /*
         * Ce catch ne doit normalement recevoir que des erreurs
         * AVANT claim ou des erreurs techniques inattendues.
         *
         * Les erreurs SMTP et post-SMTP sont traitées dans
         * leurs propres blocs afin de ne jamais mentir sur
         * l'état réel d'un envoi.
         */

        console.error(
          "[execute-brain-prepared-email]",
          error
        )

        return json(
          {
            success: false,
            error:
              error instanceof Error
                ? error.message
                : "Erreur inattendue lors de l’exécution Brain.",
          },
          500
        )
      }
    }
  )

export default {
  async fetch(req: Request) {
    /*
     * Le preflight navigateur doit pouvoir passer
     * sans JWT. Les requêtes métier restent ensuite
     * protégées par withSupabase({ auth: "user" }).
     */
    if (
      req.method ===
      "OPTIONS"
    ) {
      return new Response(
        "ok",
        {
          headers:
            corsHeaders,
        }
      )
    }

    return authenticatedFetch(
      req
    )
  },
}
