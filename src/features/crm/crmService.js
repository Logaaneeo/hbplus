import { supabase } from '../../services/supabase/client.js'

export const QUALIFICATIONS = [
  ['prospecter', 'Prospecter'],
  ['devis', 'En discussion'],
  ['a_relancer', 'À relancer'],
  ['a_planifier', 'À planifier'],
  ['planifie', 'Planifié'],
  ['termine', 'Terminé'],
  ['archive', 'Archivé'],
]

export function labelQualification(value) {
  return QUALIFICATIONS.find(([key]) => key === value)?.[1] || value || '-'
}

export async function getCRMUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error) throw error
  if (!user) throw new Error('Utilisateur non connecté')

  return user
}

export async function loadCRM({
  processDueQuoteFollowups = true,
} = {}) {
  const user = await getCRMUser()

  /*
   * Le traitement automatique des relances de devis
   * reste actif par défaut pour les usages CRM existants.
   *
   * Les capacités READ-ONLY de Brain peuvent explicitement
   * le désactiver afin qu'une simple consultation ne provoque
   * aucune mutation métier.
   */
  if (processDueQuoteFollowups) {
    const {
      error: dueQuoteFollowupsError,
    } = await supabase.rpc(
      'process_due_crm_quote_followups'
    )

    if (dueQuoteFollowupsError) {
      throw dueQuoteFollowupsError
    }
  }

  const [
    contactsResult,
    relationsResult,
    opportunitiesResult,
    catalogueResult,
    missionLinesResult,
    interactionsResult,
    actionsResult,
    devisResult,
    facturesResult,
    avoirsResult,
    paiementsResult,
    remboursementsResult,
    evenementsResult,
    reglesResult,
  ] = await Promise.all([
    supabase
      .from('contacts')
      .select('*')
      .eq('utilisateur_id', user.id)
      .order('created_at', { ascending: true }),

    supabase
      .from('crm_relations')
      .select('*')
      .eq('utilisateur_id', user.id)
      .order('created_at', { ascending: true }),

    supabase
      .from('crm_opportunites')
      .select('*')
      .eq('utilisateur_id', user.id)
      .order('created_at', { ascending: true }),

    supabase
      .from('crm_catalogue')
      .select('*')
      .eq('utilisateur_id', user.id)
      .order('created_at', { ascending: true }),

    supabase
      .from('crm_opportunite_lignes')
      .select('*')
      .eq('utilisateur_id', user.id)
      .order('position', { ascending: true })
      .order('id', { ascending: true }),

    supabase
      .from('crm_interactions')
      .select('*')
      .eq('utilisateur_id', user.id)
      .order('interaction_at', { ascending: true }),

    /*
     * Registre multi-actions.
     *
     * Lecture uniquement à ce stade :
     * crm_opportunites.prochaine_action reste le mécanisme
     * legacy actif et n'est pas projeté depuis cette table.
     */
    supabase
      .from('crm_actions')
      .select('*')
      .eq('utilisateur_id', user.id)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true }),

    supabase
      .from('crm_devis')
      .select('*')
      .eq('utilisateur_id', user.id)
      .order('created_at', { ascending: true }),

    supabase
      .from('crm_factures')
      .select('*')
      .eq('utilisateur_id', user.id)
      .order('created_at', { ascending: true }),

    supabase
      .from('crm_avoirs')
      .select('*')
      .eq('utilisateur_id', user.id)
      .order('created_at', { ascending: true }),

    supabase
      .from('crm_facture_paiements')
      .select('*')
      .eq('utilisateur_id', user.id)
      .order('date_paiement', { ascending: true })
      .order('created_at', { ascending: true }),

    supabase
      .from('crm_facture_remboursements')
      .select('*')
      .eq('utilisateur_id', user.id)
      .order('date_remboursement', { ascending: true })
      .order('created_at', { ascending: true }),

    /*
     * Source temporelle unique :
     * les rendez-vous CRM sont les événements du Planning
     * reliés à une opportunité commerciale.
     */
    supabase
      .from('evenements')
      .select(
        'id, crm_opportunite_id, titre, date, heure, duree_minutes, tag, notes, source, sphere, meet_link, participants'
      )
      .eq('utilisateur_id', user.id)
      .not('crm_opportunite_id', 'is', null)
      .order('date', { ascending: true })
      .order('heure', { ascending: true }),

    supabase
      .from('crm_regles')
      .select('*')
      .eq('utilisateur_id', user.id)
      .maybeSingle(),
  ])

  const results = [
    contactsResult,
    relationsResult,
    opportunitiesResult,
    catalogueResult,
    missionLinesResult,
    interactionsResult,
    actionsResult,
    devisResult,
    facturesResult,
    avoirsResult,
    paiementsResult,
    remboursementsResult,
    evenementsResult,
    reglesResult,
  ]

  const firstError = results.find(result => result.error)?.error
  if (firstError) throw firstError


  const contacts = (contactsResult.data || []).map(c => ({
    id: c.id,
    firstName: c.prenom || '',
    lastName: c.nom || '',
    company: '',
    phone: c.telephone || '',
    email: c.email || '',
    city: '',
    department: '',
    category: c.categorie || '',
    notes: c.notes || '',
  }))

  const catalog = (catalogueResult.data || []).map(p => ({
    id: p.id,
    reference: p.reference || '',
    name: p.nom,
    description: p.description || '',
    priceHt: Number(p.prix_ht || 0),
    vatRate: Number(p.taux_tva || 0),
    active: p.actif,
    archived: p.archive === true,
  }))

  const relationById = new Map(
    (relationsResult.data || []).map(r => [r.id, r])
  )

  /*
   * Montant commercial affiché :
   *
   * - avant tout devis : montant initial de l'opportunité ;
   * - dès qu'un devis existe : montant TTC actuel du devis ;
   * - un devis accepté est prioritaire ;
   * - sinon on utilise le devis le plus récent.
   *
   * Le montant historique de crm_opportunites.montant
   * reste volontairement inchangé.
   */
  const displayQuoteByOpportunity = new Map()

  for (const quote of devisResult.data || []) {
    if (quote.opportunite_id == null) continue

    const current =
      displayQuoteByOpportunity.get(
        quote.opportunite_id
      )

    const quoteAccepted =
      quote.statut === 'accepted'

    const currentAccepted =
      current?.statut === 'accepted'

    const shouldReplace =
      !current ||
      (
        quoteAccepted &&
        !currentAccepted
      ) ||
      (
        quoteAccepted ===
          currentAccepted &&
        Number(quote.id) >
          Number(current.id)
      )

    if (shouldReplace) {
      displayQuoteByOpportunity.set(
        quote.opportunite_id,
        quote
      )
    }
  }

  /*
   * ==========================================================
   * CRM ACTIONS - LECTURE MULTI-ACTIONS
   * ==========================================================
   *
   * Une opportunité peut maintenant porter plusieurs actions.
   *
   * IMPORTANT :
   * - cette collection est read-only pour l'UI à ce stade ;
   * - elle ne remplace pas encore prochaine_action ;
   * - les actions terminées / annulées restent disponibles
   *   pour les futurs usages d'historique.
   */
  const actionsByOpportunity = new Map()

  for (const action of actionsResult.data || []) {
    if (action.opportunite_id == null) continue

    const current =
      actionsByOpportunity.get(
        action.opportunite_id
      ) || []

    current.push({
      id:
        action.id,

      opportunityId:
        action.opportunite_id,

      title:
        action.title || '',

      status:
        action.status,

      dueAt:
        action.due_at || null,

      hasTime:
        action.has_time === true,

      source:
        action.source || null,

      actionType:
        action.action_type || null,

      sourceType:
        action.source_type || null,

      sourceId:
        action.source_id || null,

      idempotencyKey:
        action.idempotency_key || null,

      completedAt:
        action.completed_at || null,

      metadata:
        action.metadata || {},

      createdAt:
        action.created_at || null,

      updatedAt:
        action.updated_at || null,
    })

    actionsByOpportunity.set(
      action.opportunite_id,
      current
    )
  }

  const commercialRecords = (opportunitiesResult.data || []).map(o => {
    const relation = relationById.get(o.relation_id)

    const displayQuote =
      displayQuoteByOpportunity.get(o.id)

    const displayAmount =
      displayQuote
        ? Number(
            displayQuote.montant_ttc ||
            0
          )
        : Number(o.montant || 0)

    return {
      id: o.id,
      relationId: o.relation_id,
      contactId: relation?.contact_id || null,
      qualification: o.qualification,
      statusRelation: relation?.statut_relation || 'prospect',
      isNew: Boolean(o.est_nouveau),
      newAt: o.nouveau_at || null,
      serviceId: o.catalogue_id,
      serviceName: o.prestation || '',
      amount: displayAmount,
      originalAmount: Number(o.montant || 0),
      company: relation?.entreprise || '',
      city: relation?.ville || '',
      department: relation?.departement || '',
      sector: relation?.secteur || '',

      /*
       * Registre multi-actions de l'affaire.
       *
       * nextAction ci-dessous reste volontairement alimenté
       * par crm_opportunites pour compatibilité.
       */
      /*
       * null = aucune entrée n'existe encore dans crm_actions :
       * le moteur peut utiliser prochaine_action comme fallback legacy.
       *
       * [] = registre canonique existant mais sans action pending :
       * le legacy ne doit alors jamais être ressuscité.
       */
      actions:
        actionsByOpportunity.has(o.id)
          ? actionsByOpportunity.get(o.id)
          : null,

      nextAction: o.prochaine_action || '',
      nextActionAt: o.prochaine_action_at,
      nextActionHasTime:
        o.prochaine_action_has_time ?? null,
      nextActionSource:
        o.prochaine_action_source || null,
      nextActionType:
        o.prochaine_action_type || null,
      updatedAt: o.updated_at,
    }
  })

  const relationByContact = new Map(
    (relationsResult.data || []).map(r => [r.contact_id, r])
  )

  for (const c of contacts) {
    const r = relationByContact.get(c.id)
    if (!r) continue
    c.company = r.entreprise || ''
    c.city = r.ville || ''
    c.department = r.departement || ''
    c.sector = r.secteur || ''
  }

  const missionLines =
    (missionLinesResult.data || []).map(line => ({
      id: line.id,
      recordId: line.opportunite_id,
      opportunityId: line.opportunite_id,
      catalogId: line.catalogue_id,
      reference: line.reference || '',
      name: line.nom || '',
      description: line.description || '',
      quantity: Number(line.quantite || 1),
      unit: line.unite || '',
      priceHt: Number(line.prix_unitaire_ht || 0),
      vatRate: Number(line.taux_tva || 0),
      position: Number(line.position || 1),
    }))

  const interactions = (interactionsResult.data || []).map(i => ({
    id: i.id,
    recordId: i.opportunite_id || i.relation_id,
    relationId: i.relation_id,
    opportunityId: i.opportunite_id || null,
    date: i.interaction_at,
    type: i.type,
    channel: i.canal || '',
    summary: i.contenu || '',
  }))

  const quotes = (devisResult.data || []).map(q => ({
    id: q.id,
    recordId: q.opportunite_id || q.relation_id,
    relationId: q.relation_id,
    opportunityId: q.opportunite_id || null,
    serviceId: q.catalogue_id,
    number: q.numero,
    label: q.libelle || '',
    amountHt: Number(q.montant_ht || 0),
    vatRate: Number(q.taux_tva || 0),
    totalTtc: Number(q.montant_ttc || 0),
    status: q.statut,
    issuedAt: q.date_emission,
    dueAt: q.date_echeance,
    sentAt: q.sent_at,
    acceptedAt: q.accepted_at,
    metadata: q.metadata || {},
  }))

  const quoteById = new Map(
    quotes.map(q => [q.id, q])
  )

  /*
   * Permet de résoudre une facture directe vers une opportunité
   * uniquement lorsque la relation ne possède qu'un seul dossier.
   *
   * Brain ne doit jamais choisir arbitrairement parmi plusieurs
   * opportunités d'un même client.
   */
  const opportunitiesByRelation = new Map()

  for (const opportunity of commercialRecords) {
    if (opportunity?.relationId == null) continue

    const current =
      opportunitiesByRelation.get(
        opportunity.relationId
      ) || []

    current.push(opportunity)

    opportunitiesByRelation.set(
      opportunity.relationId,
      current
    )
  }

  const invoices = (facturesResult.data || []).map(i => {
    const quote = quoteById.get(i.devis_id)

    const relationOpportunities =
      opportunitiesByRelation.get(
        i.relation_id
      ) || []

    const directOpportunity =
      relationOpportunities.length === 1
        ? relationOpportunities[0]
        : null

    const resolvedOpportunityId =
      quote?.opportunityId ||
      directOpportunity?.id ||
      null

    return {
      id: i.id,

      /*
       * recordId représente désormais l'opportunité.
       *
       * Une facture hérite de son opportunité
       * via le devis auquel elle est rattachée :
       *
       * facture -> devis -> opportunité
       */
      recordId:
        resolvedOpportunityId,

      relationId: i.relation_id,
      opportunityId:
        resolvedOpportunityId,

      quoteId: i.devis_id,
      serviceId: i.catalogue_id,
      number: i.numero,
      label: i.libelle || '',
      amountHt: Number(i.montant_ht || 0),
      vatRate: Number(i.taux_tva || 0),
      totalTtc: Number(i.montant_ttc || 0),
      status: i.statut,
      issuedAt: i.date_emission,
      dueAt: i.date_echeance,
      sentAt: i.sent_at,
      paidAt: i.paid_at,
    }
  })

  const invoiceById = new Map(
    invoices.map(invoice => [
      invoice.id,
      invoice,
    ])
  )

  const creditNotes =
    (avoirsResult.data || []).map(creditNote => {
      const invoice =
        invoiceById.get(
          creditNote.facture_id
        )

      return {
        id:
          creditNote.id,

        type:
          'credit_note',

        invoiceId:
          creditNote.facture_id,

        relationId:
          creditNote.relation_id,

        /*
         * Comme la facture, l'avoir retrouve
         * l'opportunité via son document source :
         *
         * avoir -> facture -> devis -> opportunité
         */
        recordId:
          invoice?.recordId ||
          creditNote.relation_id,

        opportunityId:
          invoice?.opportunityId ||
          null,

        number:
          creditNote.numero,

        reason:
          creditNote.motif || '',

        amountHt:
          Number(
            creditNote.montant_ht || 0
          ),

        totalVat:
          Number(
            creditNote.total_tva || 0
          ),

        totalTtc:
          Number(
            creditNote.montant_ttc || 0
          ),

        status:
          creditNote.statut,

        issuedAt:
          creditNote.date_emission,

        sentAt:
          creditNote.sent_at,

        refundedAt:
          creditNote.refunded_at,

        lockedAt:
          creditNote.locked_at,

        metadata:
          creditNote.metadata || {},
      }
    })

  const invoicePayments =
    (paiementsResult.data || []).map(payment => ({
      id: payment.id,
      invoiceId: payment.facture_id,
      amount: Number(payment.montant || 0),
      date: payment.date_paiement || null,
      method: payment.mode_paiement || '',
      reference: payment.reference || '',
      note: payment.note || '',
      createdAt: payment.created_at || null,
    }))

  const invoiceRefunds =
    (remboursementsResult.data || []).map(refund => ({
      id: refund.id,
      invoiceId: refund.facture_id,
      creditNoteId: refund.avoir_id || null,
      amount: Number(refund.montant || 0),
      date: refund.date_remboursement || null,
      method: refund.mode_remboursement || '',
      reference: refund.reference || '',
      note: refund.note || '',
      createdAt: refund.created_at || null,
    }))

  const dbRules = reglesResult.data

  const rules = {
    quoteDelay: dbRules?.delai_relance_devis_jours ?? 4,
    maxMeetings: dbRules?.max_rendez_vous_jour ?? 2,
    callWindow: dbRules
      ? `${String(dbRules.fenetre_appel_debut || '').slice(0, 5)}–${String(dbRules.fenetre_appel_fin || '').slice(0, 5)}`
      : '10:00–12:00',
  }


  const meetings = (evenementsResult.data || []).map(event => ({
    id: event.id,
    recordId: event.crm_opportunite_id,
    opportunityId: event.crm_opportunite_id,
    title: event.titre || '',
    date: event.date || null,
    time: event.heure || null,
    durationMinutes: Number(event.duree_minutes || 60),
    tag: event.tag || '',
    notes: event.notes || '',
    source: event.source || '',
    sphere: event.sphere || 'pro',
    meetLink: event.meet_link || '',
    participants: event.participants || [],
  }))

  return {
    userId: user.id,
    contacts,
    commercialRecords,
    catalog,
    missionLines,
    interactions,
    quotes,
    invoices,
    creditNotes,
    invoicePayments,
    invoiceRefunds,
    meetings,
    rules,
  }
}


