import 'jsr:@supabase/functions-js/edge-runtime.d.ts'

import { createClient } from 'npm:@supabase/supabase-js@2.108.2'
import {
  PDFDocument,
  StandardFonts,
  rgb,
} from 'npm:pdf-lib@1.17.1'


const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods':
    'POST, OPTIONS',
}


function json(
  data: unknown,
  status = 200
) {
  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: {
        ...corsHeaders,
        'Content-Type':
          'application/json',
      },
    }
  )
}


function text(
  value: unknown
) {
  return String(
    value ?? ''
  )
    .replace(
      /[\u202F\u00A0]/g,
      ' '
    )
    .replace(
      /[\u2018\u2019]/g,
      "'"
    )
    .replace(
      /[\u201C\u201D]/g,
      '"'
    )
    .replace(
      /[\u2013\u2014]/g,
      '-'
    )
    .trim()
}


function money(
  value: unknown
) {
  const amount =
    Number(value || 0)

  return (
    new Intl.NumberFormat(
      'fr-FR',
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }
    )
      .format(amount)
      .replace(
        /[\u202F\u00A0]/g,
        ' '
      )
    + ' €'
  )
}


function numberFr(
  value: unknown,
  decimals = 2
) {
  return new Intl.NumberFormat(
    'fr-FR',
    {
      minimumFractionDigits: 0,
      maximumFractionDigits:
        decimals,
    }
  )
    .format(
      Number(value || 0)
    )
    .replace(
      /[\u202F\u00A0]/g,
      ' '
    )
}


function dateFr(
  value: unknown
) {
  const raw = text(value)

  if (!raw) return ''

  const date =
    new Date(
      raw.length === 10
        ? `${raw}T12:00:00`
        : raw
    )

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return raw
  }

  return new Intl.DateTimeFormat(
    'fr-FR'
  ).format(date)
}


/*
 * pdf-lib ne gère pas automatiquement
 * les retours à la ligne.
 */
function wrapText(
  value: string,
  font: any,
  size: number,
  maxWidth: number
) {
  const paragraphs =
    String(value || '')
      .split('\n')

  const result: string[] = []

  for (
    const paragraph of paragraphs
  ) {
    const words =
      paragraph.split(/\s+/)
        .filter(Boolean)

    if (!words.length) {
      result.push('')
      continue
    }

    let current = ''

    for (const word of words) {
      const candidate =
        current
          ? `${current} ${word}`
          : word

      const width =
        font.widthOfTextAtSize(
          candidate,
          size
        )

      if (
        width <= maxWidth ||
        !current
      ) {
        current =
          candidate
      } else {
        result.push(current)
        current = word
      }
    }

    if (current) {
      result.push(current)
    }
  }

  return result
}


