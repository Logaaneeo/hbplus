import {
  ensureCRMRelationForContact,
  applyCRMBrainDischargeOpportunity,
  updateCRMOpportunity,
  applyCRMBrainQuoteStatus,
  scheduleCRMBrainSentQuoteFollowup,
  applyCRMBrainInvoiceStatus,
  syncCRMMeetingForOpportunity,
  applyCRMBrainMeeting,
  applyCRMBrainQualification,
  applyCRMCommercialAgreement,
  getCalendarConflicts,
  createCRMAction,
} from '../features/crm/crmService.js'

import { supabase } from './supabase/client.js'
import {
  reevaluerApresEvenementCRMSansBloquer,
} from './brain/crmNextActionOrchestrator.js'
import { creerContact } from './contactService.js'


const QUALIFICATIONS_AUTORISEES =
  new Set([
    'prospecter',
    'devis',
    'a_relancer',
    'a_planifier',
    'planifie',
    'termine',
    'archive',
  ])


function qualificationDepuisBrain(
  brain
) {
  const suggeree =
    brain?.qualification_suggeree ||
    null

  if (
    suggeree &&
    QUALIFICATIONS_AUTORISEES.has(
      suggeree
    )
  ) {
    /*
     * a_contacter reste accepté pour
     * compatibilité historique,
     * mais Brain V2 ne doit plus
     * créer de nouvel état avec lui.
     */
    return suggeree
  }

  switch (
    brain?.commercial_intent
  ) {
    case 'contacter':
    case 'prospecter':
    case 'devis':
      /*
       * "Faire un devis" =
       * devis À FAIRE.
       *
       * Ce n'est pas encore le stade
       * documentaire "devis".
       */
      return 'prospecter'

    case 'devis_envoye':
      return 'devis'

    case 'relancer':
      /*
       * Programmer ou effectuer une relance
       * ne signifie pas que l'échéance est due.
       *
       * "a_relancer" est réservé au moteur
       * d'échéance CRM.
       */
      return 'devis'

    case 'devis_accepte':
      return 'a_planifier'

    case 'planifier':
      return 'a_planifier'

    case 'rendez_vous':
      return 'planifie'

    case 'terminer':
      return 'termine'

    case 'archiver':
      return 'archive'

    default:
      return null
  }
}


