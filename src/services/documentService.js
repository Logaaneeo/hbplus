import { supabase } from './supabase/client.js'
import { loadActivitySettings } from './activitySettingsService.js'
import {
  buildSellerSnapshot,
  buildClientSnapshot,
} from './documentSnapshotService.js'


async function getDocumentUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error) throw error

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté'
    )
  }

  return user
}


function roundMoney(value) {
  return Math.round(
    (Number(value || 0) + Number.EPSILON) * 100
  ) / 100
}


function cleanText(value) {
  return String(value || '').trim()
}


function addDays(date, days) {
  const result =
    new Date(date)

  result.setDate(
    result.getDate() +
    Number(days || 0)
  )

  return result
}


function toDateString(date) {
  return new Date(date)
    .toISOString()
    .slice(0, 10)
}




function buildConditionsSnapshot(
  settings
) {
  return {
    validite_devis_jours:
      Number(
        settings
          .validite_devis_jours ??
        30
      ),

    delai_paiement_jours:
      Number(
        settings
          .delai_paiement_jours ??
        30
      ),

    conditions_paiement:
      cleanText(
        settings
          .conditions_paiement
      ),

    mention_escompte:
      cleanText(
        settings.mention_escompte
      ),
  }
}


function buildMentionsSnapshot(
  settings
) {
  const mentions = []

  /*
   * Cette mention n'est ajoutée que lorsque
   * l'utilisateur a enregistré ce régime.
   */
  if (
    settings.regime_tva ===
    'franchise_base'
  ) {
    mentions.push(
      'TVA non applicable, art. 293 B du CGI'
    )
  }

  return mentions
}


/**
 * Détermine la TVA réellement utilisable.
 *
 * Le montant commercial de l'opportunité ne
 * participe jamais à ce calcul.
 */
function resolveTaxRate(
  settings,
  catalogueItem
) {
  if (
    settings.regime_tva ===
    'franchise_base'
  ) {
    return 0
  }

  if (
    settings.regime_tva ===
    'assujetti'
  ) {
    const rate =
      Number(
        catalogueItem?.taux_tva
      )

    return Number.isFinite(rate)
      ? Math.max(0, rate)
      : 0
  }

  /*
   * Pour "exonere" ou "autre", HB+ ne
   * fabrique pas de fondement fiscal.
   * TVA à 0 dans le brouillon.
   */
  return 0
}


/**
 * Génère / enrichit un vrai brouillon de devis
 * à partir d'une opportunité CRM.
 *
 * RÈGLE :
 * - catalogue lié = prix HT fiable
 * - pas de catalogue = aucun prix fiscal inventé
 * - opportunity.montant reste une donnée
 *   commerciale uniquement
 */
export async function createQuoteDraftFromOpportunity(
  opportunityId
) {
  const user =
    await getDocumentUser()

  if (!opportunityId) {
    throw new Error(
      'Opportunité manquante'
    )
  }

  const {
    data: opportunity,
    error: opportunityError,
  } = await supabase
    .from('crm_opportunites')
    .select(
      [
        'id',
        'relation_id',
        'montant',
        'qualification',
      ].join(',')
    )
    .eq(
      'id',
      opportunityId
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (opportunityError) {
    throw opportunityError
  }

  /*
   * Les missions du dossier sont la source
   * de vérité lors de la préparation du devis.
   */
  const {
    data: missionRows,
    error: missionRowsError,
  } = await supabase
    .from('crm_opportunite_lignes')
    .select(
      [
        'id',
        'catalogue_id',
        'position',
        'reference',
        'nom',
        'description',
        'quantite',
        'unite',
        'prix_unitaire_ht',
        'taux_tva',
      ].join(',')
    )
    .eq(
      'opportunite_id',
      opportunity.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .order(
      'position',
      { ascending: true }
    )
    .order(
      'id',
      { ascending: true }
    )

  if (missionRowsError) {
    throw missionRowsError
  }

  const missions =
    missionRows || []

  const invalidMission =
    missions.find(
      mission =>
        !cleanText(mission.reference) ||
        !cleanText(mission.nom) ||
        !Number.isFinite(
          Number(mission.quantite)
        ) ||
        Number(mission.quantite) <= 0 ||
        !Number.isFinite(
          Number(mission.prix_unitaire_ht)
        ) ||
        Number(mission.prix_unitaire_ht) < 0
    )

  if (invalidMission) {
    throw new Error(
      'Une mission du dossier est incomplète. Vérifie sa référence, sa quantité et son prix avant de préparer le devis.'
    )
  }

  const {
    data: relation,
    error: relationError,
  } = await supabase
    .from('crm_relations')
    .select(
      'id, contact_id'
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

  if (relationError) {
    throw relationError
  }

  if (!relation?.contact_id) {
    throw new Error(
      'Cette opportunité ne possède aucun contact'
    )
  }

  const {
    data: contact,
    error: contactError,
  } = await supabase
    .from('contacts')
    .select(
      'id, prenom, nom, categorie, email, telephone'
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

  if (contactError) {
    throw contactError
  }

  const settings =
    await loadActivitySettings()

  if (
    !cleanText(
      settings.nom_commercial
    ) &&
    !cleanText(
      settings.raison_sociale
    )
  ) {
    throw new Error(
      'Renseigne d’abord le nom de ton activité dans Réglages → Mon activité'
    )
  }

  const today =
    new Date()

  const validityDays =
    Math.max(
      0,
      Number(
        settings.validite_devis_jours ??
        30
      )
    )

  const expirationDate =
    toDateString(
      addDays(
        today,
        validityDays
      )
    )

  const sellerSnapshot =
    buildSellerSnapshot(
      settings
    )

  const clientSnapshot =
    buildClientSnapshot(
      contact
    )

  const conditionsSnapshot =
    buildConditionsSnapshot(
      settings
    )

  const mentionsSnapshot =
    buildMentionsSnapshot(
      settings
    )

  const operationCategory =
    settings.categorie_operation_defaut ||
    'services'

  /*
   * Une mission = une ligne de devis.
   * La référence est conservée séparément
   * dans metadata.reference.
   */
  const calculatedLines =
    missions.map(
      (mission, index) => {
        const reference =
          cleanText(
            mission.reference
          ).toUpperCase()

        const name =
          cleanText(
            mission.nom
          )

        const detail =
          cleanText(
            mission.description
          )

        return {
          utilisateur_id:
            user.id,

          catalogue_id:
            mission.catalogue_id ||
            null,

          position:
            index + 1,

          ...calculateQuoteLine({
            catalogue_id:
              mission.catalogue_id ||
              null,

            description:
              detail ||
              name ||
              reference,

            quantite:
              Number(
                mission.quantite
              ),

            unite:
              cleanText(
                mission.unite
              ) ||
              null,

            prix_unitaire_ht:
              Number(
                mission.prix_unitaire_ht
              ),

            taux_tva:
              Number(
                mission.taux_tva || 0
              ),

            remise_ht:
              0,

            metadata: {
              source:
                'opportunity_mission',

              mission_id:
                mission.id,

              reference,

              nom:
                name,

              description:
                detail,
            },
          }),
        }
      }
    )

  const amountHT =
    roundMoney(
      calculatedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_ht || 0
          ),
        0
      )
    )

  const amountVAT =
    roundMoney(
      calculatedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_tva || 0
          ),
        0
      )
    )

  const amountTTC =
    roundMoney(
      calculatedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_ttc || 0
          ),
        0
      )
    )

  const uniqueTaxRates =
    [
      ...new Set(
        calculatedLines.map(
          line =>
            Number(
              line.taux_tva || 0
            )
        )
      ),
    ]

  const headerTaxRate =
    uniqueTaxRates.length === 1
      ? uniqueTaxRates[0]
      : 0

  /*
   * Seul un brouillon peut être repris.
   * Un devis sorti du statut draft
   * n'est jamais écrasé ici.
   */
  const {
    data: existingDraft,
    error: existingDraftError,
  } = await supabase
    .from('crm_devis')
    .select('*')
    .eq(
      'opportunite_id',
      opportunity.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .eq(
      'statut',
      'draft'
    )
    .order(
      'updated_at',
      { ascending: false }
    )
    .limit(1)
    .maybeSingle()

  if (existingDraftError) {
    throw existingDraftError
  }

  const now =
    new Date().toISOString()

  /*
   * Mission = quelles prestations sont vendues.
   * Devis = comment elles sont chiffrées.
   *
   * Si un brouillon existe déjà :
   *
   * - prestation toujours sélectionnée :
   *   on conserve son chiffrage du devis ;
   *
   * - nouvelle Mission :
   *   on crée sa ligne depuis le snapshot Mission ;
   *
   * - Mission supprimée :
   *   sa ligne catalogue disparaît ;
   *
   * - ligne libre :
   *   elle reste indépendante de Mission.
   */
  let effectiveLines =
    calculatedLines

  if (existingDraft?.id) {
    const {
      data: existingLineRows,
      error: existingLineRowsError,
    } = await supabase
      .from('crm_devis_lignes')
      .select('*')
      .eq(
        'devis_id',
        existingDraft.id
      )
      .eq(
        'utilisateur_id',
        user.id
      )
      .order(
        'position',
        { ascending: true }
      )
      .order(
        'id',
        { ascending: true }
      )

    if (existingLineRowsError) {
      throw existingLineRowsError
    }

    const existingLines =
      existingLineRows || []

    const existingByCatalogId =
      new Map()

    existingLines.forEach(line => {
      const catalogId =
        Number(line.catalogue_id)

      if (
        Number.isFinite(catalogId) &&
        catalogId > 0 &&
        !existingByCatalogId.has(
          catalogId
        )
      ) {
        existingByCatalogId.set(
          catalogId,
          line
        )
      }
    })

    const synchronizedMissionLines =
      calculatedLines.map(
        missionLine => {
          const catalogId =
            Number(
              missionLine.catalogue_id
            )

          const existingLine =
            existingByCatalogId.get(
              catalogId
            )

          if (!existingLine) {
            return missionLine
          }

          /*
           * Le produit reste sélectionné :
           * on garde quantité, prix, TVA,
           * remise et montants du devis.
           */
          return {
            ...existingLine,

            catalogue_id:
              missionLine.catalogue_id,

            metadata: {
              ...(
                existingLine.metadata ||
                {}
              ),

              source:
                'opportunity_mission',

              mission_id:
                missionLine.metadata
                  ?.mission_id ||
                null,

              reference:
                missionLine.metadata
                  ?.reference ||
                existingLine.metadata
                  ?.reference ||
                '',

              nom:
                missionLine.metadata
                  ?.nom ||
                existingLine.metadata
                  ?.nom ||
                '',

              description:
                missionLine.metadata
                  ?.description ||
                existingLine.metadata
                  ?.description ||
                '',
            },
          }
        }
      )

    const manualLines =
      existingLines.filter(line => {
        const catalogId =
          Number(line.catalogue_id)

        return !(
          Number.isFinite(catalogId) &&
          catalogId > 0
        )
      })

    effectiveLines = [
      ...synchronizedMissionLines,
      ...manualLines,
    ].map(
      (line, index) => ({
        ...line,

        position:
          index + 1,
      })
    )
  }

  const effectiveAmountHT =
    roundMoney(
      effectiveLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_ht || 0
          ),
        0
      )
    )

  const effectiveAmountVAT =
    roundMoney(
      effectiveLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_tva || 0
          ),
        0
      )
    )

  const effectiveAmountTTC =
    roundMoney(
      effectiveLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_ttc || 0
          ),
        0
      )
    )

  const effectiveTaxRates =
    [
      ...new Set(
        effectiveLines.map(
          line =>
            Number(
              line.taux_tva || 0
            )
        )
      ),
    ]

  const effectiveHeaderTaxRate =
    effectiveTaxRates.length === 1
      ? effectiveTaxRates[0]
      : 0

  const quotePayload = {
    utilisateur_id:
      user.id,

    relation_id:
      opportunity.relation_id,

    opportunite_id:
      opportunity.id,

    catalogue_id:
      missions.length === 1
        ? missions[0].catalogue_id || null
        : null,

    numero:
      existingDraft?.numero ||
      null,

    libelle:
      missions.length === 1
        ? (
            cleanText(
              missions[0].nom
            ) ||
            cleanText(
              missions[0].reference
            ) ||
            'Prestation'
          )
        : missions.length > 1
          ? `${missions.length} prestations`
          : 'Devis à préparer',

    montant_ht:
      effectiveAmountHT,

    taux_tva:
      effectiveHeaderTaxRate,

    total_tva:
      effectiveAmountVAT,

    montant_ttc:
      effectiveAmountTTC,

    statut:
      'draft',

    date_emission:
      null,

    date_echeance:
      expirationDate,

    vendeur_snapshot:
      sellerSnapshot,

    client_snapshot:
      clientSnapshot,

    conditions_snapshot:
      conditionsSnapshot,

    mentions_snapshot:
      mentionsSnapshot,

    categorie_operation:
      operationCategory,

    generated_at:
      now,

    locked_at:
      null,

    metadata: {
      source:
        'opportunity_missions',

      opportunity_id:
        opportunity.id,

      mission_count:
        missions.length,

      montant_commercial:
        opportunity.montant != null
          ? Number(
              opportunity.montant
            )
          : null,

      montant_commercial_utilise_pour_calcul:
        false,

      mission_snapshot_used:
        true,
    },

    updated_at:
      now,
  }

  let quote

  if (existingDraft?.id) {
    const {
      data,
      error,
    } = await supabase
      .from('crm_devis')
      .update(
        quotePayload
      )
      .eq(
        'id',
        existingDraft.id
      )
      .eq(
        'utilisateur_id',
        user.id
      )
      .select()
      .single()

    if (error) throw error

    quote = data
  } else {
    const {
      data,
      error,
    } = await supabase
      .from('crm_devis')
      .insert(
        quotePayload
      )
      .select()
      .single()

    if (error) throw error

    quote = data
  }

  const linePayloads =
    effectiveLines.map(
      line => {
        const {
          id: _lineId,
          created_at: _lineCreatedAt,
          ...persistableLine
        } = line

        return {
          ...persistableLine,

          utilisateur_id:
            user.id,

          devis_id:
            quote.id,

          updated_at:
            now,
        }
      }
    )

  const {
    error: deleteLinesError,
  } = await supabase
    .from('crm_devis_lignes')
    .delete()
    .eq(
      'devis_id',
      quote.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )

  if (deleteLinesError) {
    throw deleteLinesError
  }

  let insertedLines =
    []

  if (linePayloads.length) {
    const {
      data,
      error: linesError,
    } = await supabase
      .from('crm_devis_lignes')
      .insert(
        linePayloads
      )
      .select()

    if (linesError) {
      throw linesError
    }

    insertedLines =
      data || []
  }

  return {
    quote,

    lines:
      insertedLines || [],

    opportunity,
    contact,

    catalogueItem:
      null,

    missions,

    pricing: {
      source:
        'opportunity_missions',

      montant_ht:
        effectiveAmountHT,

      total_tva:
        effectiveAmountVAT,

      montant_ttc:
        effectiveAmountTTC,

      taux_tva:
        effectiveHeaderTaxRate,
    },
  }
}


