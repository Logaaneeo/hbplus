import { useEffect, useRef, useState } from 'react'
import { analyserDechargeAvecBrain } from '../../services/brain/dechargeService.js'
import { demanderAssistantBrain } from '../../services/brain/assistantService.js'
import { planBrainAction } from '../../services/brain/brainActionPlannerService.js'
import { classifyBrainActionConfirmation } from '../../services/brain/brainActionConfirmationService.js'
import { executeBrainAction } from '../../services/brain/brainActionExecutionService.js'
import { routerBrainCapabilities } from '../../services/brain/brainCapabilityRouterService.js'
import {
  readBrainCapabilities,
  getCommercialDiagnosticIntent,
  lockImmediateCommercialAttentionContext,
  renderCommercialDiagnostic,
} from '../../services/brain/brainCapabilityRegistry.js'
import {
  executerElementsCRMDepuisConversation,
  executerChoixDocumentCRMDepuisConversation,
} from '../../services/brain/brainCRMConversationService.js'
import '../../styles/components/global-decharge.css'

function texteElementBrain(element) {
  if (!element || typeof element !== 'object') {
    return null
  }

  return (
    element.texte ||
    element.titre ||
    element.action ||
    element.prochaine_action ||
    element.contenu ||
    null
  )
}

function assistantClaimsCompletedMutation(
  response = ''
) {
  const value =
    String(response || '')
      .trim()
      .toLocaleLowerCase('fr-FR')

  if (!value) return false

  const forbiddenClaims = [
    "c'est fait",
    'c’est fait',
    "j'ai ajouté",
    'j’ai ajouté',
    "j'ai créé",
    'j’ai créé',
    "j'ai enregistré",
    'j’ai enregistré',
    "j'ai modifié",
    'j’ai modifié',
    "j'ai supprimé",
    'j’ai supprimé',
    "j'ai planifié",
    'j’ai planifié',
    "j'ai envoyé",
    'j’ai envoyé',
    "j'ai rattaché",
    'j’ai rattaché',
    'est maintenant enregistré',
    'est maintenant enregistrée',
    'a été mis à jour',
    'a été mise à jour',
    'a été modifié',
    'a été modifiée',
    'a été ajouté',
    'a été ajoutée',
    'a été enregistré',
    'a été enregistrée',
    'a été supprimé',
    'a été supprimée',
    "c'est enregistré",
    'c’est enregistré',
    "c'est ajouté",
    'c’est ajouté',
    "c'est modifié",
    'c’est modifié',
    "c'est mis à jour",
    'c’est mis à jour',
  ]

  return forbiddenClaims.some(
    claim => value.includes(claim)
  )
}


function resumeAnalyse(elements) {
  if (!Array.isArray(elements) || !elements.length) {
    return (
      "Je n'ai pas réussi à interpréter ça correctement. " +
      "Reformule-moi simplement ce que tu veux que je retienne ou que je fasse."
    )
  }

  const lignes = elements
    .map((element) => {
      const texte = texteElementBrain(element)

      if (!texte) return null

      const type =
        element.type ||
        element.categorie ||
        element.intention ||
        null

      return type
        ? `• ${texte} · ${type}`
        : `• ${texte}`
    })
    .filter(Boolean)

  if (!lignes.length) {
    return "C'est compris. Je garde ça en contexte."
  }

  return [
    "J'ai compris :",
    "",
    ...lignes,
  ].join('\n')
}