/**
 * Garantit qu'un contact possède une seule relation commerciale.
 *
 * Cette fonction ne prend aucune décision métier :
 * elle applique uniquement une intention déjà comprise/validée
 * par le moteur HB+.
 *
 * La contrainte UNIQUE (utilisateur_id, contact_id)
 * reste le dernier rempart contre les doublons.
 */
export async function ensureCRMRelationForContact(contactId) {
  const user = await getCRMUser()

  if (contactId == null) {
    throw new Error(
      'Impossible de créer une relation CRM sans contact'
    )
  }

  /*
   * Une relation commerciale représente uniquement
   * le lien durable entre HB+ et un contact.
   *
   * Les données propres à une affaire commerciale
   * (qualification, montant, prestation, prochaine action,
   * NEW...) appartiennent à crm_opportunites.
   */
  const {
    data: existing,
    error: existingError,
  } = await supabase
    .from('crm_relations')
    .select('*')
    .eq('utilisateur_id', user.id)
    .eq('contact_id', contactId)
    .maybeSingle()

  if (existingError) {
    throw existingError
  }

  if (existing?.id) {
    return {
      relation: existing,
      created: false,
    }
  }

  const {
    data,
    error,
  } = await supabase
    .from('crm_relations')
    .insert({
      utilisateur_id: user.id,
      contact_id: contactId,
    })
    .select()
    .single()

  /*
   * Protection contre une éventuelle concurrence :
   * si deux flux tentent de créer la même relation
   * simultanément, la contrainte UNIQUE gagne.
   */
  if (error?.code === '23505') {
    const {
      data: concurrentRelation,
      error: concurrentError,
    } = await supabase
      .from('crm_relations')
      .select('*')
      .eq('utilisateur_id', user.id)
      .eq('contact_id', contactId)
      .single()

    if (concurrentError) {
      throw concurrentError
    }

    return {
      relation: concurrentRelation,
      created: false,
    }
  }

  if (error) throw error

  return {
    relation: data,
    created: true,
  }
}