/**
 * Charge un devis complet uniquement lorsque
 * l'utilisateur souhaite l'ouvrir.
 *
 * On évite ainsi de charger toutes les lignes
 * documentaires dans loadCRM().
 */
export async function loadQuoteDocument(
  quoteId
) {
  const user =
    await getDocumentUser()

  if (!quoteId) {
    throw new Error(
      'Devis manquant'
    )
  }

  const [
    quoteResult,
    linesResult,
  ] = await Promise.all([
    supabase
      .from('crm_devis')
      .select('*')
      .eq('id', quoteId)
      .eq(
        'utilisateur_id',
        user.id
      )
      .single(),

    supabase
      .from('crm_devis_lignes')
      .select('*')
      .eq('devis_id', quoteId)
      .eq(
        'utilisateur_id',
        user.id
      )
      .order(
        'position',
        { ascending: true }
      ),
  ])

  if (quoteResult.error) {
    throw quoteResult.error
  }

  if (linesResult.error) {
    throw linesResult.error
  }

  return {
    quote: quoteResult.data,
    lines: linesResult.data || [],
  }
}


/**
 * Recalcule une ligne de devis.
 *
 * Tous les calculs monétaires restent
 * centralisés dans le moteur documentaire.
 */
function calculateQuoteLine({
  description,
  quantite = 1,
  unite = null,
  prix_unitaire_ht = 0,
  taux_tva = 0,
  remise_ht = 0,
  catalogue_id = null,
  metadata = {},
} = {}) {
  const quantity =
    Math.max(
      0.01,
      Number(quantite || 1)
    )

  const unitPrice =
    Math.max(
      0,
      roundMoney(
        prix_unitaire_ht
      )
    )

  const discount =
    Math.max(
      0,
      roundMoney(
        remise_ht
      )
    )

  const taxRate =
    Math.max(
      0,
      Number(taux_tva || 0)
    )

  const grossHT =
    roundMoney(
      quantity *
      unitPrice
    )

  const amountHT =
    roundMoney(
      Math.max(
        0,
        grossHT -
        discount
      )
    )

  const amountVAT =
    roundMoney(
      amountHT *
      taxRate /
      100
    )

  const amountTTC =
    roundMoney(
      amountHT +
      amountVAT
    )

  return {
    catalogue_id:
      catalogue_id || null,

    description:
      cleanText(description) ||
      'Prestation',

    quantite:
      quantity,

    unite:
      cleanText(unite) ||
      null,

    prix_unitaire_ht:
      unitPrice,

    taux_tva:
      taxRate,

    remise_ht:
      discount,

    montant_ht:
      amountHT,

    montant_tva:
      amountVAT,

    montant_ttc:
      amountTTC,

    metadata:
      metadata &&
      typeof metadata === 'object'
        ? metadata
        : {},
  }
}


/**
 * Sauvegarde un brouillon de devis.
 *
 * Un devis qui n'est plus en draft est
 * considéré comme émis / transmis et ne peut
 * plus être réécrit par cet éditeur.
 */