export default function GlobalDechargeBubble({
  user,
  onNavigate,
}) {
  const [ouverte, setOuverte] = useState(false)
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)

  /*
   * Décision CRM transactionnelle en attente.
   *
   * Les IDs viennent exclusivement du resolver CRM.
   * Une réponse comme "le deuxième" ne repasse donc
   * jamais par l'interprétation générale de Brain.
   */
  const [
    pendingCRMDecision,
    setPendingCRMDecision,
  ] = useState(null)

  /*
   * Action Brain conversationnelle en cours.
   *
   * Tant qu'une action attend des informations ou une
   * confirmation, les réponses suivantes continuent cette
   * transaction sans repasser par la classification générale.
   */
  const [
    pendingBrainAction,
    setPendingBrainAction,
  ] = useState(null)

  const [messages, setMessages] = useState([
    {
      id: 'brain-welcome',
      role: 'brain',
      texte:
        "Dis-moi ce que tu as en tête. Un client à relancer, " +
        "un rendez-vous, quelque chose à ne pas oublier, " +
        "une question sur ton activité… Je m'occupe de comprendre.",
    },
  ])

  const finRef = useRef(null)

  useEffect(() => {
    function ouvrirBrain() {
      setOuverte(true)
    }

    /*
     * Compatibilité :
     * les anciens appels peuvent continuer à déclencher
     * hb:ouvrir-decharge pendant la transition.
     */
    window.addEventListener(
      'hb:ouvrir-decharge',
      ouvrirBrain
    )

    window.addEventListener(
      'hb:ouvrir-brain',
      ouvrirBrain
    )

    return () => {
      window.removeEventListener(
        'hb:ouvrir-decharge',
        ouvrirBrain
      )

      window.removeEventListener(
        'hb:ouvrir-brain',
        ouvrirBrain
      )
    }
  }, [])

  useEffect(() => {
    if (!ouverte) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOuverte(false)
      }
    }

    document.addEventListener(
      'keydown',
      handleKeyDown
    )

    const previousOverflow =
      document.body.style.overflow

    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener(
        'keydown',
        handleKeyDown
      )

      document.body.style.overflow =
        previousOverflow
    }
  }, [ouverte])

  useEffect(() => {
    finRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    })
  }, [messages, envoi])

  function normaliserChoixDocument(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
  }

  function indexChoixDocument(
    value,
    candidates
  ) {
    const normalized =
      normaliserChoixDocument(value)

    const aliases = {
      '1': 0,
      '1er': 0,
      'premier': 0,
      'le premier': 0,
      'premiere': 0,
      'la premiere': 0,

      '2': 1,
      '2e': 1,
      '2eme': 1,
      'deuxieme': 1,
      'le deuxieme': 1,
      'second': 1,
      'le second': 1,
      'seconde': 1,
      'la seconde': 1,

      '3': 2,
      '3e': 2,
      '3eme': 2,
      'troisieme': 2,
      'le troisieme': 2,
      'la troisieme': 2,
    }

    if (
      Object.prototype.hasOwnProperty.call(
        aliases,
        normalized
      )
    ) {
      const index = aliases[normalized]

      return candidates?.[index]
        ? index
        : -1
    }

    const titleMatches =
      (candidates || [])
        .map((candidate, index) => ({
          index,
          title:
            normaliserChoixDocument(
              candidate?.title
            ),
        }))
        .filter(
          item =>
            item.title &&
            (
              normalized === item.title ||
              normalized.includes(item.title) ||
              item.title.includes(normalized)
            )
        )

    return titleMatches.length === 1
      ? titleMatches[0].index
      : -1
  }

  function libelleTypeDocument(
    type,
    count
  ) {
    const plural = count > 1

    const labels = {
      quote:
        plural ? 'devis' : 'devis',

      contract:
        plural ? 'contrats' : 'contrat',

      mission_letter:
        plural
          ? 'lettres de mission'
          : 'lettre de mission',

      commercial_proposal:
        plural
          ? 'propositions commerciales'
          : 'proposition commerciale',

      purchase_order:
        plural
          ? 'bons de commande'
          : 'bon de commande',

      custom:
        plural
          ? 'documents'
          : 'document',
    }

    return (
      labels[type] ||
      (
        plural
          ? 'documents'
          : 'document'
      )
    )
  }

  function statutDocumentPasse(status) {
    if (status === 'accepted') {
      return 'accepté'
    }

    if (status === 'refused') {
      return 'refusé'
    }

    if (status === 'expired') {
      return 'expiré'
    }

    return 'mis à jour'
  }

  async function envoyer() {
    const valeur = texte.trim()

    if (!valeur || envoi) return

    const messageUtilisateur = {
      id: `user-${Date.now()}`,
      role: 'user',
      texte: valeur,
    }

    setMessages((actuels) => [
      ...actuels,
      messageUtilisateur,
    ])

    setTexte('')
    setEnvoi(true)

    try {
      /*
       * Une décision documentaire est déjà en attente.
       *
       * La réponse suivante est interprétée comme un choix
       * déterministe et ne repasse pas dans Brain.
       */
      if (
        pendingCRMDecision?.type ===
          'commercial_document_choice'
      ) {
        const normalized =
          normaliserChoixDocument(
            valeur
          )

        if (
          normalized === 'annule' ||
          normalized === 'annuler'
        ) {
          setPendingCRMDecision(null)

          setMessages((actuels) => [
            ...actuels,
            {
              id:
                `brain-${Date.now()}`,
              role: 'brain',
              texte:
                "D'accord. Je n'ai rien modifié.",
            },
          ])

          return
        }

        const candidates =
          pendingCRMDecision.candidates || []

        const selectedIndex =
          indexChoixDocument(
            valeur,
            candidates
          )

        if (selectedIndex < 0) {
          setMessages((actuels) => [
            ...actuels,
            {
              id:
                `brain-${Date.now()}`,
              role: 'brain',
              texte:
                `Je n'ai pas identifié lequel. ` +
                `Réponds avec un numéro entre 1 et ${candidates.length}, ` +
                `ou avec le nom du document.`,
            },
          ])

          return
        }

        const selected =
          candidates[selectedIndex]

        const result =
          await executerChoixDocumentCRMDepuisConversation({
            pendingDecision:
              pendingCRMDecision,

            documentId:
              selected.id,
          })

        if (!result?.handled) {
          setMessages((actuels) => [
            ...actuels,
            {
              id:
                `brain-${Date.now()}`,
              role: 'brain',
              texte:
                "Je n'ai pas pu appliquer ce choix de façon sûre. " +
                "Rien d'autre n'a été modifié.",
            },
          ])

          return
        }

        setPendingCRMDecision(null)

        setMessages((actuels) => [
          ...actuels,
          {
            id:
              `brain-${Date.now()}`,
            role: 'brain',
            texte:
              `C'est fait. « ${result.label} » est maintenant ` +
              `${statutDocumentPasse(
                pendingCRMDecision
                  .commercialStatus
              )}.`,
          },
        ])

        return
      }

      /*
       * CONTINUITÉ ACTION BRAIN
       *
       * Une transaction déjà commencée ne repasse pas par
       * Assistant pour être reclassée consultation/action.
       */
      if (pendingBrainAction) {
        /*
         * CONFIRMATION TRANSACTIONNELLE
         *
         * Un plan prêt ne repasse pas directement dans
         * le planner. La réponse est d'abord classée.
         *
         * Aucun statut ne déclenche encore de mutation.
         */
        if (
          pendingBrainAction.status ===
            'ready_for_confirmation' &&
          pendingBrainAction.ready === true
        ) {
          const confirmationStatus =
            await classifyBrainActionConfirmation({
              answer: valeur,
              pendingAction: pendingBrainAction,
            })

          console.info(
            '[HB+] Brain confirmation status :',
            confirmationStatus
          )

          if (confirmationStatus === 'confirmed') {
            try {
              const execution =
                await executeBrainAction({
                  plan: pendingBrainAction,
                  confirmed: true,
                })

              console.info(
                '[HB+] Brain action execution :',
                execution
              )

              if (
                execution.actionType ===
                  'create_crm_meeting' &&
                execution.status ===
                  'calendar_conflict'
              ) {
                setPendingBrainAction(null)

                const conflicts =
                  Array.isArray(
                    execution.conflicts
                  )
                    ? execution.conflicts
                    : []

                const conflictText =
                  conflicts
                    .slice(0, 3)
                    .map((conflict) => {
                      const titre =
                        String(
                          conflict?.titre ||
                          conflict?.title ||
                          'un autre événement'
                        ).trim()

                      const heure =
                        String(
                          conflict?.heure ||
                          conflict?.time ||
                          ''
                        )
                          .trim()
                          .slice(0, 5)

                      return heure
                        ? `« ${titre} » à ${heure}`
                        : `« ${titre} »`
                    })
                    .join(', ')

                const texteConflit =
                  conflictText
                    ? (
                        `Je n'ai rien modifié : ce créneau ` +
                        `entre en conflit avec ${conflictText}. ` +
                        `Choisis un autre horaire et je pourrai ` +
                        `repréparer le rendez-vous.`
                      )
                    : (
                        `Je n'ai rien modifié : ce créneau ` +
                        `entre en conflit avec un événement ` +
                        `déjà présent dans ton planning. ` +
                        `Choisis un autre horaire.`
                      )

                setMessages((actuels) => [
                  ...actuels,
                  {
                    id:
                      `brain-${Date.now()}`,
                    role: 'brain',
                    texte: texteConflit,
                  },
                ])

                return
              }

              if (
                execution?.verified !== true
              ) {
                throw new Error(
                  "L'exécution Brain n'a pas pu être vérifiée."
                )
              }

              if (
                [
                  'create_catalogue_item',
                  'attach_catalogue_item_to_opportunity',
                ].includes(execution.actionType) &&
                !execution?.item?.id
              ) {
                throw new Error(
                  "L'exécution Brain n'a pas pu être vérifiée."
                )
              }

              if (
                execution.actionType ===
                  'set_crm_next_action' &&
                (
                  !execution?.opportunityId ||
                  !execution?.nextAction
                )
              ) {
                throw new Error(
                  "La prochaine action CRM n'a pas pu être vérifiée."
                )
              }

              if (
                execution.actionType ===
                  'create_planning_event' &&
                (
                  !execution?.eventId ||
                  !execution?.eventTitle ||
                  !execution?.eventDate ||
                  !execution?.eventTime ||
                  !Number.isInteger(
                    execution?.eventDurationMinutes
                  )
                )
              ) {
                throw new Error(
                  "Le rendez-vous Planning n'a pas pu être vérifié."
                )
              }

              if (
                execution.actionType ===
                  'create_crm_contact' &&
                (
                  !execution?.contact?.id ||
                  (
                    execution.status ===
                      'executed' &&
                    !execution?.relation?.id
                  )
                )
              ) {
                throw new Error(
                  "Le contact CRM n'a pas pu être vérifié."
                )
              }

              if (
                execution.actionType ===
                  'create_crm_opportunity' &&
                (
                  execution.status !==
                    'executed' ||
                  !execution?.opportunityId ||
                  !execution?.opportunity?.id ||
                  !execution?.mission?.id ||
                  !execution?.item?.id ||
                  !execution?.contact?.id ||
                  !execution?.relation?.id
                )
              ) {
                throw new Error(
                  "L'opportunité CRM n'a pas pu être vérifiée."
                )
              }

              if (
                execution.actionType ===
                  'set_crm_qualification' &&
                (
                  !execution.verified ||
                  !execution.opportunityId ||
                  !execution.qualification ||
                  !execution.opportunity?.id ||
                  execution.opportunity
                    ?.qualification !==
                    execution.qualification
                )
              ) {
                throw new Error(
                  "La qualification CRM n'a pas pu être vérifiée."
                )
              }



              if (
                execution.actionType ===
                  'create_crm_meeting' &&
                (
                  execution.status !==
                    'executed' ||
                  execution.verified !== true ||
                  !execution.opportunityId ||
                  !execution.event?.id ||
                  Number(
                    execution.event
                      ?.crm_opportunite_id
                  ) !== Number(
                    execution.opportunityId
                  ) ||
                  !execution.date
                )
              ) {
                throw new Error(
                  "Le rendez-vous CRM n'a pas pu être vérifié."
                )
              }

              if (
                execution.actionType ===
                  'add_crm_interaction' &&
                (
                  execution.status !==
                    'executed' ||
                  execution.verified !== true ||
                  !execution.opportunityId ||
                  !execution.interaction?.id ||
                  !execution.interactionType ||
                  !execution.summary ||
                  Number(
                    execution.interaction
                      ?.opportunite_id
                  ) !== Number(
                    execution.opportunityId
                  )
                )
              ) {
                throw new Error(
                  "L'interaction CRM n'a pas pu être vérifiée."
                )
              }

              if (
                execution.actionType ===
                  'update_crm_contact' &&
                (
                  ![
                    'executed',
                    'already_set',
                  ].includes(
                    execution.status
                  ) ||
                  execution.verified !== true ||
                  !execution.contactId ||
                  !execution.contact?.id ||
                  Number(
                    execution.contact.id
                  ) !== Number(
                    execution.contactId
                  ) ||
                  !execution.changes ||
                  Object.keys(
                    execution.changes
                  ).length === 0
                )
              ) {
                throw new Error(
                  "La modification du contact CRM n'a pas pu être vérifiée."
                )
              }

              setPendingBrainAction(null)

              if (
                execution.actionType ===
                'attach_catalogue_item_to_opportunity'
              ) {
                window.dispatchEvent(
                  new CustomEvent(
                    'hb:crm:update',
                    {
                      detail: {
                        type: 'mission-updated',
                        opportunityId:
                          execution.opportunityId,
                      },
                    }
                  )
                )
              }

              if (
                execution.actionType ===
                'set_crm_next_action'
              ) {
                window.dispatchEvent(
                  new CustomEvent(
                    'hb:crm:update',
                    {
                      detail: {
                        type: 'next-action-updated',
                        opportunityId:
                          execution.opportunityId,
                      },
                    }
                  )
                )
              }

              if (
                execution.actionType ===
                  'create_crm_opportunity'
              ) {
                window.dispatchEvent(
                  new CustomEvent(
                    'hb:crm:update',
                    {
                      detail: {
                        type:
                          'opportunity-created',
                        opportunityId:
                          execution.opportunityId,
                        contactId:
                          execution.contact.id,
                        relationId:
                          execution.relation.id,
                      },
                    }
                  )
                )
              }

              if (
                execution.actionType ===
                'create_planning_event'
              ) {
                window.dispatchEvent(
                  new CustomEvent(
                    'hb:planning:update',
                    {
                      detail: {
                        type: 'event-created',
                        eventId:
                          execution.eventId,
                        opportunityId:
                          execution.opportunityId,
                      },
                    }
                  )
                )
              }

              if (
                execution.actionType ===
                  'create_crm_contact' &&
                execution.status ===
                  'executed'
              ) {
                window.dispatchEvent(
                  new CustomEvent(
                    'hb:contacts-updated',
                    {
                      detail: {
                        type: 'created',
                        contactId:
                          execution.contact.id,
                      },
                    }
                  )
                )

                window.dispatchEvent(
                  new CustomEvent(
                    'hb:crm:update',
                    {
                      detail: {
                        type: 'contact-created',
                        contactId:
                          execution.contact.id,
                        relationId:
                          execution.relation.id,
                      },
                    }
                  )
                )
              }

              if (
                execution.actionType ===
                  'update_crm_contact' &&
                execution.status ===
                  'executed'
              ) {
                window.dispatchEvent(
                  new CustomEvent(
                    'hb:contacts-updated',
                    {
                      detail: {
                        type:
                          'contact-updated-by-brain',
                        contactId:
                          execution.contactId,
                      },
                    }
                  )
                )

                window.dispatchEvent(
                  new CustomEvent(
                    'hb:crm:update',
                    {
                      detail: {
                        type:
                          'contact-updated',
                        contactId:
                          execution.contactId,
                      },
                    }
                  )
                )
              }

              if (
                execution.actionType ===
                  'set_crm_qualification'
              ) {
                window.dispatchEvent(
                  new CustomEvent(
                    'hb:crm:update',
                    {
                      detail: {
                        type:
                          'qualification-updated',
                        opportunityId:
                          execution.opportunityId,
                        qualification:
                          execution.qualification,
                      },
                    }
                  )
                )
              }

              if (
                execution.actionType ===
                  'create_crm_meeting'
              ) {
                window.dispatchEvent(
                  new CustomEvent(
                    'hb:crm:update',
                    {
                      detail: {
                        type:
                          'crm-meeting-updated',
                        opportunityId:
                          execution.opportunityId,
                        eventId:
                          execution.event?.id,
                      },
                    }
                  )
                )
              }

              if (
                execution.actionType ===
                  'add_crm_interaction'
              ) {
                window.dispatchEvent(
                  new CustomEvent(
                    'hb:crm:update',
                    {
                      detail: {
                        type:
                          'interaction-added',
                        opportunityId:
                          execution.opportunityId,
                        interactionId:
                          execution.interaction?.id,
                        interactionType:
                          execution.interactionType,
                      },
                    }
                  )
                )
              }

              let texteSucces = ''

              if (
                execution.actionType ===
                'create_crm_contact'
              ) {
                const contactName =
                  [
                    execution.contact?.prenom,
                    execution.contact?.nom,
                  ]
                    .filter(Boolean)
                    .join(' ')
                    .trim() ||
                  'ce contact'

                texteSucces =
                  execution.status ===
                    'already_exists'
                    ? `${contactName} existe déjà dans HB+. Je n'ai créé aucun doublon.`
                    : `C'est fait. J'ai ajouté ${contactName} à ton CRM.`
              } else if (
                execution.actionType ===
                  'update_crm_contact'
              ) {
                const contactName =
                  [
                    execution.contact?.prenom,
                    execution.contact?.nom,
                  ]
                    .filter(Boolean)
                    .join(' ')
                    .trim() ||
                  'ce contact'

                const fieldLabels = {
                  firstName: 'le prénom',
                  lastName: 'le nom',
                  email: "l'adresse e-mail",
                  phone: 'le téléphone',
                  notes: 'les notes',
                }

                const changedFields =
                  Object.keys(
                    execution.changes || {}
                  )
                    .map(
                      field =>
                        fieldLabels[field] ||
                        field
                    )

                const fieldsText =
                  changedFields.length === 1
                    ? changedFields[0]
                    : changedFields.length === 2
                      ? changedFields.join(' et ')
                      : changedFields.length > 2
                        ? (
                          changedFields
                            .slice(0, -1)
                            .join(', ') +
                          ' et ' +
                          changedFields.at(-1)
                        )
                        : 'les informations'

                texteSucces =
                  execution.status ===
                    'already_set'
                    ? (
                      `${contactName} avait déjà ${fieldsText} ` +
                      `avec cette valeur. Je n'ai rien modifié.`
                    )
                    : (
                      `C'est fait. J'ai mis à jour ${fieldsText} ` +
                      `de ${contactName}.`
                    )
              } else if (
                execution.actionType ===
                  'create_crm_opportunity'
              ) {
                const contactName =
                  [
                    execution.contact?.prenom,
                    execution.contact?.nom,
                  ]
                    .filter(Boolean)
                    .join(' ')
                    .trim() ||
                  'ce contact'

                const item =
                  execution.item

                const prixHt =
                  Number(item?.prix_ht)

                const tarif =
                  Number.isFinite(prixHt)
                    ? `${prixHt.toLocaleString(
                        'fr-FR',
                        {
                          maximumFractionDigits: 2,
                        }
                      )} € HT`
                    : null

                texteSucces =
                  `C'est fait. J'ai créé l'opportunité pour ` +
                  `${contactName} avec la prestation ` +
                  `« ${item.nom} »` +
                  `${tarif ? ` à ${tarif}` : ''}.`
              } else if (
                execution.actionType ===
                  'create_crm_meeting'
              ) {
                const date =
                  String(
                    execution.date || ''
                  ).trim()

                const heure =
                  String(
                    execution.time || ''
                  ).trim()

                const moment =
                  heure
                    ? `${date} à ${heure}`
                    : date

                texteSucces =
                  execution.created === true
                    ? (
                        `C'est fait. J'ai enregistré ` +
                        `le rendez-vous commercial ` +
                        `dans le CRM pour le ${moment}.`
                      )
                    : (
                        `C'est fait. J'ai mis à jour ` +
                        `le rendez-vous commercial ` +
                        `dans le CRM pour le ${moment}.`
                      )
              } else if (
                execution.actionType ===
                  'add_crm_interaction'
              ) {
                texteSucces =
                  execution.interactionType ===
                    'call'
                    ? `C'est fait. J'ai ajouté cet appel à l'historique CRM.`
                    : `C'est fait. J'ai ajouté cette note à l'historique CRM.`
              } else if (
                execution.actionType ===
                  'set_crm_qualification'
              ) {
                const qualificationLabels = {
                  prospecter: 'Prospecter',
                  devis: 'En discussion',
                  a_relancer: 'À relancer',
                  a_planifier: 'À planifier',
                  planifie: 'Planifié',
                  termine: 'Terminé',
                  archive: 'Archivé',
                }

                const qualificationLabel =
                  qualificationLabels[
                    execution.qualification
                  ] ||
                  execution.qualification

                texteSucces =
                  execution.status ===
                    'already_set'
                    ? `Cette opportunité est déjà en « ${qualificationLabel} ».`
                    : `C'est fait. J'ai passé l'opportunité en « ${qualificationLabel} ».`
              } else if (
                execution.actionType ===
                'set_crm_next_action'
              ) {
                texteSucces =
                  `C'est fait. J'ai enregistré « ${execution.nextAction} » comme prochaine action dans le CRM.`
              } else if (
                execution.actionType ===
                'create_planning_event'
              ) {
                texteSucces =
                  `C'est fait. J'ai ajouté « ${execution.eventTitle} » au Planning.`
              } else {
                const item =
                  execution.item

                const prixHt =
                  Number(item.prix_ht)

                const tauxTva =
                  Number(item.taux_tva)

                const tarif =
                  Number.isFinite(prixHt)
                    ? `${prixHt.toLocaleString(
                        'fr-FR',
                        {
                          maximumFractionDigits: 2,
                        }
                      )} € HT`
                    : ''

                const tva =
                  Number.isFinite(tauxTva)
                    ? `, TVA ${tauxTva.toLocaleString(
                        'fr-FR',
                        {
                          maximumFractionDigits: 2,
                        }
                      )} %`
                    : ''

                if (
                  execution.actionType ===
                  'attach_catalogue_item_to_opportunity'
                ) {
                  texteSucces =
                    execution.status ===
                    'already_attached'
                      ? `La prestation « ${item.nom} » est déjà rattachée à cette opportunité. Je n'ai rien modifié.`
                      : `C'est fait. J'ai rattaché la prestation « ${item.nom} » à l'opportunité concernée.`
                } else {
                  texteSucces =
                    execution.status ===
                    'already_exists'
                      ? `La prestation « ${item.nom} » existe déjà dans Prestations & tarifs${tarif ? ` à ${tarif}${tva}` : ''}. Je n'en ai pas créé une seconde.`
                      : `C'est fait. J'ai créé la prestation « ${item.nom} » dans Prestations & tarifs${tarif ? ` à ${tarif}${tva}` : ''}.`
                }
              }

              setMessages((actuels) => [
                ...actuels,
                {
                  id: `brain-${Date.now()}`,
                  role: 'brain',
                  texte: texteSucces,
                },
              ])

              return
            } catch (error) {
              console.error(
                '[HB+] Brain action execution failed :',
                error
              )

              setMessages((actuels) => [
                ...actuels,
                {
                  id: `brain-${Date.now()}`,
                  role: 'brain',
                  texte:
                    "Je n'ai pas pu vérifier que l'action a été réalisée. Je ne la considère donc pas comme effectuée.",
                },
              ])

              return
            }
          }

          if (confirmationStatus === 'rejected') {
            setPendingBrainAction(null)

            setMessages((actuels) => [
              ...actuels,
              {
                id: `brain-${Date.now()}`,
                role: 'brain',
                texte:
                  "D'accord, j'annule cette action.",
              },
            ])

            return
          }

          if (confirmationStatus === 'unclear') {
            setMessages((actuels) => [
              ...actuels,
              {
                id: `brain-${Date.now()}`,
                role: 'brain',
                texte:
                  "Je ne veux pas agir sans ton accord clair. Tu confirmes l'action proposée ?",
              },
            ])

            return
          }

          /*
           * correction
           *
           * La réponse continue dans le planner afin
           * de recalculer le plan avant une nouvelle
           * demande de confirmation.
           */
        }

        const pendingDomains =
          await routerBrainCapabilities({
            question: valeur,
            historique: messages,
          })

        if (pendingDomains === null) {
          throw new Error(
            'Routeur de capacités Brain indisponible'
          )
        }

        const pendingContext =
          await readBrainCapabilities({
            domains: pendingDomains,
          })

        const continuedPlan =
          await planBrainAction({
            question: valeur,
            contexte: pendingContext,
            historique: messages,
            pendingAction: pendingBrainAction,
          })

        if (!continuedPlan) {
          throw new Error(
            'Action Planner Brain indisponible'
          )
        }

        console.info(
          '[HB+] Brain continued action plan :',
          continuedPlan
        )

        setPendingBrainAction(
          continuedPlan.status === 'unsupported'
            ? null
            : continuedPlan
        )

        setMessages((actuels) => [
          ...actuels,
          {
            id: `brain-${Date.now()}`,
            role: 'brain',
            texte: continuedPlan.question,
          },
        ])

        return
      }

      /*
       * Brain conversationnel.
       *
       * Toute nouvelle demande passe d'abord par le routeur
       * sémantique Assistant.
       *
       * Une consultation ne peut jamais atteindre
       * l'exécuteur transactionnel CRM.
       *
       * Une action explicite continue ensuite dans le moteur
       * CRM existant et conserve toutes ses sécurités.
       */
      /*
       * BRAIN GLOBAL - READ PIPELINE
       *
       * 1. Brain choisit les domaines nécessaires.
       * 2. HB+ lit uniquement ces domaines.
       * 3. L'assistant reçoit ce contexte réel.
       *
       * Les capacités appelées ici utilisent des lecteurs sans mutation.
       */
      const routedDomains =
        await routerBrainCapabilities({
          question: valeur,
          historique: messages,
        })

      if (routedDomains === null) {
        throw new Error(
          'Routeur de capacités Brain indisponible'
        )
      }

      const commercialDiagnosticIntent =
        getCommercialDiagnosticIntent(
          valeur
        )

      /*
       * Les diagnostics déterministes ont leurs propres
       * besoins de lecture.
       *
       * Le routeur LLM peut retourner [] pour une question
       * comme "Que me conseilles-tu de faire maintenant ?".
       * Le diagnostic reconnu localement reste alors
       * l'autorité sur les domaines nécessaires.
       */
      if (
        commercialDiagnosticIntent &&
        !routedDomains.includes('commercial')
      ) {
        routedDomains.push('commercial')
      }

      if (
        commercialDiagnosticIntent === 'semaine' &&
        !routedDomains.includes('planning')
      ) {
        routedDomains.push('planning')
      }

      const contexteGlobalBrut =
        await readBrainCapabilities({
          domains: routedDomains,
        })

      const immediateCommercialAttention =
        Boolean(
          commercialDiagnosticIntent
        )

      const contexteGlobal =
        immediateCommercialAttention
          ? lockImmediateCommercialAttentionContext(
              contexteGlobalBrut
            )
          : contexteGlobalBrut

      console.info(
        '[HB+] Brain global context :',
        {
          question: valeur,
          domains: routedDomains,
          immediateCommercialAttention,
          commercialDiagnosticIntent,
          contextKeys:
            Object.keys(contexteGlobal),
        }
      )

      if (immediateCommercialAttention) {
        const reponseAttention =
          renderCommercialDiagnostic(
            contexteGlobal,
            commercialDiagnosticIntent
          )

        setMessages((actuels) => [
          ...actuels,
          {
            id: `brain-${Date.now()}`,
            role: 'brain',
            texte: reponseAttention,
          },
        ])

        return
      }

      const decisionConversation =
        await demanderAssistantBrain({
          question: valeur,
          contexte:
            contexteGlobal,
          historique: messages,
        })

      if (!decisionConversation) {
        throw new Error(
          'Brain conversationnel indisponible'
        )
      }

      const assistantClaimsMutation =
        assistantClaimsCompletedMutation(
          decisionConversation.reponse
        )

      if (
        decisionConversation.intent ===
          'consultation' &&
        !assistantClaimsMutation
      ) {
        setMessages((actuels) => [
          ...actuels,
          {
            id: `brain-${Date.now()}`,
            role: 'brain',
            texte:
              decisionConversation.reponse,
          },
        ])

        return
      }

      if (assistantClaimsMutation) {
        console.warn(
          '[HB+] Réponse conversationnelle prétendant une mutation : passage forcé au planner.'
        )
      }

      /*
       * ACTION PLANNER V1
       *
       * Toute action explicite passe temporairement
       * par le planificateur transactionnel.
       *
       * IMPORTANT :
       * ce lot est volontairement non transactionnel.
       * Aucun exécuteur CRM n'est atteint après ce point.
       */
      const actionPlan =
        await planBrainAction({
          question: valeur,
          contexte: contexteGlobal,
          historique: messages,
        })

      if (!actionPlan) {
        throw new Error(
          'Action Planner Brain indisponible'
        )
      }

      console.info(
        '[HB+] Brain action plan :',
        actionPlan
      )

      setPendingBrainAction(
        actionPlan.status === 'unsupported'
          ? null
          : actionPlan
      )

      setMessages((actuels) => [
        ...actuels,
        {
          id: `brain-${Date.now()}`,
          role: 'brain',
          texte:
            actionPlan.question ||
            "J'ai compris l'action, mais je ne peux pas encore la préparer de façon sûre.",
        },
      ])

      return

      /*
       * ANCIEN MOTEUR ACTION
       *
       * Conservé dormant pendant la validation
       * du nouveau contrat transactionnel.
       */
      const elements =
        await analyserDechargeAvecBrain({
          texte: valeur,
          sphereActive: 'pro',
          projets: [],
        })

      const executionCRM =
        await executerElementsCRMDepuisConversation({
          elements,
          texteOriginal: valeur,
          utilisateurId: user?.id,
        })

      let reponseBrain =
        resumeAnalyse(elements)

      if (
        executionCRM?.handled?.length > 0
      ) {
        const actions =
          executionCRM.handled
            .map(
              (item) =>
                `• ${item.label}`
            )
            .join('\n')

        reponseBrain = [
          'C’est fait dans ton CRM :',
          '',
          actions,
        ].join('\n')
      } else if (
        executionCRM?.detected === true &&
        executionCRM?.unresolved?.length > 0
      ) {
        const ambiguousDocument =
          executionCRM.unresolved.find(
            item =>
              item?.reason ===
                'plusieurs_documents_compatibles' &&
              Array.isArray(
                item
                  ?.documentResolution
                  ?.matches
              ) &&
              item
                .documentResolution
                .matches
                .length > 1
          )

        if (ambiguousDocument) {
          const candidates =
            ambiguousDocument
              .documentResolution
              .matches

          const brain =
            ambiguousDocument.brain || {}

          const resolvedOpportunityId =
            ambiguousDocument
              ?.opportunityId ||
            ambiguousDocument
              ?.result
              ?.opportunity
              ?.id ||
            ambiguousDocument
              ?.effectiveResult
              ?.opportunity
              ?.id ||
            candidates?.[0]
              ?.opportunityId ||
            null

          if (resolvedOpportunityId) {
            setPendingCRMDecision({
              type:
                'commercial_document_choice',

              opportunityId:
                resolvedOpportunityId,

              documentType:
                brain
                  .document_commercial_type,

              commercialStatus:
                brain
                  .document_commercial_statut,

              contactName:
                brain.contact_name || null,

              candidates,
            })

            const typeLabel =
              libelleTypeDocument(
                brain
                  .document_commercial_type,
                candidates.length
              )

            const lignes =
              candidates.map(
                (candidate, index) =>
                  `${index + 1}. ${
                    candidate.title ||
                    `Document ${candidate.id}`
                  }`
              )

            reponseBrain = [
              `J'ai trouvé ${candidates.length} ${typeLabel}` +
                (
                  brain.contact_name
                    ? ` pour ${brain.contact_name}.`
                    : '.'
                ),

              'Lequel veux-tu mettre à jour ?',
              '',
              ...lignes,
            ].join('\n')
          } else {
            reponseBrain =
              "J'ai trouvé plusieurs documents correspondants, " +
              "mais je n'ai pas pu sécuriser leur dossier CRM. " +
              "Je n'ai rien modifié."
          }
        } else {
          const raisons =
            executionCRM.unresolved
              .map((item) =>
                item?.reason ||
                item?.result?.reason ||
                'motif_non_retourne'
              )
              .filter(Boolean)

          reponseBrain = [
            "J’ai compris la demande commerciale,",
            "mais je n’ai pas pu l’appliquer de façon sûre dans ton CRM.",
            "",
            `Diagnostic : ${raisons.join(', ')}`,
            "",
            "Je n’ai rien marqué comme fait.",
          ].join('\n')
        }
      }

      setMessages((actuels) => [
        ...actuels,
        {
          id: `brain-${Date.now()}`,
          role: 'brain',
          texte: reponseBrain,
          elements:
            Array.isArray(elements)
              ? elements
              : [],
        },
      ])
    } catch (error) {
      console.error(
        '[HB+] Conversation Brain :',
        error
      )

      setMessages((actuels) => [
        ...actuels,
        {
          id: `brain-error-${Date.now()}`,
          role: 'brain',
          texte:
            "Je n'ai pas pu traiter ton message pour le moment. " +
            "Rien n'a été modifié dans ton CRM.",
        },
      ])
    } finally {
      setEnvoi(false)
    }
  }

  function handleKeyDown(event) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey
    ) {
      event.preventDefault()
      envoyer()
    }
  }

  return (
    <>
      <button
        type="button"
        className="hb-global-decharge-trigger"
        onClick={() => setOuverte(true)}
        aria-label="Ouvrir Brain"
        title="Parler à Brain"
      >
        <span
          className="hb-global-decharge-icon"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
          >
            <path
              d="M8.5 8.5a3.5 3.5 0 0 1 7 0v.4a3.2 3.2 0 0 1 1.8 5.8A3.7 3.7 0 0 1 13.7 19H10a3.7 3.7 0 0 1-3.4-5.2A3.2 3.2 0 0 1 8.5 8.9v-.4Z"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M12 6v12M9.5 10.5H12M12 14h2.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </span>

        <span className="hb-global-decharge-label">
          Brain
        </span>
      </button>

      {ouverte && (
        <div
          className="hb-global-decharge-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Conversation avec Brain"
        >
          <div className="hb-global-decharge-shell hb-brain-conversation">
            <button
              type="button"
              className="hb-global-decharge-close"
              onClick={() => setOuverte(false)}
              aria-label="Fermer Brain"
            >
              ×
            </button>

            <div className="hb-brain-chat-head">
              <span className="hb-brain-chat-kicker">
                HB+
              </span>

              <h2>Brain</h2>

              <p>
                Ton copilote CRM.
              </p>
            </div>

            <div
              className="hb-brain-chat-messages"
              aria-live="polite"
            >
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={
                    `hb-brain-chat-message is-${message.role}`
                  }
                >
                  <span className="hb-brain-chat-author">
                    {message.role === 'brain'
                      ? 'Brain'
                      : 'Toi'}
                  </span>

                  <p>
                    {message.texte}
                  </p>
                </div>
              ))}

              {envoi && (
                <div className="hb-brain-chat-message is-brain is-thinking">
                  <span className="hb-brain-chat-author">
                    Brain
                  </span>

                  <p>J'analyse…</p>
                </div>
              )}

              <div ref={finRef} />
            </div>

            <div className="hb-brain-chat-composer">
              <textarea
                value={texte}
                onChange={(event) =>
                  setTexte(event.target.value)
                }
                onKeyDown={handleKeyDown}
                placeholder="Ex. Relance Paul demain pour le devis…"
                rows={3}
                disabled={envoi}
                autoFocus
              />

              <button
                type="button"
                onClick={envoyer}
                disabled={
                  envoi ||
                  !texte.trim()
                }
              >
                {envoi
                  ? 'Brain réfléchit…'
                  : 'Envoyer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