function normalizeContactIdentity(
  value
) {
  return String(value || '')
    .normalize('NFD')
    .replace(
      /[\u0300-\u036f]/g,
      ''
    )
    .trim()
    .toLowerCase()
    .replace(/[.,;:!?()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}


function normalizeCommercialText(
  value
) {
  return normalizeContactIdentity(
    value
  )
}


async function resolveContactIdFromName(
  contactName
) {
  const normalizedName =
    normalizeContactIdentity(
      contactName
    )

  if (!normalizedName) {
    return {
      contactId: null,
      reason:
        'contact_non_resolu',
    }
  }

  const {
    data: { user },
    error: authError,
  } =
    await supabase.auth.getUser()

  if (
    authError ||
    !user?.id
  ) {
    return {
      contactId: null,
      reason:
        'contact_non_resolu',
    }
  }

  const {
    data,
    error,
  } = await supabase
    .from('contacts')
    .select(
      'id, prenom, nom'
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .limit(200)

  if (error) {
    console.error(
      '[HB+] Résolution déterministe contact :',
      error
    )

    return {
      contactId: null,
      reason:
        'contact_non_resolu',
    }
  }

  const contacts =
    data || []

  const fullMatches =
    contacts.filter(
      contact => {
        const fullName =
          normalizeContactIdentity(
            [
              contact.prenom,
              contact.nom,
            ]
              .filter(Boolean)
              .join(' ')
          )

        return (
          fullName ===
          normalizedName
        )
      }
    )

  if (
    fullMatches.length === 1
  ) {
    return {
      contactId:
        fullMatches[0].id,

      reason:
        'contact_resolu_nom_complet',
    }
  }

  if (
    fullMatches.length > 1
  ) {
    return {
      contactId: null,
      reason:
        'contact_ambigu',
    }
  }

  if (
    !normalizedName.includes(' ')
  ) {
    const firstNameMatches =
      contacts.filter(
        contact =>
          normalizeContactIdentity(
            contact.prenom
          ) === normalizedName
      )

    if (
      firstNameMatches.length === 1
    ) {
      return {
        contactId:
          firstNameMatches[0].id,

        reason:
          'contact_resolu_prenom_unique',
      }
    }

    if (
      firstNameMatches.length > 1
    ) {
      return {
        contactId: null,
        reason:
          'contact_ambigu',
      }
    }
  }

  return {
    contactId: null,
    reason:
      'contact_non_resolu',
  }
}


/**
 * Résolution déterministe d'une affaire existante.
 *
 * Ordre :
 * 1. ID exact fourni par Brain ;
 * 2. montant explicite ;
 * 3. prestation explicite ;
 * 4. opportunité active unique du contact.
 *
 * Jamais de choix silencieux en cas d'ambiguïté.
 */
async function resolveOpportunity({
  brain,
  relationId,
}) {
  const {
    data: { user },
    error: authError,
  } =
    await supabase.auth.getUser()

  if (
    authError ||
    !user?.id
  ) {
    return {
      opportunity: null,
      reason:
        'opportunite_non_resolue',
    }
  }

  /*
   * 1. Brain peut proposer un ID exact.
   *
   * Mais cet ID reste une hypothèse.
   *
   * Si la Décharge contient un montant
   * ou une prestation explicite, l'ID Brain
   * doit être cohérent avec ces données.
   *
   * Une contradiction ne doit jamais
   * forcer la mauvaise opportunité.
   */
  let rejectedBrainOpportunityId =
    null

  if (
    brain?.crm_opportunite_id != null
  ) {
    const {
      data,
      error,
    } = await supabase
      .from('crm_opportunites')
      .select('*')
      .eq(
        'id',
        brain.crm_opportunite_id
      )
      .eq(
        'relation_id',
        relationId
      )
      .eq(
        'utilisateur_id',
        user.id
      )
      .maybeSingle()

    if (error) throw error

    if (data?.id) {
      let brainIdCompatible =
        true

      /*
       * Vérification du montant explicite.
       */
      if (
        brain?.montant_commercial != null
      ) {
        brainIdCompatible =
          brainIdCompatible &&
          Number(data.montant) ===
            Number(
              brain.montant_commercial
            )
      }

      /*
       * Vérification de la prestation explicite.
       */
      if (
        brain?.prestation_commerciale
      ) {
        brainIdCompatible =
          brainIdCompatible &&
          normalizeCommercialText(
            data.prestation
          ) ===
            normalizeCommercialText(
              brain.prestation_commerciale
            )
      }

      if (brainIdCompatible) {
        return {
          opportunity: data,
          reason:
            'opportunite_id_brain_verifie',
        }
      }

      /*
       * L'ID existe, mais contredit
       * une donnée métier explicite.
       *
       * On ne l'utilise pas.
       * La résolution déterministe continue.
       */
      rejectedBrainOpportunityId =
        data.id
    }
  }

  const {
    data,
    error,
  } = await supabase
    .from('crm_opportunites')
    .select('*')
    .eq(
      'relation_id',
      relationId
    )
    .eq(
      'utilisateur_id',
      user.id
    )
    .neq(
      'qualification',
      'archive'
    )
    .order(
      'updated_at',
      { ascending: false }
    )

  if (error) throw error

  let candidates =
    data || []

  /*
   * Si l'ID Brain a été rejeté car incohérent,
   * il ne doit pas revenir dans la sélection
   * déterministe suivante.
   */
  if (
    rejectedBrainOpportunityId != null
  ) {
    candidates =
      candidates.filter(
        candidate =>
          candidate.id !==
          rejectedBrainOpportunityId
      )
  }

  /*
   * 2. Montant explicite.
   */
  if (
    brain?.montant_commercial != null
  ) {
    const wantedAmount =
      Number(
        brain.montant_commercial
      )

    candidates =
      candidates.filter(
        candidate =>
          Number(
            candidate.montant
          ) === wantedAmount
      )
  }

  /*
   * 3. Prestation explicite.
   */
  if (
    brain?.prestation_commerciale
  ) {
    const wantedService =
      normalizeCommercialText(
        brain.prestation_commerciale
      )

    candidates =
      candidates.filter(
        candidate =>
          normalizeCommercialText(
            candidate.prestation
          ) === wantedService
      )
  }

  if (
    candidates.length === 1
  ) {
    return {
      opportunity:
        candidates[0],

      reason:
        'opportunite_resolue_deterministe',
    }
  }

  if (
    candidates.length > 1
  ) {
    return {
      opportunity: null,
      reason:
        'opportunite_ambigue',
      candidates:
        candidates.map(
          candidate =>
            candidate.id
        ),
    }
  }

  return {
    opportunity: null,
    reason:
      'opportunite_non_resolue',
  }
}


function operationDepuisBrain(
  brain
) {
  if (
    ['create', 'update'].includes(
      brain?.commercial_operation
    )
  ) {
    return (
      brain.commercial_operation
    )
  }

  /*
   * Compatibilité temporaire
   * si une ancienne réponse Brain
   * arrive encore.
   */
  const updateIntents =
    new Set([
      'relancer',
      'accord_commercial',
      'devis_accepte',
      'devis_refuse',
      'devis_envoye',
      'planifier',
      'rendez_vous',
      'terminer',
      'archiver',
      'facture_emise',
      'facture_payee',
    ])

  return updateIntents.has(
    brain?.commercial_intent
  )
    ? 'update'
    : 'create'
}


function qualificationFinale(
  brain
) {
  /*
   * FACTURE = axe documentaire.
   *
   * "Facture émise" ou "facture payée"
   * ne doit jamais faire avancer arbitrairement
   * l'état de l'opportunité.
   *
   * L'archivage après paiement est décidé
   * plus bas, de façon déterministe,
   * uniquement si la prestation était déjà
   * réellement terminée.
   */
  if (
    brain?.commercial_intent ===
      'facture_emise' ||
    brain?.commercial_intent ===
      'facture_payee'
  ) {
    return null
  }

  /*
   * Certaines transitions sont
   * suffisamment fortes pour être
   * protégées côté déterministe.
   */
  if (
    brain?.devis_statut_suggere ===
      'draft' ||
    brain?.devis_statut_suggere ===
      'sent'
  ) {
    return 'devis'
  }

  if (
    brain?.devis_statut_suggere ===
      'refused'
  ) {
    /*
     * Documents commerciaux V1 :
     * un document refusé ne clôture pas automatiquement
     * l'affaire commerciale.
     *
     * L'ancien comportement reste uniquement pour les
     * anciennes réponses Brain ne contenant pas le
     * contrat documentaire V1.
     */
    if (
      brain?.document_commercial_type &&
      brain?.document_commercial_statut
    ) {
      return null
    }

    return 'archive'
  }

  if (
    brain?.devis_statut_suggere ===
    'accepted'
  ) {
    /*
     * Le devis accepté est un événement documentaire.
     *
     * L'avancement commercial est désormais confié
     * à applyCRMCommercialAgreement().
     */
    return null
  }

  if (
    brain?.commercial_intent ===
    'relancer'
  ) {
    return 'devis'
  }

  /*
   * ========================================================
   * PLANIFIER UNE PRESTATION ≠ PRESTATION PLANIFIÉE
   * ========================================================
   *
   * "planifier" décrit une ACTION encore à effectuer.
   *
   * Une date portée par prochaine_action_commerciale_at
   * est l'échéance de cette action ; elle ne constitue
   * jamais à elle seule la date réelle de la prestation.
   *
   * Brain peut fournir une qualification_suggeree
   * incohérente. Le moteur métier HB+ garde ici
   * l'autorité sur l'invariant du pipeline.
   *
   * La transition vers "planifie" est réservée au chemin
   * qui possède réellement un événement/prestation daté.
   */
  if (
    brain?.commercial_intent ===
    'planifier'
  ) {
    return 'a_planifier'
  }

  if (
    brain?.commercial_intent ===
    'rendez_vous'
  ) {
    /*
     * Un rendez-vous commercial appartient à l'axe temporel.
     *
     * Il ne modifie pas à lui seul l'état du pipeline :
     * un prospect avec un rendez-vous reste un prospect,
     * un dossier en devis reste en devis, etc.
     *
     * "Planifié" est réservé à la prestation réellement
     * planifiée, notamment après acceptation du devis.
     */
    return null
  }

  if (
    brain?.commercial_intent ===
    'terminer'
  ) {
    return 'termine'
  }

  return (
    qualificationDepuisBrain(
      brain
    ) || null
  )
}


/**
 * Résout un conflit calendrier déjà détecté pendant
 * le routage commercial.
 *
 * Cette fonction ne reroute PAS l'élément Brain :
 * elle ne recrée ni contact ni opportunité.
 */
export async function resolveCommercialCalendarConflict({
  opportunityId,
  date,
  time = null,
  title = null,
  durationMinutes = 60,
  force = false,
} = {}) {
  if (!opportunityId || !date) {
    throw new Error(
      'Rendez-vous commercial incomplet'
    )
  }

  let conflicts = []

  if (
    time &&
    !force
  ) {
    conflicts =
      await getCalendarConflicts({
        date,
        time,
        durationMinutes,
        excludeOpportunityId:
          opportunityId,
      })
  }

  if (
    conflicts.length > 0
  ) {
    return {
      resolved: false,
      calendarConflict: true,
      calendarConflicts:
        conflicts,
      pendingMeeting: {
        opportunityId,
        date,
        time,
        title,
        durationMinutes,
      },
    }
  }

  const meetingResult =
    await syncCRMMeetingForOpportunity(
      opportunityId,
      {
        date,
        time,
        title,
        notes: null,
      }
    )

  if (
    !meetingResult?.event?.date
  ) {
    throw new Error(
      'Le rendez-vous commercial n’a pas pu être enregistré.'
    )
  }

  if (
    typeof window !== 'undefined'
  ) {
    window.dispatchEvent(
      new CustomEvent(
        'hb:crm:update',
        {
          detail: {
            source:
              'decharge_calendar_conflict',
            opportunityId,
          },
        }
      )
    )
  }

  return {
    resolved: true,
    calendarConflict: false,
    calendarConflicts: [],
    pendingMeeting: null,
    meeting:
      meetingResult.event,
  }
}


export async function routerElementCommercialDepuisDecharge({
  idea,
  utilisateurId = null,
  forceCalendarConflict = false,

  /*
   * ID d'une opportunité déjà traitée par un autre fait Brain
   * issu de la MÊME pensée utilisateur.
   *
   * Ce paramètre n'est jamais déduit du contact.
   */
  correlatedOpportunityId = null,

  /*
   * Provenance technique facultative de l'élément Brain.
   *
   * Ces valeurs sont fournies par la Décharge et serviront
   * au registre crm_actions. Elles ne participent jamais à
   * la résolution du contact ou de l'opportunité.
   */
  sourceType = null,
  sourceId = null,
  actionIdempotencyKey = null,
} = {}) {
  const brain =
    idea?._brain || null

  if (
    !brain?.commercial_detecte
  ) {
    return {
      handled: false,
      reason:
        'non_commercial',
    }
  }

  /*
   * L'opération commerciale doit être connue AVANT
   * la résolution du contact.
   *
   * Une nouvelle affaire peut créer automatiquement
   * une identité minimale dans Mon Réseau.
   *
   * Une mise à jour, elle, ne doit jamais inventer
   * rétroactivement un contact ou une affaire.
   */
  const operation =
    operationDepuisBrain(
      brain
    )

  let contactId =
    brain.contact_id ?? null

  let contactResolutionReason =
    contactId != null
      ? 'contact_id_brain'
      : null

  if (
    contactId == null &&
    brain.contact_name
  ) {
    const resolution =
      await resolveContactIdFromName(
        brain.contact_name
      )

    contactId =
      resolution.contactId

    contactResolutionReason =
      resolution.reason
  }

  /*
   * ==========================================================
   * NOUVELLE AFFAIRE + CONTACT INCONNU
   * ==========================================================
   *
   * Un prospect n'a pas besoin d'exister préalablement
   * dans Mon Réseau.
   *
   * Si Brain comprend qu'il s'agit d'une NOUVELLE affaire
   * commerciale et qu'une personne est explicitement nommée,
   * HB+ crée automatiquement son identité minimale.
   *
   * IMPORTANT :
   * - aucune coordonnée n'est inventée ;
   * - aucun contact n'est créé si le nom est ambigu ;
   * - une opération UPDATE ne crée jamais un contact absent.
   */
  if (
    contactId == null &&
    operation === 'create' &&
    contactResolutionReason ===
      'contact_non_resolu' &&
    String(
      brain.contact_name || ''
    ).trim()
  ) {
    const createdContact =
      await creerContact({
        /*
         * On conserve exactement le nom fourni par Brain
         * dans le champ minimal obligatoire.
         *
         * On ne tente pas ici de deviner prénom / nom :
         * l'identité pourra être enrichie ensuite.
         */
        prenom:
          String(
            brain.contact_name
          ).trim(),

        nom: '',
        categorie:
          'Professionnel',
      })

    contactId =
      createdContact?.id ||
      null

    if (contactId != null) {
      contactResolutionReason =
        'contact_cree_depuis_signal_commercial'
    }
  }

  /*
   * Si le contact reste introuvable :
   * - ambiguïté ;
   * - UPDATE sans identité connue ;
   * - absence réelle de nom exploitable.
   *
   * On ne fabrique rien.
   */
  if (
    contactId == null
  ) {
    return {
      handled: false,

      reason:
        contactResolutionReason ||
        'contact_non_resolu',

      contactName:
        brain.contact_name ||
        null,

      commercialOperation:
        operation,
    }
  }

  const relationResult =
    await ensureCRMRelationForContact(
      contactId
    )

  const relation =
    relationResult?.relation ||
    null

  if (!relation?.id) {
    throw new Error(
      'Relation CRM introuvable après routage commercial'
    )
  }

  const qualification =
    qualificationFinale(
      brain
    )

  let opportunity = null
  let opportunityCreated = false
  let resolutionReason = null

  /*
   * ==========================================================
   * CORRÉLATION INTRA-PENSÉE
   * ==========================================================
   *
   * Un CREATE ne doit JAMAIS réutiliser une opportunité
   * simplement parce que le contact est identique.
   *
   * Exception autorisée :
   * plusieurs faits Brain issus de la MÊME pensée peuvent
   * partager l'opportunité déjà créée par le premier fait.
   *
   * Exemple :
   * "Faire un devis pour Léa et rendez-vous demain à 14h"
   *
   * → fait devis : crée opportunité #42
   * → fait rendez-vous : reçoit correlatedOpportunityId = #42
   *
   * Une nouvelle pensée concernant Léa n'aura pas cette
   * corrélation et pourra donc créer une nouvelle affaire.
   */
  if (
    brain.commercial_intent === 'rendez_vous' &&
    correlatedOpportunityId != null
  ) {
    const {
      data: correlatedOpportunity,
      error: correlatedOpportunityError,
    } = await supabase
      .from('crm_opportunites')
      .select('*')
      .eq(
        'id',
        correlatedOpportunityId
      )
      .eq(
        'relation_id',
        relation.id
      )
      .maybeSingle()

    if (correlatedOpportunityError) {
      throw correlatedOpportunityError
    }

    if (correlatedOpportunity?.id) {
      opportunity =
        correlatedOpportunity

      resolutionReason =
        'opportunite_correlée_meme_pensee'
    }
  }

  /*
   * ==========================================================
   * CREATE
   * ==========================================================
   */
  if (
    operation === 'create' &&
    !opportunity?.id
  ) {
    const atomicCreateResult =
      await applyCRMBrainDischargeOpportunity({
        operation: 'create',

        relationId:
          relation.id,

        qualification:
          qualification === 'planifie'
            ? 'a_planifier'
            : qualification || 'prospecter',

        amount:
          brain.montant_commercial != null
            ? Number(
                brain.montant_commercial
              )
            : null,

        prestation:
          brain.prestation_commerciale ||
          null,

        nextActionTouched:
          brain
            .prochaine_action_commerciale_explicitement_demandee ===
            true,

        nextAction:
          brain
            .prochaine_action_commerciale_explicitement_demandee ===
            true
            ? (
                brain.prochaine_action_commerciale ||
                null
              )
            : null,

        nextActionAt:
          brain.commercial_intent ===
            'rendez_vous'
            ? null
            : (
                brain
                  .prochaine_action_commerciale_at ||
                null
              ),

        nextActionHasTime:
          brain.prochaine_action_commerciale_has_time ===
          true,

        markAsNew:
          true,

        summary:
          'Mutation principale CRM créée atomiquement par Brain depuis la Décharge.',
      })

    opportunity =
      atomicCreateResult?.opportunity ||
      null

    opportunityCreated = true
    resolutionReason =
      'nouvelle_opportunite'
  }

  /*
   * ==========================================================
   * UPDATE
   * ==========================================================
   */
  if (
    operation === 'update'
  ) {
    const resolution =
      await resolveOpportunity({
        brain,
        relationId:
          relation.id,
      })

    resolutionReason =
      resolution.reason

    /*
     * ABSOLU :
     * une instruction UPDATE ne doit
     * jamais fabriquer une nouvelle affaire
     * parce qu'on n'a pas trouvé la bonne.
     */
    if (
      !resolution.opportunity?.id
    ) {
      return {
        handled: false,

        reason:
          resolution.reason,

        commercialOperation:
          'update',

        contactId,

        relationId:
          relation.id,

        opportunityCandidates:
          resolution.candidates ||
          [],
      }
    }

    const changes = {
      markAsNew: true,
    }

    /*
     * La mutation principale atomique ne reçoit comme
     * prochaine action que ce que Brain a réellement compris
     * comme instruction explicite de l'utilisatrice.
     *
     * Les conséquences déterministes du moteur CRM
     * (ex. "Envoyer le devis") restent des règles HB+.
     */
    let brainNextActionTouched = false
    let brainNextAction = null
    let brainNextActionAt = null
    let brainNextActionHasTime = false

    let ruleNextActionTouched = false
    let ruleNextAction = null
    let ruleNextActionAt = null

    /*
     * ========================================================
     * NON-RÉGRESSION CONTEXTUELLE - INTENTION "PLANIFIER"
     * ========================================================
     *
     * "Planifier la prestation" peut être une prochaine action
     * explicite sans signifier que le pipeline doit revenir
     * vers "a_planifier".
     *
     * Si l'opportunité est déjà :
     * - planifie ;
     * - termine ;
     * - archive ;
     *
     * cette simple action ne doit jamais faire régresser
     * son état commercial.
     *
     * En revanche, depuis un état antérieur du pipeline,
     * "planifier" peut légitimement conduire à "a_planifier".
     */
    const preserveAdvancedQualification =
      brain.commercial_intent ===
        'planifier' &&
      [
        'planifie',
        'termine',
        'archive',
      ].includes(
        resolution.opportunity
          .qualification
      )

    if (
      qualification &&
      qualification !== 'planifie' &&
      !preserveAdvancedQualification
    ) {
      changes.qualification =
        qualification
    }

    if (
      brain.montant_commercial != null
    ) {
      changes.amount =
        Number(
          brain.montant_commercial
        )
    }

    if (
      brain.prestation_commerciale
    ) {
      changes.prestation =
        brain.prestation_commerciale
    }

    /*
     * Une instruction explicite Décharge
     * remplace la prochaine action.
     *
     * Si aucune date n'est fournie,
     * on conserve null :
     * l'automatisation prendra ensuite
     * le relais.
     */
    /*
     * ARCHIVER = clôture explicite du travail commercial actif.
     *
     * L'utilisatrice demande elle-même de sortir le dossier
     * du pipeline actif : aucune prochaine action ne doit
     * survivre, quelle que soit son ancienne provenance
     * (manual / rule / brain).
     *
     * On utilise volontairement le contrat atomique existant :
     * nextActionTouched=true + nextAction=null.
     */
    if (
      brain.commercial_intent ===
      'archiver'
    ) {
      brainNextActionTouched = true
      brainNextAction = null
      brainNextActionAt = null
      brainNextActionHasTime = false
    } else if (
      brain
        .prochaine_action_commerciale_explicitement_demandee ===
        true &&
      brain.prochaine_action_commerciale !=
        null &&
      brain.commercial_intent !==
        'rendez_vous'
    ) {
      /*
       * Une instruction explicite dans la Décharge
       * reste prioritaire sur toute règle automatique.
       *
       * Exception :
       * un rendez-vous commercial est déjà matérialisé
       * dans Planning via brain.date / brain.heure.
       * Il ne doit donc pas être dupliqué comme
       * prochaine action CRM.
       */
      brainNextActionTouched = true

      brainNextAction =
        brain.prochaine_action_commerciale

      brainNextActionAt =
        brain.prochaine_action_commerciale_at ||
        null

      brainNextActionHasTime =
        brain.prochaine_action_commerciale_has_time ===
        true
    } else if (
      brain.devis_statut_suggere ===
      'draft'
    ) {
      /*
       * Le devis est fait mais pas encore envoyé.
       */
      ruleNextActionTouched = true
      ruleNextAction =
        'Envoyer le devis'
      ruleNextActionAt =
        null
    } else if (
      brain.devis_statut_suggere ===
      'sent'
    ) {
      /*
       * Le devis vient d'être envoyé :
       * l'ancienne action "Faire le devis"
       * n'est plus vraie.
       *
       * Sans instruction temporelle explicite,
       * on laisse ensuite l'automatisation CRM
       * déterminer la relance.
       */
      ruleNextActionTouched = true
      ruleNextAction =
        null
      ruleNextActionAt =
        null
    } else if (
      brain.devis_statut_suggere ===
      'accepted'
    ) {
      /*
       * Aucun traitement ici.
       *
       * L'accord commercial générique possède désormais
       * la responsabilité de faire passer l'affaire
       * à "À planifier" et de poser la prochaine action.
       */
    }

    const atomicUpdateResult =
      await applyCRMBrainDischargeOpportunity({
        operation: 'update',

        relationId:
          relation.id,

        opportunityId:
          resolution.opportunity.id,

        qualification:
          changes.qualification ??
          null,

        amount:
          changes.amount ??
          null,

        prestation:
          changes.prestation ??
          null,

        nextActionTouched:
          brainNextActionTouched,

        nextAction:
          brainNextAction,

        nextActionAt:
          brainNextActionAt,

        nextActionHasTime:
          brainNextActionHasTime,

        markAsNew:
          false,

        summary:
          'Mutation principale CRM mise à jour atomiquement par Brain depuis la Décharge.',
      })

    opportunity =
      atomicUpdateResult?.opportunity ||
      null

    /*
     * Une conséquence déterministe du moteur CRM
     * reste une règle HB+, jamais une décision Brain.
     *
     * updateCRMOpportunity conserve ici le contrat
     * MANUEL > RÈGLE HB+ > BRAIN.
     */
    if (
      opportunity?.id &&
      ruleNextActionTouched
    ) {
      opportunity =
        await updateCRMOpportunity(
          opportunity.id,
          {
            nextAction:
              ruleNextAction,
            nextActionAt:
              ruleNextActionAt,
            nextActionHasTime:
              false,
            nextActionSource:
              'rule',
          }
        )
    }
  }

  if (!opportunity?.id) {
    throw new Error(
      'Opportunité CRM introuvable après routage commercial'
    )
  }

  /*
   * ==========================================================
   * ACTION COMMERCIALE EXPLICITE → CRM ACTIONS
   * ==========================================================
   *
   * crm_actions devient le registre persistant du travail
   * commercial encore à effectuer.
   *
   * IMPORTANT :
   * - on ne remplace PAS encore prochaine_action ;
   * - on ne transforme PAS une conséquence automatique HB+
   *   en action explicitement demandée ;
   * - un rendez-vous daté reste matérialisé dans Planning ;
   * - plusieurs actions issues d'une même pensée peuvent donc
   *   coexister sur la même opportunité.
   */
  let crmActionResult = null

  if (
    brain
      .prochaine_action_commerciale_explicitement_demandee ===
      true &&
    brain.prochaine_action_commerciale != null &&
    brain.commercial_intent !==
      'rendez_vous'
  ) {
    crmActionResult =
      await createCRMAction({
        opportunityId:
          opportunity.id,

        title:
          brain.prochaine_action_commerciale,

        dueAt:
          brain.prochaine_action_commerciale_at ||
          null,

        hasTime:
          brain.prochaine_action_commerciale_has_time ===
          true,

        source:
          'brain',

        actionType:
          brain.commercial_intent ||
          null,

        sourceType:
          sourceType ||
          null,

        sourceId:
          sourceId ||
          null,

        idempotencyKey:
          actionIdempotencyKey ||
          null,

        metadata: {
          commercial_intent:
            brain.commercial_intent ||
            null,
        },
      })
  }

  /*
   * ==========================================================
   * RENDEZ-VOUS COMMERCIAL → PLANNING
   * ==========================================================
   *
   * Une affaire réellement planifiée avec une date
   * devient un événement du Planning.
   *
   * IMPORTANT :
   * - brain.date / brain.heure = rendez-vous réel ;
   * - prochaine_action_commerciale_at = relance/action CRM ;
   * - ces deux temporalités ne sont jamais mélangées.
   *
   * Le helper est idempotent :
   * une nouvelle formulation de la même planification
   * met à jour l'événement lié au lieu d'en créer un autre.
   */
  let meetingResult = null
  let calendarConflict = false
  let calendarConflicts = []
  let pendingMeeting = null

  if (
    (
      brain.commercial_intent === 'rendez_vous' ||
      qualification === 'planifie'
    ) &&
    brain.date
  ) {
    /*
     * ORDRE MÉTIER OBLIGATOIRE :
     *
     * 1. créer / synchroniser le rendez-vous daté ;
     * 2. le rendez-vous devient la preuve de planification ;
     * 3. seulement ensuite passer l'affaire en Planifié.
     *
     * updateCRMOpportunity possède volontairement
     * un garde-fou qui refuserait l'ordre inverse.
     */
    const meetingTitle =
      brain.prestation_commerciale ||
      opportunity.prestation ||
      `Rendez-vous commercial avec ${
        brain.contact_name ||
        'le contact'
      }`

    if (
      brain.heure &&
      !forceCalendarConflict
    ) {
      calendarConflicts =
        await getCalendarConflicts({
          date: brain.date,
          time: brain.heure,
          durationMinutes: 60,
          excludeOpportunityId:
            opportunity.id,
        })

      calendarConflict =
        calendarConflicts.length > 0
    }

    if (calendarConflict) {
      pendingMeeting = {
        opportunityId:
          opportunity.id,
        date:
          brain.date,
        time:
          brain.heure ||
          null,
        title:
          meetingTitle,
        durationMinutes: 60,
      }
    } else {
      meetingResult =
        await applyCRMBrainMeeting(
          opportunity.id,
          {
            date: brain.date,
            time:
              brain.heure ||
              null,
            title:
              meetingTitle,
            notes: null,
            summary: [
              'Rendez-vous commercial synchronisé atomiquement par Brain depuis la Décharge.',
              `Date : ${brain.date}.`,
              brain.heure
                ? `Heure : ${brain.heure}.`
                : null,
              `Titre : ${meetingTitle}.`,
            ]
              .filter(Boolean)
              .join(' '),
          }
        )

      if (!meetingResult?.event?.date) {
        throw new Error(
          'Le rendez-vous commercial n’a pas pu être daté.'
        )
      }
    }

    /*
     * Un simple rendez-vous commercial ne déplace pas
     * l'opportunité dans le pipeline.
     *
     * Seule une vraie prestation à planifier peut faire
     * passer le dossier en "planifie".
     */
    if (
      qualification === 'planifie' &&
      !calendarConflict
    ) {
      const qualificationResult =
        await applyCRMBrainQualification(
          opportunity.id,
          {
            qualification: 'planifie',
            summary:
              'Qualification CRM passée à Planifié atomiquement par Brain depuis la Décharge après création du rendez-vous daté.',
          }
        )

      opportunity =
        qualificationResult?.opportunity ||
        opportunity
    }
  }

  /*
   * ==========================================================
   * DEVIS - AXE DOCUMENTAIRE
   * ==========================================================
   */
  let quoteResult = null

  if (
    brain.devis_statut_suggere
  ) {
    quoteResult =
      await applyCRMBrainQuoteStatus(
        opportunity.id,
        {
          status:
            brain.devis_statut_suggere,

          summary: [
            'Statut du devis appliqué atomiquement par Brain depuis la Décharge.',
            `Statut : ${brain.devis_statut_suggere}.`,
            brain.devis_statut_suggere ===
            'accepted'
              ? 'Conséquence métier : la relation devient cliente.'
              : null,
          ]
            .filter(Boolean)
            .join(' '),
        }
      )

  }


  /*
   * ==========================================================
   * ACCORD COMMERCIAL
   * ==========================================================
   *
   * Un devis accepté est une preuve possible d'accord,
   * mais l'accord commercial est désormais une règle métier
   * indépendante du document.
   */
  let commercialAgreementResult = null

  const hasCommercialAgreement =
    brain.commercial_intent ===
      'accord_commercial' ||
    brain.devis_statut_suggere ===
      'accepted'

  if (hasCommercialAgreement) {
    commercialAgreementResult =
      await applyCRMCommercialAgreement(
        opportunity.id,
        {
          summary:
            brain.devis_statut_suggere ===
              'accepted'
              ? 'Accord commercial appliqué après acceptation explicite du devis.'
              : 'Accord commercial explicite appliqué par Brain.',
        }
      )

    opportunity =
      commercialAgreementResult?.opportunity ||
      opportunity
  }


  /*
   * ==========================================================
   * AUTOMATISATION - RELANCE APRÈS ENVOI DU DEVIS
   * ==========================================================
   *
   * Le devis a déjà été muté atomiquement par Brain.
   *
   * Cette étape applique uniquement la conséquence CRM :
   * - devis réellement envoyé ;
   * - aucune prochaine action explicite demandée ;
   * - aucune date explicite donnée ;
   * - action manuelle existante toujours préservée ;
   * - relance typée quote_followup.
   *
   * Aucun libellé existant n'est réinterprété.
   */
  if (
    brain.devis_statut_suggere === 'sent' &&
    brain
      .prochaine_action_commerciale_explicitement_demandee !==
      true &&
    !brain.prochaine_action_commerciale_at &&
    quoteResult?.quote?.id
  ) {
    await scheduleCRMBrainSentQuoteFollowup(
      opportunity.id,
      quoteResult.quote.id
    )
  }

  /*
   * ==========================================================
   * FACTURE - AXE DOCUMENTAIRE
   * ==========================================================
   */
  let invoiceResult = null

  if (
    brain.facture_statut_suggere
  ) {
    invoiceResult =
      await applyCRMBrainInvoiceStatus(
        opportunity.id,
        {
          status:
            brain.facture_statut_suggere,

          summary: [
            'Statut de facture appliqué atomiquement par Brain depuis la Décharge.',
            `Statut : ${brain.facture_statut_suggere}.`,
          ]
            .filter(Boolean)
            .join(' '),
        }
      )

    /*
     * FACTURE / PAIEMENT = axe documentaire et financier.
     *
     * Aucun statut de facture ne modifie
     * la qualification commerciale du dossier.
     */
  }

  /*
   * ==========================================================
   * FACTURE → CONTINUITÉ BRAIN
   * ==========================================================
   *
   * La Décharge et le CRM doivent produire la même
   * conséquence cognitive après une mutation documentaire.
   *
   * La facture est d'abord mutée atomiquement.
   * Brain relit ensuite l'état réellement persisté.
   */
  const invoiceBrainEventType =
    brain.facture_statut_suggere === 'draft'
      ? 'invoice_draft'
      : brain.facture_statut_suggere === 'sent'
        ? 'invoice_sent'
        : brain.facture_statut_suggere === 'paid'
          ? 'invoice_paid'
          : brain.facture_statut_suggere === 'late'
            ? 'invoice_late'
            : brain.facture_statut_suggere === 'cancelled'
              ? 'invoice_cancelled'
              : null

  if (
    invoiceResult?.invoice?.id &&
    invoiceBrainEventType
  ) {
    await reevaluerApresEvenementCRMSansBloquer({
      opportunityId:
        opportunity.id,

      type:
        invoiceBrainEventType,

      details: {
        facture_id:
          invoiceResult.invoice.id,

        numero:
          invoiceResult.invoice.numero ||
          null,

        statut_facture:
          brain.facture_statut_suggere,

        source:
          'decharge',
      },
    })
  }

  /*
   * ==========================================================
   * PRESTATION TERMINÉE → CONTINUITÉ BRAIN
   * ==========================================================
   *
   * On déclenche la réévaluation APRÈS les mutations devis /
   * facture de cette même Décharge.
   *
   * Brain relit ainsi l'état documentaire final du dossier.
   *
   * Exemple :
   * "La prestation de Sophie est terminée et j'ai envoyé
   * la facture"
   *
   * → qualification = termine
   * → facture réellement mise à jour
   * → seulement ensuite Brain décide de la suite.
   */
  if (
    brain.commercial_intent === 'terminer' &&
    opportunity?.id
  ) {
    await reevaluerApresEvenementCRMSansBloquer({
      opportunityId:
        opportunity.id,

      type:
        'prestation_completed',

      details: {
        qualification:
          'termine',

        source:
          'decharge',
      },
    })
  }

  if (
    typeof window !== 'undefined'
  ) {
    window.dispatchEvent(
      new CustomEvent(
        'hb:crm:update',
        {
          detail: {
            source:
              'decharge',

            operation,

            relationId:
              relation.id,

            opportunityId:
              opportunity.id,

            contactId,

            utilisateurId,

            quoteId:
              quoteResult?.quote?.id ||
              invoiceResult?.quote?.id ||
              null,

            invoiceId:
              invoiceResult?.invoice?.id ||
              null,
          },
        }
      )
    )
  }

  return {
    handled: true,

    commercialOperation:
      operation,

    relation,

    opportunity,

    quote:
      quoteResult?.quote ||
      invoiceResult?.quote ||
      null,

    invoice:
      invoiceResult?.invoice ||
      null,

    created:
      relationResult.created,

    opportunityCreated,

    resolutionReason,

    calendarConflict,

    calendarConflicts,

    pendingMeeting,

    meeting:
      meetingResult?.event ||
      null,

    /*
     * Action explicite persistée dans le registre crm_actions.
     *
     * applied=true  → créée pendant cette exécution.
     * applied=false → déjà présente grâce à l'idempotence.
     */
    crmAction:
      crmActionResult?.action ||
      null,

    crmActionApplied:
      crmActionResult?.applied === true,

    crmActionReason:
      crmActionResult?.reason ||
      null,

    qualification:
      opportunity.qualification ||
      qualification ||
      null,
  }
}