export async function saveQuoteDraft(
  quoteId,
  {
    lines = [],
    conditions = null,
    generalDiscount = null,
  } = {}
) {
  const user =
    await getDocumentUser()

  if (!quoteId) {
    throw new Error(
      'Devis manquant'
    )
  }

  const {
    data: quote,
    error: quoteError,
  } = await supabase
    .from('crm_devis')
    .select('*')
    .eq('id', quoteId)
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (quoteError) {
    throw quoteError
  }

  if (
    !['draft', 'sent'].includes(
      quote.statut
    )
  ) {
    throw new Error(
      'Ce devis est figé et ne peut plus être modifié'
    )
  }

  if (quote.locked_at) {
    throw new Error(
      'Ce devis est verrouillé et ne peut plus être modifié'
    )
  }

  if (!Array.isArray(lines)) {
    throw new Error(
      'Les lignes du devis sont invalides'
    )
  }


  /*
   * La TVA reste pilotée par le snapshot
   * fiscal du vendeur.
   *
   * Franchise en base :
   * aucune ligne ne peut introduire de TVA.
   */
  const sellerSnapshot =
    quote.vendeur_snapshot || {}

  const franchiseBase =
    sellerSnapshot.regime_tva ===
    'franchise_base'


  const calculatedLines =
    lines.map(
      (line, index) => {
        const calculated =
          calculateQuoteLine({
            ...line,

            taux_tva:
              franchiseBase
                ? 0
                : line.taux_tva,
          })

        return {
          ...calculated,

          utilisateur_id:
            user.id,

          devis_id:
            quote.id,

          position:
            index + 1,

          updated_at:
            new Date()
              .toISOString(),
        }
      }
    )


  /*
   * La remise générale s'applique après les
   * remises individuelles de chaque ligne.
   *
   * Elle est ventilée sur les lignes afin que
   * chaque taux de TVA conserve sa vraie base.
   */
  const subtotalHT =
    roundMoney(
      calculatedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_ht || 0
          ),
        0
      )
    )

  const requestedDiscountType =
    generalDiscount?.type === 'percent' ||
    generalDiscount?.type === 'amount'
      ? generalDiscount.type
      : null

  const requestedDiscountValue =
    Math.max(
      0,
      roundMoney(
        generalDiscount?.value || 0
      )
    )

  let generalDiscountHT = 0

  if (
    requestedDiscountType === 'percent'
  ) {
    generalDiscountHT =
      roundMoney(
        subtotalHT *
        Math.min(
          100,
          requestedDiscountValue
        ) /
        100
      )
  } else if (
    requestedDiscountType === 'amount'
  ) {
    generalDiscountHT =
      roundMoney(
        Math.min(
          subtotalHT,
          requestedDiscountValue
        )
      )
  }

  const eligibleIndexes =
    calculatedLines
      .map((line, index) => ({
        index,
        amount:
          Number(
            line.montant_ht || 0
          ),
      }))
      .filter(
        item => item.amount > 0
      )
      .map(
        item => item.index
      )

  const lastEligibleIndex =
    eligibleIndexes.length
      ? eligibleIndexes[
          eligibleIndexes.length - 1
        ]
      : -1

  let distributedDiscount = 0

  const discountedLines =
    calculatedLines.map(
      (line, index) => {
        const currentHT =
          roundMoney(
            line.montant_ht || 0
          )

        let allocatedDiscount = 0

        if (
          generalDiscountHT > 0 &&
          subtotalHT > 0 &&
          currentHT > 0
        ) {
          if (
            index === lastEligibleIndex
          ) {
            allocatedDiscount =
              roundMoney(
                generalDiscountHT -
                distributedDiscount
              )
          } else {
            allocatedDiscount =
              roundMoney(
                generalDiscountHT *
                currentHT /
                subtotalHT
              )

            allocatedDiscount =
              Math.min(
                currentHT,
                allocatedDiscount
              )
          }
        }

        allocatedDiscount =
          roundMoney(
            Math.max(
              0,
              Math.min(
                currentHT,
                allocatedDiscount
              )
            )
          )

        distributedDiscount =
          roundMoney(
            distributedDiscount +
            allocatedDiscount
          )

        const amountHT =
          roundMoney(
            currentHT -
            allocatedDiscount
          )

        const amountVAT =
          roundMoney(
            amountHT *
            Number(
              line.taux_tva || 0
            ) /
            100
          )

        const amountTTC =
          roundMoney(
            amountHT +
            amountVAT
          )

        return {
          ...line,

          montant_ht:
            amountHT,

          montant_tva:
            amountVAT,

          montant_ttc:
            amountTTC,

          metadata: {
            ...(
              line.metadata &&
              typeof line.metadata === 'object'
                ? line.metadata
                : {}
            ),

            remise_generale_ht:
              allocatedDiscount,
          },
        }
      }
    )

  const totalHT =
    roundMoney(
      discountedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_ht || 0
          ),
        0
      )
    )

  const totalVAT =
    roundMoney(
      discountedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_tva || 0
          ),
        0
      )
    )

  const totalTTC =
    roundMoney(
      discountedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_ttc || 0
          ),
        0
      )
    )


  /*
   * On remplace les lignes uniquement après
   * validation complète des données.
   */
  const {
    error: deleteError,
  } = await supabase
    .from('crm_devis_lignes')
    .delete()
    .eq(
      'devis_id',
      quote.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )

  if (deleteError) {
    throw deleteError
  }


  let savedLines = []

  if (discountedLines.length) {
    const {
      data,
      error: insertError,
    } = await supabase
      .from('crm_devis_lignes')
      .insert(
        discountedLines
      )
      .select()

    if (insertError) {
      throw insertError
    }

    savedLines =
      data || []
  }


  const now =
    new Date().toISOString()

  const quotePatch = {
    montant_ht:
      totalHT,

    total_tva:
      totalVAT,

    montant_ttc:
      totalTTC,

    taux_tva:
      discountedLines.length === 1
        ? Number(
            discountedLines[0]
              .taux_tva || 0
          )
        : 0,

    remise_generale_type:
      generalDiscountHT > 0
        ? requestedDiscountType
        : null,

    remise_generale_valeur:
      generalDiscountHT > 0
        ? (
            requestedDiscountType === 'percent'
              ? Math.min(
                  100,
                  requestedDiscountValue
                )
              : requestedDiscountValue
          )
        : 0,

    remise_generale_ht:
      generalDiscountHT,

    updated_at:
      now,
  }


  if (
    conditions &&
    typeof conditions === 'object'
  ) {
    quotePatch.conditions_snapshot = {
      ...(
        quote.conditions_snapshot ||
        {}
      ),
      ...conditions,
    }
  }


  const {
    data: savedQuote,
    error: updateError,
  } = await supabase
    .from('crm_devis')
    .update(
      quotePatch
    )
    .eq(
      'id',
      quote.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .is(
      'locked_at',
      null
    )
    .select()
    .single()

  if (updateError) {
    throw updateError
  }


  return {
    quote:
      savedQuote,

    lines:
      savedLines || [],
  }
}


/**
 * Émet définitivement un devis.
 *
 * Important :
 * - attribue un numéro ;
 * - fixe les dates ;
 * - verrouille le document ;
 * - NE marque PAS le devis comme envoyé.
 *
 * L'opération atomique est effectuée par PostgreSQL
 * via issue_crm_quote().
 */
export async function issueQuote(
  quoteId
) {
  const user =
    await getDocumentUser()

  if (!quoteId) {
    throw new Error(
      'Devis manquant'
    )
  }

  /*
   * Contrôle local léger avant RPC.
   * La vraie sécurité reste dans la fonction SQL.
   */
  const {
    data: quote,
    error: quoteError,
  } = await supabase
    .from('crm_devis')
    .select(
      'id, utilisateur_id, statut, numero, locked_at, montant_ht'
    )
    .eq('id', quoteId)
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (quoteError) {
    throw quoteError
  }

  /*
   * Idempotence côté client également :
   * si déjà émis, on recharge simplement
   * le document complet.
   */
  if (
    quote.numero
  ) {
    return loadQuoteDocument(
      quote.id
    )
  }

  const {
    data,
    error,
  } = await supabase.rpc(
    'issue_crm_quote',
    {
      p_devis_id:
        quote.id,
    }
  )

  if (error) {
    throw error
  }

  /*
   * On recharge depuis la base afin de récupérer
   * le document complet et ses lignes figées.
   */
  const issuedDocument =
    await loadQuoteDocument(
      quote.id
    )

  return {
    ...issuedDocument,

    issuedQuote:
      data || issuedDocument.quote,
  }
}


/**
 * Génère et télécharge le PDF d'un devis émis.
 *
 * Le PDF est produit côté serveur depuis les données
 * enregistrées du devis et ses snapshots.
 *
 * Cette action ne modifie :
 * - ni le statut du devis ;
 * - ni l'opportunité ;
 * - ni la qualification CRM.
 */

/**
 * Génère le PDF d'un devis émis et l'ouvre
 * dans un nouvel onglet pour aperçu.
 *
 * Cette action ne télécharge pas automatiquement
 * le document et ne modifie aucun état CRM.
 */

/**
 * Envoie réellement un devis par email.
 *
 * L'Edge Function :
 * - exige une session HB+ valide ;
 * - récupère le destinataire depuis le devis ;
 * - génère le PDF ;
 * - joint le PDF ;
 * - envoie via SMTP IONOS.
 */
export async function sendQuoteEmail(
  quoteId,
  {
    subject,
    message,
  } = {}
) {
  if (!quoteId) {
    throw new Error(
      'Identifiant du devis manquant'
    )
  }

  if (!String(message || '').trim()) {
    throw new Error(
      'Le message de l’email est vide.'
    )
  }

  const {
    data,
    error,
  } = await supabase.functions.invoke(
    'send-crm-quote-email',
    {
      body: {
        quote_id:
          Number(quoteId),

        subject:
          String(subject || '')
            .trim(),

        message:
          String(message || '')
            .trim(),

        /*
         * Permet en local d'envoyer un lien
         * localhost, et en production un lien
         * app.stratplus.fr.
         *
         * L'Edge Function contrôle l'origine
         * avant de l'utiliser.
         */
        response_base_url:
          window.location.origin,
      },
    }
  )

  if (error) {
    let messageFinal =
      error?.message ||
      'L’email n’a pas pu être envoyé.'

    try {
      const context =
        error?.context

      if (
        context &&
        typeof context.json ===
          'function'
      ) {
        const payload =
          await context.json()

        messageFinal =
          payload?.error ||
          payload?.message ||
          messageFinal
      }
    } catch {}

    throw new Error(
      messageFinal
    )
  }

  if (!data?.success) {
    throw new Error(
      data?.error ||
      'L’email n’a pas pu être envoyé.'
    )
  }

  return data
}


