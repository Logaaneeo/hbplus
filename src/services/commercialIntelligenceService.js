import { supabase } from './supabase/client.js'

const EMPTY_COMMERCIAL_CONTEXT = {
  contacts: [],
  relations: [],
  opportunites: [],
}

function contactName(contact) {
  return [contact?.prenom, contact?.nom]
    .filter(Boolean)
    .join(' ')
    .trim()
}

function construireSignalTemporelAction(
  timestamp,
  hasTime = false
) {
  if (!timestamp) {
    return {
      dateLocale: null,
      heureLocale: null,
      temporalite: null,
    }
  }

  const date =
    new Date(timestamp)

  if (Number.isNaN(date.getTime())) {
    return {
      dateLocale: null,
      heureLocale: null,
      temporalite: null,
    }
  }

  const dateLocale =
    [
      date.getFullYear(),
      String(
        date.getMonth() + 1
      ).padStart(2, '0'),
      String(
        date.getDate()
      ).padStart(2, '0'),
    ].join('-')

  const maintenant =
    new Date()

  const aujourdHui =
    [
      maintenant.getFullYear(),
      String(
        maintenant.getMonth() + 1
      ).padStart(2, '0'),
      String(
        maintenant.getDate()
      ).padStart(2, '0'),
    ].join('-')

  let temporalite =
    'future'

  if (dateLocale < aujourdHui) {
    temporalite =
      'overdue'
  } else if (dateLocale === aujourdHui) {
    temporalite =
      'today'
  }

  const heureLocale =
    hasTime
      ? [
          String(
            date.getHours()
          ).padStart(2, '0'),
          String(
            date.getMinutes()
          ).padStart(2, '0'),
        ].join(':')
      : null

  return {
    dateLocale,
    heureLocale,
    temporalite,
  }
}