/**
 * Crée une nouvelle opportunité commerciale pour une relation existante.
 *
 * Une même relation/contact peut posséder plusieurs opportunités.
 * Cette fonction ne duplique jamais le contact ni la relation durable.
 */
export async function createCRMOpportunityWithMissions(
  relationId,
  missions = [],
  {
    qualification = null,
    nextAction = null,
    nextActionAt = null,
    nextActionSource = null,
    markAsNew = false,
  } = {}
) {
  if (relationId == null) {
    throw new Error(
      'Impossible de créer une opportunité sans relation CRM'
    )
  }

  if (!Array.isArray(missions) || !missions.length) {
    throw new Error(
      'Ajoute au moins une prestation avant de créer l’opportunité.'
    )
  }

  const qualificationAutorisee =
    QUALIFICATIONS.some(
      ([key]) => key === qualification
    )

  const qualificationFinale =
    qualificationAutorisee
      ? qualification
      : 'prospecter'

  const {
    data,
    error,
  } = await supabase.rpc(
    'create_crm_opportunity_with_missions',
    {
      p_relation_id:
        relationId,

      p_qualification:
        qualificationFinale,

      p_next_action:
        nextAction != null
          ? String(nextAction).trim() || null
          : null,

      p_next_action_at:
        nextActionAt || null,

      p_next_action_source:
        nextAction
          ? (
              ['manual', 'rule', 'brain'].includes(
                nextActionSource
              )
                ? nextActionSource
                : 'manual'
            )
          : null,

      p_mark_as_new:
        Boolean(markAsNew),

      p_missions:
        missions,
    }
  )

  if (error) throw error

  return data
}


export async function createCRMOpportunity(
  relationId,
  {
    qualification = null,
    amount = null,
    prestation = null,
    serviceId = null,
    nextAction = null,
    nextActionAt = null,
    nextActionSource = null,
    markAsNew = false,
  } = {}
) {
  const user = await getCRMUser()

  if (relationId == null) {
    throw new Error(
      'Impossible de créer une opportunité sans relation CRM'
    )
  }

  const qualificationAutorisee =
    QUALIFICATIONS.some(
      ([key]) => key === qualification
    )

  const qualificationFinale =
    qualificationAutorisee
      ? qualification
      : 'prospecter'

  const maintenant =
    new Date().toISOString()

  const payload = {
    utilisateur_id: user.id,
    relation_id: relationId,
    catalogue_id: serviceId || null,
    prestation:
      prestation != null
        ? String(prestation).trim() || null
        : null,
    montant:
      amount != null
        ? Number(amount)
        : null,
    qualification:
      qualificationFinale,
    prochaine_action:
      nextAction != null
        ? String(nextAction).trim() || null
        : null,
    prochaine_action_at:
      nextActionAt || null,
    prochaine_action_source:
      nextAction
        ? (
            ['manual', 'rule', 'brain'].includes(
              nextActionSource
            )
              ? nextActionSource
              : 'manual'
          )
        : null,
    est_nouveau:
      Boolean(markAsNew),
    nouveau_at:
      markAsNew
        ? maintenant
        : null,
    updated_at:
      maintenant,
  }

  const {
    data,
    error,
  } = await supabase
    .from('crm_opportunites')
    .insert(payload)
    .select()
    .single()

  if (error) throw error

  return data
}

/**
 * Marque un signal commercial NEW comme réellement traité.
 *
 * À appeler uniquement après une interaction commerciale effective
 * (appel enregistré, email enregistré/envoyé, prise de contact tracée, etc.).
 *
 * La date nouveau_at est volontairement conservée :
 * elle représente la date du dernier signal entrant.
 */

/*
 * ============================================================
 * APPEL COMMERCIAL - MUTATION ATOMIQUE
 * ============================================================
 *
 * PostgreSQL assure dans une seule transaction :
 * - ownership ;
 * - verrouillage de l'opportunité ;
 * - création de l'interaction appel ;
 * - traitement du signal NEW.
 *
 * La prochaine action n'est volontairement jamais clôturée ici.
 */
export async function registerCRMCommercialCall(
  recordId,
  summary = ''
) {
  const { data, error } = await supabase.rpc(
    'register_crm_commercial_call',
    {
      p_opportunity_id: recordId,
      p_summary: summary || null,
    }
  )

  if (error) throw error

  return data
}


export async function clearCRMNewFlag(recordId) {
  const user = await getCRMUser()

  const { data, error } = await supabase
    .from('crm_opportunites')
    .update({
      est_nouveau: false,
      updated_at: new Date().toISOString(),
    })
    .eq('id', recordId)
    .eq('utilisateur_id', user.id)
    .select()
    .single()

  if (error) throw error
  return data
}

/**
 * Retire le badge NEW à partir d'un contact HB+.
 *
 * Utilisé notamment par Mon Réseau lorsqu'une vraie prise de contact
 * est enregistrée via "Marquer comme contacté aujourd'hui".
 *
 * Si le contact n'a aucune relation commerciale, aucune erreur :
 * il n'y a simplement rien à modifier.
 */
export async function clearCRMNewFlagForContact(contactId) {
  const user = await getCRMUser()

  const {
    data: relation,
    error: relationError,
  } = await supabase
    .from('crm_relations')
    .select('id')
    .eq('contact_id', contactId)
    .eq('utilisateur_id', user.id)
    .maybeSingle()

  if (relationError) throw relationError
  if (!relation?.id) return []

  const { data, error } = await supabase
    .from('crm_opportunites')
    .update({
      est_nouveau: false,
      updated_at: new Date().toISOString(),
    })
    .eq('relation_id', relation.id)
    .eq('utilisateur_id', user.id)
    .eq('est_nouveau', true)
    .select()

  if (error) throw error
  return data || []
}

async function assertCRMOpportunityCanBePlanned(
  opportunityId,
  userId
) {
  const { data, error } = await supabase
    .from('evenements')
    .select('id, date')
    .eq('utilisateur_id', userId)
    .eq('crm_opportunite_id', opportunityId)
    .not('date', 'is', null)
    .limit(1)

  if (error) throw error

  if (!data?.length) {
    throw new Error(
      'Ajoute d’abord une date de rendez-vous avant de passer cette affaire en Planifié.'
    )
  }

  return true
}


export async function updateCRMQualification(recordId, qualification) {
  const user = await getCRMUser()

  if (qualification === 'planifie') {
    await assertCRMOpportunityCanBePlanned(
      recordId,
      user.id
    )
  }

  const { data, error } = await supabase
    .from('crm_opportunites')
    .update({
      qualification,
      updated_at: new Date().toISOString(),
    })
    .eq('id', recordId)
    .eq('utilisateur_id', user.id)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function updateCRMContact(contactId, changes) {
  const user = await getCRMUser()

  const dbChanges = {}

  if ('firstName' in changes) dbChanges.prenom = changes.firstName
  if ('lastName' in changes) dbChanges.nom = changes.lastName
  if ('email' in changes) dbChanges.email = changes.email
  if ('phone' in changes) dbChanges.telephone = changes.phone
  if ('notes' in changes) dbChanges.notes = changes.notes
  if ('category' in changes) dbChanges.categorie = changes.category

  const { data, error } = await supabase
    .from('contacts')
    .update(dbChanges)
    .eq('id', contactId)
    .eq('utilisateur_id', user.id)
    .select()
    .single()

  if (error) throw error
  return data
}

export async function deleteCRMNote(interactionId) {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError) throw userError
  if (!user) {
    throw new Error('Utilisateur non authentifié.')
  }

  const { data: interaction, error: loadError } =
    await supabase
      .from('crm_interactions')
      .select('id, type')
      .eq('id', interactionId)
      .eq('utilisateur_id', user.id)
      .maybeSingle()

  if (loadError) throw loadError

  if (!interaction) {
    throw new Error('Note introuvable.')
  }

  if (
    String(interaction.type || '').toLowerCase() !==
    'note'
  ) {
    throw new Error(
      'Seules les notes peuvent être supprimées.'
    )
  }

  const { error } = await supabase
    .from('crm_interactions')
    .delete()
    .eq('id', interactionId)
    .eq('utilisateur_id', user.id)
    .eq('type', 'note')

  if (error) throw error

  return true
}