export async function previewQuotePdf(
  quoteId
) {
  if (!quoteId) {
    throw new Error(
      'Identifiant du devis manquant'
    )
  }

  const {
    data: sessionData,
    error: sessionError,
  } =
    await supabase.auth
      .getSession()

  if (sessionError) {
    throw sessionError
  }

  const accessToken =
    sessionData
      ?.session
      ?.access_token

  if (!accessToken) {
    throw new Error(
      'Session utilisateur invalide'
    )
  }

  const supabaseUrl =
    import.meta.env
      .VITE_SUPABASE_URL

  const supabaseAnonKey =
    import.meta.env
      .VITE_SUPABASE_ANON_KEY

  if (
    !supabaseUrl ||
    !supabaseAnonKey
  ) {
    throw new Error(
      'Configuration Supabase indisponible'
    )
  }

  const response =
    await fetch(
      `${supabaseUrl}/functions/v1/generate-quote-pdf`,
      {
        method: 'POST',

        headers: {
          Authorization:
            `Bearer ${accessToken}`,

          apikey:
            supabaseAnonKey,

          'Content-Type':
            'application/json',
        },

        body: JSON.stringify({
          quote_id:
            Number(quoteId),
        }),
      }
    )

  if (!response.ok) {
    let message =
      'Le PDF du devis n’a pas pu être généré.'

    try {
      const raw =
        await response.text()

      if (raw) {
        try {
          const payload =
            JSON.parse(raw)

          message =
            payload?.error ||
            payload?.message ||
            raw
        } catch {
          message = raw
        }
      }
    } catch {}

    throw new Error(message)
  }

  const blob =
    await response.blob()

  if (
    !blob ||
    blob.size <= 0
  ) {
    throw new Error(
      'Le PDF généré est vide.'
    )
  }

  return URL.createObjectURL(blob)
}


export async function downloadQuotePdf(
  quoteId,
  quoteNumber = ''
) {
  if (!quoteId) {
    throw new Error(
      'Identifiant du devis manquant'
    )
  }

  const {
    data: sessionData,
    error: sessionError,
  } =
    await supabase.auth
      .getSession()

  if (sessionError) {
    throw sessionError
  }

  const accessToken =
    sessionData
      ?.session
      ?.access_token

  if (!accessToken) {
    throw new Error(
      'Session utilisateur invalide'
    )
  }

  const supabaseUrl =
    import.meta.env
      .VITE_SUPABASE_URL

  const supabaseAnonKey =
    import.meta.env
      .VITE_SUPABASE_ANON_KEY

  if (
    !supabaseUrl ||
    !supabaseAnonKey
  ) {
    throw new Error(
      'Configuration Supabase indisponible'
    )
  }

  const response =
    await fetch(
      `${supabaseUrl}/functions/v1/generate-quote-pdf`,
      {
        method: 'POST',

        headers: {
          Authorization:
            `Bearer ${accessToken}`,

          apikey:
            supabaseAnonKey,

          'Content-Type':
            'application/json',
        },

        body: JSON.stringify({
          quote_id:
            Number(quoteId),
        }),
      }
    )


  if (!response.ok) {
    let message =
      'Le PDF du devis n’a pas pu être généré.'

    try {
      const raw =
        await response.text()

      if (raw) {
        try {
          const payload =
            JSON.parse(raw)

          message =
            payload?.error ||
            payload?.message ||
            raw
        } catch {
          message = raw
        }
      }
    } catch {}


    throw new Error(message)
  }

  const blob =
    await response.blob()

  if (
    !blob.size ||
    !String(blob.type)
      .includes(
        'application/pdf'
      )
  ) {
    throw new Error(
      'Le fichier PDF reçu est invalide'
    )
  }

  const safeNumber =
    String(
      quoteNumber ||
      quoteId
    )
      .trim()
      .replace(
        /[^a-zA-Z0-9_-]/g,
        '-'
      )


  const url =
    URL.createObjectURL(
      blob
    )


  /*
   * Téléchargement navigateur.
   *
   * Le Blob est déjà généré côté serveur.
   * On crée temporairement un lien local,
   * on déclenche son téléchargement puis
   * on libère l'URL Blob.
   */
  if (
    typeof window !== 'undefined' &&
    typeof document !== 'undefined'
  ) {
    const anchor =
      document.createElement(
        'a'
      )

    anchor.href =
      url

    anchor.download =
      `devis-${safeNumber}.pdf`

    anchor.style.display =
      'none'

    document.body.appendChild(
      anchor
    )

    anchor.click()

    anchor.remove()

    window.setTimeout(
      () => {
        URL.revokeObjectURL(
          url
        )
      },
      1000
    )

    return true
  }

  /*
   * Fallback hors navigateur.
   */
  try {
    const link =
      document.createElement(
        'a'
      )

    link.href = url

    link.download =
      `devis-${safeNumber}.pdf`

    link.rel =
      'noopener'

    document.body.appendChild(
      link
    )

    link.click()

    link.remove()
  } finally {
    window.setTimeout(
      () =>
        URL.revokeObjectURL(
          url
        ),
      60000
    )
  }

  return true
}


/**
 * Crée ou actualise le brouillon réel d'une facture
 * à partir du dernier devis de l'opportunité.
 *
 * Source documentaire :
 *
 * opportunité
 *   -> devis
 *      -> lignes du devis
 *         -> facture
 *
 * IMPORTANT :
 * - aucun montant fiscal ne vient de opportunity.montant ;
 * - aucune TVA n'est inventée ;
 * - les lignes sont copiées depuis le devis enregistré ;
 * - aucun numéro définitif n'est attribué ici ;
 * - aucune date d'émission n'est inventée ici ;
 * - cette fonction ne modifie pas la qualification CRM.
 */