Deno.serve(
  async (req: Request) => {
    if (
      req.method === 'OPTIONS'
    ) {
      return new Response(
        'ok',
        {
          headers:
            corsHeaders,
        }
      )
    }

    if (
      req.method !== 'POST'
    ) {
      return json(
        {
          error:
            'Méthode non autorisée',
        },
        405
      )
    }

    let stage =
      'start'

    try {
      stage =
        'auth'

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
       * RLS reste active.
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
              'Session invalide',
          },
          401
        )
      }

      const body =
        await req.json()
          .catch(() => null)

      const invoiceId =
        Number(
          body?.invoice_id
        )

      if (
        !Number.isFinite(
          invoiceId
        ) ||
        invoiceId <= 0
      ) {
        return json(
          {
            error:
              'invoice_id invalide',
          },
          400
        )
      }

      /*
       * On charge le document déjà
       * enregistré.
       *
       * Les snapshots constituent la
       * vérité historique du devis.
       */
      stage =
        'load_invoice'

      const {
        data: invoice,
        error: invoiceError,
      } =
        await supabase
          .from('crm_factures')
          .select(
            [
              'id',
              'numero',
              'statut',
              'date_emission',
              'date_echeance',
              'montant_ht',
              'total_tva',
              'montant_ttc',
              'remise_generale_type',
              'remise_generale_valeur',
              'remise_generale_ht',
              'vendeur_snapshot',
              'client_snapshot',
              'conditions_snapshot',
              'mentions_snapshot',
              'categorie_operation',
              'metadata',
            ].join(',')
          )
          .eq(
            'id',
            invoiceId
          )
          .eq(
            'utilisateur_id',
            userData.user.id
          )
          .single()

      if (invoiceError) {
        console.error(
          '[generate-invoice-pdf] invoice',
          invoiceError
        )

        return json(
          {
            error:
              'Devis introuvable',
          },
          404
        )
      }

      if (!invoice.numero) {
        return json(
          {
            error:
              'Émets le devis avant de générer son PDF',
          },
          409
        )
      }

      stage =
        'load_lines'

      const {
        data: lines,
        error: linesError,
      } =
        await supabase
          .from(
            'crm_facture_lignes'
          )
          .select(
            [
              'id',
              'position',
              'description',
              'quantite',
              'unite',
              'prix_unitaire_ht',
              'taux_tva',
              'montant_ht',
              'montant_tva',
              'montant_ttc',
              'remise_ht',
            ].join(',')
          )
          .eq(
            'facture_id',
            invoice.id
          )
          .eq(
            'utilisateur_id',
            userData.user.id
          )
          .order(
            'position',
            {
              ascending: true,
            }
          )

      if (linesError) {
        throw linesError
      }

      if (
        !Array.isArray(lines) ||
        !lines.length
      ) {
        return json(
          {
            error:
              'Le devis ne contient aucune ligne',
          },
          409
        )
      }


      const seller =
        invoice.vendeur_snapshot ||
        {}

      const client =
        invoice.client_snapshot ||
        {}

      const conditions =
        invoice.conditions_snapshot ||
        {}

      const mentions =
        Array.isArray(
          invoice.mentions_snapshot
        )
          ? invoice
              .mentions_snapshot
          : []


      /*
       * ====================================================
       * PDF
       * ====================================================
       */

      stage =
        'create_pdf'

      const pdfDoc =
        await PDFDocument
          .create()

      const regular =
        await pdfDoc.embedFont(
          StandardFonts.Helvetica
        )

      const bold =
        await pdfDoc.embedFont(
          StandardFonts
            .HelveticaBold
        )

      const pageWidth = 595.28
      const pageHeight = 841.89

      const margin = 42

      let page =
        pdfDoc.addPage([
          pageWidth,
          pageHeight,
        ])

      let y =
        pageHeight - margin


      const drawText = (
        value: unknown,
        x: number,
        yy: number,
        options: {
          size?: number
          font?: any
          maxWidth?: number
        } = {}
      ) => {
        const size =
          options.size ?? 9

        const font =
          options.font ??
          regular

        const maxWidth =
          options.maxWidth

        const raw =
          text(value)

        if (!raw) {
          return yy
        }

        const rows =
          maxWidth
            ? wrapText(
                raw,
                font,
                size,
                maxWidth
              )
            : [raw]

        let currentY =
          yy

        for (
          const row of rows
        ) {
          page.drawText(
            row,
            {
              x,
              y: currentY,
              size,
              font,
              color:
                rgb(
                  0.12,
                  0.12,
                  0.12
                ),
            }
          )

          currentY -=
            size + 3
        }

        return currentY
      }


      const drawLine = (
        yy: number
      ) => {
        page.drawLine({
          start: {
            x: margin,
            y: yy,
          },
          end: {
            x:
              pageWidth -
              margin,
            y: yy,
          },
          thickness: 0.7,
          color:
            rgb(
              0.82,
              0.82,
              0.82
            ),
        })
      }


      /*
       * Nouvelle page si nécessaire.
       */
      const ensureSpace = (
        height = 80
      ) => {
        if (
          y - height >= margin
        ) {
          return
        }

        page =
          pdfDoc.addPage([
            pageWidth,
            pageHeight,
          ])

        y =
          pageHeight -
          margin
      }


      /*
       * ====================================================
       * EN-TÊTE
       * ====================================================
       */

      y =
        drawText(
          seller.nom_commercial ||
          seller.raison_sociale ||
          'Entreprise',
          margin,
          y,
          {
            size: 17,
            font: bold,
            maxWidth: 260,
          }
        )

      if (
        seller.raison_sociale &&
        seller.nom_commercial &&
        seller.raison_sociale !==
          seller.nom_commercial
      ) {
        y =
          drawText(
            seller.raison_sociale,
            margin,
            y,
            {
              size: 8.5,
              maxWidth: 260,
            }
          )
      }

      if (
        seller.forme_juridique
      ) {
        y =
          drawText(
            seller.forme_juridique,
            margin,
            y,
            {
              size: 8.5,
            }
          )
      }

      y -= 3

      const addressSeller =
        [
          seller
            .adresse_ligne1,
          seller
            .adresse_ligne2,
          [
            seller.code_postal,
            seller.ville,
          ]
            .filter(Boolean)
            .join(' '),
          seller.pays,
        ]
          .filter(Boolean)
          .join('\n')

      y =
        drawText(
          addressSeller,
          margin,
          y,
          {
            size: 8.5,
            maxWidth: 250,
          }
        )

      const sellerIds: string[] =
        []

      if (seller.siren) {
        sellerIds.push(
          `SIREN : ${seller.siren}`
        )
      }

      if (seller.siret) {
        sellerIds.push(
          `SIRET : ${seller.siret}`
        )
      }

      if (
        seller
          .numero_tva_intracommunautaire
      ) {
        sellerIds.push(
          `TVA : ${
            seller
              .numero_tva_intracommunautaire
          }`
        )
      }

      for (
        const sellerId of sellerIds
      ) {
        y =
          drawText(
            sellerId,
            margin,
            y,
            {
              size: 8,
            }
          )
      }


      const contactSeller =
        [
          seller.email,
          seller.telephone,
        ]
          .filter(Boolean)
          .join(' · ')

      if (contactSeller) {
        y =
          drawText(
            contactSeller,
            margin,
            y,
            {
              size: 8,
              maxWidth: 260,
            }
          )
      }


      /*
       * Bloc devis à droite.
       */
      page.drawText(
        'FACTURE',
        {
          x: 395,
          y:
            pageHeight -
            margin,
          size: 22,
          font: bold,
        }
      )

      page.drawText(
        text(invoice.numero),
        {
          x: 395,
          y:
            pageHeight -
            margin -
            30,
          size: 10,
          font: bold,
        }
      )

      page.drawText(
        `Émis le : ${
          dateFr(
            invoice.date_emission
          )
        }`,
        {
          x: 395,
          y:
            pageHeight -
            margin -
            50,
          size: 8.5,
          font: regular,
        }
      )

      if (
        invoice.date_echeance
      ) {
        page.drawText(
          `À régler avant le : ${
            dateFr(
              invoice
                .date_echeance
            )
          }`,
          {
            x: 395,
            y:
              pageHeight -
              margin -
              65,
            size: 8.5,
            font: regular,
          }
        )
      }


      y =
        Math.min(
          y,
          pageHeight -
            margin -
            115
        )

      drawLine(y)
      y -= 20


      /*
       * ====================================================
       * CLIENT
       * ====================================================
       */

      y =
        drawText(
          'CLIENT',
          margin,
          y,
          {
            size: 9,
            font: bold,
          }
        )

      const clientName =
        [
          client.prenom,
          client.nom,
        ]
          .filter(Boolean)
          .join(' ')

      y =
        drawText(
          clientName ||
          'Client',
          margin,
          y,
          {
            size: 11,
            font: bold,
            maxWidth: 260,
          }
        )

      if (client.email) {
        y =
          drawText(
            client.email,
            margin,
            y,
            {
              size: 8.5,
            }
          )
      }

      if (
        client.telephone
      ) {
        y =
          drawText(
            client.telephone,
            margin,
            y,
            {
              size: 8.5,
            }
          )
      }

      y -= 16


      /*
       * ====================================================
       * TABLEAU
       * ====================================================
       */

      ensureSpace(120)

      const cols = {
        description:
          margin,
        qty:
          310,
        price:
          355,
        tax:
          425,
        total:
          475,
      }

      page.drawRectangle({
        x: margin,
        y: y - 22,
        width:
          pageWidth -
          margin * 2,
        height: 24,
        color:
          rgb(
            0.95,
            0.95,
            0.95
          ),
      })

      page.drawText(
        'Description',
        {
          x:
            cols.description +
            4,
          y: y - 14,
          size: 8,
          font: bold,
        }
      )

      page.drawText(
        'Qté',
        {
          x: cols.qty,
          y: y - 14,
          size: 8,
          font: bold,
        }
      )

      page.drawText(
        'PU HT',
        {
          x: cols.price,
          y: y - 14,
          size: 8,
          font: bold,
        }
      )

      page.drawText(
        'TVA',
        {
          x: cols.tax,
          y: y - 14,
          size: 8,
          font: bold,
        }
      )

      page.drawText(
        'Total HT',
        {
          x: cols.total,
          y: y - 14,
          size: 8,
          font: bold,
        }
      )

      y -= 34


      for (const line of lines) {
        ensureSpace(65)

        const descriptionLines =
          wrapText(
            text(
              line.description
            ),
            regular,
            8.5,
            250
          )

        const rowHeight =
          Math.max(
            28,
            descriptionLines
              .length *
              12 +
              8
          )

        let descY = y

        for (
          const desc of
          descriptionLines
        ) {
          page.drawText(
            desc,
            {
              x:
                cols.description +
                4,
              y: descY,
              size: 8.5,
              font: regular,
            }
          )

          descY -= 12
        }

        const qtyText =
          `${numberFr(
            line.quantite,
            3
          )}${
            line.unite
              ? ` ${line.unite}`
              : ''
          }`

        page.drawText(
          qtyText,
          {
            x: cols.qty,
            y,
            size: 8,
            font: regular,
          }
        )

        page.drawText(
          money(
            line
              .prix_unitaire_ht
          ),
          {
            x: cols.price,
            y,
            size: 8,
            font: regular,
          }
        )

        page.drawText(
          `${numberFr(
            line.taux_tva,
            2
          )} %`,
          {
            x: cols.tax,
            y,
            size: 8,
            font: regular,
          }
        )

        page.drawText(
          money(
            line.montant_ht
          ),
          {
            x: cols.total,
            y,
            size: 8,
            font: regular,
          }
        )

        if (
          Number(
            line.remise_ht ||
            0
          ) > 0
        ) {
          page.drawText(
            `Remise HT : ${money(
              line.remise_ht
            )}`,
            {
              x:
                cols.description +
                4,
              y:
                y -
                rowHeight +
                9,
              size: 7.5,
              font: regular,
            }
          )
        }

        y -= rowHeight

        drawLine(y + 5)
        y -= 7
      }


      /*
       * ====================================================
       * TOTAUX
       * ====================================================
       */

      const generalDiscountHT =
        Math.max(
          0,
          Number(
            invoice
              .remise_generale_ht ||
            0
          )
        )

      const subtotalHT =
        Number(
          invoice.montant_ht ||
          0
        ) +
        generalDiscountHT

      ensureSpace(
        generalDiscountHT > 0
          ? 145
          : 120
      )

      y -= 6

      const totalsX = 365

      /*
       * Avec remise générale, on distingue
       * le sous-total avant remise du total HT
       * fiscal réellement facturé.
       */
      if (generalDiscountHT > 0) {
        page.drawText(
          'Sous-total HT',
          {
            x: totalsX,
            y,
            size: 9,
            font: regular,
          }
        )

        page.drawText(
          money(
            subtotalHT
          ),
          {
            x: 480,
            y,
            size: 9,
            font: bold,
          }
        )

        y -= 18

        page.drawText(
          'Remise générale',
          {
            x: totalsX,
            y,
            size: 9,
            font: regular,
          }
        )

        page.drawText(
          `-${money(
            generalDiscountHT
          )}`,
          {
            x: 480,
            y,
            size: 9,
            font: bold,
          }
        )

        y -= 18
      }

      page.drawText(
        'Total HT',
        {
          x: totalsX,
          y,
          size: 9,
          font: regular,
        }
      )

      page.drawText(
        money(
          invoice.montant_ht
        ),
        {
          x: 480,
          y,
          size: 9,
          font: bold,
        }
      )

      y -= 18

      page.drawText(
        'TVA',
        {
          x: totalsX,
          y,
          size: 9,
          font: regular,
        }
      )

      page.drawText(
        money(
          invoice.total_tva
        ),
        {
          x: 480,
          y,
          size: 9,
          font: bold,
        }
      )

      y -= 22

      page.drawText(
        'Total TTC',
        {
          x: totalsX,
          y,
          size: 11,
          font: bold,
        }
      )

      page.drawText(
        money(
          invoice.montant_ttc
        ),
        {
          x: 480,
          y,
          size: 11,
          font: bold,
        }
      )

      y -= 32


      /*
       * ====================================================
       * CONDITIONS
       * ====================================================
       */

      const conditionTexts =
        [
          conditions
            .conditions_paiement
            ? `Conditions de paiement : ${
                conditions
                  .conditions_paiement
              }`
            : '',

          conditions
            .mention_escompte
            ? text(
                conditions
                  .mention_escompte
              )
            : '',
        ]
          .filter(Boolean)

      if (
        conditionTexts.length
      ) {
        ensureSpace(90)

        y =
          drawText(
            'CONDITIONS',
            margin,
            y,
            {
              size: 9,
              font: bold,
            }
          )

        for (
          const condition of
          conditionTexts
        ) {
          y =
            drawText(
              condition,
              margin,
              y,
              {
                size: 8,
                maxWidth:
                  pageWidth -
                  margin * 2,
              }
            )

          y -= 2
        }

        y -= 8
      }


      /*
       * ====================================================
       * MENTIONS
       * ====================================================
       */

      if (mentions.length) {
        ensureSpace(70)

        for (
          const mention of
          mentions
        ) {
          y =
            drawText(
              mention,
              margin,
              y,
              {
                size: 7.5,
                maxWidth:
                  pageWidth -
                  margin * 2,
              }
            )
        }

        y -= 8
      }


      /*
       * Option TVA sur les débits.
       */
      if (
        seller.tva_sur_debits
      ) {
        ensureSpace(30)

        y =
          drawText(
            'TVA acquittée d’après les débits.',
            margin,
            y,
            {
              size: 7.5,
              maxWidth:
                pageWidth -
                margin * 2,
            }
          )
      }


      /*
       * ====================================================
       * COORDONNÉES BANCAIRES
       * ====================================================
       */

      if (
        seller.iban ||
        seller.bic
      ) {
        ensureSpace(80)

        y -= 10

        y =
          drawText(
            'COORDONNÉES BANCAIRES',
            margin,
            y,
            {
              size: 8.5,
              font: bold,
            }
          )

        if (
          seller
            .titulaire_compte
        ) {
          y =
            drawText(
              `Titulaire : ${
                seller
                  .titulaire_compte
              }`,
              margin,
              y,
              {
                size: 8,
              }
            )
        }

        if (seller.iban) {
          y =
            drawText(
              `IBAN : ${seller.iban}`,
              margin,
              y,
              {
                size: 8,
              }
            )
        }

        if (seller.bic) {
          y =
            drawText(
              `BIC : ${seller.bic}`,
              margin,
              y,
              {
                size: 8,
              }
            )
        }
      }


      stage =
        'save_pdf'

      const pdfBytes =
        await pdfDoc.save()

      const safeNumber =
        text(invoice.numero)
          .replace(
            /[^a-zA-Z0-9_-]/g,
            '-'
          )

      return new Response(
        pdfBytes,
        {
          status: 200,
          headers: {
            ...corsHeaders,

            'Content-Type':
              'application/pdf',

            'Content-Disposition':
              `attachment; filename="facture-${safeNumber}.pdf"`,

            'Cache-Control':
              'no-store',
          },
        }
      )
    } catch (error) {
      console.error(
        '[generate-invoice-pdf]',
        error
      )

      return json(
        {
          error:
            `${
              stage
            } — ${
              error instanceof Error
                ? error.message
                : 'Erreur lors de la génération du PDF'
            }`,
        },
        500
      )
    }
  }
)