export async function addCRMInteraction(recordId, {
  type = 'note',
  channel = null,
  summary = '',
  sourceType = null,
  sourceId = null,
} = {}) {
  const user = await getCRMUser()

  const {
    data: opportunity,
    error: opportunityError,
  } = await supabase
    .from('crm_opportunites')
    .select('id, relation_id')
    .eq('id', recordId)
    .eq('utilisateur_id', user.id)
    .single()

  if (opportunityError) throw opportunityError

  const { data, error } = await supabase
    .from('crm_interactions')
    .insert({
      utilisateur_id: user.id,
      relation_id: opportunity.relation_id,
      opportunite_id: opportunity.id,
      type,
      canal: channel,
      contenu: summary,
      source_type: sourceType,
      source_id: sourceId,
      interaction_at: new Date().toISOString(),
    })
    .select()
    .single()

  /*
   * Une provenance durable rend l'interaction idempotente.
   * Si la même source est retraitée pour le même dossier,
   * la contrainte UNIQUE gagne et on retourne l'interaction
   * déjà enregistrée au lieu de créer un doublon.
   */
  if (
    error?.code === '23505' &&
    sourceType &&
    sourceId
  ) {
    const {
      data: existingInteraction,
      error: existingError,
    } = await supabase
      .from('crm_interactions')
      .select('*')
      .eq('utilisateur_id', user.id)
      .eq('opportunite_id', opportunity.id)
      .eq('source_type', sourceType)
      .eq('source_id', sourceId)
      .single()

    if (existingError) {
      throw existingError
    }

    return existingInteraction
  }

  if (error) throw error
  return data
}

export async function saveCRMRules(rules) {
  const user = await getCRMUser()

  const [start = '10:00', end = '12:00'] = String(rules.callWindow || '')
    .replace(/\s/g, '')
    .split(/[–-]/)

  const payload = {
    utilisateur_id: user.id,
    delai_relance_devis_jours: Number(rules.quoteDelay || 4),
    max_rendez_vous_jour: Number(rules.maxMeetings || 2),
    fenetre_appel_debut: start || '10:00',
    fenetre_appel_fin: end || '12:00',
    updated_at: new Date().toISOString(),
  }

  const { data: existing, error: existingError } = await supabase
    .from('crm_regles')
    .select('id')
    .eq('utilisateur_id', user.id)
    .maybeSingle()

  if (existingError) throw existingError

  if (existing?.id) {
    const { data, error } = await supabase
      .from('crm_regles')
      .update(payload)
      .eq('id', existing.id)
      .eq('utilisateur_id', user.id)
      .select()
      .single()

    if (error) throw error
    return data
  }

  const { data, error } = await supabase
    .from('crm_regles')
    .insert(payload)
    .select()
    .single()

  if (error) throw error
  return data
}

export function crmSummary(s) {
  const records = s?.commercialRecords || []
  const quotes = s?.quotes || []
  const invoices = s?.invoices || []

  const active = records.filter(
    r => !['archive', 'termine'].includes(r.qualification)
  )

  const count = qualification =>
    records.filter(r => r.qualification === qualification).length

  return {
    active: active.length,
    aContacter: count('prospecter'),
    aRelancer: count('a_relancer'),
    devis: count('devis'),
    planifies: count('planifie'),
    potential: active.reduce((sum, r) => sum + Number(r.amount || 0), 0),
    quoteAmount: quotes
      .filter(q => !['accepted', 'refused'].includes(q.status))
      .reduce((sum, q) => sum + Number(q.totalTtc || 0), 0),
    lateInvoices: invoices.filter(i => i.status === 'late').length,
    revenue: invoices
      .filter(i => i.status === 'paid')
      .reduce((sum, i) => sum + Number(i.totalTtc || 0), 0),
  }
}


/**
 * Met à jour uniquement les propriétés métier fournies
 * d'une opportunité existante.
 */

/*
 * ==========================================================
 * CRM → PLANNING
 * Synchroniser le rendez-vous d'une opportunité commerciale
 * ==========================================================
 *
 * Source temporelle unique :
 * public.evenements
 *
 * Idempotence :
 * - si aucun événement CRM n'existe → création ;
 * - si un événement existe déjà → mise à jour ;
 * - jamais de deuxième événement pour une simple
 *   re-formulation de la même planification.
 *
 * IMPORTANT :
 * eventDate / eventTime représentent la prestation ou
 * le rendez-vous réel.
 *
 * Ils ne doivent jamais provenir d'une échéance de relance.
 */
/**
 * Détecte les événements qui chevauchent un créneau.
 *
 * Lecture seule :
 * - aucune création ;
 * - aucune modification ;
 * - aucune suppression.
 *
 * Un événement sans heure n'est pas considéré comme
 * bloquant pour un créneau horaire précis.
 */