export async function createInvoiceDraftFromOpportunity(
  opportunityId
) {
  const user =
    await getDocumentUser()

  if (!opportunityId) {
    throw new Error(
      'Opportunité commerciale manquante'
    )
  }

  /*
   * 1. Opportunité
   */
  const {
    data: opportunity,
    error: opportunityError,
  } = await supabase
    .from('crm_opportunites')
    .select(
      'id, relation_id, catalogue_id, prestation'
    )
    .eq('id', opportunityId)
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (opportunityError) {
    throw opportunityError
  }

  /*
   * 2. Dernier devis réellement enregistré.
   *
   * La facture dérive du devis,
   * jamais du montant commercial de l'opportunité.
   */
  const {
    data: quote,
    error: quoteError,
  } = await supabase
    .from('crm_devis')
    .select(
      [
        'id',
        'utilisateur_id',
        'relation_id',
        'catalogue_id',
        'numero',
        'libelle',
        'montant_ht',
        'taux_tva',
        'total_tva',
        'montant_ttc',
        'remise_generale_type',
        'remise_generale_valeur',
        'remise_generale_ht',
        'statut',
        'vendeur_snapshot',
        'client_snapshot',
        'conditions_snapshot',
        'mentions_snapshot',
        'categorie_operation',
        'metadata',
        'created_at',
        'updated_at',
      ].join(',')
    )
    .eq(
      'opportunite_id',
      opportunity.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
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
      'Impossible de préparer une facture sans devis lié à cette opportunité.'
    )
  }

  /*
   * 3. Lignes exactes du devis.
   */
  const {
    data: quoteLines,
    error: quoteLinesError,
  } = await supabase
    .from('crm_devis_lignes')
    .select(
      [
        'id',
        'catalogue_id',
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
        'metadata',
      ].join(',')
    )
    .eq(
      'devis_id',
      quote.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .order(
      'position',
      { ascending: true }
    )

  if (quoteLinesError) {
    throw quoteLinesError
  }

  if (
    !quoteLines ||
    quoteLines.length === 0
  ) {
    throw new Error(
      'Le devis ne contient aucune ligne facturable.'
    )
  }

  /*
   * 4. Totaux.
   *
   * On reprend les totaux du document source.
   * Les lignes restent néanmoins la source fiscale détaillée.
   */
  const montantHt =
    roundMoney(
      quote.montant_ht || 0
    )

  const totalTva =
    roundMoney(
      quote.total_tva || 0
    )

  const montantTtc =
    roundMoney(
      quote.montant_ttc || 0
    )

  if (montantHt <= 0) {
    throw new Error(
      'Le devis doit contenir un montant HT supérieur à 0 avant de préparer la facture.'
    )
  }

  /*
   * Champ historique crm_factures.taux_tva :
   *
   * il ne doit jamais devenir une source fiscale.
   *
   * Si toutes les lignes utilisent réellement le même taux,
   * on peut le refléter ici.
   *
   * En cas de taux multiples, 0 :
   * les taux exacts restent portés par crm_facture_lignes.
   */
  const taxRates =
    [
      ...new Set(
        quoteLines.map(
          line =>
            Number(
              line.taux_tva || 0
            )
        )
      ),
    ]

  const legacyTaxRate =
    taxRates.length === 1
      ? taxRates[0]
      : 0

  /*
   * 5. Recherche d'un brouillon de facture
   * déjà actif pour ce devis.
   *
   * RÈGLE DOCUMENTAIRE :
   *
   * - une facture émise reste immuable ;
   * - plusieurs factures successives peuvent
   *   être créées depuis le même devis ;
   * - un brouillon existant est réutilisé
   *   plutôt que dupliqué.
   *
   * Exemple :
   *
   * FAC-2026-0001
   * AV-2026-0001
   * FAC-2026-0002
   *
   * Les anciennes factures émises ne doivent
   * donc jamais bloquer la préparation
   * d'une nouvelle facture.
   */
  const {
    data: existingInvoice,
    error: existingInvoiceError,
  } = await supabase
    .from('crm_factures')
    .select('*')
    .eq(
      'devis_id',
      quote.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .eq(
      'statut',
      'draft'
    )
    .order(
      'updated_at',
      { ascending: false }
    )
    .limit(1)
    .maybeSingle()

  if (existingInvoiceError) {
    throw existingInvoiceError
  }

  const now =
    new Date().toISOString()

  const invoicePayload = {
    utilisateur_id:
      user.id,

    relation_id:
      quote.relation_id ||
      opportunity.relation_id,

    devis_id:
      quote.id,

    catalogue_id:
      quote.catalogue_id ||
      opportunity.catalogue_id ||
      null,

    numero:
      null,

    libelle:
      quote.libelle ||
      opportunity.prestation ||
      null,

    montant_ht:
      montantHt,

    /*
     * Champ legacy uniquement.
     * La vraie TVA est portée ligne par ligne.
     */
    taux_tva:
      legacyTaxRate,

    total_tva:
      totalTva,

    montant_ttc:
      montantTtc,

    /*
     * La facture reprend explicitement
     * la remise générale du devis source.
     */
    remise_generale_type:
      quote.remise_generale_type ||
      null,

    remise_generale_valeur:
      roundMoney(
        quote.remise_generale_valeur ||
        0
      ),

    remise_generale_ht:
      roundMoney(
        quote.remise_generale_ht ||
        0
      ),

    statut:
      'draft',

    date_emission:
      null,

    date_echeance:
      null,

    sent_at:
      null,

    paid_at:
      null,

    vendeur_snapshot:
      quote.vendeur_snapshot ||
      null,

    client_snapshot:
      quote.client_snapshot ||
      null,

    conditions_snapshot:
      quote.conditions_snapshot ||
      null,

    mentions_snapshot:
      Array.isArray(
        quote.mentions_snapshot
      )
        ? quote.mentions_snapshot
        : [],

    categorie_operation:
      quote.categorie_operation ||
      null,

    generated_at:
      null,

    locked_at:
      null,

    metadata: {
      source:
        'quote',

      source_quote_id:
        quote.id,

      source_quote_number:
        quote.numero ||
        null,

      opportunity_id:
        opportunity.id,

      copied_at:
        now,
    },

    updated_at:
      now,
  }

  let invoice

  /*
   * 6. Création ou actualisation
   * du brouillon.
   */
  if (existingInvoice?.id) {
    const {
      data,
      error,
    } = await supabase
      .from('crm_factures')
      .update(
        invoicePayload
      )
      .eq(
        'id',
        existingInvoice.id
      )
      .eq(
        'utilisateur_id',
        user.id
      )
      .select()
      .single()

    if (error) {
      throw error
    }

    invoice = data
  } else {
    const {
      data,
      error,
    } = await supabase
      .from('crm_factures')
      .insert(
        invoicePayload
      )
      .select()
      .single()

    if (error) {
      throw error
    }

    invoice = data
  }

  /*
   * 7. Les lignes du brouillon facture
   * sont une copie exacte des lignes
   * du devis à cet instant.
   *
   * On ne relit PAS le catalogue :
   * modifier ensuite un produit ne doit pas
   * modifier cette facture.
   */
  const {
    error: deleteLinesError,
  } = await supabase
    .from('crm_facture_lignes')
    .delete()
    .eq(
      'facture_id',
      invoice.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )

  if (deleteLinesError) {
    throw deleteLinesError
  }

  const invoiceLines =
    quoteLines.map(
      (line, index) => ({
        utilisateur_id:
          user.id,

        facture_id:
          invoice.id,

        catalogue_id:
          line.catalogue_id ||
          null,

        position:
          Number(
            line.position ||
            index + 1
          ),

        description:
          cleanText(
            line.description
          ) ||
          'Prestation',

        quantite:
          Number(
            line.quantite || 1
          ),

        unite:
          cleanText(
            line.unite
          ) ||
          null,

        prix_unitaire_ht:
          roundMoney(
            line.prix_unitaire_ht ||
            0
          ),

        /*
         * TVA copiée exclusivement
         * depuis la ligne du devis.
         */
        taux_tva:
          Number(
            line.taux_tva || 0
          ),

        montant_ht:
          roundMoney(
            line.montant_ht ||
            0
          ),

        montant_tva:
          roundMoney(
            line.montant_tva ||
            0
          ),

        montant_ttc:
          roundMoney(
            line.montant_ttc ||
            0
          ),

        remise_ht:
          roundMoney(
            line.remise_ht ||
            0
          ),

        metadata: {
          ...(
            line.metadata &&
            typeof line.metadata ===
              'object'
              ? line.metadata
              : {}
          ),

          source:
            'quote_line',

          source_quote_line_id:
            line.id,
        },
      })
    )

  const {
    error: insertLinesError,
  } = await supabase
    .from('crm_facture_lignes')
    .insert(
      invoiceLines
    )

  if (insertLinesError) {
    throw insertLinesError
  }

  return {
    invoice,
    lines:
      invoiceLines,
    quote,
    opportunity,
    created:
      !existingInvoice?.id,
  }
}


/**
 * Charge une facture réelle et ses lignes.
 * Lecture uniquement.
 */
export async function loadInvoiceDocument(invoiceId) {
  const user =
    await getDocumentUser()

  if (!invoiceId) {
    throw new Error(
      'Facture manquante'
    )
  }

  const {
    data: invoice,
    error: invoiceError,
  } = await supabase
    .from('crm_factures')
    .select('*')
    .eq('id', invoiceId)
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (invoiceError) {
    throw invoiceError
  }

  const {
    data: lines,
    error: linesError,
  } = await supabase
    .from('crm_facture_lignes')
    .select('*')
    .eq(
      'facture_id',
      invoiceId
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .order(
      'position',
      { ascending: true }
    )

  if (linesError) {
    throw linesError
  }

  return {
    invoice,
    lines: lines || [],
  }
}


/**
 * Calcule une ligne de facture.
 *
 * La facture conserve le taux présent sur la ligne.
 * Aucun taux fiscal n'est inventé ici.
 */
function calculateInvoiceLine(line = {}) {
  const quantity =
    Math.max(
      0,
      Number(line.quantite ?? 1) || 0
    )

  const unitPrice =
    Math.max(
      0,
      Number(
        line.prix_unitaire_ht ?? 0
      ) || 0
    )

  const taxRate =
    Math.max(
      0,
      Number(line.taux_tva ?? 0) || 0
    )

  const discount =
    Math.max(
      0,
      Number(line.remise_ht ?? 0) || 0
    )

  const rawHT =
    quantity * unitPrice

  const amountHT =
    roundMoney(
      Math.max(
        0,
        rawHT - discount
      )
    )

  const amountVAT =
    roundMoney(
      amountHT *
        (taxRate / 100)
    )

  const amountTTC =
    roundMoney(
      amountHT + amountVAT
    )

  return {
    catalogue_id:
      line.catalogue_id || null,

    description:
      cleanText(
        line.description ||
          'Prestation'
      ),

    quantite:
      quantity,

    unite:
      cleanText(
        line.unite || ''
      ),

    prix_unitaire_ht:
      unitPrice,

    taux_tva:
      taxRate,

    remise_ht:
      discount,

    montant_ht:
      amountHT,

    montant_tva:
      amountVAT,

    montant_ttc:
      amountTTC,

    metadata:
      line.metadata &&
      typeof line.metadata === 'object'
        ? line.metadata
        : {},
  }
}


/**
 * Sauvegarde une facture brouillon.
 *
 * V1 :
 * une facture émise / envoyée / payée / annulée
 * n'est pas modifiable par cet éditeur.
 */
export async function saveInvoiceDraft(
  invoiceId,
  {
    lines = [],
    conditions = null,
    generalDiscount = null,
  } = {}
) {
  const user =
    await getDocumentUser()

  if (!invoiceId) {
    throw new Error(
      'Facture manquante'
    )
  }

  const {
    data: invoice,
    error: invoiceError,
  } = await supabase
    .from('crm_factures')
    .select('*')
    .eq('id', invoiceId)
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (invoiceError) {
    throw invoiceError
  }

  if (invoice.statut !== 'draft') {
    throw new Error(
      'Cette facture est figée et ne peut plus être modifiée'
    )
  }

  if (invoice.locked_at) {
    throw new Error(
      'Cette facture est verrouillée et ne peut plus être modifiée'
    )
  }

  if (
    !Array.isArray(lines) ||
    !lines.length
  ) {
    throw new Error(
      'La facture doit contenir au moins une ligne'
    )
  }

  /*
   * Si le vendeur est en franchise en base,
   * aucune TVA ne peut être introduite.
   *
   * Sinon, le taux présent sur chaque ligne
   * est conservé. Une ligne manuelle créée
   * dans l'éditeur démarre à 0 %.
   */
  const sellerSnapshot =
    invoice.vendeur_snapshot || {}

  const franchiseBase =
    sellerSnapshot.regime_tva ===
    'franchise_base'

  const calculatedLines =
    lines.map(
      (line, index) => {
        const calculated =
          calculateInvoiceLine({
            ...line,

            taux_tva:
              franchiseBase
                ? 0
                : line.taux_tva,
          })

        return {
          ...calculated,

          utilisateur_id:
            user.id,

          facture_id:
            invoice.id,

          position:
            index + 1,

          updated_at:
            new Date()
              .toISOString(),
        }
      }
    )

  /*
   * Remise générale de la facture.
   *
   * Si l'UI ne transmet encore aucune valeur,
   * on conserve la remise stockée sur le brouillon.
   */
  const effectiveGeneralDiscount =
    generalDiscount &&
    typeof generalDiscount === 'object'
      ? generalDiscount
      : {
          type:
            invoice.remise_generale_type ||
            null,

          value:
            invoice.remise_generale_valeur ||
            0,
        }

  const subtotalHT =
    roundMoney(
      calculatedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_ht || 0
          ),
        0
      )
    )

  const requestedDiscountType =
    effectiveGeneralDiscount?.type === 'percent' ||
    effectiveGeneralDiscount?.type === 'amount'
      ? effectiveGeneralDiscount.type
      : null

  const requestedDiscountValue =
    Math.max(
      0,
      roundMoney(
        effectiveGeneralDiscount?.value ||
        0
      )
    )

  let generalDiscountHT = 0

  if (
    requestedDiscountType === 'percent'
  ) {
    generalDiscountHT =
      roundMoney(
        subtotalHT *
        Math.min(
          100,
          requestedDiscountValue
        ) /
        100
      )
  } else if (
    requestedDiscountType === 'amount'
  ) {
    generalDiscountHT =
      roundMoney(
        Math.min(
          subtotalHT,
          requestedDiscountValue
        )
      )
  }

  const eligibleIndexes =
    calculatedLines
      .map((line, index) => ({
        index,
        amount:
          Number(
            line.montant_ht || 0
          ),
      }))
      .filter(
        item => item.amount > 0
      )
      .map(
        item => item.index
      )

  const lastEligibleIndex =
    eligibleIndexes.length
      ? eligibleIndexes[
          eligibleIndexes.length - 1
        ]
      : -1

  let distributedDiscount = 0

  const discountedLines =
    calculatedLines.map(
      (line, index) => {
        const currentHT =
          roundMoney(
            line.montant_ht || 0
          )

        let allocatedDiscount = 0

        if (
          generalDiscountHT > 0 &&
          subtotalHT > 0 &&
          currentHT > 0
        ) {
          if (
            index === lastEligibleIndex
          ) {
            allocatedDiscount =
              roundMoney(
                generalDiscountHT -
                distributedDiscount
              )
          } else {
            allocatedDiscount =
              roundMoney(
                generalDiscountHT *
                currentHT /
                subtotalHT
              )

            allocatedDiscount =
              Math.min(
                currentHT,
                allocatedDiscount
              )
          }
        }

        allocatedDiscount =
          roundMoney(
            Math.max(
              0,
              Math.min(
                currentHT,
                allocatedDiscount
              )
            )
          )

        distributedDiscount =
          roundMoney(
            distributedDiscount +
            allocatedDiscount
          )

        const amountHT =
          roundMoney(
            currentHT -
            allocatedDiscount
          )

        const amountVAT =
          roundMoney(
            amountHT *
            Number(
              line.taux_tva || 0
            ) /
            100
          )

        const amountTTC =
          roundMoney(
            amountHT +
            amountVAT
          )

        return {
          ...line,

          montant_ht:
            amountHT,

          montant_tva:
            amountVAT,

          montant_ttc:
            amountTTC,

          metadata: {
            ...(
              line.metadata &&
              typeof line.metadata ===
                'object'
                ? line.metadata
                : {}
            ),

            remise_generale_ht:
              allocatedDiscount,
          },
        }
      }
    )

  const totalHT =
    roundMoney(
      discountedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_ht || 0
          ),
        0
      )
    )

  const totalVAT =
    roundMoney(
      discountedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_tva || 0
          ),
        0
      )
    )

  const totalTTC =
    roundMoney(
      discountedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_ttc || 0
          ),
        0
      )
    )

  const {
    error: deleteError,
  } = await supabase
    .from('crm_facture_lignes')
    .delete()
    .eq(
      'facture_id',
      invoice.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )

  if (deleteError) {
    throw deleteError
  }

  const {
    data: savedLines,
    error: insertError,
  } = await supabase
    .from('crm_facture_lignes')
    .insert(
      discountedLines
    )
    .select()

  if (insertError) {
    throw insertError
  }

  const now =
    new Date().toISOString()

  const invoicePatch = {
    montant_ht:
      totalHT,

    total_tva:
      totalVAT,

    montant_ttc:
      totalTTC,

    taux_tva:
      discountedLines.length === 1
        ? Number(
            discountedLines[0]
              .taux_tva || 0
          )
        : 0,

    remise_generale_type:
      generalDiscountHT > 0
        ? requestedDiscountType
        : null,

    remise_generale_valeur:
      generalDiscountHT > 0
        ? (
            requestedDiscountType === 'percent'
              ? Math.min(
                  100,
                  requestedDiscountValue
                )
              : requestedDiscountValue
          )
        : 0,

    remise_generale_ht:
      generalDiscountHT,

    updated_at:
      now,
  }

  if (
    conditions &&
    typeof conditions === 'object'
  ) {
    invoicePatch.conditions_snapshot = {
      ...(
        invoice.conditions_snapshot ||
        {}
      ),
      ...conditions,
    }
  }

  const {
    data: savedInvoice,
    error: updateError,
  } = await supabase
    .from('crm_factures')
    .update(
      invoicePatch
    )
    .eq(
      'id',
      invoice.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .eq(
      'statut',
      'draft'
    )
    .is(
      'locked_at',
      null
    )
    .select()
    .single()

  if (updateError) {
    throw updateError
  }

  return {
    invoice:
      savedInvoice,

    lines:
      savedLines || [],
  }
}


