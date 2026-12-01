import nodemailer from 'npm:nodemailer@6.9.16'

Deno.serve(async (req: Request) => {

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type',
  }

  if (req.method === 'OPTIONS') {
    return new Response(
      'ok',
      {
        headers: corsHeaders,
      }
    )
  }

  try {

    /* ======================================================
       CONFIGURATION SMTP IONOS
       Les valeurs viennent des Secrets Supabase.
       Aucun mot de passe n'est présent dans le code.
       ====================================================== */

    const SMTP_HOST =
      Deno.env.get('SMTP_HOST')

    const SMTP_PORT =
      Number(
        Deno.env.get('SMTP_PORT') ||
        '465'
      )

    const SMTP_USER =
      Deno.env.get('SMTP_USER')

    const SMTP_PASS =
      Deno.env.get('SMTP_PASS')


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


    /* ======================================================
       DONNEES ENVOYEES PAR HB+
       ====================================================== */

    const {
      type,
      message,
      page,
      utilisateur_email,
    } =
      await req.json()


    /* ======================================================
       TRANSPORT SMTP IONOS
       smtp.ionos.fr
       port 465
       SSL/TLS
       ====================================================== */

    const transporter =
      nodemailer.createTransport({

        host:
          SMTP_HOST,

        port:
          SMTP_PORT,

        secure:
          SMTP_PORT === 465,

        auth: {

          user:
            SMTP_USER,

          pass:
            SMTP_PASS,

        },

      })


    /* ======================================================
       EMAIL
       ====================================================== */

    const typeFinal =
      type ||
      'Assistance'

    const pageFinal =
      page ||
      'HB+'

    const emailUtilisateur =
      utilisateur_email ||
      'Non renseigné'

    const messageFinal =
      String(
        message || ''
      )


    const info =
      await transporter.sendMail({

        /*
         * L'email part réellement depuis
         * la boîte IONOS configurée.
         */

        from:
          `HB+ <${SMTP_USER}>`,

        /*
         * Toutes les demandes HB+
         * arrivent ici.
         */

        to:
          'contact@stratplus.fr',

        /*
         * En cliquant sur Répondre,
         * on répond à l'utilisateur
         * lorsqu'un email est disponible.
         */

        replyTo:
          utilisateur_email ||
          SMTP_USER,

        subject:
          `[HB+] ${typeFinal} — ${pageFinal}`,

        text: [

          `Nouvelle demande HB+`,
          ``,

          `Type : ${typeFinal}`,

          `Page : ${pageFinal}`,

          `Utilisateur : ${emailUtilisateur}`,

          ``,

          `Message :`,
          messageFinal,

        ].join('\n'),

      })


    console.log(
      '[HB+] Email envoyé via SMTP IONOS',
      info.messageId
    )


    /* ======================================================
       REPONSE A HB+
       ====================================================== */

    return new Response(

      JSON.stringify({

        success:
          true,

        provider:
          'ionos-smtp',

        messageId:
          info.messageId,

      }),

      {

        status:
          200,

        headers: {

          ...corsHeaders,

          'Content-Type':
            'application/json',

        },

      }

    )


  } catch (error) {

    console.error(
      '[HB+] Erreur SMTP IONOS',
      error
    )


    return new Response(

      JSON.stringify({

        success:
          false,

        provider:
          'ionos-smtp',

        error:
          error?.message ||
          'Erreur SMTP IONOS',

      }),

      {

        status:
          500,

        headers: {

          ...corsHeaders,

          'Content-Type':
            'application/json',

        },

      }

    )

  }

})