export async function getCalendarConflicts({
  date,
  time,
  durationMinutes = 60,
  excludeEventId = null,
  excludeOpportunityId = null,
} = {}) {
  const user = await getCRMUser()

  if (!date || !time) {
    return []
  }

  const toMinutes = (value) => {
    const normalized =
      String(value || '')
        .trim()
        .slice(0, 5)

    const match =
      normalized.match(
        /^(\d{1,2}):(\d{2})$/
      )

    if (!match) return null

    const hours =
      Number(match[1])

    const minutes =
      Number(match[2])

    if (
      !Number.isFinite(hours) ||
      !Number.isFinite(minutes) ||
      hours < 0 ||
      hours > 23 ||
      minutes < 0 ||
      minutes > 59
    ) {
      return null
    }

    return hours * 60 + minutes
  }

  const requestedStart =
    toMinutes(time)

  if (requestedStart == null) {
    return []
  }

  const requestedDuration =
    Math.max(
      1,
      Number(durationMinutes) || 60
    )

  const requestedEnd =
    requestedStart +
    requestedDuration

  const {
    data,
    error,
  } = await supabase
    .from('evenements')
    .select(
      'id, titre, date, heure, duree_minutes, crm_opportunite_id, source'
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .eq(
      'date',
      date
    )

  if (error) {
    throw error
  }

  return (data || []).filter(
    (event) => {
      if (
        excludeEventId != null &&
        String(event.id) ===
          String(excludeEventId)
      ) {
        return false
      }

      if (
        excludeOpportunityId != null &&
        event.crm_opportunite_id != null &&
        String(
          event.crm_opportunite_id
        ) ===
          String(
            excludeOpportunityId
          )
      ) {
        return false
      }

      const eventStart =
        toMinutes(event.heure)

      if (eventStart == null) {
        return false
      }

      const eventDuration =
        Math.max(
          1,
          Number(
            event.duree_minutes
          ) || 60
        )

      const eventEnd =
        eventStart +
        eventDuration

      return (
        requestedStart < eventEnd &&
        requestedEnd > eventStart
      )
    }
  )
}


/**
 * Applique atomiquement un rendez-vous décidé par Brain.
 *
 * PostgreSQL garantit :
 * - propriété utilisateur ;
 * - création ou mise à jour du rendez-vous CRM ;
 * - sérialisation par opportunité ;
 * - mutation événement + historique Brain dans une seule transaction.
 */
export async function applyCRMBrainMeeting(
  opportunityId,
  {
    date,
    time = null,
    title = null,
    notes = null,
    summary = null,
  } = {}
) {
  if (opportunityId == null) {
    throw new Error(
      'Opportunité CRM introuvable pour le rendez-vous Brain.'
    )
  }

  if (!date) {
    throw new Error(
      'La date du rendez-vous Brain est obligatoire.'
    )
  }

  const { data, error } =
    await supabase.rpc(
      'apply_crm_brain_meeting',
      {
        p_opportunity_id:
          opportunityId,

        p_date:
          date,

        p_time:
          time || null,

        p_title:
          title != null
            ? String(title).trim() || null
            : null,

        p_notes:
          notes != null
            ? String(notes).trim() || null
            : null,

        p_summary:
          summary != null
            ? String(summary).trim() || null
            : null,
      }
    )

  if (error) throw error

  return data
}


export async function syncCRMMeetingForOpportunity(
  opportunityId,
  {
    date = null,
    time = null,
    title = null,
    notes = null,
  } = {}
) {
  const user = await getCRMUser()

  if (opportunityId == null || !date) {
    return null
  }

  const {
    data: opportunity,
    error: opportunityError,
  } = await supabase
    .from('crm_opportunites')
    .select(
      'id, relation_id, prestation, montant'
    )
    .eq('id', opportunityId)
    .eq('utilisateur_id', user.id)
    .maybeSingle()

  if (opportunityError) {
    throw opportunityError
  }

  if (!opportunity?.id) {
    throw new Error(
      'Opportunité CRM introuvable pour le rendez-vous'
    )
  }

  const {
    data: existingEvents,
    error: existingError,
  } = await supabase
    .from('evenements')
    .select('id, date, heure')
    .eq('utilisateur_id', user.id)
    .eq(
      'crm_opportunite_id',
      opportunity.id
    )
    .order('date', {
      ascending: true,
    })
    .order('heure', {
      ascending: true,
    })
    .limit(1)

  if (existingError) {
    throw existingError
  }

  const existing =
    existingEvents?.[0] || null

  const eventTitle =
    String(
      title ||
      opportunity.prestation ||
      'Rendez-vous commercial'
    ).trim()

  const payload = {
    utilisateur_id: user.id,
    crm_opportunite_id:
      opportunity.id,
    titre: eventTitle,
    date,
    heure: time || null,
    duree_minutes: 60,
    tag: 'Rendez-vous',
    sphere: 'pro',
    source: 'crm',
    notes:
      notes != null
        ? String(notes).trim() || null
        : null,
  }

  if (existing?.id) {
    const {
      data,
      error,
    } = await supabase
      .from('evenements')
      .update({
        titre: payload.titre,
        date: payload.date,
        heure: payload.heure,
        tag: payload.tag,
        sphere: payload.sphere,
        source: payload.source,
        notes: payload.notes,
      })
      .eq('id', existing.id)
      .eq('utilisateur_id', user.id)
      .select()
      .single()

    if (error) throw error

    return {
      event: data,
      created: false,
    }
  }

  const {
    data,
    error,
  } = await supabase
    .from('evenements')
    .insert(payload)
    .select()
    .single()

  if (error) throw error

  return {
    event: data,
    created: true,
  }
}


/**
 * Modifie manuellement la date / heure d'un rendez-vous CRM.
 *
 * Source temporelle unique :
 * le rendez-vous reste stocké dans `evenements`.
 * Aucune deuxième date n'est créée dans le CRM.
 */
export async function cancelCRMMeeting(
  opportunityId,
  meetingId
) {
  if (!opportunityId || !meetingId) {
    throw new Error(
      'Opportunité et rendez-vous CRM obligatoires'
    )
  }

  const { data, error } =
    await supabase.rpc(
      'cancel_crm_meeting',
      {
        p_opportunity_id:
          opportunityId,
        p_event_id:
          meetingId,
      }
    )

  if (error) throw error

  return data
}


export async function updateCRMMeeting(
  meetingId,
  {
    date,
    time,
  } = {}
) {
  const user = await getCRMUser()

  if (!meetingId) {
    throw new Error(
      'Rendez-vous CRM introuvable'
    )
  }

  if (!date) {
    throw new Error(
      'La date du rendez-vous est obligatoire'
    )
  }

  const {
    data,
    error,
  } =
    await supabase
      .from('evenements')
      .update({
        date,
        heure:
          time ||
          null,
      })
      .eq(
        'id',
        meetingId
      )
      .eq(
        'utilisateur_id',
        user.id
      )
      .select(
        'id, crm_opportunite_id, titre, date, heure, duree_minutes, tag, notes, source, sphere, meet_link, participants'
      )
      .single()

  if (error) throw error

  return data
}


/**
 * Applique atomiquement une prochaine action décidée par Brain.
 *
 * Invariants garantis côté PostgreSQL :
 * - MANUEL > RÈGLE HB+ > BRAIN ;
 * - mutation + historique dans une seule transaction ;
 * - aucune mutation Brain sans audit trail.
 */

/**
 * Applique atomiquement la mutation principale CRM décidée
 * par Brain depuis la Décharge.
 *
 * PostgreSQL garantit :
 * - propriété utilisateur ;
 * - CREATE ou UPDATE explicite ;
 * - une action explicitement demandée dans la Décharge peut remplacer
 *   une règle HB+ automatique ;
 * - une prochaine action manuelle existante reste protégée ;
 * - mutation + historique Brain dans une seule transaction.
 */
export async function applyCRMBrainDischargeOpportunity(
  {
    operation,
    relationId,
    opportunityId = null,
    qualification = null,
    amount = null,
    prestation = null,
    nextActionTouched = false,
    nextAction = null,
    nextActionAt = null,
    nextActionHasTime = false,
    markAsNew = true,
    summary = null,
  } = {}
) {
  if (!['create', 'update'].includes(operation)) {
    throw new Error(
      'Opération CRM Brain invalide.'
    )
  }

  if (relationId == null) {
    throw new Error(
      'Relation CRM introuvable.'
    )
  }

  if (
    operation === 'update' &&
    opportunityId == null
  ) {
    throw new Error(
      'Opportunité CRM introuvable.'
    )
  }

  const {
    data,
    error,
  } = await supabase.rpc(
    'apply_crm_brain_discharge_opportunity',
    {
      p_operation:
        operation,

      p_relation_id:
        relationId,

      p_opportunity_id:
        opportunityId,

      p_qualification:
        qualification,

      p_amount:
        amount != null
          ? Number(amount)
          : null,

      p_prestation:
        prestation != null
          ? String(prestation).trim() || null
          : null,

      p_next_action_touched:
        nextActionTouched === true,

      p_next_action:
        nextAction != null
          ? String(nextAction).trim() || null
          : null,

      p_next_action_at:
        nextActionAt || null,

      p_next_action_has_time:
        nextActionHasTime === true,

      p_mark_as_new:
        markAsNew === true,

      p_summary:
        summary != null
          ? String(summary).trim() || null
          : null,
    }
  )

  if (error) throw error

  return data
}


export async function applyCRMBrainNextAction(
  opportunityId,
  {
    nextAction = null,
    nextActionAt = null,
    nextActionHasTime = false,
    summary = null,
    forceOverride = false,
  } = {}
) {
  if (opportunityId == null) {
    throw new Error(
      'Dossier commercial introuvable.'
    )
  }

  const {
    data,
    error,
  } = await supabase.rpc(
    'apply_crm_brain_next_action',
    {
      p_opportunity_id:
        opportunityId,

      p_next_action:
        nextAction != null
          ? String(nextAction)
              .trim() || null
          : null,

      p_next_action_at:
        nextActionAt || null,

      p_next_action_has_time:
        nextActionHasTime === true,

      p_summary:
        summary != null
          ? String(summary)
              .trim() || null
          : null,

      p_force_override:
        forceOverride === true,
    }
  )

  if (error) throw error

  return data
}


/**
 * Applique atomiquement une qualification décidée par Brain.
 *
 * PostgreSQL garantit :
 * - propriété utilisateur ;
 * - garde-fou métier pour "planifie" ;
 * - mutation de l'opportunité ;
 * - historisation Brain dans la même transaction.
 */
export async function applyCRMCommercialAgreement(
  opportunityId,
  {
    summary = null,
  } = {}
) {
  if (opportunityId == null) {
    throw new Error(
      'Opportunité CRM obligatoire pour appliquer un accord commercial.'
    )
  }

  const { data, error } =
    await supabase.rpc(
      'apply_crm_commercial_agreement',
      {
        p_opportunity_id:
          opportunityId,

        p_summary:
          summary != null
            ? String(summary).trim() || null
            : null,
      }
    )

  if (error) throw error

  return data
}


export async function applyCRMBrainQualification(
  opportunityId,
  {
    qualification,
    summary = null,
  } = {}
) {
  if (opportunityId == null) {
    throw new Error(
      'Opportunité CRM introuvable pour la qualification Brain.'
    )
  }

  if (!qualification) {
    throw new Error(
      'La qualification Brain est obligatoire.'
    )
  }

  const { data, error } =
    await supabase.rpc(
      'apply_crm_brain_qualification',
      {
        p_opportunity_id:
          opportunityId,

        p_qualification:
          String(qualification).trim(),

        p_summary:
          summary != null
            ? String(summary).trim() || null
            : null,
      }
    )

  if (error) throw error

  return data
}



/*
 * ============================================================
 * RELANCES CRM - MUTATIONS ATOMIQUES
 * ============================================================
 *
 * Ces wrappers ne reconstruisent aucune logique métier côté JS.
 * PostgreSQL reste responsable de :
 * - l'ownership ;
 * - la protection stale state ;
 * - la mutation de prochaine action ;
 * - l'historique atomique.
 */

export async function processCRMFollowupNoAnswer(
  recordId,
  {
    expectedNextAction = null,
    expectedNextActionAt = null,
  } = {}
) {
  const { data, error } = await supabase.rpc(
    'process_crm_followup_no_answer',
    {
      p_opportunity_id: recordId,
      p_expected_next_action:
        expectedNextAction || null,
      p_expected_next_action_at:
        expectedNextActionAt || null,
    }
  )

  if (error) throw error

  return data
}

export async function rescheduleCRMFollowup(
  recordId,
  nextAt,
  {
    expectedNextAction = null,
    expectedNextActionAt = null,
  } = {}
) {
  const { data, error } = await supabase.rpc(
    'reschedule_crm_followup',
    {
      p_opportunity_id: recordId,
      p_next_at: nextAt,
      p_expected_next_action:
        expectedNextAction || null,
      p_expected_next_action_at:
        expectedNextActionAt || null,
    }
  )

  if (error) throw error

  return data
}


export async function updateCRMOpportunity(
  opportunityId,
  changes = {}
) {
  const user = await getCRMUser()

  if (changes.qualification === 'planifie') {
    await assertCRMOpportunityCanBePlanned(
      opportunityId,
      user.id
    )
  }

  const payload = {
    updated_at: new Date().toISOString(),
  }

  /*
   * ==========================================================
   * PRIORITÉ DE LA PROCHAINE ACTION
   * ==========================================================
   *
   * MANUEL > RÈGLE HB+ > BRAIN
   *
   * La protection est appliquée ici, au point d'écriture DB,
   * afin qu'aucun ancien call-site ne puisse la contourner.
   */
  let allowNextActionMutation = true

  const wantsNextActionMutation =
    'nextAction' in changes ||
    'nextActionAt' in changes ||
    'nextActionSource' in changes

  if (
    wantsNextActionMutation &&
    changes.forceNextActionOverride !== true
  ) {
    const {
      data: currentOpportunity,
      error: currentOpportunityError,
    } = await supabase
      .from('crm_opportunites')
      .select(
        'prochaine_action, prochaine_action_source'
      )
      .eq('id', opportunityId)
      .eq('utilisateur_id', user.id)
      .single()

    if (currentOpportunityError) {
      throw currentOpportunityError
    }

    const currentSource =
      currentOpportunity
        ?.prochaine_action_source ||
      null

    const incomingSource =
      ['manual', 'rule', 'brain'].includes(
        changes.nextActionSource
      )
        ? changes.nextActionSource
        : 'manual'

    if (
      currentOpportunity?.prochaine_action &&
      currentSource === 'manual' &&
      incomingSource !== 'manual'
    ) {
      allowNextActionMutation = false
    }

    if (
      currentOpportunity?.prochaine_action &&
      currentSource === 'rule' &&
      incomingSource === 'brain'
    ) {
      allowNextActionMutation = false
    }
  }

  if (
    changes.qualification != null &&
    QUALIFICATIONS.some(
      ([key]) =>
        key === changes.qualification
    )
  ) {
    payload.qualification =
      changes.qualification
  }

  if (changes.amount != null) {
    payload.montant =
      Number(changes.amount)
  }

  if (changes.prestation != null) {
    payload.prestation =
      String(changes.prestation)
        .trim() || null
  }

  if ('serviceId' in changes) {
    payload.catalogue_id =
      changes.serviceId || null
  }

  if (
    allowNextActionMutation &&
    'nextAction' in changes
  ) {
    payload.prochaine_action =
      changes.nextAction != null
        ? String(changes.nextAction)
            .trim() || null
        : null

    /*
     * Provenance de la prochaine action.
     *
     * Toute écriture non classée explicitement reste
     * considérée comme MANUELLE par sécurité.
     */
    payload.prochaine_action_source =
      payload.prochaine_action
        ? (
            ['manual', 'rule', 'brain'].includes(
              changes.nextActionSource
            )
              ? changes.nextActionSource
              : 'manual'
          )
        : null

    /*
     * TYPE MÉTIER DE PROCHAINE ACTION
     *
     * Le chemin générique ne déduit jamais le métier
     * depuis le texte.
     *
     * Lorsqu'une nouvelle action remplace l'ancienne,
     * tout ancien type structuré est donc supprimé.
     * Les workflows dédiés (ex. relance de devis)
     * sont seuls autorisés à poser quote_followup.
     */
    payload.prochaine_action_type = null
  }

  if (
    allowNextActionMutation &&
    'nextActionAt' in changes
  ) {
    payload.prochaine_action_at =
      changes.nextActionAt || null

    if ('nextActionHasTime' in changes) {
      payload.prochaine_action_has_time =
        changes.nextActionAt
          ? changes.nextActionHasTime === true
          : null
    }

    /*
     * PRIORITÉ MANUELLE AU NIVEAU DE L'INFORMATION
     *
     * Modifier manuellement uniquement la date d'une
     * prochaine action issue d'une règle constitue déjà
     * une nouvelle décision de l'utilisatrice.
     *
     * Exemple :
     * règle HB+  -> Relancer le devis le 14 septembre
     * utilisatrice -> Relancer le devis demain
     *
     * Même si le libellé reste identique, la temporalité
     * vient désormais de l'utilisatrice : l'action entière
     * devient donc MANUELLE et ne pourra plus être recalculée
     * par une règle ou par Brain.
     */
    const incomingNextActionSource =
      ['manual', 'rule', 'brain'].includes(
        changes.nextActionSource
      )
        ? changes.nextActionSource
        : 'manual'

    /*
     * Si l'appel efface explicitement la prochaine action,
     * le bloc nextAction ci-dessus a déjà posé :
     *
     * prochaine_action = null
     * prochaine_action_source = null
     * prochaine_action_type = null
     *
     * La présence simultanée de nextActionAt ne doit pas
     * recréer artificiellement une provenance MANUELLE.
     *
     * En revanche, une modification de date seule reste
     * bien une décision manuelle de l'utilisatrice.
     */
    const explicitlyClearingNextAction =
      'nextAction' in changes &&
      payload.prochaine_action == null

    if (
      incomingNextActionSource === 'manual' &&
      !explicitlyClearingNextAction
    ) {
      payload.prochaine_action_source =
        'manual'
    }
  }

  if (changes.markAsNew === true) {
    payload.est_nouveau = true
    payload.nouveau_at =
      new Date().toISOString()
  }

  /*
   * NO-OP RÉEL
   *
   * updated_at ne doit jamais être la seule mutation.
   *
   * Cas typique :
   * - une règle HB+ tente de modifier une prochaine action ;
   * - l'action existante est MANUELLE ;
   * - la priorité MANUEL > RÈGLE bloque la mutation métier.
   *
   * Dans ce cas, aucune écriture DB ne doit avoir lieu :
   * pas de faux updated_at, pas de faux signal de mutation.
   */
  const payloadKeys =
    Object.keys(payload).filter(
      (key) => key !== 'updated_at'
    )

  if (payloadKeys.length === 0) {
    const {
      data: unchangedOpportunity,
      error: unchangedOpportunityError,
    } = await supabase
      .from('crm_opportunites')
      .select('*')
      .eq('id', opportunityId)
      .eq('utilisateur_id', user.id)
      .single()

    if (unchangedOpportunityError) {
      throw unchangedOpportunityError
    }

    return unchangedOpportunity
  }

  const { data, error } =
    await supabase
      .from('crm_opportunites')
      .update(payload)
      .eq('id', opportunityId)
      .eq('utilisateur_id', user.id)
      .select()
      .single()

  if (error) throw error

  return data
}


/**
 * Change le statut durable de la relation.
 *
 * Prospect -> Client se produit dès
 * qu'un devis est réellement accepté.
 */
export async function updateCRMRelationStatus(
  relationId,
  statusRelation
) {
  const user = await getCRMUser()

  if (
    !['prospect', 'client'].includes(
      statusRelation
    )
  ) {
    throw new Error(
      `Statut relation CRM invalide : ${statusRelation}`
    )
  }

  const { data, error } =
    await supabase
      .from('crm_relations')
      .update({
        statut_relation:
          statusRelation,
        updated_at:
          new Date().toISOString(),
      })
      .eq('id', relationId)
      .eq('utilisateur_id', user.id)
      .select()
      .single()

  if (error) throw error

  return data
}


/**
 * Applique l'état documentaire d'un devis
 * à une opportunité.
 *
 * Si aucun objet devis n'existe encore mais qu'un
 * fait documentaire réel arrive ("devis fait",
 * "devis envoyé", "devis accepté"...),
 * on crée une ligne de suivi CRM minimale.
 *
 * Ce n'est PAS la génération d'un PDF de devis.
 */

/**
 * Marque un devis PRÉCIS comme envoyé.
 *
 * Utilisé après confirmation réelle d'envoi SMTP.
 * Ne cible jamais implicitement le dernier devis
 * d'une opportunité.
 */
export async function markCRMQuoteSent(
  quoteId,
  opportunityId
) {
  if (!quoteId) {
    throw new Error(
      'Identifiant du devis manquant'
    )
  }

  if (!opportunityId) {
    throw new Error(
      'Identifiant de l\'opportunité manquant'
    )
  }

  const {
    data,
    error,
  } = await supabase.rpc(
    'mark_crm_quote_sent_and_schedule_followup',
    {
      p_quote_id: quoteId,
      p_opportunity_id: opportunityId,
    }
  )

  if (error) {
    throw error
  }

  return data
}


/**
 * Applique atomiquement un statut de devis décidé par Brain.
 *
 * PostgreSQL garantit :
 * - propriété utilisateur ;
 * - création ou mise à jour du dernier devis du dossier ;
 * - cycle documentaire sent_at / accepted_at / locked_at ;
 * - aucune mutation du pipeline commercial ;
 * - historisation Brain dans la même transaction.
 *
 * Les flux manuels continuent d'utiliser
 * setCRMQuoteStatusForOpportunity().
 */
export async function applyCRMBrainQuoteStatus(
  opportunityId,
  {
    status,
    summary = null,
  } = {}
) {
  if (opportunityId == null) {
    throw new Error(
      'Opportunité CRM introuvable pour le devis Brain.'
    )
  }

  if (!status) {
    throw new Error(
      'Le statut du devis Brain est obligatoire.'
    )
  }

  const { data, error } =
    await supabase.rpc(
      'apply_crm_brain_quote_status',
      {
        p_opportunity_id:
          opportunityId,

        p_status:
          String(status).trim(),

        p_summary:
          summary != null
            ? String(summary).trim() || null
            : null,
      }
    )

  if (error) throw error

  return data
}


export async function scheduleCRMBrainSentQuoteFollowup(
  opportunityId,
  quoteId
) {
  if (opportunityId == null) {
    throw new Error(
      'Opportunité CRM introuvable pour la relance automatique du devis.'
    )
  }

  if (quoteId == null) {
    throw new Error(
      'Devis CRM introuvable pour la relance automatique.'
    )
  }

  const { data, error } =
    await supabase.rpc(
      'schedule_crm_brain_sent_quote_followup',
      {
        p_opportunity_id:
          opportunityId,

        p_quote_id:
          quoteId,
      }
    )

  if (error) throw error

  return data
}


export async function setCRMQuoteStatusForOpportunity(
  opportunityId,
  status
) {
  const user = await getCRMUser()

  const allowed = new Set([
    'draft',
    'sent',
    'accepted',
    'refused',
    'expired',
  ])

  if (!allowed.has(status)) {
    throw new Error(
      `Statut devis invalide : ${status}`
    )
  }

  const {
    data: opportunity,
    error: opportunityError,
  } = await supabase
    .from('crm_opportunites')
    .select(
      'id, relation_id, catalogue_id, prestation, montant'
    )
    .eq('id', opportunityId)
    .eq('utilisateur_id', user.id)
    .single()

  if (opportunityError) {
    throw opportunityError
  }

  const {
    data: existing,
    error: existingError,
  } = await supabase
    .from('crm_devis')
    .select('*')
    .eq(
      'opportunite_id',
      opportunityId
    )
    .eq('utilisateur_id', user.id)
    .order(
      'updated_at',
      { ascending: false }
    )
    .limit(1)
    .maybeSingle()

  if (existingError) {
    throw existingError
  }

  const now =
    new Date().toISOString()

  const patch = {
    statut: status,
    updated_at: now,
  }

  /*
   * Le montant commercial de l'opportunité est
   * la meilleure information connue pour ce devis.
   *
   * On ne fabrique pas de TVA :
   * on renseigne uniquement le total suivi afin
   * que le CRM n'affiche pas artificiellement 0 €.
   *
   * Cela permet aussi de réparer un ancien devis
   * de suivi créé avant cette règle.
   */
  if (
    opportunity.montant != null &&
    Number(opportunity.montant) > 0 &&
    Number(existing?.montant_ttc || 0) <= 0
  ) {
    patch.montant_ttc =
      Number(opportunity.montant)
  }

  /*
   * On conserve les traces réelles :
   * sent_at = première preuve d'envoi.
   * accepted_at = première preuve d'acceptation.
   */
  if (
    status === 'sent' &&
    !existing?.sent_at
  ) {
    patch.sent_at = now
  }

  if (
    status === 'accepted'
  ) {
    /*
     * Accepté = document définitivement figé.
     */
    patch.locked_at =
      existing?.locked_at || now

    if (!existing?.accepted_at) {
      patch.accepted_at = now
    }

    /*
     * Un devis accepté implique qu'il
     * a nécessairement été transmis au client.
     */
    if (!existing?.sent_at) {
      patch.sent_at = now
    }
  }

  /*
   * Cycle de verrouillage du devis.
   *
   * draft / sent :
   * le devis reste modifiable.
   *
   * accepted / refused / expired :
   * le document est définitivement figé.
   */
  if (
    status === 'refused' ||
    status === 'expired'
  ) {
    patch.locked_at =
      existing?.locked_at || now
  }

  if (
    status === 'draft' ||
    status === 'sent'
  ) {
    patch.locked_at = null
  }

  if (existing?.id) {
    const {
      data,
      error,
    } = await supabase
      .from('crm_devis')
      .update(patch)
      .eq('id', existing.id)
      .eq(
        'utilisateur_id',
        user.id
      )
      .select()
      .single()

    if (error) throw error

    return {
      quote: data,
      created: false,
    }
  }

  /*
   * Ligne de SUIVI documentaire minimale.
   *
   * On ne fabrique pas de numéro de devis,
   * de TVA ou de montant fiscal à partir
   * d'une simple phrase de Décharge.
   */
  const {
    data,
    error,
  } = await supabase
    .from('crm_devis')
    .insert({
      utilisateur_id:
        user.id,

      relation_id:
        opportunity.relation_id,

      opportunite_id:
        opportunity.id,

      catalogue_id:
        opportunity.catalogue_id ||
        null,

      libelle:
        opportunity.prestation ||
        null,

      montant_ttc:
        opportunity.montant != null
          ? Number(opportunity.montant)
          : 0,

      statut:
        status,

      sent_at:
        status === 'sent' ||
        status === 'accepted'
          ? now
          : null,

      accepted_at:
        status === 'accepted'
          ? now
          : null,
    })
    .select()
    .single()

  if (error) throw error

  return {
    quote: data,
    created: true,
  }
}


/**
 * Applique l'état documentaire d'une facture
 * à une opportunité commerciale.
 *
 * Une facture est rattachée à l'opportunité
 * par le devis :
 *
 * opportunité -> devis -> facture
 *
 * Ce helper suit un état documentaire.
 * Il ne génère PAS une vraie facture comptable.
 */
/**
 * Applique atomiquement un statut de facture décidé par Brain.
 *
 * PostgreSQL garantit :
 * - propriété utilisateur ;
 * - devis existant obligatoire ;
 * - création ou mise à jour de la dernière facture liée ;
 * - conservation des premières preuves sent_at / paid_at ;
 * - historisation Brain dans la même transaction.
 *
 * Les flux manuels continuent d'utiliser
 * setCRMInvoiceStatusForOpportunity().
 */
export async function applyCRMBrainInvoiceStatus(
  opportunityId,
  {
    status,
    summary = null,
  } = {}
) {
  if (opportunityId == null) {
    throw new Error(
      'Opportunité CRM introuvable pour la facture Brain.'
    )
  }

  if (!status) {
    throw new Error(
      'Le statut de facture Brain est obligatoire.'
    )
  }

  const { data, error } =
    await supabase.rpc(
      'apply_crm_brain_invoice_status',
      {
        p_opportunity_id:
          opportunityId,

        p_status:
          String(status).trim(),

        p_summary:
          summary != null
            ? String(summary).trim() || null
            : null,
      }
    )

  if (error) throw error

  return data
}


export async function setCRMInvoiceStatusForOpportunity(
  opportunityId,
  status
) {
  const user = await getCRMUser()

  const allowed = new Set([
    'draft',
    'sent',
    'paid',
    'late',
    'cancelled',
  ])

  if (!allowed.has(status)) {
    throw new Error(
      `Statut facture invalide : ${status}`
    )
  }

  const {
    data: opportunity,
    error: opportunityError,
  } = await supabase
    .from('crm_opportunites')
    .select(
      'id, relation_id, catalogue_id, prestation, montant, qualification'
    )
    .eq('id', opportunityId)
    .eq('utilisateur_id', user.id)
    .single()

  if (opportunityError) {
    throw opportunityError
  }

  /*
   * La facture doit rester liée à l'affaire
   * commerciale via son devis.
   *
   * On ne fabrique pas silencieusement
   * un devis accepté s'il n'existe pas.
   */
  const {
    data: quote,
    error: quoteError,
  } = await supabase
    .from('crm_devis')
    .select('*')
    .eq(
      'opportunite_id',
      opportunityId
    )
    .eq('utilisateur_id', user.id)
    .order(
      'updated_at',
      { ascending: false }
    )
    .limit(1)
    .maybeSingle()

  if (quoteError) {
    throw quoteError
  }

  if (!quote?.id) {
    throw new Error(
      'Impossible de suivre une facture sans devis lié à cette opportunité'
    )
  }

  const {
    data: existing,
    error: existingError,
  } = await supabase
    .from('crm_factures')
    .select('*')
    .eq(
      'devis_id',
      quote.id
    )
    .eq('utilisateur_id', user.id)
    .order(
      'updated_at',
      { ascending: false }
    )
    .limit(1)
    .maybeSingle()

  if (existingError) {
    throw existingError
  }

  const now =
    new Date().toISOString()

  const today =
    now.slice(0, 10)

  const bestAmount =
    Number(
      quote.montant_ttc ||
      opportunity.montant ||
      0
    )

  const patch = {
    statut: status,
    updated_at: now,
  }

  /*
   * On renseigne le montant de suivi avec
   * la meilleure information connue.
   */
  if (
    bestAmount > 0 &&
    Number(existing?.montant_ttc || 0) <= 0
  ) {
    patch.montant_ttc =
      bestAmount
  }

  /*
   * Une facture émise / envoyée conserve
   * la première preuve d'émission.
   */
  if (
    status === 'sent'
  ) {
    if (!existing?.sent_at) {
      patch.sent_at = now
    }

    if (!existing?.date_emission) {
      patch.date_emission = today
    }
  }

  /*
   * Une facture payée implique qu'elle
   * a nécessairement été émise auparavant.
   */
  if (
    status === 'paid'
  ) {
    if (!existing?.paid_at) {
      patch.paid_at = now
    }

    if (!existing?.sent_at) {
      patch.sent_at = now
    }

    if (!existing?.date_emission) {
      patch.date_emission = today
    }
  }

  if (existing?.id) {
    const {
      data,
      error,
    } = await supabase
      .from('crm_factures')
      .update(patch)
      .eq('id', existing.id)
      .eq(
        'utilisateur_id',
        user.id
      )
      .select()
      .single()

    if (error) throw error

    return {
      invoice: data,
      created: false,
      opportunity,
      quote,
    }
  }

  /*
   * Ligne de suivi documentaire minimale.
   *
   * Aucun numéro fiscal n'est inventé.
   * Aucun montant HT / TVA n'est déduit
   * artificiellement d'une phrase Brain.
   */
  const {
    data,
    error,
  } = await supabase
    .from('crm_factures')
    .insert({
      utilisateur_id:
        user.id,

      relation_id:
        opportunity.relation_id,

      devis_id:
        quote.id,

      catalogue_id:
        opportunity.catalogue_id ||
        quote.catalogue_id ||
        null,

      libelle:
        opportunity.prestation ||
        quote.libelle ||
        null,

      montant_ttc:
        bestAmount,

      statut:
        status,

      date_emission:
        status === 'sent' ||
        status === 'paid'
          ? today
          : null,

      sent_at:
        status === 'sent' ||
        status === 'paid'
          ? now
          : null,

      paid_at:
        status === 'paid'
          ? now
          : null,
    })
    .select()
    .single()

  if (error) throw error

  return {
    invoice: data,
    created: true,
    opportunity,
    quote,
  }
}


/*
 * ============================================================
 * MISSIONS COMMERCIALES
 * ============================================================
 *
 * Une mission est une ligne commerciale persistée sur
 * l'opportunité.
 *
 * Le catalogue sert uniquement de source au moment de la
 * sélection. Les valeurs enregistrées ici sont des snapshots.
 */

export async function replaceCRMOpportunityMissions(
  opportunityId,
  missions = []
) {
  if (!opportunityId) {
    throw new Error(
      'Dossier commercial introuvable.'
    )
  }

  const normalizedMissions =
    Array.isArray(missions)
      ? missions
      : []

  const {
    data,
    error,
  } = await supabase.rpc(
    'replace_crm_opportunity_missions',
    {
      p_opportunity_id:
        opportunityId,

      p_missions:
        normalizedMissions,
    }
  )

  if (error) throw error

  return {
    missions:
      normalizedMissions,

    totalHT:
      Number(
        data?.totalHT || 0
      ),

    missionCount:
      Number(
        data?.missionCount || 0
      ),
  }
}



/*
 * ============================================================
 * MISSIONS COMMERCIALES
 * ============================================================
 *
 * Une mission est une ligne commerciale persistée sur
 * l'opportunité.
 *
 * Le catalogue sert de source au moment de la sélection.
 * Les valeurs enregistrées ici sont des snapshots.
 */


/*
 * ============================================================
 * ACTIONS COMMERCIALES
 * ============================================================
 *
 * crm_actions est la source de vérité des actions commerciales
 * persistantes rattachées à une opportunité.
 *
 * IMPORTANT :
 * - plusieurs actions peuvent coexister sur une opportunité ;
 * - cette fonction NE modifie PAS prochaine_action ;
 * - l'idempotence est garantie côté PostgreSQL lorsqu'une
 *   idempotencyKey est fournie.
 */

export async function createCRMAction(
  {
    opportunityId,
    title,
    dueAt = null,
    hasTime = false,
    source = 'manual',
    actionType = null,
    sourceType = null,
    sourceId = null,
    idempotencyKey = null,
    metadata = {},
  } = {}
) {
  if (opportunityId == null) {
    throw new Error(
      'Opportunité CRM introuvable pour créer l’action.'
    )
  }

  const normalizedTitle =
    String(title || '')
      .trim()

  if (!normalizedTitle) {
    throw new Error(
      'Titre de l’action CRM manquant.'
    )
  }

  const normalizedSource =
    String(source || 'manual')
      .trim()

  if (
    ![
      'manual',
      'rule',
      'brain',
    ].includes(normalizedSource)
  ) {
    throw new Error(
      'Source de l’action CRM invalide.'
    )
  }

  if (
    hasTime === true &&
    !dueAt
  ) {
    throw new Error(
      'Une action CRM avec une heure doit avoir une échéance.'
    )
  }

  const normalizedMetadata =
    metadata &&
    typeof metadata === 'object' &&
    !Array.isArray(metadata)
      ? metadata
      : {}

  const {
    data,
    error,
  } = await supabase.rpc(
    'create_crm_action_idempotent',
    {
      p_opportunity_id:
        opportunityId,

      p_title:
        normalizedTitle,

      p_due_at:
        dueAt || null,

      p_has_time:
        hasTime === true,

      p_source:
        normalizedSource,

      p_action_type:
        actionType != null
          ? String(actionType).trim() || null
          : null,

      p_source_type:
        sourceType != null
          ? String(sourceType).trim() || null
          : null,

      p_source_id:
        sourceId != null
          ? String(sourceId).trim() || null
          : null,

      p_idempotency_key:
        idempotencyKey != null
          ? String(idempotencyKey).trim() || null
          : null,

      p_metadata:
        normalizedMetadata,
    }
  )

  if (error) throw error

  if (!data?.action?.id) {
    throw new Error(
      'L’action CRM créée n’a pas été retournée par le serveur.'
    )
  }

  return {
    action:
      data.action,

    applied:
      data.applied === true,

    reason:
      data.reason || null,
  }
}


/*
 * ============================================================
 * CYCLE DE VIE D'UNE ACTION COMMERCIALE
 * ============================================================
 *
 * Clôture atomiquement une crm_action existante.
 *
 * Contrat :
 * - pending -> done
 * - pending -> cancelled
 * - un rejeu exact est idempotent ;
 * - une transition contradictoire est refusée côté PostgreSQL ;
 * - cette fonction NE modifie PAS prochaine_action ;
 * - cette fonction NE déclenche PAS Brain.
 */
export async function transitionCRMActionStatus(
  actionId,
  status
) {
  if (actionId == null) {
    throw new Error(
      'Action CRM introuvable.'
    )
  }

  const normalizedStatus =
    String(status || '')
      .trim()

  if (
    ![
      'done',
      'cancelled',
    ].includes(normalizedStatus)
  ) {
    throw new Error(
      'Statut de clôture de l’action CRM invalide.'
    )
  }

  const {
    data,
    error,
  } = await supabase.rpc(
    'transition_crm_action_status',
    {
      p_action_id: actionId,
      p_status: normalizedStatus,
    }
  )

  if (error) throw error

  if (!data?.action?.id) {
    throw new Error(
      'L’action CRM mise à jour n’a pas été retournée par le serveur.'
    )
  }

  return {
    action: data.action,
    applied:
      data.applied === true,
    reason:
      data.reason || null,
  }
}