/**
 * Émet définitivement une facture.
 *
 * Attribution atomique :
 * - numéro ;
 * - date d'émission ;
 * - date d'échéance ;
 * - verrouillage.
 *
 * Ne modifie ni l'opportunité,
 * ni sa qualification CRM.
 */
export async function issueInvoice(
  invoiceId
) {
  const user =
    await getDocumentUser()

  if (!invoiceId) {
    throw new Error(
      'Facture manquante'
    )
  }

  const {
    data: invoice,
    error: invoiceError,
  } = await supabase
    .from('crm_factures')
    .select(
      'id, utilisateur_id, statut, numero, locked_at, montant_ht'
    )
    .eq(
      'id',
      invoiceId
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (invoiceError) {
    throw invoiceError
  }

  /*
   * Idempotence côté client.
   */
  if (invoice.numero) {
    return loadInvoiceDocument(
      invoice.id
    )
  }

  const {
    data,
    error,
  } = await supabase.rpc(
    'issue_crm_invoice',
    {
      p_facture_id:
        invoice.id,
    }
  )

  if (error) {
    throw error
  }

  const issuedDocument =
    await loadInvoiceDocument(
      invoice.id
    )

  return {
    ...issuedDocument,

    issuedInvoice:
      data ||
      issuedDocument.invoice,
  }
}


/**
 * Génère et télécharge le PDF d'une facture émise.
 *
 * Le PDF est produit côté serveur depuis :
 * - crm_factures ;
 * - crm_facture_lignes ;
 * - les snapshots enregistrés.
 *
 * Cette action ne modifie ni la facture,
 * ni l'opportunité, ni la qualification CRM.
 */


/** Ouvre le PDF d’une facture émise pour aperçu dans HB+. */
export async function previewInvoicePdf(invoiceId) {
  if (!invoiceId) throw new Error('Identifiant de la facture manquant')

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
  if (sessionError) throw sessionError
  const accessToken = sessionData?.session?.access_token
  if (!accessToken) throw new Error('Session utilisateur invalide')

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseAnonKey) throw new Error('Configuration Supabase indisponible')

  const response = await fetch(`${supabaseUrl}/functions/v1/generate-invoice-pdf`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      apikey: supabaseAnonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ invoice_id: Number(invoiceId) }),
  })

  if (!response.ok) {
    let message = 'Le PDF de la facture n’a pas pu être généré.'
    try {
      const raw = await response.text()
      if (raw) {
        try { const payload = JSON.parse(raw); message = payload?.error || payload?.message || raw }
        catch { message = raw }
      }
    } catch {}
    throw new Error(message)
  }

  const blob = await response.blob()
  if (!blob?.size) throw new Error('Le PDF généré est vide.')
  return URL.createObjectURL(blob)
}

/** Envoie une facture par email via SMTP IONOS avec PDF + bouton de téléchargement. */
export async function sendInvoiceEmail(invoiceId, { subject, message } = {}) {
  if (!invoiceId) throw new Error('Identifiant de la facture manquant')
  if (!String(message || '').trim()) throw new Error('Le message de l’email est vide.')

  const { data, error } = await supabase.functions.invoke('send-crm-invoice-email', {
    body: {
      invoice_id: Number(invoiceId),
      subject: String(subject || '').trim(),
      message: String(message || '').trim(),
    },
  })

  if (error) {
    let finalMessage = error.message || 'La facture n’a pas pu être envoyée.'
    try {
      const context = error.context
      if (context && typeof context.json === 'function') {
        const payload = await context.json()
        finalMessage = payload?.error || payload?.message || finalMessage
      }
    } catch {}
    throw new Error(finalMessage)
  }
  if (!data?.success) throw new Error(data?.error || 'La facture n’a pas pu être envoyée.')
  return data
}

