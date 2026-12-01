import {
  routerElementCommercialDepuisDecharge,
} from '../commercialOrchestrationService.js'

import {
  addCRMInteraction,
} from '../../features/crm/crmService.js'

import {
  resolveBrainMission,
  attachBrainMission,
} from './brainCRMMissionService.js'

import {
  resolveBrainDocumentOpportunity,
  resolveBrainCommercialDocument,
  applyBrainCommercialDocumentStatus,
} from './brainCRMDocumentService.js'

import {
  applyCRMCommercialAgreement,
} from '../../features/crm/crmService.js'


function makeExecutionId() {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID()
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}


function getElementText(element, fallback = '') {
  return (
    element?.texte_original ||
    element?.texte ||
    element?.title ||
    element?.titre ||
    element?.action ||
    element?.prochaine_action ||
    fallback
  )
}


function describeCRMResult({
  element,
  result,
}) {
  const brain = element || {}

  const contactName =
    brain.contact_name ||
    result?.contactName ||
    result?.relation?.nom ||
    null

  const action =
    brain.prochaine_action_commerciale ||
    null

  const intent =
    brain.commercial_intent ||
    null

  const quoteStatus =
    brain.devis_statut_suggere ||
    null

  const invoiceStatus =
    brain.facture_statut_suggere ||
    null

  if (action) {
    return action
  }

  if (quoteStatus) {
    const labels = {
      draft: 'Devis à préparer',
      sent: 'Devis envoyé',
      accepted: 'Devis accepté',
      refused: 'Devis refusé',
      cancelled: 'Devis annulé',
    }

    const label =
      labels[quoteStatus] ||
      'Devis mis à jour'

    return contactName
      ? `${label} pour ${contactName}`
      : label
  }

  if (invoiceStatus) {
    const labels = {
      draft: 'Facture à préparer',
      sent: 'Facture envoyée',
      paid: 'Facture payée',
      late: 'Facture en retard',
      cancelled: 'Facture annulée',
    }

    const label =
      labels[invoiceStatus] ||
      'Facture mise à jour'

    return contactName
      ? `${label} pour ${contactName}`
      : label
  }

  if (intent === 'rendez_vous') {
    return contactName
      ? `Rendez-vous CRM avec ${contactName}`
      : 'Rendez-vous CRM'
  }

  if (contactName) {
    return `CRM mis à jour pour ${contactName}`
  }

  return 'CRM mis à jour'
}


/**
 * Exécute uniquement les éléments explicitement détectés
 * comme commerciaux par Brain.
 *
 * IMPORTANT :
 * - le routeur métier existant reste la source de vérité ;
 * - aucune réussite n'est inventée ;
 * - handled === true est nécessaire pour annoncer une action ;
 * - plusieurs faits d'un même message peuvent partager
 *   l'opportunité résolue pendant cette exécution.
 */
/**
 * Exécute un choix documentaire déjà résolu par Brain.
 *
 * Cette fonction ne fait aucune nouvelle interprétation :
 * le document doit appartenir aux candidats exacts conservés
 * lors de l'ambiguïté précédente.
 */
export async function executerChoixDocumentCRMDepuisConversation({
  pendingDecision,
  documentId,
}) {
  if (
    pendingDecision?.type !==
      'commercial_document_choice'
  ) {
    return {
      handled: false,
      reason: 'decision_document_invalide',
    }
  }

  const candidates =
    Array.isArray(pendingDecision.candidates)
      ? pendingDecision.candidates
      : []

  const selectedCandidate =
    candidates.find(
      candidate =>
        Number(candidate?.id) ===
        Number(documentId)
    )

  if (!selectedCandidate?.id) {
    return {
      handled: false,
      reason: 'document_hors_choix',
    }
  }

  const opportunityId =
    Number(pendingDecision.opportunityId)

  const documentType =
    String(
      pendingDecision.documentType || ''
    ).trim()

  const commercialStatus =
    String(
      pendingDecision.commercialStatus || ''
    ).trim()

  if (
    !opportunityId ||
    !documentType ||
    !commercialStatus
  ) {
    return {
      handled: false,
      reason: 'decision_document_incomplete',
    }
  }

  /*
   * On recharge les documents depuis la source réelle.
   * L'état React n'est jamais considéré comme une preuve
   * suffisante pour effectuer une mutation.
   */
  const {
    loadCommercialDocumentsForOpportunity,
  } = await import(
    '../commercialDocumentService.js'
  )

  const documents =
    await loadCommercialDocumentsForOpportunity(
      opportunityId
    )

  const document =
    (documents || []).find(
      item =>
        Number(item?.id) ===
          Number(selectedCandidate.id) &&
        item?.document_type ===
          documentType &&
        item?.statut !== 'cancelled'
    )

  if (!document?.id) {
    return {
      handled: false,
      reason:
        'document_choisi_introuvable_ou_incompatible',
    }
  }

  /*
   * Même invariant que le flux documentaire principal :
   * l'accord commercial n'est appliqué qu'après
   * résolution du document exact.
   */
  if (commercialStatus === 'accepted') {
    await applyCRMCommercialAgreement(
      opportunityId,
      {
        summary:
          `Document commercial accepté via Brain : ${
            document.titre ||
            document.file_name ||
            documentType
          }`,
      }
    )
  }

  const mutation =
    await applyBrainCommercialDocumentStatus({
      document,
      commercialStatus,
    })

  window.dispatchEvent(
    new CustomEvent('hb:crm:update')
  )

  return {
    handled: true,
    opportunityId,
    document,
    mutation,
    label:
      document.titre ||
      document.file_name ||
      'Document commercial',
  }
}



