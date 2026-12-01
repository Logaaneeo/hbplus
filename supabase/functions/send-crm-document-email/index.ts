import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2.108.2'
import nodemailer from 'npm:nodemailer@6.9.16'
import { Buffer } from 'node:buffer'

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

function cleanHeader(value: unknown) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
}

function isEmail(value: unknown) {
  const email =
    String(value ?? '').trim()

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    email
  )
}

function escHtml(value: unknown) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(
      'ok',
      {
        headers: corsHeaders,
      }
    )
  }

  if (req.method !== 'POST') {
    return json(
      {
        error:
          'Méthode non autorisée',
      },
      405
    )
  }

  try {
    /*
     * ======================================================
     * AUTHENTIFICATION
     * ======================================================
     */

    const authHeader =
      req.headers.get(
        'Authorization'
      )

    if (!authHeader) {
      return json(
        {
          error:
            'Authentification requise',
        },
        401
      )
    }

    const supabaseUrl =
      Deno.env.get(
        'SUPABASE_URL'
      )

    const supabaseAnonKey =
      Deno.env.get(
        'SUPABASE_ANON_KEY'
      )

    if (
      !supabaseUrl ||
      !supabaseAnonKey
    ) {
      throw new Error(
        'Configuration Supabase indisponible'
      )
    }

    /*
     * Client utilisateur :
     * toutes les lectures DB / Storage
     * restent protégées par les RLS.
     */
    const supabase =
      createClient(
        supabaseUrl,
        supabaseAnonKey,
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
      data: userData,
      error: userError,
    } =
      await supabase.auth
        .getUser()

    if (
      userError ||
      !userData?.user
    ) {
      return json(
        {
          error:
            'Session utilisateur invalide',
        },
        401
      )
    }

    const user =
      userData.user

    /*
     * ======================================================
     * PAYLOAD
     * ======================================================
     *
     * IMPORTANT :
     * le navigateur ne fournit jamais :
     * - storage_path
     * - URL signée
     * - fichier
     * - destinataire faisant autorité
     *
     * document_id est la racine de confiance.
     */

    const body =
      await req
        .json()
        .catch(() => null)

    const documentId =
      Number(
        body?.document_id
      )

    const requestedSubject =
      cleanHeader(
        body?.subject
      )

    const message =
      String(
        body?.message ?? ''
      ).trim()

    if (
      !Number.isFinite(
        documentId
      ) ||
      documentId <= 0
    ) {
      return json(
        {
          error:
            'document_id invalide',
        },
        400
      )
    }

    if (!message) {
      return json(
        {
          error:
            'Le message de l’email est vide.',
        },
        400
      )
    }

    if (
      message.length >
      10000
    ) {
      return json(
        {
          error:
            'Le message de l’email est trop long.',
        },
        400
      )
    }

    /*
     * ======================================================
     * DOCUMENT
     * ======================================================
     */

    const {
      data: document,
      error: documentError,
    } =
      await supabase
        .from(
          'commercial_documents'
        )
        .select(
          [
            'id',
            'utilisateur_id',
            'opportunite_id',
            'source_type',
            'storage_path',
            'file_name',
            'mime_type',
            'file_size',
            'titre',
            'statut',
            'metadata',
            'sent_at',
          ].join(',')
        )
        .eq(
          'id',
          documentId
        )
        .eq(
          'utilisateur_id',
          user.id
        )
        .single()

    if (
      documentError ||
      !document
    ) {
      return json(
        {
          error:
            'Document introuvable',
        },
        404
      )
    }

    if (
      document.source_type !==
      'uploaded'
    ) {
      return json(
        {
          error:
            'Seuls les documents importés peuvent être envoyés depuis cet écran.',
        },
        409
      )
    }

    const storagePath =
      String(
        document.storage_path ||
        ''
      ).trim()

    if (!storagePath) {
      return json(
        {
          error:
            'Fichier du document introuvable',
        },
        409
      )
    }

    /*
     * Défense supplémentaire :
     * même si Storage possède déjà ses RLS,
     * le chemin doit appartenir au user
     * authentifié.
     */
    const expectedPrefix =
      `${user.id}/`

    if (
      !storagePath.startsWith(
        expectedPrefix
      )
    ) {
      return json(
        {
          error:
            'Document non autorisé',
        },
        403
      )
    }

    /*
     * ======================================================
     * OPPORTUNITE -> RELATION -> CONTACT
     * ======================================================
     */

    const {
      data: opportunity,
      error: opportunityError,
    } =
      await supabase
        .from(
          'crm_opportunites'
        )
        .select(
          'id,relation_id'
        )
        .eq(
          'id',
          document.opportunite_id
        )
        .eq(
          'utilisateur_id',
          user.id
        )
        .single()

    if (
      opportunityError ||
      !opportunity
    ) {
      return json(
        {
          error:
            'Dossier CRM introuvable',
        },
        404
      )
    }

    const {
      data: relation,
      error: relationError,
    } =
      await supabase
        .from(
          'crm_relations'
        )
        .select(
          'id,contact_id'
        )
        .eq(
          'id',
          opportunity.relation_id
        )
        .eq(
          'utilisateur_id',
          user.id
        )
        .single()

    if (
      relationError ||
      !relation
    ) {
      return json(
        {
          error:
            'Relation CRM introuvable',
        },
        404
      )
    }

    if (
      !relation.contact_id
    ) {
      return json(
        {
          error:
            'Aucun contact n’est associé à ce dossier.',
        },
        409
      )
    }

    const {
      data: contact,
      error: contactError,
    } =
      await supabase
        .from(
          'contacts'
        )
        .select(
          'id,email'
        )
        .eq(
          'id',
          relation.contact_id
        )
        .eq(
          'utilisateur_id',
          user.id
        )
        .single()

    if (
      contactError ||
      !contact
    ) {
      return json(
        {
          error:
            'Contact CRM introuvable',
        },
        404
      )
    }

    const recipient =
      String(
        contact.email ||
        ''
      ).trim()

    if (
      !isEmail(
        recipient
      )
    ) {
      return json(
        {
          error:
            'Aucune adresse email valide n’est disponible pour ce contact.',
        },
        409
      )
    }

    /*
     * ======================================================
     * FICHIER PRIVE
     * ======================================================
     */

    const {
      data: fileBlob,
      error: storageError,
    } =
      await supabase.storage
        .from(
          'documents-projets'
        )
        .download(
          storagePath
        )

    if (
      storageError ||
      !fileBlob
    ) {
      throw (
        storageError ||
        new Error(
          'Fichier privé introuvable'
        )
      )
    }

    const fileBuffer =
      Buffer.from(
        await fileBlob
          .arrayBuffer()
      )

    if (
      !fileBuffer.length
    ) {
      throw new Error(
        'Le fichier joint est vide.'
      )
    }

    /*
     * ======================================================
     * SMTP IONOS
     * ======================================================
     */

    const SMTP_HOST =
      Deno.env.get(
        'SMTP_HOST'
      )

    const SMTP_PORT =
      Number(
        Deno.env.get(
          'SMTP_PORT'
        ) ||
        '465'
      )

    const SMTP_USER =
      Deno.env.get(
        'SMTP_USER'
      )

    const SMTP_PASS =
      Deno.env.get(
        'SMTP_PASS'
      )

    if (
      !SMTP_HOST ||
      !SMTP_PORT ||
      !SMTP_USER ||
      !SMTP_PASS
    ) {
      throw new Error(
        'Configuration SMTP IONOS incomplète'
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

    const fileName =
      cleanHeader(
        document.file_name ||
        document.titre ||
        'document'
      ) ||
      'document'

    const subject =
      requestedSubject ||
      cleanHeader(
        document.titre
          ? `Document — ${document.titre}`
          : 'Document'
      )

    const htmlMessage =
      `<div style="font-family:Arial,sans-serif;color:#241c31;line-height:1.6">${escHtml(
        message
      ).replaceAll(
        '\n',
        '<br>'
      )}</div>`

    /*
     * ======================================================
     * ENVOI
     * ======================================================
     *
     * Aucun statut DB n'est modifié avant
     * confirmation du SMTP.
     */

    const info =
      await transporter
        .sendMail({
          from:
            `HB+ <${SMTP_USER}>`,

          to:
            recipient,

          replyTo:
            SMTP_USER,

          subject,

          text:
            message,

          html:
            htmlMessage,

          attachments: [
            {
              filename:
                fileName,

              content:
                fileBuffer,

              contentType:
                document.mime_type ||
                'application/octet-stream',
            },
          ],
        })

    /*
     * ======================================================
     * ETAT DOCUMENT
     * ======================================================
     */

    const now =
      new Date()
        .toISOString()

    const metadata = {
      ...(
        document.metadata ||
        {}
      ),

      email_message_id:
        info.messageId,

      email_sent_at:
        now,

      email_recipient:
        recipient,
    }

    const {
      error: updateError,
    } =
      await supabase
        .from(
          'commercial_documents'
        )
        .update({
          statut:
            'sent',

          sent_at:
            document.sent_at ||
            now,

          metadata,

          updated_at:
            now,
        })
        .eq(
          'id',
          document.id
        )
        .eq(
          'utilisateur_id',
          user.id
        )

    if (
      updateError
    ) {
      /*
       * L'email est déjà parti :
       * on NE prétend pas qu'il n'a pas été envoyé.
       *
       * La réponse explicite l'état partiel afin
       * que le client ne crée pas un faux échec SMTP.
       */
      console.error(
        '[send-crm-document-email] email envoyé mais mise à jour document impossible',
        updateError
      )

      return json(
        {
          success:
            true,

          stateUpdated:
            false,

          provider:
            'ionos-smtp',

          messageId:
            info.messageId,

          recipient,

          documentId:
            document.id,

          warning:
            'Email envoyé, mais le statut du document n’a pas pu être mis à jour.',
        },
        200
      )
    }

    console.log(
      '[send-crm-document-email] email envoyé',
      {
        documentId:
          document.id,

        opportunityId:
          document.opportunite_id,

        userId:
          user.id,

        messageId:
          info.messageId,
      }
    )

    return json({
      success:
        true,

      stateUpdated:
        true,

      provider:
        'ionos-smtp',

      messageId:
        info.messageId,

      recipient,

      documentId:
        document.id,

      opportunityId:
        document.opportunite_id,
    })
  } catch (error) {
    console.error(
      '[send-crm-document-email]',
      error
    )

    return json(
      {
        success:
          false,

        error:
          error instanceof Error
            ? error.message
            : 'Erreur lors de l’envoi du document',
      },
      500
    )
  }
})