export async function downloadInvoicePdf(
  invoiceId,
  invoiceNumber = ''
) {
  if (!invoiceId) {
    throw new Error(
      'Identifiant de la facture manquant'
    )
  }

  const {
    data: sessionData,
    error: sessionError,
  } =
    await supabase.auth
      .getSession()

  if (sessionError) {
    throw sessionError
  }

  const accessToken =
    sessionData
      ?.session
      ?.access_token

  if (!accessToken) {
    throw new Error(
      'Session utilisateur invalide'
    )
  }

  const supabaseUrl =
    import.meta.env
      .VITE_SUPABASE_URL

  const supabaseAnonKey =
    import.meta.env
      .VITE_SUPABASE_ANON_KEY

  if (
    !supabaseUrl ||
    !supabaseAnonKey
  ) {
    throw new Error(
      'Configuration Supabase indisponible'
    )
  }

  const response =
    await fetch(
      `${supabaseUrl}/functions/v1/generate-invoice-pdf`,
      {
        method: 'POST',

        headers: {
          Authorization:
            `Bearer ${accessToken}`,

          apikey:
            supabaseAnonKey,

          'Content-Type':
            'application/json',
        },

        body: JSON.stringify({
          invoice_id:
            Number(invoiceId),
        }),
      }
    )


  if (!response.ok) {
    let message =
      'Le PDF de la facture n’a pas pu être généré.'

    try {
      const raw =
        await response.text()

      if (raw) {
        try {
          const payload =
            JSON.parse(raw)

          message =
            payload?.error ||
            payload?.message ||
            raw
        } catch {
          message = raw
        }
      }
    } catch {}


    throw new Error(message)
  }

  const blob =
    await response.blob()

  if (
    !blob.size ||
    !String(blob.type)
      .includes(
        'application/pdf'
      )
  ) {
    throw new Error(
      'Le fichier PDF reçu est invalide'
    )
  }

  const safeNumber =
    String(
      invoiceNumber ||
      invoiceId
    )
      .trim()
      .replace(
        /[^a-zA-Z0-9_-]/g,
        '-'
      )


  const url =
    URL.createObjectURL(
      blob
    )


  /*
   * Téléchargement navigateur.
   *
   * Le Blob est déjà généré côté serveur.
   * On crée temporairement un lien local,
   * on déclenche son téléchargement puis
   * on libère l'URL Blob.
   */
  if (
    typeof window !== 'undefined' &&
    typeof document !== 'undefined'
  ) {
    const anchor =
      document.createElement(
        'a'
      )

    anchor.href =
      url

    anchor.download =
      `facture-${safeNumber}.pdf`

    anchor.style.display =
      'none'

    document.body.appendChild(
      anchor
    )

    anchor.click()

    anchor.remove()

    window.setTimeout(
      () => {
        URL.revokeObjectURL(
          url
        )
      },
      1000
    )

    return true
  }

  /*
   * Fallback hors navigateur.
   */
  try {
    const link =
      document.createElement(
        'a'
      )

    link.href = url

    link.download =
      `facture-${safeNumber}.pdf`

    link.rel =
      'noopener'

    document.body.appendChild(
      link
    )

    link.click()

    link.remove()
  } finally {
    window.setTimeout(
      () =>
        URL.revokeObjectURL(
          url
        ),
      60000
    )
  }

  return true
}


/* ==========================================================
   CRM - AVOIRS
   ========================================================== */

/**
 * Crée un brouillon d'avoir depuis une facture émise.
 *
 * V1 :
 * - l'avoir dérive exclusivement de la facture ;
 * - les lignes sont copiées depuis la facture ;
 * - aucun numéro n'est attribué ici ;
 * - l'utilisateur pourra ensuite réduire/supprimer
 *   les lignes dans l'éditeur d'avoir ;
 * - l'émission définitive passe par
 *   issue_crm_credit_note().
 */