export async function executerElementsCRMDepuisConversation({
  elements,
  texteOriginal,
  utilisateurId,
}) {
  if (!utilisateurId) {
    throw new Error(
      'Utilisateur requis pour exécuter une action CRM.'
    )
  }

  const analyses =
    Array.isArray(elements)
      ? elements
      : []

  const commerciaux =
    analyses
      .map((brain, index) => ({
        brain,
        index,
      }))
      .filter(
        ({ brain }) =>
          brain?.commercial_detecte === true
      )

  if (!commerciaux.length) {
    return {
      detected: false,
      handled: [],
      unresolved: [],
    }
  }

  const executionId =
    makeExecutionId()

  /*
   * Une conversation correspond ici à une pensée source.
   * Tous les faits commerciaux produits par la même analyse
   * peuvent donc converger vers l'opportunité résolue
   * par le premier fait.
   */
  let correlatedOpportunityId = null

  const handled = []
  const unresolved = []

  for (const {
    brain,
    index,
  } of commerciaux) {

    const sourceId =
      `brain-conversation:${executionId}`

    const actionIdempotencyKey = [
      'brain-conversation',
      'crm-action',
      executionId,
      index,
    ].join(':')

    /*
     * DOCUMENTS COMMERCIAUX V1
     *
     * Le premier passage dans le routeur sert à résoudre
     * le contact, la relation et l'opportunité.
     *
     * Une conséquence d'accord commercial liée à un
     * document ne doit JAMAIS être appliquée avant que
     * le document exact soit résolu.
     *
     * On neutralise donc uniquement les anciens signaux
     * documentaires susceptibles de muter le pipeline.
     *
     * Le brain original reste intact et sera utilisé
     * ensuite pour la résolution et la mutation du
     * document exact.
     */
    const isCommercialDocumentRequest =
      Boolean(
        String(
          brain?.document_commercial_type || ''
        ).trim() &&
        String(
          brain?.document_commercial_statut || ''
        ).trim()
      )

    const routingBrain =
      isCommercialDocumentRequest
        ? {
            ...brain,

            /*
             * commercial_operation reste inchangé.
             * Le routeur sait donc toujours qu'il s'agit
             * d'une mise à jour d'affaire existante.
             */
            commercial_intent:
              'document_commercial',

            /*
             * Les anciens champs devis ne doivent pas
             * produire de conséquence avant résolution
             * du document V1 exact.
             */
            devis_statut_suggere:
              null,
          }
        : brain

    const idea = {
      id: index,

      texte:
        getElementText(
          brain,
          texteOriginal
        ),

      type:
        brain?.type ||
        'Tâche',

      sphere: 'pro',

      keep: true,

      _destinationBrain:
        'commercial',

      _brainType:
        brain?.type ||
        null,

      _brainDate:
        brain?.date ||
        null,

      _brainHeure:
        brain?.heure ||
        null,

      _brainDeadline:
        brain?.deadline ||
        null,

      _brain:
        routingBrain,
    }

    try {
      const result =
        await routerElementCommercialDepuisDecharge({
          idea,

          utilisateurId,

          correlatedOpportunityId,

          sourceType:
            'brain_conversation',

          sourceId,

          actionIdempotencyKey,
        })

      let effectiveResult = result

      /*
       * DOCUMENTS COMMERCIAUX V1
       *
       * Dès qu'une instruction vise explicitement un
       * document existant, le type du document participe
       * à la résolution de l'affaire.
       *
       * Le routeur général peut :
       * - trouver une affaire ;
       * - en trouver plusieurs ;
       * - ne pas en trouver.
       *
       * Mais pour une mutation documentaire, une affaire
       * n'est définitive que si elle est compatible avec
       * le document demandé.
       *
       * On ne choisit jamais la plus récente.
       */
      const requestedDocumentType =
        String(
          brain?.document_commercial_type || ''
        ).trim()

      const requestedDocumentStatus =
        String(
          brain?.document_commercial_statut || ''
        ).trim()

      if (
        requestedDocumentType &&
        requestedDocumentStatus
      ) {
        const relationId =
          result?.relationId ||
          effectiveResult?.relation?.id ||
          null

        if (!relationId) {
          unresolved.push({
            brain,
            reason:
              result?.reason ||
              'relation_document_non_resolue',
          })

          continue
        }

        const documentOpportunity =
          await resolveBrainDocumentOpportunity({
            relationId,
            documentType:
              requestedDocumentType,
          })

        if (
          documentOpportunity?.status !==
            'resolved' ||
          !documentOpportunity?.opportunityId
        ) {
          unresolved.push({
            brain,
            reason:
              documentOpportunity?.reason ||
              'opportunite_document_non_resolue',
            documentOpportunity,
          })

          continue
        }

        const resolvedDocumentOpportunityId =
          documentOpportunity.opportunityId

        const currentOpportunityId =
          effectiveResult?.opportunity?.id ||
          null

        if (
          effectiveResult?.handled !== true ||
          Number(currentOpportunityId) !==
            Number(resolvedDocumentOpportunityId)
        ) {
          /*
           * IMPORTANT :
           * la pré-résolution documentaire n'est pas encore
           * une autorisation de mutation métier.
           *
           * On conserve donc le Brain neutralisé utilisé lors
           * du premier routage. Le Brain original ne sera
           * réutilisé qu'après résolution du document exact.
           *
           * Cela garantit notamment que :
           * - un contrat signé ne déclenche pas encore l'accord ;
           * - un devis accepté ne déclenche pas encore l'accord ;
           * - un refus n'archive rien ;
           * - plusieurs documents compatibles restent sans effet.
           */
          const retryBrain = {
            ...routingBrain,
            crm_opportunite_id:
              resolvedDocumentOpportunityId,
          }

          const retryIdea = {
            ...idea,
            _brain: retryBrain,
          }

          effectiveResult =
            await routerElementCommercialDepuisDecharge({
              idea: retryIdea,
              utilisateurId,
              correlatedOpportunityId:
                resolvedDocumentOpportunityId,
              sourceType:
                'brain_conversation',
              sourceId,
              actionIdempotencyKey:
                `${actionIdempotencyKey}:document-opportunity`,
            })
        }
      }

      if (
        effectiveResult?.handled === true
      ) {
        const opportunityId =
          effectiveResult?.opportunity?.id ||
          correlatedOpportunityId ||
          null


        if (
          !correlatedOpportunityId &&
          opportunityId
        ) {
          correlatedOpportunityId =
            opportunityId
        }

        let missionResolution = null
        let missionAttachment = null

        const requestedMission =
          String(
            brain?.prestation_commerciale || ''
          ).trim()

        if (
          opportunityId &&
          requestedMission
        ) {
          try {
            missionResolution =
              await resolveBrainMission(
                requestedMission
              )

            if (
              missionResolution?.status ===
                'resolved' &&
              missionResolution?.item
            ) {
              missionAttachment =
                await attachBrainMission({
                  opportunityId,

                  item:
                    missionResolution.item,

                  opportunityPriceHt:
                    brain?.montant_commercial != null
                      ? Number(
                          brain.montant_commercial
                        )
                      : null,
                })

              /*
               * V1 DOCUMENTS COMMERCIAUX
               *
               * Brain peut identifier la mission et la
               * rattacher à l'opportunité.
               *
               * La génération automatique de devis est
               * volontairement désactivée en V1.
               *
               * Le moteur documentaire historique reste
               * disponible pour une future V2.
               */
            }
          } catch (missionError) {
            console.warn(
              '[HB+] Résolution mission Brain CRM :',
              missionError
            )

            missionResolution = {
              status: 'error',
              requestedName:
                requestedMission,
              matches: [],
              reason:
                missionError?.message ||
                'erreur_mission',
            }
          }
        }

        let documentResolution = null
        let documentMutation = null

        const requestedDocumentType =
          String(
            brain?.document_commercial_type ||
            ''
          ).trim()

        const requestedDocumentStatus =
          String(
            brain?.document_commercial_statut ||
            ''
          ).trim()

        if (
          opportunityId &&
          requestedDocumentType &&
          requestedDocumentStatus
        ) {
          try {
            documentResolution =
              await resolveBrainCommercialDocument({
                opportunityId,
                documentType:
                  requestedDocumentType,
              })

            if (
              documentResolution?.status ===
              'resolved' &&
              documentResolution?.document
            ) {
              /*
               * Même règle que l'UI :
               * l'accord commercial est validé
               * avant de marquer le document accepté.
               */
              if (
                requestedDocumentStatus ===
                'accepted'
              ) {
                await applyCRMCommercialAgreement(
                  opportunityId,
                  {
                    summary:
                      `Document commercial accepté via Brain : ${
                        documentResolution.document
                          .titre ||
                        documentResolution.document
                          .file_name ||
                        requestedDocumentType
                      }`,
                  }
                )
              }

              documentMutation =
                await applyBrainCommercialDocumentStatus({
                  document:
                    documentResolution.document,

                  commercialStatus:
                    requestedDocumentStatus,
                })
            }
          } catch (documentError) {
            console.warn(
              '[HB+] Document commercial Brain CRM :',
              documentError
            )

            documentResolution = {
              status: 'error',
              reason:
                documentError?.message ||
                'erreur_document_commercial',
              matches: [],
            }
          }
        }

        /*
         * DOCUMENTS COMMERCIAUX V1
         *
         * Une demande documentaire explicite ne peut être
         * annoncée comme réussie que si le document exact
         * a été résolu et sa mutation appliquée/idempotente.
         *
         * En particulier :
         * - aucun document trouvé = unresolved
         * - plusieurs documents compatibles = unresolved
         * - erreur documentaire = unresolved
         *
         * Brain ne choisit jamais arbitrairement.
         */
        if (
          requestedDocumentType &&
          requestedDocumentStatus &&
          (
            documentResolution?.status !==
              'resolved' ||
            !documentMutation
          )
        ) {
          unresolved.push({
            brain,

            /*
             * Contexte transactionnel exact utilisé par
             * Brain pour reprendre la conversation sans
             * devoir résoudre à nouveau l'opportunité.
             */
            opportunityId,

            reason:
              documentResolution?.reason ||
              'document_commercial_non_resolu',

            documentResolution,
          })

          continue
        }

        if (opportunityId) {
          try {
            await addCRMInteraction(
              opportunityId,
              {
                type: 'brain',
                channel: 'Brain',
                summary:
                  texteOriginal ||
                  idea.texte ||
                  '',
                sourceType:
                  'brain_conversation',
                sourceId,
              }
            )
          } catch (interactionError) {
            /*
             * L'action CRM principale a déjà réussi.
             * Une erreur de journal secondaire ne doit
             * donc pas transformer cette réussite en échec.
             */
            console.warn(
              '[HB+] Journal interaction Brain CRM :',
              interactionError
            )
          }
        }

        handled.push({
          brain,
          result: effectiveResult,

          opportunityId,

          missionResolution,
          missionAttachment,

          documentResolution,
          documentMutation,

          label:
            documentMutation
              ? (
                  brain?.contact_name
                    ? `Document commercial mis à jour pour ${brain.contact_name}`
                    : 'Document commercial mis à jour'
                )
              : missionAttachment?.quoteDraft
                ? (
                    brain?.contact_name
                      ? `Brouillon de devis préparé pour ${brain.contact_name}`
                      : 'Brouillon de devis préparé'
                  )
                : describeCRMResult({
                    element: brain,
                    result,
                  }),
        })

        continue
      }

      unresolved.push({
        brain,
        reason:
          result?.reason ||
          'non_resolu',
      })

    } catch (error) {
      console.warn(
        '[HB+] Brain conversation → CRM :',
        error
      )

      unresolved.push({
        brain,
        reason:
          error?.message ||
          'erreur_routage',
      })
    }
  }

  if (
    handled.length > 0 &&
    typeof window !== 'undefined'
  ) {
    window.dispatchEvent(
      new CustomEvent(
        'hb:crm:update',
        {
          detail: {
            source:
              'brain_conversation',
          },
        }
      )
    )
  }

  return {
    detected: true,
    handled,
    unresolved,
  }
}