export async function construireContexteCommercialDecharge() {
  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user?.id) {
      return EMPTY_COMMERCIAL_CONTEXT
    }

    const [
      contactsResult,
      relationsResult,
      opportunitiesResult,
      quotesResult,
      invoicesResult,
      interactionsResult,
    ] = await Promise.all([
      supabase
        .from('contacts')
        .select(
          'id, prenom, nom, email, telephone, categorie'
        )
        .eq('utilisateur_id', user.id)
        .order('prenom', { ascending: true })
        .limit(100),

      /*
       * Une relation = lien durable avec le contact.
       * Elle ne porte plus l'affaire commerciale.
       */
      supabase
        .from('crm_relations')
        .select(
          'id, contact_id, statut_relation, entreprise'
        )
        .eq('utilisateur_id', user.id)
        .limit(100),

      /*
       * Une opportunité = une affaire commerciale précise.
       *
       * Brain doit connaître les opportunités existantes
       * pour pouvoir distinguer :
       *
       * CREATE nouvelle affaire
       * UPDATE affaire existante
       */
      supabase
        .from('crm_opportunites')
        .select(
          [
            'id',
            'relation_id',
            'catalogue_id',
            'prestation',
            'montant',
            'qualification',
            'prochaine_action',
            'prochaine_action_at',
            'prochaine_action_has_time',
            'est_nouveau',
            'created_at',
            'updated_at',
          ].join(', ')
        )
        .eq('utilisateur_id', user.id)
        .neq('qualification', 'archive')
        .order('updated_at', {
          ascending: false,
        })
        .limit(150),

      /*
       * Le devis est un état documentaire indépendant
       * de la qualification de l'opportunité.
       */
      supabase
        .from('crm_devis')
        .select(
          [
            'id',
            'relation_id',
            'opportunite_id',
            'statut',
            'montant_ttc',
            'sent_at',
            'accepted_at',
            'updated_at',
          ].join(', ')
        )
        .eq('utilisateur_id', user.id)
        .order('updated_at', {
          ascending: false,
        })
        .limit(150),

      /*
       * Même principe pour la facture :
       * paiement != avancement de la prestation.
       */
      supabase
        .from('crm_factures')
        .select(
          [
            'id',
            'relation_id',
            'devis_id',
            'statut',
            'montant_ttc',
            'sent_at',
            'paid_at',
            'updated_at',
          ].join(', ')
        )
        .eq('utilisateur_id', user.id)
        .order('updated_at', {
          ascending: false,
        })
        .limit(150),
      /*
       * Dernière activité commerciale connue par opportunité.
       * Lecture uniquement pour le diagnostic Brain.
       */
      supabase
        .from('crm_interactions')
        .select(
          [
            'id',
            'opportunite_id',
            'type',
            'canal',
            'contenu',
            'interaction_at',
          ].join(', ')
        )
        .eq('utilisateur_id', user.id)
        .order('interaction_at', {
          ascending: false,
        })
        .limit(300),

    ])

    const results = [
      ['contacts', contactsResult],
      ['relations', relationsResult],
      ['opportunites', opportunitiesResult],
      ['devis', quotesResult],
      ['factures', invoicesResult],
      ['interactions', interactionsResult],
    ]

    for (const [name, result] of results) {
      if (result.error) {
        console.error(
          `[HB+] Contexte commercial - ${name} :`,
          result.error
        )
      }
    }

    const contacts =
      contactsResult.data || []

    const relations =
      relationsResult.data || []

    const opportunities =
      opportunitiesResult.data || []

    const quotes =
      quotesResult.data || []

    const invoices =
      invoicesResult.data || []

    const interactions =
      interactionsResult.data || []

    const contactsById =
      new Map(
        contacts.map(contact => [
          String(contact.id),
          contact,
        ])
      )

    const relationsById =
      new Map(
        relations.map(relation => [
          String(relation.id),
          relation,
        ])
      )

    /*
     * On garde le devis le plus récent
     * pour chaque opportunité.
     */
    const quotesByOpportunity =
      new Map()

    for (const quote of quotes) {
      if (quote.opportunite_id == null) {
        continue
      }

      const key =
        String(quote.opportunite_id)

      if (!quotesByOpportunity.has(key)) {
        quotesByOpportunity.set(
          key,
          quote
        )
      }
    }

    /*
     * Même principe :
     * facture la plus récente par devis.
     */

    /*
     * Les interactions sont triées de la plus récente
     * à la plus ancienne.
     */
    const lastInteractionByOpportunity =
      new Map()

    for (const interaction of interactions) {
      if (interaction.opportunite_id == null) {
        continue
      }

      const key =
        String(interaction.opportunite_id)

      if (!lastInteractionByOpportunity.has(key)) {
        lastInteractionByOpportunity.set(
          key,
          interaction
        )
      }
    }


    const invoicesByQuote =
      new Map()

    for (const invoice of invoices) {
      if (invoice.devis_id == null) {
        continue
      }

      const key =
        String(invoice.devis_id)

      if (!invoicesByQuote.has(key)) {
        invoicesByQuote.set(
          key,
          invoice
        )
      }
    }

    return {
      contacts:
        contacts.map(contact => ({
          id: contact.id,

          nom:
            contactName(contact),

          email:
            contact.email || null,

          telephone:
            contact.telephone || null,

          categorie:
            contact.categorie || null,
        })),

      relations:
        relations.map(relation => {
          const contact =
            contactsById.get(
              String(relation.contact_id)
            ) || null

          return {
            id:
              relation.id,

            contact_id:
              relation.contact_id,

            contact_nom:
              contactName(contact) ||
              null,

            statut_relation:
              relation.statut_relation ||
              'prospect',

            entreprise:
              relation.entreprise ||
              null,
          }
        }),

      opportunites:
        opportunities.map(
          opportunity => {
            const relation =
              relationsById.get(
                String(
                  opportunity.relation_id
                )
              ) || null

            const contact =
              relation
                ? contactsById.get(
                    String(
                      relation.contact_id
                    )
                  ) || null
                : null

            const quote =
              quotesByOpportunity.get(
                String(
                  opportunity.id
                )
              ) || null

            const invoice =
              quote
                ? invoicesByQuote.get(
                    String(quote.id)
                  ) || null
                : null

            const lastInteraction =
              lastInteractionByOpportunity.get(
                String(opportunity.id)
              ) || null

            const prochaineActionTemporelle =
              construireSignalTemporelAction(
                opportunity.prochaine_action_at,
                Boolean(
                  opportunity.prochaine_action_has_time
                )
              )

            return {
              id:
                opportunity.id,

              relation_id:
                opportunity.relation_id,

              contact_id:
                relation?.contact_id ||
                null,

              contact_nom:
                contactName(contact) ||
                null,

              qualification:
                opportunity.qualification ||
                null,

              prestation:
                opportunity.prestation ||
                null,

              montant:
                opportunity.montant ??
                null,

              prochaine_action:
                opportunity.prochaine_action ||
                null,

              prochaine_action_at:
                opportunity.prochaine_action_at ||
                null,

              prochaine_action_has_time:
                Boolean(
                  opportunity.prochaine_action_has_time
                ),

              prochaine_action_date_locale:
                prochaineActionTemporelle.dateLocale,

              prochaine_action_heure_locale:
                prochaineActionTemporelle.heureLocale,

              prochaine_action_temporalite:
                prochaineActionTemporelle.temporalite,

              est_nouveau:
                Boolean(
                  opportunity.est_nouveau
                ),

              derniere_interaction_id:
                lastInteraction?.id || null,

              derniere_interaction_type:
                lastInteraction?.type || null,

              derniere_interaction_canal:
                lastInteraction?.canal || null,

              derniere_interaction_contenu:
                lastInteraction?.contenu || null,

              derniere_interaction_at:
                lastInteraction?.interaction_at || null,

              devis_id:
                quote?.id ||
                null,

              devis_statut:
                quote?.statut ||
                null,

              devis_sent_at:
                quote?.sent_at ||
                null,

              facture_id:
                invoice?.id ||
                null,

              facture_statut:
                invoice?.statut ||
                null,

              facture_sent_at:
                invoice?.sent_at ||
                null,

              facture_paid_at:
                invoice?.paid_at ||
                null,
            }
          }
        ),
    }
  } catch (error) {
    console.error(
      '[HB+] Impossible de construire le contexte commercial :',
      error
    )

    return EMPTY_COMMERCIAL_CONTEXT
  }
}