export async function createCreditNoteDraftFromInvoice(
  invoiceId
) {
  const user =
    await getDocumentUser()

  if (!invoiceId) {
    throw new Error(
      'Facture manquante'
    )
  }

  /*
   * 1. Facture source.
   */
  const {
    data: invoice,
    error: invoiceError,
  } = await supabase
    .from('crm_factures')
    .select('*')
    .eq('id', invoiceId)
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (invoiceError) {
    throw invoiceError
  }

  if (!invoice?.numero) {
    throw new Error(
      "La facture doit être émise avant de créer un avoir."
    )
  }

  if (!invoice?.relation_id) {
    throw new Error(
      "La facture ne possède aucune relation CRM."
    )
  }

  /*
   * 2. Lignes exactes de la facture.
   */
  const {
    data: invoiceLines,
    error: invoiceLinesError,
  } = await supabase
    .from('crm_facture_lignes')
    .select('*')
    .eq(
      'facture_id',
      invoice.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .order(
      'position',
      { ascending: true }
    )

  if (invoiceLinesError) {
    throw invoiceLinesError
  }

  if (
    !invoiceLines ||
    invoiceLines.length === 0
  ) {
    throw new Error(
      "La facture ne contient aucune ligne pouvant faire l'objet d'un avoir."
    )
  }

  /*
   * 3. Brouillon existant éventuel.
   *
   * On réutilise uniquement le dernier brouillon.
   * Un avoir déjà émis n'est jamais écrasé.
   */
  const {
    data: existingCreditNote,
    error: existingError,
  } = await supabase
    .from('crm_avoirs')
    .select('*')
    .eq(
      'facture_id',
      invoice.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .eq(
      'statut',
      'draft'
    )
    .order(
      'created_at',
      { ascending: false }
    )
    .limit(1)
    .maybeSingle()

  if (existingError) {
    throw existingError
  }

  let creditNote

  /*
   * 4. Création du document.
   *
   * Le brouillon démarre comme avoir total.
   * L'éditeur permettra ensuite de le réduire.
   */
  if (existingCreditNote?.id) {
    creditNote =
      existingCreditNote
  } else {
    const {
      data,
      error,
    } = await supabase
      .from('crm_avoirs')
      .insert({
        utilisateur_id:
          user.id,

        facture_id:
          invoice.id,

        relation_id:
          invoice.relation_id,

        motif:
          '',

        montant_ht:
          Number(
            invoice.montant_ht || 0
          ),

        total_tva:
          Number(
            invoice.total_tva || 0
          ),

        montant_ttc:
          Number(
            invoice.montant_ttc || 0
          ),

        statut:
          'draft',

        vendeur_snapshot:
          invoice.vendeur_snapshot ||
          null,

        client_snapshot:
          invoice.client_snapshot ||
          null,

        conditions_snapshot:
          invoice.conditions_snapshot ||
          null,

        mentions_snapshot:
          invoice.mentions_snapshot ||
          [],

        metadata: {
          source:
            'invoice',
          source_invoice_id:
            invoice.id,
          source_invoice_number:
            invoice.numero,
        },
      })
      .select('*')
      .single()

    if (error) {
      throw error
    }

    creditNote =
      data
  }

  /*
   * 5. Si le brouillon vient d'être créé,
   * copie exacte des lignes.
   */
  let creditNoteLines = []

  if (!existingCreditNote?.id) {
    const rows =
      invoiceLines.map(
        (line, index) => ({
          utilisateur_id:
            user.id,

          avoir_id:
            creditNote.id,

          position:
            index + 1,

          description:
            line.description,

          quantite:
            Number(
              line.quantite || 1
            ),

          unite:
            line.unite || null,

          prix_unitaire_ht:
            Number(
              line.prix_unitaire_ht || 0
            ),

          taux_tva:
            Number(
              line.taux_tva || 0
            ),

          montant_ht:
            Number(
              line.montant_ht || 0
            ),

          montant_tva:
            Number(
              line.montant_tva || 0
            ),

          montant_ttc:
            Number(
              line.montant_ttc || 0
            ),

          remise_ht:
            Number(
              line.remise_ht || 0
            ),

          metadata: {
            ...(line.metadata || {}),
            source_invoice_line_id:
              line.id,
          },
        })
      )

    const {
      data,
      error,
    } = await supabase
      .from('crm_avoir_lignes')
      .insert(rows)
      .select('*')

    if (error) {
      /*
       * Pas de brouillon orphelin si la copie
       * des lignes échoue.
       */
      await supabase
        .from('crm_avoirs')
        .delete()
        .eq(
          'id',
          creditNote.id
        )
        .eq(
          'utilisateur_id',
          user.id
        )

      throw error
    }

    creditNoteLines =
      data || []
  } else {
    const {
      data,
      error,
    } = await supabase
      .from('crm_avoir_lignes')
      .select('*')
      .eq(
        'avoir_id',
        creditNote.id
      )
      .eq(
        'utilisateur_id',
        user.id
      )
      .order(
        'position',
        { ascending: true }
      )

    if (error) {
      throw error
    }

    creditNoteLines =
      data || []
  }

  return {
    creditNote,
    lines:
      creditNoteLines,
    invoice,
    created:
      !existingCreditNote?.id,
  }
}


/**
 * Charge un avoir et ses lignes.
 */

/**
 * Sauvegarde un brouillon d'avoir.
 *
 * RÈGLES :
 * - seul un avoir draft et non verrouillé est modifiable ;
 * - au moins une ligne est obligatoire ;
 * - les montants sont recalculés depuis les lignes ;
 * - la TVA reste portée ligne par ligne ;
 * - le cumul des avoirs non annulés ne peut pas
 *   dépasser le TTC de la facture source.
 */
export async function saveCreditNoteDraft(
  creditNoteId,
  {
    lines = [],
    reason = '',
  } = {}
) {
  const user =
    await getDocumentUser()

  if (!creditNoteId) {
    throw new Error(
      'Avoir manquant'
    )
  }

  const {
    data: creditNote,
    error: creditNoteError,
  } = await supabase
    .from('crm_avoirs')
    .select('*')
    .eq(
      'id',
      creditNoteId
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (creditNoteError) {
    throw creditNoteError
  }

  if (
    creditNote.statut !== 'draft'
  ) {
    throw new Error(
      "Cet avoir est figé et ne peut plus être modifié"
    )
  }

  if (creditNote.locked_at) {
    throw new Error(
      "Cet avoir est verrouillé et ne peut plus être modifié"
    )
  }

  if (
    !Array.isArray(lines) ||
    !lines.length
  ) {
    throw new Error(
      "L’avoir doit contenir au moins une ligne"
    )
  }

  /*
   * Facture source.
   */
  const {
    data: invoice,
    error: invoiceError,
  } = await supabase
    .from('crm_factures')
    .select(
      'id, utilisateur_id, montant_ttc, vendeur_snapshot'
    )
    .eq(
      'id',
      creditNote.facture_id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (invoiceError) {
    throw invoiceError
  }

  /*
   * Même garde-fou TVA que pour la facture.
   */
  const sellerSnapshot =
    creditNote.vendeur_snapshot ||
    invoice.vendeur_snapshot ||
    {}

  const franchiseBase =
    sellerSnapshot.regime_tva ===
    'franchise_base'

  const calculatedLines =
    lines.map(
      (line, index) => {
        const calculated =
          calculateInvoiceLine({
            ...line,

            taux_tva:
              franchiseBase
                ? 0
                : line.taux_tva,
          })

        /*
         * On ne conserve que les champs
         * réellement présents dans
         * crm_avoir_lignes.
         */
        return {
          utilisateur_id:
            user.id,

          avoir_id:
            creditNote.id,

          position:
            index + 1,

          description:
            calculated.description,

          quantite:
            calculated.quantite,

          unite:
            calculated.unite,

          prix_unitaire_ht:
            calculated.prix_unitaire_ht,

          taux_tva:
            calculated.taux_tva,

          montant_ht:
            calculated.montant_ht,

          montant_tva:
            calculated.montant_tva,

          montant_ttc:
            calculated.montant_ttc,

          remise_ht:
            calculated.remise_ht,

          metadata:
            calculated.metadata &&
            typeof calculated.metadata ===
              'object'
              ? calculated.metadata
              : {},

          updated_at:
            new Date()
              .toISOString(),
        }
      }
    )

  const totalHT =
    roundMoney(
      calculatedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_ht || 0
          ),
        0
      )
    )

  const totalVAT =
    roundMoney(
      calculatedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_tva || 0
          ),
        0
      )
    )

  const totalTTC =
    roundMoney(
      calculatedLines.reduce(
        (sum, line) =>
          sum +
          Number(
            line.montant_ttc || 0
          ),
        0
      )
    )

  if (
    totalHT <= 0 ||
    totalTTC <= 0
  ) {
    throw new Error(
      "Le montant de l’avoir doit être supérieur à 0"
    )
  }

  /*
   * Tous les AUTRES avoirs non annulés
   * de la facture sont comptabilisés.
   */
  const {
    data: otherCreditNotes,
    error: otherCreditNotesError,
  } = await supabase
    .from('crm_avoirs')
    .select(
      'id, montant_ttc, statut'
    )
    .eq(
      'facture_id',
      invoice.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .neq(
      'id',
      creditNote.id
    )
    .neq(
      'statut',
      'cancelled'
    )

  if (otherCreditNotesError) {
    throw otherCreditNotesError
  }

  const alreadyCredited =
    roundMoney(
      (otherCreditNotes || [])
        .reduce(
          (sum, item) =>
            sum +
            Number(
              item.montant_ttc || 0
            ),
          0
        )
    )

  const invoiceTotal =
    roundMoney(
      invoice.montant_ttc || 0
    )

  const remainingCreditable =
    roundMoney(
      Math.max(
        invoiceTotal -
          alreadyCredited,
        0
      )
    )

  if (
    totalTTC >
    remainingCreditable + 0.005
  ) {
    throw new Error(
      `Le montant de l’avoir (${totalTTC.toFixed(2)} €) dépasse le montant encore créditable de la facture (${remainingCreditable.toFixed(2)} €).`
    )
  }

  /*
   * Remplacement des lignes du brouillon.
   */
  const {
    error: deleteError,
  } = await supabase
    .from('crm_avoir_lignes')
    .delete()
    .eq(
      'avoir_id',
      creditNote.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )

  if (deleteError) {
    throw deleteError
  }

  const {
    data: savedLines,
    error: insertError,
  } = await supabase
    .from('crm_avoir_lignes')
    .insert(
      calculatedLines
    )
    .select()

  if (insertError) {
    throw insertError
  }

  const {
    data: savedCreditNote,
    error: updateError,
  } = await supabase
    .from('crm_avoirs')
    .update({
      motif:
        String(
          reason || ''
        ).trim(),

      montant_ht:
        totalHT,

      total_tva:
        totalVAT,

      montant_ttc:
        totalTTC,

      updated_at:
        new Date()
          .toISOString(),
    })
    .eq(
      'id',
      creditNote.id
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .eq(
      'statut',
      'draft'
    )
    .is(
      'locked_at',
      null
    )
    .select()
    .single()

  if (updateError) {
    throw updateError
  }

  return {
    creditNote:
      savedCreditNote,

    lines:
      savedLines || [],

    invoice,

    alreadyCredited,

    remainingCreditable:
      roundMoney(
        Math.max(
          invoiceTotal -
            alreadyCredited -
            totalTTC,
          0
        )
      ),
  }
}


export async function loadCreditNoteDocument(
  creditNoteId
) {
  const user =
    await getDocumentUser()

  if (!creditNoteId) {
    throw new Error(
      'Avoir manquant'
    )
  }

  const {
    data: creditNote,
    error: creditNoteError,
  } = await supabase
    .from('crm_avoirs')
    .select('*')
    .eq(
      'id',
      creditNoteId
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .single()

  if (creditNoteError) {
    throw creditNoteError
  }

  const {
    data: lines,
    error: linesError,
  } = await supabase
    .from('crm_avoir_lignes')
    .select('*')
    .eq(
      'avoir_id',
      creditNoteId
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .order(
      'position',
      { ascending: true }
    )

  if (linesError) {
    throw linesError
  }

  return {
    creditNote,
    lines: lines || [],
  }
}


/**
 * Émet définitivement un avoir.
 *
 * La numérotation et le verrouillage sont
 * exclusivement réalisés côté PostgreSQL.
 */
/**
 * Ouvre le PDF d'un avoir émis pour aperçu dans HB+.
 */
export async function previewCreditNotePdf(
  creditNoteId
) {
  if (!creditNoteId) {
    throw new Error(
      'Identifiant de l’avoir manquant'
    )
  }

  const {
    data: sessionData,
    error: sessionError,
  } =
    await supabase.auth
      .getSession()

  if (sessionError) {
    throw sessionError
  }

  const accessToken =
    sessionData?.session
      ?.access_token

  if (!accessToken) {
    throw new Error(
      'Session utilisateur invalide'
    )
  }

  const supabaseUrl =
    import.meta.env
      .VITE_SUPABASE_URL

  const supabaseAnonKey =
    import.meta.env
      .VITE_SUPABASE_ANON_KEY

  if (
    !supabaseUrl ||
    !supabaseAnonKey
  ) {
    throw new Error(
      'Configuration Supabase indisponible'
    )
  }

  const response =
    await fetch(
      `${supabaseUrl}/functions/v1/generate-credit-note-pdf`,
      {
        method: 'POST',

        headers: {
          Authorization:
            `Bearer ${accessToken}`,

          apikey:
            supabaseAnonKey,

          'Content-Type':
            'application/json',
        },

        body: JSON.stringify({
          credit_note_id:
            Number(creditNoteId),
        }),
      }
    )

  if (!response.ok) {
    let message =
      'Le PDF de l’avoir n’a pas pu être généré.'

    try {
      const payload =
        await response.json()

      if (payload?.error) {
        message =
          payload.error
      }
    } catch {
      // Réponse non JSON.
    }

    throw new Error(message)
  }

  const blob =
    await response.blob()

  if (!blob?.size) {
    throw new Error(
      'Le PDF généré est vide.'
    )
  }

  return URL.createObjectURL(
    blob
  )
}


/**
 * Envoie un avoir émis au client par email.
 */
export async function sendCreditNoteEmail(
  creditNoteId,
  {
    subject,
    message,
  } = {}
) {
  if (!creditNoteId) {
    throw new Error(
      'Identifiant de l’avoir manquant'
    )
  }

  if (
    !String(message || '')
      .trim()
  ) {
    throw new Error(
      'Le message de l’email est vide.'
    )
  }

  const {
    data,
    error,
  } =
    await supabase.functions
      .invoke(
        'send-crm-credit-note-email',
        {
          body: {
            credit_note_id:
              Number(
                creditNoteId
              ),

            subject:
              String(
                subject || ''
              ).trim(),

            message:
              String(
                message || ''
              ).trim(),
          },
        }
      )

  if (error) {
    let message =
      error.message ||
      'L’avoir n’a pas pu être envoyé.'

    try {
      if (
        error.context &&
        typeof error.context
          .json === 'function'
      ) {
        const payload =
          await error.context
            .json()

        if (payload?.error) {
          message =
            payload.error
        }
      }
    } catch {
      // On conserve le message Supabase.
    }

    throw new Error(message)
  }

  if (data?.error) {
    throw new Error(
      data.error
    )
  }

  return data
}


export async function issueCreditNote(
  creditNoteId
) {
  if (!creditNoteId) {
    throw new Error(
      'Avoir manquant'
    )
  }

  const {
    data,
    error,
  } = await supabase.rpc(
    'issue_crm_credit_note',
    {
      p_avoir_id:
        creditNoteId,
    }
  )

  if (error) {
    throw error
  }

  return data
}
