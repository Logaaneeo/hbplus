import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  loadCRM,
  QUALIFICATIONS,
  labelQualification,
  crmSummary,
  updateCRMQualification,
  updateCRMContact,
  addCRMInteraction,
  deleteCRMNote,
  saveCRMRules,
  ensureCRMRelationForContact,
  createCRMOpportunityWithMissions,
  clearCRMNewFlag,
  registerCRMCommercialCall,
  setCRMQuoteStatusForOpportunity,
  markCRMQuoteSent,
  setCRMInvoiceStatusForOpportunity,
  updateCRMOpportunity,
  processCRMFollowupNoAnswer,
  rescheduleCRMFollowup,
  updateCRMRelationStatus,
  updateCRMMeeting,
  cancelCRMMeeting,
  getCalendarConflicts,
  replaceCRMOpportunityMissions,
  transitionCRMActionStatus,
} from './crmService.js'
import {
  loadInvoicePayments,
  addInvoicePayment,
  deleteInvoicePayment,
  loadInvoiceRefunds,
  addInvoiceRefund,
  deleteInvoiceRefund,
  computeInvoicePaymentState,
} from './invoicePaymentService.js'
import ContactFormSheet from '../reseau/ContactFormSheet.jsx'
import { creerContact } from '../../services/contactService.js'
import {
  createQuoteDraftFromOpportunity,
  loadQuoteDocument,
  saveQuoteDraft,
  issueQuote,
  downloadQuotePdf,
  previewQuotePdf,
  sendQuoteEmail,
  createInvoiceDraftFromOpportunity,
  loadInvoiceDocument,
  saveInvoiceDraft,
  issueInvoice,
  downloadInvoicePdf,
  previewInvoicePdf,
  sendInvoiceEmail,
  createCreditNoteDraftFromInvoice,
  loadCreditNoteDocument,
  saveCreditNoteDraft,
  issueCreditNote,
  previewCreditNotePdf,
  sendCreditNoteEmail,
} from '../../services/documentService.js'
import {
  reevaluerApresEvenementCRM,
  reevaluerApresEvenementCRMSansBloquer,
} from '../../services/brain/crmNextActionOrchestrator.js'
import {
} from '../../services/brain/crmNextActionService.js'
import {
  buildBrainLevel3Signals,
  groupBrainLevel3Signals,
} from '../../services/brainDelegationSignalService.js'

import {
  createCRMPreparedAction,
  getPreparedActions,
  approvePreparedAction,
  executePreparedEmail,
  BRAIN_PREPARED_ACTION_TYPES,
  BRAIN_PREPARED_ACTION_STATUSES,
} from '../../services/brainPreparedActionService.js'

import {
  getCRMOpportunityProjects,
  getAvailableProjectsForCRM,
  createCRMClientProject,
  linkProjectToCRMOpportunity,
  unlinkProjectFromCRMOpportunity,
} from '../../services/crmProjectService.js'
import {
  applyCRMCommercialAgreement,
} from './crmService.js'

import '../../styles/pages/crm.css'

import {
  loadEmailTemplates,
  renderEmailTemplate,
} from '../../services/emailTemplateService.js'

import {
  loadActivitySettings,
} from '../../services/activitySettingsService.js'

import {
  createEmailSignatureSignedUrl,
} from '../../services/documentTemplateAssetService.js'

import {
  createCommercialDocumentFromTemplate,
  loadCommercialDocumentsForOpportunity,
  loadDocumentTemplates,
  uploadCommercialDocument,
  createCommercialDocumentSignedUrl,
  downloadUploadedCommercialDocumentFile,
  sendUploadedCommercialDocumentEmail,
  deleteUploadedCommercialDocument,
  updateCommercialDocumentBusinessStatus,
} from '../../services/commercialDocumentService.js'

const COMMERCIAL_DOCUMENT_TYPE_LABELS = {
  quote: 'Devis',
  contract: 'Contrat',
  mission_letter: 'Lettre de mission',
  commercial_proposal: 'Proposition commerciale',
  purchase_order: 'Bon de commande',
  custom: 'Autre document',
}

const COMMERCIAL_DOCUMENT_STATUS_LABELS = {
  pending: 'À envoyer',
  accepted: 'Accepté / Signé',
  refused: 'Refusé',
  expired: 'Expiré',
}

function commercialDocumentTypeLabel(type) {
  return COMMERCIAL_DOCUMENT_TYPE_LABELS[type] || 'Document'
}

function commercialDocumentVisibleStatus(document) {
  const status =
    document?.commercial_status || 'pending'

  if (status !== 'pending') {
    return (
      COMMERCIAL_DOCUMENT_STATUS_LABELS[status] ||
      status
    )
  }

  return document?.statut === 'sent' ||
    document?.sent_at
    ? 'Envoyé'
    : 'À envoyer'
}

function commercialDocumentAcceptedLabel(type) {
  if (
    type === 'contract' ||
    type === 'mission_letter'
  ) {
    return 'Signé'
  }

  if (type === 'purchase_order') {
    return 'Reçu / validé'
  }

  if (
    type === 'quote' ||
    type === 'commercial_proposal'
  ) {
    return 'Accepté'
  }

  return 'Accepté / validé'
}


const money = n =>
  new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(n || 0))

const roundQuoteMoney = value =>
  Math.round(
    (Number(value || 0) + Number.EPSILON) *
      100
  ) / 100


function calculateQuoteEditorPricing(
  lines = [],
  generalDiscountType = null,
  generalDiscountValue = 0,
  franchiseBase = false
) {
  const calculatedLines =
    lines.map(line => {
      const quantity =
        Math.max(
          0,
          Number(
            line.quantite || 0
          )
        )

      const unitPrice =
        Math.max(
          0,
          Number(
            line.prix_unitaire_ht || 0
          )
        )

      const lineDiscount =
        Math.max(
          0,
          Number(
            line.remise_ht || 0
          )
        )

      const taxRate =
        franchiseBase
          ? 0
          : Math.max(
              0,
              Number(
                line.taux_tva || 0
              )
            )

      const grossHT =
        roundQuoteMoney(
          quantity * unitPrice
        )

      const amountHT =
        roundQuoteMoney(
          Math.max(
            0,
            grossHT - lineDiscount
          )
        )

      return {
        amountHT,
        taxRate,
      }
    })

  const subtotalHT =
    roundQuoteMoney(
      calculatedLines.reduce(
        (sum, line) =>
          sum + line.amountHT,
        0
      )
    )

  const normalizedType =
    generalDiscountType === 'percent' ||
    generalDiscountType === 'amount'
      ? generalDiscountType
      : null

  const normalizedValue =
    Math.max(
      0,
      Number(
        generalDiscountValue || 0
      )
    )

  let generalDiscountHT = 0

  if (normalizedType === 'percent') {
    generalDiscountHT =
      roundQuoteMoney(
        subtotalHT *
        Math.min(
          100,
          normalizedValue
        ) /
        100
      )
  } else if (
    normalizedType === 'amount'
  ) {
    generalDiscountHT =
      roundQuoteMoney(
        Math.min(
          subtotalHT,
          normalizedValue
        )
      )
  }

  const eligibleIndexes =
    calculatedLines
      .map((line, index) => ({
        index,
        amountHT: line.amountHT,
      }))
      .filter(
        item => item.amountHT > 0
      )
      .map(item => item.index)

  const lastEligibleIndex =
    eligibleIndexes.length
      ? eligibleIndexes[
          eligibleIndexes.length - 1
        ]
      : -1

  let distributedDiscount = 0
  let totalHT = 0
  let totalVAT = 0

  calculatedLines.forEach(
    (line, index) => {
      let allocatedDiscount = 0

      if (
        generalDiscountHT > 0 &&
        subtotalHT > 0 &&
        line.amountHT > 0
      ) {
        if (
          index === lastEligibleIndex
        ) {
          allocatedDiscount =
            roundQuoteMoney(
              generalDiscountHT -
              distributedDiscount
            )
        } else {
          allocatedDiscount =
            roundQuoteMoney(
              generalDiscountHT *
              line.amountHT /
              subtotalHT
            )
        }
      }

      allocatedDiscount =
        roundQuoteMoney(
          Math.max(
            0,
            Math.min(
              line.amountHT,
              allocatedDiscount
            )
          )
        )

      distributedDiscount =
        roundQuoteMoney(
          distributedDiscount +
          allocatedDiscount
        )

      const finalHT =
        roundQuoteMoney(
          line.amountHT -
          allocatedDiscount
        )

      const vat =
        roundQuoteMoney(
          finalHT *
          line.taxRate /
          100
        )

      totalHT =
        roundQuoteMoney(
          totalHT + finalHT
        )

      totalVAT =
        roundQuoteMoney(
          totalVAT + vat
        )
    }
  )

  return {
    subtotalHT,
    generalDiscountHT,
    totalHT,
    totalVAT,
    totalTTC:
      roundQuoteMoney(
        totalHT + totalVAT
      ),
  }
}


function documentIndicator(document, type) {
  if (!document) return null

  if (type === 'quote') {
    if (document.status === 'accepted') {
      return {
        symbol: '✓',
        title: 'Devis accepté',
        tone: 'success',
      }
    }

    if (document.status === 'sent') {
      return {
        symbol: '⌛',
        title: 'Devis envoyé · en attente',
        tone: 'waiting',
      }
    }

    if (
      document.status === 'refused' ||
      document.status === 'expired'
    ) {
      return {
        symbol: '×',
        title:
          document.status === 'refused'
            ? 'Devis refusé'
            : 'Devis expiré',
        tone: 'danger',
      }
    }

    return null
  }

  if (type === 'invoice') {
    if (document.status === 'paid') {
      return {
        symbol: '✓',
        title: 'Facture payée',
        tone: 'success',
      }
    }

    if (
      document.status === 'sent' ||
      document.status === 'late'
    ) {
      return {
        symbol: '⌛',
        title:
          document.status === 'late'
            ? 'Facture en attente · paiement en retard'
            : 'Facture envoyée · paiement en attente',
        tone:
          document.status === 'late'
            ? 'danger'
            : 'waiting',
      }
    }

    if (document.status === 'cancelled') {
      return {
        symbol: '×',
        title: 'Facture annulée',
        tone: 'danger',
      }
    }

    return null
  }

  return null
}

const EMPTY_CRM = {
  contacts: [],
  commercialRecords: [],
  catalog: [],
  missionLines: [],
  interactions: [],
  quotes: [],
  invoices: [],
  creditNotes: [],
  meetings: [],
  rules: {
    quoteDelay: 4,
    maxMeetings: 2,
    callWindow: '10:00–12:00',
  },
  contactDisplay: 'email',
}

export default function CrmPage({
  user,
  onNavigate,
  openNewOpportunity = false,
  initialOpportunityId = null,
}) {
  const [s, setS] = useState(EMPTY_CRM)
  const [
    brainPreparedActions,
    setBrainPreparedActions,
  ] = useState([])

  const [
    brainActionExecutingId,
    setBrainActionExecutingId,
  ] = useState(null)

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [section, setSection] = useState('today')
  const [qtab, setQtab] = useState('prospecter')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState(null)

  function openOpportunity(opportunityId) {
    if (opportunityId == null) return

    setOpenId(opportunityId)
    onNavigate?.('crm', {
      opportunityId,
    })
  }

  function closeOpportunity() {
    setOpenId(null)
    onNavigate?.('crm')
  }
  const [composer, setComposer] = useState(null)
  const [composerSending, setComposerSending] = useState(false)
  const composerSendingRef = useRef(false)
  const [emailTemplates, setEmailTemplates] = useState([])
  const [emailTemplatesLoading, setEmailTemplatesLoading] = useState(false)
  const [emailTemplatesError, setEmailTemplatesError] = useState('')

  const [emailSignatureEnabled, setEmailSignatureEnabled] =
    useState(false)

  const [emailSignature, setEmailSignature] =
    useState('')

  const [
    emailSignatureImagePath,
    setEmailSignatureImagePath,
  ] = useState('')

  const [
    emailSignatureImageWidth,
    setEmailSignatureImageWidth,
  ] = useState(320)

  const [
    emailSignatureImageUrl,
    setEmailSignatureImageUrl,
  ] = useState('')

  const [emailSignatureLoaded, setEmailSignatureLoaded] =
    useState(false)

  const [notice, setNotice] = useState('')
  const [opportunityOpen, setOpportunityOpen] = useState(false)
  const [opportunityContactId, setOpportunityContactId] = useState('')
  const [opportunitySearch, setOpportunitySearch] = useState('')
  const [opportunityContactPickerOpen, setOpportunityContactPickerOpen] = useState(false)
  const [opportunityContactPage, setOpportunityContactPage] = useState(1)
  const [opportunityService, setOpportunityService] = useState('')
  const [opportunityAmount, setOpportunityAmount] = useState('')
  const [opportunityMissionDraft, setOpportunityMissionDraft] = useState([])
  const [opportunityMissionPickerOpen, setOpportunityMissionPickerOpen] = useState(false)
  const [opportunityMissionError, setOpportunityMissionError] = useState('')
  const [opportunityQualification, setOpportunityQualification] = useState('prospecter')
  const [opportunityNextAction, setOpportunityNextAction] = useState('')
  const [opportunityNextActionAt, setOpportunityNextActionAt] = useState('')
  const [opportunitySaving, setOpportunitySaving] = useState(false)

  const [nextActionCloseOpen, setNextActionCloseOpen] =
    useState(false)
  const [nextActionCloseMode, setNextActionCloseMode] =
    useState('')
  const [nextActionCloseReason, setNextActionCloseReason] =
    useState('')
  const [nextActionReplacement, setNextActionReplacement] =
    useState('')
  const [nextActionPostponeAt, setNextActionPostponeAt] =
    useState('')
  const [crmActionCompletingId, setCRMActionCompletingId] =
    useState(null)

  const [nextActionCloseSaving, setNextActionCloseSaving] =
    useState(false)
  const [nextActionCloseError, setNextActionCloseError] =
    useState('')

  const [nextActionAddOpen, setNextActionAddOpen] =
    useState(false)
  const [nextActionAddValue, setNextActionAddValue] =
    useState('')
  const [nextActionAddAt, setNextActionAddAt] =
    useState('')
  const [nextActionAddSaving, setNextActionAddSaving] =
    useState(false)
  const [nextActionAddError, setNextActionAddError] =
    useState('')

  // ── Projet client ────────────────────────────────────────
  const [linkedProjects, setLinkedProjects] = useState([])
  const [availableProjects, setAvailableProjects] = useState([])
  const [projectLinksLoading, setProjectLinksLoading] =
    useState(false)
  const [projectLinksError, setProjectLinksError] =
    useState('')
  const [projectPickerOpen, setProjectPickerOpen] =
    useState(false)
  const [projectLinkSaving, setProjectLinkSaving] =
    useState(false)


  // ── Documents commerciaux ────────────────────────────────
  const [
    commercialDocumentTemplates,
    setCommercialDocumentTemplates,
  ] = useState([])

  const [
    commercialDocuments,
    setCommercialDocuments,
  ] = useState([])

  const [
    commercialDocumentsLoading,
    setCommercialDocumentsLoading,
  ] = useState(false)

  const [
    commercialDocumentsError,
    setCommercialDocumentsError,
  ] = useState('')


  const [
    commercialDocumentImportOpen,
    setCommercialDocumentImportOpen,
  ] = useState(false)

  const [
    commercialDocumentImportFile,
    setCommercialDocumentImportFile,
  ] = useState(null)

  const [
    commercialDocumentImportTitle,
    setCommercialDocumentImportTitle,
  ] = useState('')

  const [
    commercialDocumentImportType,
    setCommercialDocumentImportType,
  ] = useState('contract')

  const [
    commercialDocumentImportSaving,
    setCommercialDocumentImportSaving,
  ] = useState(false)

  const [
    commercialDocumentImportError,
    setCommercialDocumentImportError,
  ] = useState('')

  const [
    commercialDocumentDeletingId,
    setCommercialDocumentDeletingId,
  ] = useState(null)

  const [
    commercialDocumentTemplateId,
    setCommercialDocumentTemplateId,
  ] = useState('')

  const [
    commercialDocumentProjectId,
    setCommercialDocumentProjectId,
  ] = useState('')

  const [
    commercialDocumentTitle,
    setCommercialDocumentTitle,
  ] = useState('')

  const [
    commercialDocumentSaving,
    setCommercialDocumentSaving,
  ] = useState(false)

  useEffect(() => {
    if (!openNewOpportunity) return

    setOpportunityContactId('')
    setOpportunitySearch('')
    setOpportunityContactPickerOpen(false)
    setOpportunityContactPage(1)
    setOpportunityService('')
    setOpportunityAmount('')
    setOpportunityMissionDraft([])
    setOpportunityMissionPickerOpen(false)
    setOpportunityMissionError('')
    setOpportunityQualification('prospecter')
    setOpportunityNextAction('')
    setOpportunityNextActionAt('')
    setOpportunityOpen(true)

    sessionStorage.removeItem('hbplus:crm:new-opportunity')
  }, [openNewOpportunity])

  const [commercialTab, setCommercialTab] = useState('document')
  const [meetingEditOpen, setMeetingEditOpen] =
    useState(false)

  const [meetingEditDate, setMeetingEditDate] =
    useState('')

  const [meetingEditTime, setMeetingEditTime] =
    useState('')

  const [meetingEditSaving, setMeetingEditSaving] =
    useState(false)
  const [quoteSaving, setQuoteSaving] = useState(false)

  const [missionModalOpen, setMissionModalOpen] =
    useState(false)

  const [missionDraft, setMissionDraft] =
    useState([])

  const [missionSaving, setMissionSaving] =
    useState(false)

  const [missionError, setMissionError] =
    useState('')

  const [quoteEditor, setQuoteEditor] = useState(null)

  const [quoteMissionPickerOpen, setQuoteMissionPickerOpen] =
    useState(false)

  const [quoteMissionSearch, setQuoteMissionSearch] =
    useState('')

  const [quoteMissionSaving, setQuoteMissionSaving] =
    useState(false)

  const [quotePreviewOnly, setQuotePreviewOnly] = useState(false)
  const [quotePdfPreview, setQuotePdfPreview] = useState(null)
  const [quotePdfPreviewLoading, setQuotePdfPreviewLoading] = useState(false)
  const [quoteEditorLoading, setQuoteEditorLoading] = useState(false)
  const [quoteEditorSaving, setQuoteEditorSaving] = useState(false)
  const [quoteIssuing, setQuoteIssuing] = useState(false)
  const [quotePdfDownloading, setQuotePdfDownloading] = useState(false)

  const [invoiceSaving, setInvoiceSaving] = useState(false)
  const [invoiceEditor, setInvoiceEditor] = useState(null)
  const [invoiceEditorLoading, setInvoiceEditorLoading] = useState(false)
  const [invoiceEditorSaving, setInvoiceEditorSaving] = useState(false)
  const [invoiceIssuing, setInvoiceIssuing] = useState(false)
  const [invoicePdfDownloading, setInvoicePdfDownloading] = useState(false)
  const [invoicePdfPreview, setInvoicePdfPreview] = useState(null)
  const [invoicePdfPreviewLoading, setInvoicePdfPreviewLoading] = useState(false)

  const [creditNoteEditor, setCreditNoteEditor] = useState(null)
  const [creditNoteEditorLoading, setCreditNoteEditorLoading] = useState(false)
  const [creditNoteCreating, setCreditNoteCreating] = useState(false)
  const [creditNoteIssuing, setCreditNoteIssuing] = useState(false)

  const [invoicePaymentsById, setInvoicePaymentsById] = useState({})
  const [invoiceRefundsById, setInvoiceRefundsById] = useState({})
  const [invoicePaymentLoading, setInvoicePaymentLoading] = useState(false)
  const [invoicePaymentSaving, setInvoicePaymentSaving] = useState(false)
  const [invoicePaymentDeleting, setInvoicePaymentDeleting] = useState(null)
  const [invoiceRefundSaving, setInvoiceRefundSaving] = useState(false)
  const [invoiceRefundDeleting, setInvoiceRefundDeleting] = useState(null)
  const [invoicePaymentModal, setInvoicePaymentModal] = useState(null)
  const [invoicePaymentDraft, setInvoicePaymentDraft] = useState({
    amount: '',
    date: '',
    method: 'Virement',
    reference: '',
    note: '',
  })
  const [invoiceRefundDraft, setInvoiceRefundDraft] = useState({
    amount: '',
    date: '',
    method: 'Virement',
    reference: '',
    note: '',
  })
  const [followupSaving, setFollowupSaving] = useState(false)
  const [followupNextAt, setFollowupNextAt] = useState('')
  const [commercialNote, setCommercialNote] = useState('')
  const [commercialNoteSaving, setCommercialNoteSaving] = useState(false)

  const [contactSheetOpen, setContactSheetOpen] = useState(false)
  const [contactCreation, setContactCreation] = useState(false)
  const [nouveauContact, setNouveauContact] = useState({
    prenom: '',
    nom: '',
    categorie: 'Professionnel',
    email: '',
    telephone: '',
    notes: '',
  })

  const emitUpdate = detail => {
    try {
      window.dispatchEvent(
        new CustomEvent('hb:crm:update', { detail })
      )
    } catch {}
  }

  async function loadBrainPreparedActions() {
    if (!user?.id) {
      setBrainPreparedActions([])
      return []
    }

    try {
      const actions =
        await getPreparedActions({
          utilisateurId: user.id,
          statuses: [
            BRAIN_PREPARED_ACTION_STATUSES
              .PREPARED,
            BRAIN_PREPARED_ACTION_STATUSES
              .APPROVED,
            BRAIN_PREPARED_ACTION_STATUSES
              .EXECUTING,
            BRAIN_PREPARED_ACTION_STATUSES
              .FAILED,
          ],
          source: 'brain_level_2',
        })

      setBrainPreparedActions(
        actions
      )

      return actions
    } catch (error) {
      console.error(
        '[HB+ CRM] Chargement À VALIDER impossible',
        error
      )

      setBrainPreparedActions([])
      return []
    }
  }

  async function completeCRMAction(action) {
    if (
      !action?.id ||
      action.status !== 'pending' ||
      crmActionCompletingId != null
    ) {
      return
    }

    setCRMActionCompletingId(action.id)

    try {
      await transitionCRMActionStatus(
        action.id,
        'done'
      )

      await refreshCRM({
        silent: true,
      })
    } catch (error) {
      console.error(
        '[HB+ CRM] Clôture action CRM impossible',
        error
      )

      setLoadError(
        error?.message ||
          'Impossible de terminer cette action.'
      )
    } finally {
      setCRMActionCompletingId(null)
    }
  }

  async function refreshCRM({ silent = false } = {}) {
    if (!silent) setLoading(true)
    setLoadError('')

    try {
      const [
        data,
      ] = await Promise.all([
        loadCRM(),
        loadBrainPreparedActions(),
      ])

      setS({ ...EMPTY_CRM, ...data })
      emitUpdate(data)
      return data
    } catch (error) {
      console.error('[HB+ CRM] Chargement impossible', error)
      setLoadError(
        error?.message || 'Impossible de charger les données commerciales.'
      )
      return null
    } finally {
      if (!silent) setLoading(false)
    }
  }

  function openNextActionAdd() {
    setNextActionAddValue('')
    setNextActionAddAt('')
    setNextActionAddError('')
    setNextActionAddOpen(true)
  }

  function closeNextActionAdd() {
    if (nextActionAddSaving) return

    setNextActionAddOpen(false)
    setNextActionAddValue('')
    setNextActionAddAt('')
    setNextActionAddError('')
  }

  async function saveNextActionAdd() {
    if (
      !rec?.id ||
      nextActionAddSaving
    ) return

    const action =
      nextActionAddValue.trim()

    if (!action) {
      setNextActionAddError(
        'Indique la prochaine action.'
      )
      return
    }

    setNextActionAddSaving(true)
    setNextActionAddError('')

    try {
      const nextAt =
        nextActionAddAt
          ? new Date(
              nextActionAddAt
            ).toISOString()
          : null

      await updateCRMOpportunity(
        rec.id,
        {
          nextAction:
            action,

          nextActionAt:
            nextAt,

          nextActionHasTime:
            Boolean(nextActionAddAt),

          nextActionSource:
            'manual',
        }
      )

      await refreshCRM({
        silent: true,
      })

      setNotice(
        'Prochaine action ajoutée.'
      )

      setNextActionAddOpen(false)
      setNextActionAddValue('')
      setNextActionAddAt('')
      setNextActionAddError('')
    } catch (error) {
      console.error(
        '[HB+ CRM] Ajout de prochaine action impossible',
        error
      )

      setNextActionAddError(
        error?.message ||
          'La prochaine action n’a pas pu être ajoutée.'
      )
    } finally {
      setNextActionAddSaving(false)
    }
  }

  function openNextActionClose() {
    setNextActionCloseMode('')
    setNextActionCloseReason('')
    setNextActionReplacement('')
    setNextActionPostponeAt('')
    setNextActionCloseError('')
    setNextActionCloseOpen(true)
  }

  function closeNextActionClose() {
    if (nextActionCloseSaving) return

    setNextActionCloseOpen(false)
    setNextActionCloseMode('')
    setNextActionCloseReason('')
    setNextActionReplacement('')
    setNextActionPostponeAt('')
    setNextActionCloseError('')
  }

  async function saveNextActionClose() {

    if (!rec?.id || !rec.nextAction) {

      return
    }

    if (!nextActionCloseMode) {
      setNextActionCloseError(
        'Indique ce qui est arrivé à cette action.'
      )
      return
    }

    setNextActionCloseSaving(true)
    setNextActionCloseError('')

    const previousAction =
      rec.nextAction

    const previousActionAt =
      rec.nextActionAt || null

    const reason =
      nextActionCloseReason.trim() ||
      null

    try {
      let nextAction = null
      let nextActionAt = null
      let nextActionHasTime = null
      let historyLabel = ''
      let brainDecision = null
      let brainApplied = false

      const brainEvent = {
        statut:
          nextActionCloseMode === 'done'
            ? 'realisee'
            : nextActionCloseMode === 'cancelled'
            ? 'annulee'
            : nextActionCloseMode === 'replaced'
            ? 'devenue_non_pertinente'
            : 'reportee',

        action_precedente:
          previousAction,

        action_precedente_at:
          previousActionAt,

        motif:
          reason,
      }

      /*
       * Brain ne doit jamais empêcher l'application
       * d'une décision humaine de clôture.
       *
       * Si Brain ou sa RPC échoue, la fonction retourne null
       * et le handler applique ensuite la clôture manuellement.
       *
       * Aucune mutation Brain de secours n'est effectuée ici :
       * les mutations Brain restent exclusivement atomiques
       * via reevaluerApresEvenementCRM().
       */
      async function askBrainAfterEvent(type) {
        try {
          return await reevaluerApresEvenementCRM({
            opportunityId:
              rec.id,
            type,
            details:
              brainEvent,
          })
        } catch (error) {
          console.warn(
            '[HB+ CRM] Continuité Brain indisponible après clôture :',
            error
          )

          return null
        }
      }

      /*
       * ======================================================
       * ACTION RÉALISÉE
       * ======================================================
       *
       * L'action précédente est terminée.
       * Brain relit le dossier complet et décide s'il existe
       * maintenant une nouvelle prochaine action.
       */
      if (
        nextActionCloseMode ===
        'done'
      ) {
        historyLabel =
          `Action réalisée : ${previousAction}`

        const brainResult =
          await askBrainAfterEvent(
            'action_done'
          )

        brainApplied =
          brainResult?.applied === true

        brainDecision =
          brainApplied
            ? brainResult?.decision || null
            : null

        if (brainApplied) {
          nextAction =
            brainResult
              .opportunity
              ?.prochaine_action ??
            brainDecision
              ?.prochaineAction ??
            null

          nextActionAt =
            brainResult
              .opportunity
              ?.prochaine_action_at ??
            brainDecision
              ?.prochaineActionAt ??
            null
        }
      }

      /*
       * ======================================================
       * ACTION ANNULÉE
       * ======================================================
       *
       * L'action elle-même disparaît, mais Brain vérifie
       * si le dossier nécessite une autre continuité.
       */
      if (
        nextActionCloseMode ===
        'cancelled'
      ) {
        historyLabel =
          `Action annulée définitivement : ${previousAction}`

        const brainResult =
          await askBrainAfterEvent(
            'action_cancelled'
          )

        brainApplied =
          brainResult?.applied === true

        brainDecision =
          brainApplied
            ? brainResult?.decision || null
            : null

        if (brainApplied) {
          nextAction =
            brainResult
              .opportunity
              ?.prochaine_action ??
            brainDecision
              ?.prochaineAction ??
            null

          nextActionAt =
            brainResult
              .opportunity
              ?.prochaine_action_at ??
            brainDecision
              ?.prochaineActionAt ??
            null
        }
      }

      /*
       * ======================================================
       * ACTION REPORTÉE
       * ======================================================
       *
       * Ici la décision humaine est explicite :
       * on conserve exactement l'action existante.
       */
      if (
        nextActionCloseMode ===
        'postponed'
      ) {

        nextAction =
          previousAction

        nextActionAt =
          nextActionPostponeAt
            ? new Date(
                nextActionPostponeAt
              ).toISOString()
            : null

        /*
         * Un datetime-local renseigné par l'utilisatrice
         * contient une heure civile explicitement choisie.
         *
         * La provenance temporelle est donc humaine :
         * has_time doit être vrai dès qu'une nouvelle
         * échéance datetime-local est fournie.
         */
        nextActionHasTime =
          Boolean(nextActionPostponeAt)

        historyLabel =
          nextActionPostponeAt
            ? `Action reportée : ${previousAction}`
            : `Action à replanifier : ${previousAction}`
      }

      /*
       * ======================================================
       * ACTION DEVENUE NON PERTINENTE
       * ======================================================
       *
       * Si l'utilisatrice saisit elle-même la nouvelle action,
       * son choix est prioritaire.
       *
       * Sinon Brain relit le dossier et décide de la suite.
       */
      if (
        nextActionCloseMode ===
        'replaced'
      ) {
        const manualReplacement =
          nextActionReplacement.trim()

        if (manualReplacement) {
          nextAction =
            manualReplacement

          nextActionAt =
            null

          historyLabel =
            `Action remplacée : ${previousAction} → ${manualReplacement}`
        } else {
          historyLabel =
            `Action devenue non pertinente : ${previousAction}`

          const brainResult =
            await askBrainAfterEvent(
              'action_replaced_without_manual_value'
            )

          brainApplied =
            brainResult?.applied === true

          brainDecision =
            brainApplied
              ? brainResult?.decision || null
              : null

          if (brainApplied) {
            nextAction =
              brainResult
                .opportunity
                ?.prochaine_action ??
              brainDecision
                ?.prochaineAction ??
              null

            nextActionAt =
              brainResult
                .opportunity
                ?.prochaine_action_at ??
              brainDecision
                ?.prochaineActionAt ??
              null
          }
        }
      }

      /*
       * On considère le dossier pris en charge par Brain
       * uniquement si sa mutation atomique a réellement
       * été appliquée.
       *
       * Sinon, la décision humaine reste prioritaire et
       * le chemin manuel ci-dessous clôture l'ancienne action.
       */
      const handledByBrainOrchestrator =
        brainApplied === true

      let updated = null

      if (!handledByBrainOrchestrator) {

        updated =
          await updateCRMOpportunity(
            rec.id,
            {
              nextAction,
              nextActionAt,
              nextActionHasTime,

              nextActionSource:
                nextAction
                  ? 'manual'
                  : null,
            }
          )


        if (!updated?.id) {
          throw new Error(
            'La prochaine action n’a pas pu être mise à jour.'
          )
        }
      }

      /*
       * Cette interaction trace uniquement la décision humaine
       * concernant l'action précédente.
       *
       * La décision de Brain possède sa propre interaction,
       * créée atomiquement avec sa mutation côté PostgreSQL.
       */
      try {
        const details = [
          historyLabel,

          reason
            ? `Motif : ${reason}`
            : null,

          previousActionAt
            ? `Ancienne échéance : ${new Date(
                previousActionAt
              ).toLocaleString('fr-FR')}`
            : null,

        ]
          .filter(Boolean)
          .join(' · ')

        await addCRMInteraction(
          rec.id,
          {
            type: 'note',
            channel: 'HB+ CRM',
            summary: details,
          }
        )
      } catch (interactionError) {
        console.warn(
          '[HB+ CRM] Historique de prochaine action non enregistré',
          interactionError
        )
      }

      const data =
        await loadCRM()

      setS({
        ...EMPTY_CRM,
        ...data,
      })

      emitUpdate({
        type:
          'next-action-updated',
        opportunityId:
          rec.id,
      })

      const brainSuffix =
        brainDecision?.decision ===
        'action'
          ? ` Brain propose : ${brainDecision.prochaineAction}`
          : brainDecision?.decision ===
            'attente'
          ? ' Brain considère le dossier en attente.'
          : brainDecision?.decision ===
            'aucune'
          ? ' Brain ne détecte aucune prochaine action nécessaire.'
          : (
              (
                nextActionCloseMode ===
                  'done' ||
                nextActionCloseMode ===
                  'cancelled' ||
                (
                  nextActionCloseMode ===
                    'replaced' &&
                  !nextActionReplacement.trim()
                )
              )
                ? ' Brain est indisponible : la prochaine action est à vérifier.'
                : ''
            )

      setNotice(
        (
          nextActionCloseMode ===
          'done'
            ? 'Action marquée comme réalisée.'
            : nextActionCloseMode ===
              'cancelled'
            ? 'Action annulée.'
            : nextActionCloseMode ===
              'postponed'
            ? 'Action reportée.'
            : nextActionReplacement.trim()
            ? 'Prochaine action remplacée.'
            : 'Action précédente clôturée.'
        ) +
        brainSuffix
      )

      setNextActionCloseOpen(false)
      setNextActionCloseMode('')
      setNextActionCloseReason('')
      setNextActionReplacement('')
      setNextActionPostponeAt('')
    } catch (error) {
      console.error(
        '[HB+ CRM] Mise à jour de la prochaine action impossible',
        error
      )

      setNextActionCloseError(
        error?.message ||
          'La prochaine action n’a pas pu être mise à jour.'
      )
    } finally {
      setNextActionCloseSaving(false)
    }
  }


  async function changeQualification(
    recordId,
    qualification
  ) {
    try {
      const updated =
        await updateCRMQualification(
          recordId,
          qualification
        )

      if (!updated?.id) {
        throw new Error(
          'Qualification commerciale non mise à jour.'
        )
      }

      setS(current => ({
        ...current,
        commercialRecords:
          current.commercialRecords.map(record =>
            record.id === recordId
              ? {
                  ...record,
                  qualification:
                    updated.qualification,
                }
              : record
          ),
      }))

      emitUpdate({
        type: 'qualification-updated',
        opportunityId: recordId,
        qualification:
          updated.qualification,
      })

      setNotice(
        'État du dossier mis à jour.'
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Changement de qualification impossible',
        error
      )

      setNotice(
        error?.message ||
          'L’état du dossier n’a pas pu être modifié.'
      )
    }
  }

  useEffect(() => {
    let active = true

    ;(async () => {
      setLoading(true)
      setLoadError('')

      try {
        const [
          data,
          actions,
        ] = await Promise.all([
          loadCRM(),
          user?.id
            ? getPreparedActions({
                utilisateurId:
                  user.id,
                statuses: [
                  BRAIN_PREPARED_ACTION_STATUSES
                    .PREPARED,
                  BRAIN_PREPARED_ACTION_STATUSES
                    .APPROVED,
                  BRAIN_PREPARED_ACTION_STATUSES
                    .EXECUTING,
                  BRAIN_PREPARED_ACTION_STATUSES
                    .FAILED,
                ],
                source:
                  'brain_level_2',
              })
            : Promise.resolve([]),
        ])

        if (!active) return

        setS({
          ...EMPTY_CRM,
          ...data,
        })

        setBrainPreparedActions(
          actions
        )

        emitUpdate(data)
      } catch (error) {
        console.error('[HB+ CRM] Chargement impossible', error)
        if (active) {
          setLoadError(
            error?.message ||
              'Impossible de charger les données commerciales.'
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [])

  /*
   * ==========================================================
   * SYNCHRONISATION CRM
   * ==========================================================
   *
   * Les autres modules HB+ peuvent modifier le CRM :
   * - Décharge / Brain
   * - Mon Réseau
   * - futures automations
   *
   * Ils émettent l'événement stable :
   *
   * hb:crm:update
   *
   * CrmPage doit donc RECHARGER ses données lorsque cet
   * événement arrive.
   *
   * Important :
   * on appelle directement loadCRM() ici et NON refreshCRM(),
   * car refreshCRM() réémet lui-même hb:crm:update.
   */
  useEffect(() => {
    let active = true

    const handleCRMUpdate = async () => {
      try {
        const [
          data,
          actions,
        ] = await Promise.all([
          loadCRM(),
          user?.id
            ? getPreparedActions({
                utilisateurId:
                  user.id,
                statuses: [
                  BRAIN_PREPARED_ACTION_STATUSES
                    .PREPARED,
                  BRAIN_PREPARED_ACTION_STATUSES
                    .APPROVED,
                  BRAIN_PREPARED_ACTION_STATUSES
                    .EXECUTING,
                  BRAIN_PREPARED_ACTION_STATUSES
                    .FAILED,
                ],
                source:
                  'brain_level_2',
              })
            : Promise.resolve([]),
        ])

        if (!active) return

        setS({
          ...EMPTY_CRM,
          ...data,
        })

        setBrainPreparedActions(
          actions
        )
      } catch (error) {
        console.error(
          '[HB+ CRM] Resynchronisation impossible',
          error
        )
      }
    }

    window.addEventListener(
      'hb:crm:update',
      handleCRMUpdate
    )

    return () => {
      active = false

      window.removeEventListener(
        'hb:crm:update',
        handleCRMUpdate
      )
    }
  }, [])

  const patch = fn =>
    setS(v => (typeof fn === 'function' ? fn(v) : { ...v, ...fn }))

  const contact = id => s.contacts.find(c => c.id === id)
  const offer = id => s.catalog.find(p => p.id === id)

  /*
   * Catalogue :
   * - offer() conserve l'accès à tous les produits pour l'historique ;
   * - selectableCatalog ne contient que les produits encore proposés.
   */
  const selectableCatalog = s.catalog.filter(
    product =>
      product.active !== false &&
      product.archived !== true
  )

  /*
   * La fiche latérale est maintenant ouverte
   * à partir d'une OPPORTUNITÉ commerciale.
   *
   * rec    = opportunité sélectionnée
   * person = contact rattaché à la relation/opportunité
   */
  useEffect(() => {
    if (
      initialOpportunityId == null ||
      !s.commercialRecords.length
    ) {
      return
    }

    const target =
      s.commercialRecords.find(
        record =>
          String(record.id) ===
          String(initialOpportunityId)
      )

    if (!target?.id) {
      return
    }

    setOpenId(target.id)
  }, [
    initialOpportunityId,
    s.commercialRecords,
  ])

  const rec = openId
    ? s.commercialRecords.find(r => r.id === openId) || null
    : null

  const person = rec
    ? contact(rec.contactId) || null
    : null

  /**
   * Recharge les projets liés au dossier commercial ouvert
   * ainsi que les projets encore disponibles à l'association.
   */
  async function refreshCRMProjects(
    opportunityId = rec?.id
  ) {
    if (!user?.id || opportunityId == null) {
      setLinkedProjects([])
      setAvailableProjects([])
      setProjectLinksError('')
      return
    }

    setProjectLinksLoading(true)
    setProjectLinksError('')

    try {
      const [
        linked,
        available,
      ] = await Promise.all([
        getCRMOpportunityProjects(
          user.id,
          opportunityId
        ),
        getAvailableProjectsForCRM(
          user.id
        ),
      ])

      setLinkedProjects(linked)
      setAvailableProjects(available)
    } catch (error) {
      console.error(
        '[HB+] Chargement Projet client :',
        error
      )

      setLinkedProjects([])
      setAvailableProjects([])
      setProjectLinksError(
        'Impossible de charger les projets associés.'
      )
    } finally {
      setProjectLinksLoading(false)
    }
  }

  useEffect(() => {
    let cancelled = false

    async function loadProjects() {
      if (!user?.id || rec?.id == null) {
        if (!cancelled) {
          setLinkedProjects([])
          setAvailableProjects([])
          setProjectLinksError('')
          setProjectPickerOpen(false)
        }
        return
      }

      setProjectLinksLoading(true)
      setProjectLinksError('')

      try {
        const [
          linked,
          available,
        ] = await Promise.all([
          getCRMOpportunityProjects(
            user.id,
            rec.id
          ),
          getAvailableProjectsForCRM(
            user.id
          ),
        ])

        if (cancelled) return

        setLinkedProjects(linked)
        setAvailableProjects(available)
      } catch (error) {
        if (cancelled) return

        console.error(
          '[HB+] Chargement Projet client :',
          error
        )

        setLinkedProjects([])
        setAvailableProjects([])
        setProjectLinksError(
          'Impossible de charger les projets associés.'
        )
      } finally {
        if (!cancelled) {
          setProjectLinksLoading(false)
        }
      }
    }

    setProjectPickerOpen(false)
    loadProjects()

    return () => {
      cancelled = true
    }
  }, [
    user?.id,
    rec?.id,
  ])

  /**
   * Recharge les modèles actifs et les documents commerciaux
   * déjà générés pour le dossier CRM ouvert.
   */
  async function refreshCommercialDocuments(
    opportunityId = rec?.id
  ) {
    if (!user?.id || opportunityId == null) {
      setCommercialDocumentTemplates([])
      setCommercialDocuments([])
      setCommercialDocumentsError('')
      return
    }

    setCommercialDocumentsLoading(true)
    setCommercialDocumentsError('')

    try {
      const [
        templates,
        documents,
      ] = await Promise.all([
        loadDocumentTemplates({
          activeOnly: true,
        }),
        loadCommercialDocumentsForOpportunity(
          opportunityId
        ),
      ])

      setCommercialDocumentTemplates(
        templates || []
      )

      setCommercialDocuments(
        documents || []
      )
    } catch (error) {
      console.error(
        '[HB+] Chargement documents commerciaux :',
        error
      )

      setCommercialDocumentTemplates([])
      setCommercialDocuments([])

      setCommercialDocumentsError(
        error?.message ||
          'Impossible de charger les documents du dossier.'
      )
    } finally {
      setCommercialDocumentsLoading(false)
    }
  }


  useEffect(() => {
    let cancelled = false

    async function loadDocuments() {
      if (!user?.id || rec?.id == null) {
        if (!cancelled) {
          setCommercialDocumentTemplates([])
          setCommercialDocuments([])
          setCommercialDocumentsError('')
          setCommercialDocumentTemplateId('')
          setCommercialDocumentProjectId('')
          setCommercialDocumentTitle('')
        }

        return
      }

      setCommercialDocumentsLoading(true)
      setCommercialDocumentsError('')

      try {
        const [
          templates,
          documents,
        ] = await Promise.all([
          loadDocumentTemplates({
            activeOnly: true,
          }),
          loadCommercialDocumentsForOpportunity(
            rec.id
          ),
        ])

        if (cancelled) return

        setCommercialDocumentTemplates(
          templates || []
        )

        setCommercialDocuments(
          documents || []
        )
      } catch (error) {
        if (cancelled) return

        console.error(
          '[HB+] Chargement documents commerciaux :',
          error
        )

        setCommercialDocumentTemplates([])
        setCommercialDocuments([])

        setCommercialDocumentsError(
          error?.message ||
            'Impossible de charger les documents du dossier.'
        )
      } finally {
        if (!cancelled) {
          setCommercialDocumentsLoading(false)
        }
      }
    }

    setCommercialDocumentTemplateId('')
    setCommercialDocumentProjectId('')
    setCommercialDocumentTitle('')

    loadDocuments()

    return () => {
      cancelled = true
    }
  }, [
    user?.id,
    rec?.id,
  ])


  function resetCommercialDocumentImport() {
    setCommercialDocumentImportOpen(false)
    setCommercialDocumentImportFile(null)
    setCommercialDocumentImportTitle('')
    setCommercialDocumentImportType('contract')
    setCommercialDocumentImportError('')
  }

  async function importCommercialDocument() {
    if (!rec?.id) {
      return
    }

    if (!commercialDocumentImportFile) {
      setCommercialDocumentImportError(
        'Sélectionne un fichier.'
      )
      return
    }

    setCommercialDocumentImportSaving(true)
    setCommercialDocumentImportError('')

    try {
      await uploadCommercialDocument({
        opportunityId: rec.id,
        file: commercialDocumentImportFile,
        title:
          commercialDocumentImportTitle.trim() ||
          commercialDocumentImportFile.name,
        documentType:
          commercialDocumentImportType,
      })

      await refreshCommercialDocuments(rec.id)
      resetCommercialDocumentImport()
    } catch (error) {
      console.error(
        'Import document CRM impossible:',
        error
      )

      setCommercialDocumentImportError(
        error?.message ||
        "Impossible d'importer le document."
      )
    } finally {
      setCommercialDocumentImportSaving(false)
    }
  }

  async function openUploadedCommercialDocument(
    document
  ) {
    const previewWindow =
      window.open(
        '',
        '_blank'
      )

    if (!previewWindow) {
      setCommercialDocumentsError(
        "Ton navigateur bloque l'ouverture du document. Autorise les fenêtres surgissantes pour HB+."
      )
      return
    }

    try {
      previewWindow.document.title =
        'Ouverture du document…'

      previewWindow.document.body.innerHTML =
        '<p style="font-family:sans-serif;padding:24px">Ouverture du document…</p>'

      const signedUrl =
        await createCommercialDocumentSignedUrl(
          document
        )

      previewWindow.opener = null
      previewWindow.location.href =
        signedUrl
    } catch (error) {
      console.error(
        'Ouverture document CRM impossible:',
        error
      )

      try {
        previewWindow.close()
      } catch {
        // Rien à faire.
      }

      setCommercialDocumentsError(
        error?.message ||
        "Impossible d'ouvrir le document."
      )
    }
  }

  async function downloadUploadedCommercialDocument(
    document
  ) {
    try {
      const {
        blob,
        fileName,
      } =
        await downloadUploadedCommercialDocumentFile(
          document.id
        )

      const objectUrl =
        URL.createObjectURL(
          blob
        )

      const anchor =
        window.document.createElement('a')

      anchor.href =
        objectUrl

      anchor.download =
        fileName ||
        'document'

      anchor.style.display =
        'none'

      window.document.body.appendChild(
        anchor
      )

      anchor.click()
      anchor.remove()

      window.setTimeout(
        () => {
          URL.revokeObjectURL(
            objectUrl
          )
        },
        1000
      )
    } catch (error) {
      console.error(
        'Téléchargement document CRM impossible:',
        error
      )

      setCommercialDocumentsError(
        error?.message ||
        'Impossible de télécharger le document.'
      )
    }
  }


  async function changeCommercialDocumentBusinessStatus(
    document,
    nextStatus
  ) {
    if (!document?.id || !rec?.id) {
      return
    }

    setCommercialDocumentsError('')

    try {
      /*
       * Pour accepted, l'accord CRM est appliqué AVANT
       * de marquer le document accepté.
       *
       * Ainsi une affaire Terminé/Archivé refusée par
       * la primitive CRM ne laisse pas le document
       * artificiellement accepté.
       */
      if (nextStatus === 'accepted') {
        await applyCRMCommercialAgreement(
          rec.id,
          {
            summary:
              `${commercialDocumentTypeLabel(
                document.document_type
              )} ${commercialDocumentAcceptedLabel(
                document.document_type
              ).toLowerCase()}. Accord commercial obtenu.`,
          }
        )
      }

      await updateCommercialDocumentBusinessStatus(
        document.id,
        nextStatus
      )

      await refreshCommercialDocuments(rec.id)

      setNotice(
        nextStatus === 'accepted'
          ? `${commercialDocumentTypeLabel(
              document.document_type
            )} ${commercialDocumentAcceptedLabel(
              document.document_type
            ).toLowerCase()}. La prestation est à planifier.`
          : `État du document mis à jour : ${
              COMMERCIAL_DOCUMENT_STATUS_LABELS[
                nextStatus
              ] || nextStatus
            }.`
      )

      window.dispatchEvent(
        new CustomEvent('hb:crm:update')
      )
    } catch (error) {
      console.error(
        '[HB+] Statut commercial document :',
        error
      )

      setCommercialDocumentsError(
        error?.message ||
          "Impossible de modifier l'état du document."
      )

      await refreshCommercialDocuments(rec.id)
    }
  }


  function prepareUploadedCommercialDocumentEmail(
    document
  ) {
    if (
      !document?.id ||
      document.source_type !== 'uploaded' ||
      !rec?.id
    ) {
      return
    }

    const target =
      contact(
        rec.contactId
      )

    if (!target?.email) {
      setNotice(
        'Aucune adresse email n’est renseignée pour ce contact.'
      )
      return
    }

    const documentName =
      document.titre ||
      document.file_name ||
      'Document'

    setComposer({
      mode:
        'document-send',

      recordId:
        rec.id,

      documentId:
        document.id,

      documentName,

      to:
        target.email,

      contactFirstName:
        target.firstName ||
        '',

      contactLastName:
        target.lastName ||
        '',

      contactCompany:
        target.company ||
        '',

      templateUsage:
        'generic',

      subject:
        documentName,

      body:
        `Bonjour ${target.firstName || ''},

Veuillez trouver ci-joint le document « ${documentName} ».

Bien à vous,`,
    })
  }


  async function removeUploadedCommercialDocument(
    document
  ) {
    if (!document?.id) {
      return
    }

    const confirmed =
      window.confirm(
        `Supprimer « ${
          document.titre ||
          document.file_name ||
          'ce document'
        } » ?`
      )

    if (!confirmed) {
      return
    }

    setCommercialDocumentDeletingId(
      document.id
    )

    setCommercialDocumentsError('')

    try {
      const result =
        await deleteUploadedCommercialDocument(
          document.id
        )

      await refreshCommercialDocuments(rec?.id)

      if (
        result?.storageDeleted === false
      ) {
        console.warn(
          'Document CRM supprimé, fichier Storage restant.'
        )
      }
    } catch (error) {
      console.error(
        'Suppression document CRM impossible:',
        error
      )

      setCommercialDocumentsError(
        error?.message ||
        'Impossible de supprimer le document.'
      )
    } finally {
      setCommercialDocumentDeletingId(null)
    }
  }


  async function generateCommercialDocument() {
    if (
      rec?.id == null ||
      !commercialDocumentTemplateId ||
      commercialDocumentSaving
    ) {
      return
    }

    setCommercialDocumentSaving(true)
    setCommercialDocumentsError('')

    try {
      const created =
        await createCommercialDocumentFromTemplate({
          opportunityId:
            rec.id,

          templateId:
            Number(
              commercialDocumentTemplateId
            ),

          projectId:
            commercialDocumentProjectId
              ? Number(
                  commercialDocumentProjectId
                )
              : null,

          title:
            commercialDocumentTitle ||
            null,
        })

      setCommercialDocuments(
        current => [
          created,
          ...current.filter(
            item =>
              item.id !== created.id
          ),
        ]
      )

      setCommercialDocumentTitle('')

      setNotice(
        `Document « ${created.titre} » généré.`
      )
    } catch (error) {
      console.error(
        '[HB+] Génération document commercial :',
        error
      )

      setCommercialDocumentsError(
        error?.message ||
          'Impossible de générer ce document.'
      )
    } finally {
      setCommercialDocumentSaving(false)
    }
  }


  async function createClientProjectFromCurrentCRM() {
    if (
      !user?.id ||
      rec?.id == null ||
      projectLinkSaving
    ) {
      return
    }

    setProjectLinkSaving(true)
    setProjectLinksError('')

    try {
      const result =
        await createCRMClientProject({
          opportunityId: rec.id,
        })

      await refreshCRMProjects(rec.id)

      setProjectPickerOpen(false)

      setNotice(
        result?.applied
          ? 'Projet client créé.'
          : 'Le projet client existe déjà.'
      )
    } catch (error) {
      console.error(
        '[HB+] Création Projet client :',
        error
      )

      setProjectLinksError(
        error?.message ||
          'Impossible de créer le projet client.'
      )
    } finally {
      setProjectLinkSaving(false)
    }
  }


  async function linkProjectToCurrentCRM(
    projectId
  ) {
    if (
      !user?.id ||
      rec?.id == null ||
      projectId == null ||
      projectLinkSaving
    ) {
      return
    }

    setProjectLinkSaving(true)
    setProjectLinksError('')

    try {
      await linkProjectToCRMOpportunity({
        utilisateurId: user.id,
        projectId,
        opportunityId: rec.id,
      })

      await refreshCRMProjects(rec.id)

      setProjectPickerOpen(false)
      setNotice('Projet associé au dossier commercial.')
    } catch (error) {
      console.error(
        '[HB+] Association Projet client :',
        error
      )

      setProjectLinksError(
        error?.message ||
          'Impossible d’associer ce projet.'
      )
    } finally {
      setProjectLinkSaving(false)
    }
  }

  async function unlinkProjectFromCurrentCRM(
    project
  ) {
    if (
      !user?.id ||
      rec?.id == null ||
      project?.id == null ||
      projectLinkSaving
    ) {
      return
    }

    setProjectLinkSaving(true)
    setProjectLinksError('')

    try {
      await unlinkProjectFromCRMOpportunity({
        utilisateurId: user.id,
        projectId: project.id,
        opportunityId: rec.id,
      })

      await refreshCRMProjects(rec.id)

      setNotice('Projet détaché du dossier commercial.')
    } catch (error) {
      console.error(
        '[HB+] Détachement Projet client :',
        error
      )

      setProjectLinksError(
        error?.message ||
          'Impossible de détacher ce projet.'
      )
    } finally {
      setProjectLinkSaving(false)
    }
  }

  function openCRMProject(project) {
    if (!project?.id || typeof onNavigate !== 'function') {
      return
    }

    onNavigate('projets', project)
  }

  const summary = useMemo(
    () => crmSummary(s),
    [s]
  )

  const counts = Object.fromEntries(
    QUALIFICATIONS.map(([key]) => [
      key,
      s.commercialRecords.filter(
        r => r.qualification === key
      ).length,
    ])
  )

  const filteredRows = s.commercialRecords
    .filter(r => r.qualification === qtab)
    .filter(r => {
      const c = contact(r.contactId) || {}
      const p = offer(r.serviceId) || {}
      const needle = (search || '')
        .trim()
        .toLowerCase()

      if (!needle) return true

      const haystack = [
        r.id,
        c.firstName,
        c.lastName,
        r.company || c.company,
        c.phone,
        c.email,
        r.city || c.city,
        r.department || c.department,
        r.sector || c.sector,
        p.name,
        r.serviceName,
        r.amount,
        labelQualification(r.qualification),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

      return haystack.includes(needle)
    })

  const selectedOpportunityContact =
    s.contacts.find(
      c =>
        String(c.id) ===
        String(opportunityContactId)
    ) || null

  const opportunityContacts = s.contacts.filter(c => {
    const needle = opportunitySearch
      .trim()
      .toLowerCase()

    if (!needle) return true

    const haystack = [
      c.firstName,
      c.lastName,
      c.company,
      c.email,
      c.phone,
      c.category,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()

    return haystack.includes(needle)
  })

  const history = id =>
    s.interactions
      .filter(i => i.recordId === id)
      .slice()
      .reverse()

  const openTable = tab => {
    if (tab) setQtab(tab)
    setSection('table')
  }

  const previewPriority = {
    a_relancer: 0,
    devis: 1,
    a_planifier: 3,
    planifie: 4,
    prospecter: 5,
    termine: 6,
    archive: 7,
  }

  const previewRows = s.commercialRecords
    .filter(
      r =>
        !['archive', 'termine'].includes(
          r.qualification
        )
    )
    .slice()
    .sort(
      (a, b) =>
        (previewPriority[a.qualification] ?? 9) -
        (previewPriority[b.qualification] ?? 9)
    )
    .slice(0, 4)

  const OPPORTUNITY_CONTACTS_PER_PAGE = 6

  const opportunityContactPageCount = Math.max(
    1,
    Math.ceil(
      opportunityContacts.length /
        OPPORTUNITY_CONTACTS_PER_PAGE
    )
  )

  const safeOpportunityContactPage = Math.min(
    opportunityContactPage,
    opportunityContactPageCount
  )

  const paginatedOpportunityContacts =
    opportunityContacts.slice(
      (safeOpportunityContactPage - 1) *
        OPPORTUNITY_CONTACTS_PER_PAGE,
      safeOpportunityContactPage *
        OPPORTUNITY_CONTACTS_PER_PAGE
    )


  function resetOpportunity() {
    setOpportunityContactId('')
    setOpportunitySearch('')
    setOpportunityContactPickerOpen(false)
    setOpportunityContactPage(1)
    setOpportunityService('')
    setOpportunityAmount('')
    setOpportunityMissionDraft([])
    setOpportunityMissionPickerOpen(false)
    setOpportunityMissionError('')
    setOpportunityQualification('prospecter')
    setOpportunityNextAction('')
    setOpportunityNextActionAt('')
  }

  function opportunityMissionLine(productId) {
    return opportunityMissionDraft.find(
      line =>
        Number(line.catalogId) === Number(productId)
    )
  }

  function addOpportunityMissionProduct(product) {
    if (!product?.id) return

    const reference =
      String(product.reference || '')
        .trim()
        .toUpperCase()

    if (!reference) {
      setOpportunityMissionError(
        `Renseigne d’abord une référence / abréviation pour « ${product.name} » dans Produits / Services.`
      )
      return
    }

    setOpportunityMissionError('')

    setOpportunityMissionDraft(current => {
      const existing = current.find(
        line =>
          Number(line.catalogId) === Number(product.id)
      )

      if (existing) {
        return current.map(line =>
          Number(line.catalogId) === Number(product.id)
            ? {
                ...line,
                quantity:
                  Number(line.quantity || 1) + 1,
              }
            : line
        )
      }

      return [
        ...current,
        {
          catalogId: product.id,
          reference,
          name: product.name || '',
          description: product.description || '',
          quantity: 1,
          unit: '',
          priceHt: Number(product.priceHt || 0),
          vatRate: Number(product.vatRate || 0),
        },
      ]
    })
  }

  function changeOpportunityMissionQuantity(
    productId,
    delta
  ) {
    setOpportunityMissionDraft(current =>
      current
        .map(line => {
          if (
            Number(line.catalogId) !== Number(productId)
          ) {
            return line
          }

          return {
            ...line,
            quantity:
              Number(line.quantity || 1) +
              Number(delta || 0),
          }
        })
        .filter(
          line => Number(line.quantity || 0) > 0
        )
    )
  }

  function removeOpportunityMissionProduct(productId) {
    setOpportunityMissionDraft(current =>
      current.filter(
        line =>
          Number(line.catalogId) !== Number(productId)
      )
    )

    setOpportunityMissionError('')
  }

  async function createOpportunity() {
    if (!opportunityContactId) return

    if (!opportunityMissionDraft.length) {
      setOpportunityMissionError(
        'Ajoute au moins une prestation avant de créer l’opportunité.'
      )
      return
    }

    setOpportunitySaving(true)

    try {
      /*
       * 1. Garantir la relation commerciale durable.
       * Un contact ne possède qu'une seule relation CRM.
       */
      const relationResult =
        await ensureCRMRelationForContact(
          opportunityContactId
        )

      const relation =
        relationResult?.relation

      if (!relation?.id) {
        throw new Error(
          'Relation commerciale non créée'
        )
      }

      /*
       * 2. Créer systématiquement une NOUVELLE opportunité.
       * Plusieurs affaires peuvent donc appartenir
       * au même contact / à la même relation.
       */
      const opportunity =
        await createCRMOpportunityWithMissions(
          relation.id,
          opportunityMissionDraft,
          {
            qualification:
              opportunityQualification,

            nextAction:
              opportunityNextAction.trim() || null,

            nextActionAt:
              opportunityNextActionAt
                ? new Date(
                    opportunityNextActionAt
                  ).toISOString()
                : null,

            nextActionSource:
              opportunityNextAction.trim()
                ? 'manual'
                : null,

            // Une création manuelle n'est pas un signal entrant.
            markAsNew: false,
          }
        )

      if (!opportunity?.id) {
        throw new Error(
          'Opportunité commerciale non créée'
        )
      }

      /*
       * Opportunité + missions + montant sont maintenant
       * créés dans une seule transaction PostgreSQL.
       *
       * L'historique reste volontairement hors transaction :
       * son échec ne doit pas annuler l'affaire commerciale.
       */
      try {
        await addCRMInteraction(
          opportunity.id,
          {
            type: 'creation',
            channel: 'crm',
            summary:
              'Opportunité créée manuellement dans le CRM.',
          }
        )
      } catch (interactionError) {
        console.warn(
          '[HB+ CRM] Historique non enregistré après création opportunité',
          interactionError
        )
      }

      await refreshCRM({ silent: true })

      setOpportunityOpen(false)
      resetOpportunity()

      setNotice('Opportunité créée.')

      setSection('table')
      setQtab(opportunityQualification)

      openOpportunity(opportunity.id)

      emitUpdate({
        type: 'opportunity-created',
        relationId: relation.id,
        opportunityId: opportunity.id,
        contactId: opportunityContactId,
      })
    } catch (error) {
      console.error(
        '[HB+ CRM] Création opportunité impossible',
        error
      )

      setNotice(
        'L’opportunité n’a pas pu être enregistrée.'
      )
    } finally {
      setOpportunitySaving(false)
    }
  }

  async function createContactFromOpportunity() {
    if (!nouveauContact.prenom.trim()) return

    setContactCreation(true)

    try {
      const data = await creerContact(nouveauContact)

      const mappedContact = {
        id: data.id,
        firstName: data.prenom || '',
        lastName: data.nom || '',
        email: data.email || '',
        phone: data.telephone || '',
        category: data.categorie || '',
        notes: data.notes || '',
        company: '',
        city: '',
        department: '',
        sector: '',
      }

      patch(v => ({
        ...v,
        contacts: [
          ...v.contacts,
          mappedContact,
        ],
      }))

      setOpportunityContactId(data.id)

      setOpportunitySearch(
        [data.prenom, data.nom]
          .filter(Boolean)
          .join(' ')
      )

      setNouveauContact({
        prenom: '',
        nom: '',
        categorie: 'Professionnel',
        email: '',
        telephone: '',
        notes: '',
      })

      setContactSheetOpen(false)

      setNotice(
        'Contact ajouté à Mon Réseau et sélectionné pour cette opportunité.'
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Création contact impossible',
        error
      )

      setNotice(
        'Le contact n’a pas pu être créé.'
      )
    } finally {
      setContactCreation(false)
    }
  }

  function updateContactLocal(field, value) {
    if (!person) return

    patch(v => ({
      ...v,
      contacts: v.contacts.map(c =>
        c.id === person.id ? { ...c, [field]: value } : c
      ),
    }))
  }

  async function persistContact(field, value) {
    if (!person) return

    try {
      await updateCRMContact(person.id, { [field]: value })
      emitUpdate({
        type: 'contact',
        contactId: person.id,
      })
    } catch (error) {
      console.error('[HB+ CRM] Contact non enregistré', error)
      setNotice('La modification du contact n’a pas pu être enregistrée.')
      await refreshCRM({ silent: true })
    }
  }

  async function registerCall(record, target) {
    if (!record || !target) return

    try {
      const result =
        await registerCRMCommercialCall(
          record.id,
          `Appel avec ${target.firstName} ${target.lastName}`.trim()
        )

      if (result?.applied !== true) {
        await refreshCRM({
          silent: true,
        })

        setNotice(
          'L’appel n’a pas pu être enregistré.'
        )

        return
      }

      const interaction =
        result?.interaction

      if (!interaction?.id) {
        await refreshCRM({
          silent: true,
        })

        throw new Error(
          'Interaction appel absente de la réponse CRM'
        )
      }

      patch(v => ({
        ...v,
        interactions: [
          ...v.interactions,
          {
            id: interaction.id,
            recordId:
              interaction.opportunite_id ||
              interaction.relation_id,
            date:
              interaction.interaction_at,
            type:
              interaction.type,
            channel:
              interaction.canal || '',
            summary:
              interaction.contenu || '',
          },
        ],
        commercialRecords:
          v.commercialRecords.map(r =>
            r.id === record.id
              ? {
                  ...r,
                  isNew: false,
                }
              : r
          ),
      }))

      setNotice(
        'Appel ajouté à l’historique.'
      )

      emitUpdate({
        type: 'interaction',
        recordId: record.id,
      })
    } catch (error) {
      console.error(
        '[HB+ CRM] Interaction non enregistrée',
        error
      )

      setNotice(
        error?.message ||
          'L’appel n’a pas pu être ajouté à l’historique.'
      )
    }
  }


  function getComposerTemplateUsage(composerValue) {
    if (!composerValue) {
      return 'generic'
    }

    if (composerValue.mode === 'quote-send') {
      return 'quote_send'
    }

    if (composerValue.mode === 'invoice-send') {
      return 'invoice_send'
    }

    if (composerValue.mode === 'credit-note-send') {
      return 'credit_note_send'
    }

    if (
      composerValue.templateUsage ===
      'quote_followup'
    ) {
      return 'quote_followup'
    }

    return 'generic'
  }


  useEffect(() => {
    let cancelled = false

    async function loadEmailSignature() {
      setEmailSignatureLoaded(false)

      try {
        const settings =
          await loadActivitySettings()

        if (cancelled) return

        setEmailSignatureEnabled(
          settings?.email_signature_enabled ===
            true
        )

        setEmailSignature(
          String(
            settings?.email_signature ||
              ''
          )
        )

        const signatureImagePath =
          String(
            settings?.email_signature_image_path ||
              ''
          ).trim()

        const signatureImageWidth =
          Math.max(
            80,
            Math.min(
              700,
              Number(
                settings?.email_signature_image_width ||
                  320
              ) || 320
            )
          )

        setEmailSignatureImagePath(
          signatureImagePath
        )

        setEmailSignatureImageWidth(
          signatureImageWidth
        )

        if (
          settings?.email_signature_enabled ===
            true &&
          signatureImagePath
        ) {
          try {
            const signedUrl =
              await createEmailSignatureSignedUrl(
                signatureImagePath
              )

            if (!cancelled) {
              setEmailSignatureImageUrl(
                String(signedUrl || '')
              )
            }
          } catch (imageError) {
            console.error(
              '[HB+ CRM] Aperçu image signature impossible à charger',
              imageError
            )

            if (!cancelled) {
              setEmailSignatureImageUrl('')
            }
          }
        } else {
          setEmailSignatureImageUrl('')
        }
      } catch (error) {
        console.error(
          '[HB+ CRM] Signature email impossible à charger',
          error
        )

        if (cancelled) return

        setEmailSignatureEnabled(false)
        setEmailSignature('')
        setEmailSignatureImagePath('')
        setEmailSignatureImageWidth(320)
        setEmailSignatureImageUrl('')
      } finally {
        if (!cancelled) {
          setEmailSignatureLoaded(true)
        }
      }
    }

    loadEmailSignature()

    return () => {
      cancelled = true
    }
  }, [user?.id])


  function appendEmailSignature(
    body = ''
  ) {
    const message =
      String(body || '')

    const signature =
      String(emailSignature || '')
        .trim()

    if (
      emailSignatureEnabled !== true ||
      !signature
    ) {
      return message
    }

    /*
     * Si la signature est déjà exactement présente
     * à la fin du message, on ne la duplique pas.
     */
    if (
      message
        .trimEnd()
        .endsWith(signature)
    ) {
      return message
    }

    const cleanMessage =
      message.trimEnd()

    return cleanMessage
      ? `${cleanMessage}\n\n${signature}`
      : signature
  }


  function getComposerTemplateContext(
    composerValue
  ) {
    return {
      firstName:
        composerValue?.contactFirstName ||
        '',
      lastName:
        composerValue?.contactLastName ||
        '',
      company:
        composerValue?.contactCompany ||
        '',
      email:
        composerValue?.to ||
        '',
      quoteNumber:
        composerValue?.quoteNumber ||
        '',
      invoiceNumber:
        composerValue?.invoiceNumber ||
        '',
      creditNoteNumber:
        composerValue?.creditNoteNumber ||
        '',
    }
  }


  async function refreshEmailTemplates(
    composerValue
  ) {
    if (!composerValue) {
      setEmailTemplates([])
      setEmailTemplatesError('')
      return
    }

    setEmailTemplatesLoading(true)
    setEmailTemplatesError('')

    try {
      const usage =
        getComposerTemplateUsage(
          composerValue
        )

      const templates =
        await loadEmailTemplates({
          usage,
          activeOnly: true,
        })

      setEmailTemplates(
        templates
      )

      /*
       * Le modèle par défaut est appliqué une seule fois
       * à l'ouverture de ce composeur.
       *
       * Une fois appliqué, selectedTemplateId est renseigné :
       * les modifications manuelles de l'objet ou du message
       * ne seront donc jamais écrasées par un rechargement.
       */
      const defaultTemplate =
        templates.find(
          template =>
            template.isDefault === true
        )

      if (
        defaultTemplate &&
        !composerValue.selectedTemplateId
      ) {
        const rendered =
          renderEmailTemplate(
            defaultTemplate,
            getComposerTemplateContext(
              composerValue
            )
          )

        setComposer(current => {
          if (!current) {
            return current
          }

          /*
           * Protection contre une réponse asynchrone devenue
           * obsolète si l'utilisatrice a fermé/changé de
           * composeur pendant le chargement.
           */
          if (
            current.recordId !==
              composerValue.recordId ||
            current.mode !==
              composerValue.mode ||
            current.templateUsage !==
              composerValue.templateUsage ||
            current.selectedTemplateId
          ) {
            return current
          }

          return {
            ...current,
            selectedTemplateId:
              defaultTemplate.id,
            subject:
              rendered.subject,
            body:
              appendEmailSignature(
                rendered.body
              ),
            signatureApplied:
              true,
          }
        })
      }
    } catch (error) {
      console.error(
        '[HB+ CRM] Modèles email impossibles à charger',
        error
      )

      setEmailTemplates([])

      setEmailTemplatesError(
        error?.message ||
        'Les modèles d’email n’ont pas pu être chargés.'
      )
    } finally {
      setEmailTemplatesLoading(false)
    }
  }


  function applyEmailTemplate(
    template
  ) {
    if (!composer || !template) {
      return
    }

    const rendered =
      renderEmailTemplate(
        template,
        getComposerTemplateContext(
          composer
        )
      )

    setComposer({
      ...composer,
      selectedTemplateId:
        template.id,
      subject:
        rendered.subject,
      body:
        appendEmailSignature(
          rendered.body
        ),
      signatureApplied:
        true,
    })
  }


  function prepareEmail(record, target) {
    if (!record || !target) return

    setComposer({
      recordId: record.id,
      to: target.email || '',
      contactFirstName:
        target.firstName || '',
      contactLastName:
        target.lastName || '',
      contactCompany:
        target.company || '',
      templateUsage:
        'quote_followup',
      subject: 'Suite à notre échange',
      body: `Bonjour ${target.firstName || ''},

Je reviens vers vous suite à notre échange.

Bien à vous,`,
    })
  }

  useEffect(() => {
    if (
      composer == null ||
      emailSignatureLoaded !== true
    ) {
      return
    }

    setComposer(current => {
      if (
        current == null ||
        current.signatureApplied === true
      ) {
        return current
      }

      return {
        ...current,
        body:
          appendEmailSignature(
            current.body
          ),
        signatureApplied:
          true,
      }
    })
  }, [
    composer?.mode,
    composer?.templateUsage,
    composer?.recordId,
    composer?.documentId,
    composer?.quoteId,
    composer?.invoiceId,
    composer?.creditNoteId,
    emailSignatureLoaded,
    emailSignatureEnabled,
    emailSignature,
  ])


  useEffect(() => {
    if (!composer) {
      setEmailTemplates([])
      setEmailTemplatesError('')
      return
    }

    refreshEmailTemplates(
      composer
    )
  }, [
    composer?.mode,
    composer?.templateUsage,
    composer?.recordId,
  ])


  async function savePreparedMail() {
    if (!composer) return

    /* ======================================================
     * ENVOI RÉEL D'UN DOCUMENT CRM IMPORTÉ
     * ====================================================== */
    if (
      composer.mode === 'document-send' &&
      composer.documentId
    ) {
      const sentDocumentName =
        composer.documentName ||
        'Document'

      let result = null

      /*
       * 1. SMTP
       *
       * Tant que cet appel n'a pas confirmé le succès,
       * le composeur reste ouvert et un nouvel essai
       * reste possible.
       */
      try {
        result =
          await sendUploadedCommercialDocumentEmail(
            composer.documentId,
            {
              subject:
                composer.subject,

              message:
                composer.body,
            }
          )
      } catch (error) {
        console.error(
          '[HB+ CRM] Envoi document SMTP impossible',
          error
        )

        setNotice(
          error?.message ||
          'Le document n’a pas pu être envoyé.'
        )

        return
      }

      /*
       * À partir d'ici, le SMTP a réussi.
       *
       * Le mail est réellement parti :
       * on ferme le composeur immédiatement afin
       * d'empêcher toute tentative de renvoi causée
       * par un problème secondaire de synchronisation.
       */
      setComposer(null)

      let interaction = null
      let interactionSaved = false

      /*
       * 2. HISTORIQUE CRM
       *
       * Best effort uniquement :
       * un échec ici ne doit jamais être présenté
       * comme un échec d'envoi.
       */
      try {
        interaction =
          await addCRMInteraction(
            composer.recordId,
            {
              type:
                'email',

              channel:
                'email',

              summary:
                `Email envoyé · Document ${
                  sentDocumentName
                } · ${
                  result?.recipient ||
                  composer.to
                }`,
            }
          )

        interactionSaved = true

        patch(v => ({
          ...v,

          interactions: [
            ...v.interactions,

            {
              id:
                interaction.id,

              recordId:
                interaction.opportunite_id ||
                interaction.relation_id,

              date:
                interaction.interaction_at,

              type:
                interaction.type,

              channel:
                interaction.canal ||
                '',

              summary:
                interaction.contenu ||
                '',
            },
          ],
        }))
      } catch (error) {
        console.error(
          '[HB+ CRM] Document envoyé mais historique CRM non enregistré',
          error
        )
      }

      /*
       * 3. RAFRAÎCHISSEMENTS
       *
       * Toujours best effort :
       * ils ne changent jamais le verdict SMTP.
       */
      try {
        await refreshCommercialDocuments(
          composer.recordId
        )
      } catch (error) {
        console.error(
          '[HB+ CRM] Document envoyé mais liste des documents non rafraîchie',
          error
        )
      }

      try {
        await refreshCRM({
          silent: true,
        })
      } catch (error) {
        console.error(
          '[HB+ CRM] Document envoyé mais CRM non rafraîchi',
          error
        )
      }

      /*
       * 4. ÉVÉNEMENT LOCAL
       *
       * Émis seulement si l'interaction a bien été
       * enregistrée.
       */
      if (interactionSaved) {
        try {
          emitUpdate({
            type:
              'interaction',

            recordId:
              composer.recordId,
          })
        } catch (error) {
          console.error(
            '[HB+ CRM] Interaction enregistrée mais événement local non émis',
            error
          )
        }
      }

      /*
       * 5. MESSAGE UTILISATRICE
       *
       * Priorité :
       * - SMTP réussi = ne jamais dire "échec d'envoi"
       * - stateUpdated=false = le mail est parti mais
       *   le statut document n'a pas pu être synchronisé
       * - interaction absente = prévenir sans proposer
       *   de renvoyer
       */
      if (result?.stateUpdated === false) {
        setNotice(
          interactionSaved
            ? `Document « ${sentDocumentName} » envoyé. Son statut n’a pas pu être synchronisé. Ne renvoie pas l’email.`
            : `Document « ${sentDocumentName} » envoyé. Le statut du document et l’historique CRM n’ont pas pu être synchronisés. Ne renvoie pas l’email.`
        )
      } else if (!interactionSaved) {
        setNotice(
          `Document « ${sentDocumentName} » envoyé avec succès, mais l’historique CRM n’a pas pu être enregistré. Ne renvoie pas l’email.`
        )
      } else {
        setNotice(
          `Document « ${sentDocumentName} » envoyé par email avec succès.`
        )
      }

      return
    }


    /* ======================================================
     * ENVOI RÉEL D'UN AVOIR
     * ====================================================== */
    if (
      composer.mode === 'credit-note-send' &&
      composer.creditNoteId
    ) {
      try {
        const result =
          await sendCreditNoteEmail(
            composer.creditNoteId,
            {
              subject:
                composer.subject,
              message:
                composer.body,
            }
          )

        const interaction =
          await addCRMInteraction(
            composer.recordId,
            {
              type: 'email',
              channel: 'email',
              summary:
                `Email envoyé · Avoir ${
                  composer.creditNoteNumber ||
                  ''
                } · ${
                  result?.recipient ||
                  composer.to
                }`,
            }
          )

        patch(v => ({
          ...v,

          interactions: [
            ...v.interactions,
            {
              id:
                interaction.id,

              recordId:
                interaction.opportunite_id ||
                interaction.relation_id,

              date:
                interaction.interaction_at,

              type:
                interaction.type,

              channel:
                interaction.canal ||
                '',

              summary:
                interaction.contenu ||
                '',
            },
          ],
        }))

        const sentNumber =
          composer.creditNoteNumber

        await reevaluerApresEvenementCRMSansBloquer({
          opportunityId:
            composer.recordId,
          type:
            'credit_note_sent',
          details: {
            avoir_id:
              composer.creditNoteId,
            numero:
              composer.creditNoteNumber ||
              null,
            destinataire:
              result?.recipient ||
              composer.to ||
              null,
          },
        })

        setComposer(null)

        await refreshCRM({
          silent: true,
        })

        setNotice(
          `Avoir ${
            sentNumber || ''
          } envoyé par email avec succès.`
        )

        emitUpdate({
          type: 'interaction',
          recordId:
            composer.recordId,
        })
      } catch (error) {
        console.error(
          '[HB+ CRM] Envoi avoir impossible',
          error
        )

        setNotice(
          error?.message ||
            'L’avoir n’a pas pu être envoyé.'
        )
      }

      return
    }


    /* ======================================================
     * ENVOI RÉEL D'UNE FACTURE
     * ====================================================== */
    if (composer.mode === 'invoice-send' && composer.invoiceId) {
      try {
        const result = await sendInvoiceEmail(composer.invoiceId, {
          subject: composer.subject,
          message: composer.body,
        })

        const interaction = await addCRMInteraction(composer.recordId, {
          type: 'email',
          channel: 'email',
          summary: `Email envoyé · Facture ${composer.invoiceNumber || ''} · ${result?.recipient || composer.to}`,
        })

        patch(v => ({
          ...v,
          interactions: [...v.interactions, {
            id: interaction.id,
            recordId: interaction.opportunite_id || interaction.relation_id,
            date: interaction.interaction_at,
            type: interaction.type,
            channel: interaction.canal || '',
            summary: interaction.contenu || '',
          }],
        }))

        const sentNumber = composer.invoiceNumber

        await reevaluerApresEvenementCRMSansBloquer({
          opportunityId:
            composer.recordId,
          type:
            'invoice_sent',
          details: {
            facture_id:
              composer.invoiceId,
            numero:
              composer.invoiceNumber ||
              null,
            destinataire:
              result?.recipient ||
              composer.to ||
              null,
          },
        })

        setComposer(null)
        await refreshCRM({ silent: true })
        setNotice(`Facture ${sentNumber || ''} envoyée par email avec succès.`)
        emitUpdate({ type: 'interaction', recordId: composer.recordId })
      } catch (error) {
        console.error('[HB+ CRM] Envoi facture impossible', error)
        setNotice(error?.message || 'La facture n’a pas pu être envoyée.')
      }
      return
    }

    /*
     * ======================================================
     * ENVOI RÉEL D'UN DEVIS
     * ======================================================
     */
    if (
      composer.mode ===
        'quote-send' &&
      composer.quoteId
    ) {
      try {
        const result =
          await sendQuoteEmail(
            composer.quoteId,
            {
              subject:
                composer.subject,

              message:
                composer.body,
            }
          )

        /*
         * IMPORTANT :
         * le statut CRM ne bouge qu'APRÈS
         * confirmation de succès SMTP.
         */
        await markCRMQuoteSent(
          composer.quoteId,
          composer.recordId
        )

        const interaction =
          await addCRMInteraction(
            composer.recordId,
            {
              type:
                'email',

              channel:
                'email',

              summary:
                `Email envoyé · Devis ${
                  composer.quoteNumber ||
                  ''
                } · ${
                  result?.recipient ||
                  composer.to
                }`,
            }
          )

        patch(v => ({
          ...v,

          interactions: [
            ...v.interactions,

            {
              id:
                interaction.id,

              recordId:
                interaction
                  .opportunite_id ||
                interaction
                  .relation_id,

              date:
                interaction
                  .interaction_at,

              type:
                interaction.type,

              channel:
                interaction.canal ||
                '',

              summary:
                interaction.contenu ||
                '',
            },
          ],
        }))

        const sentNumber =
          composer.quoteNumber

        setComposer(
          null
        )

        await refreshCRM({
          silent: true,
        })

        setNotice(
          `Devis ${
            sentNumber || ''
          } envoyé par email avec succès.`
        )

        emitUpdate({
          type:
            'interaction',

          recordId:
            composer.recordId,
        })

        return
      } catch (error) {
        console.error(
          '[HB+ CRM] Envoi email devis impossible',
          error
        )

        setNotice(
          error?.message ||
          'Le devis n’a pas pu être envoyé par email.'
        )

        /*
         * On laisse volontairement
         * le composeur ouvert.
         *
         * Aucun statut CRM n'est
         * modifié si le SMTP échoue.
         */
        return
      }
    }

    /*
     * ======================================================
     * EMAIL CRM GÉNÉRIQUE - BRAIN NIVEAU 2
     * ======================================================
     *
     * Aucun email n'est envoyé ici.
     *
     * Le contenu FINAL du composeur est persisté dans
     * brain_prepared_actions avec status = prepared.
     *
     * L'historique CRM reste une trace métier secondaire :
     * il ne constitue pas la preuve de persistance du brouillon.
     */
    try {
      const preparedResult =
        await createCRMPreparedAction({
          opportunityId:
            composer.recordId,

          actionType:
            BRAIN_PREPARED_ACTION_TYPES.EMAIL,

          title:
            `Email à valider · ${
              composer.subject ||
              'Sans objet'
            }`,

          rationale:
            'Email préparé dans le dossier CRM et en attente de validation.',

          payload: {
            to:
              composer.to || '',
            subject:
              composer.subject || '',
            body:
              composer.body || '',
          },

          context: {
            source:
              'crm_email_composer',
            templateUsage:
              composer.templateUsage ||
              null,
            selectedTemplateId:
              composer.selectedTemplateId ||
              null,
            contactFirstName:
              composer.contactFirstName ||
              '',
            contactLastName:
              composer.contactLastName ||
              '',
            contactCompany:
              composer.contactCompany ||
              '',
          },
        })

      const preparedAction =
        preparedResult?.action

      if (!preparedAction?.id) {
        throw new Error(
          'Brain n’a pas retourné l’action préparée.'
        )
      }

      /*
       * La préparation est maintenant réellement persistée.
       * À partir d'ici, l'historique CRM est best effort.
       */
      let interaction = null
      let interactionSaved = false

      try {
        interaction =
          await addCRMInteraction(
            composer.recordId,
            {
              type:
                'email',
              channel:
                'email',
              summary:
                `Email préparé · ${
                  composer.subject ||
                  'Sans objet'
                }`,
            }
          )

        interactionSaved = true

        patch(v => ({
          ...v,
          interactions: [
            ...v.interactions,
            {
              id:
                interaction.id,

              recordId:
                interaction.opportunite_id ||
                interaction.relation_id,

              date:
                interaction.interaction_at,

              type:
                interaction.type,

              channel:
                interaction.canal ||
                '',

              summary:
                interaction.contenu ||
                '',
            },
          ],
        }))
      } catch (interactionError) {
        console.error(
          '[HB+ CRM] Brouillon Brain enregistré mais historique CRM non enregistré',
          interactionError
        )
      }

      /*
       * Le brouillon existe réellement :
       * le composeur peut maintenant être fermé.
       */
      setComposer(null)

      setNotice(
        interactionSaved
          ? 'Email préparé et enregistré. Aucun email n’a été envoyé.'
          : 'Email préparé et enregistré. L’historique CRM n’a pas pu être synchronisé. Aucun email n’a été envoyé.'
      )

      if (interactionSaved) {
        try {
          emitUpdate({
            type:
              'interaction',
            recordId:
              composer.recordId,
          })
        } catch (eventError) {
          console.error(
            '[HB+ CRM] Brouillon enregistré mais événement local non émis',
            eventError
          )
        }
      }
    } catch (error) {
      console.error(
        '[HB+ CRM] Action préparée Brain non enregistrée',
        error
      )

      /*
       * IMPORTANT :
       * si la persistance Brain échoue,
       * le composeur reste ouvert.
       */
      setNotice(
        error?.message ||
          'L’email préparé n’a pas pu être enregistré.'
      )
    }
  }


  async function submitPreparedMail() {
    /*
     * Garde synchrone :
     * empêche plusieurs clics de lancer
     * plusieurs requêtes avant le prochain render React.
     */
    if (
      composerSendingRef.current
    ) {
      return
    }

    composerSendingRef.current =
      true

    setComposerSending(
      true
    )

    try {
      await savePreparedMail()
    } finally {
      composerSendingRef.current =
        false

      setComposerSending(
        false
      )
    }
  }


  function updateRuleLocal(field, value) {
    patch(v => ({
      ...v,
      rules: {
        ...v.rules,
        [field]: value,
      },
    }))
  }

  async function persistRules(nextRules = s.rules) {
    try {
      await saveCRMRules(nextRules)
      setNotice('Règles commerciales enregistrées.')
      emitUpdate({ type: 'rules' })
    } catch (error) {
      console.error('[HB+ CRM] Règles non enregistrées', error)
      setNotice('Les règles commerciales n’ont pas pu être enregistrées.')
      await refreshCRM({ silent: true })
    }
  }

  const activeAmount = s.commercialRecords
    .filter(r => !['archive', 'termine'].includes(r.qualification))
    .reduce((sum, r) => sum + Number(r.amount || 0), 0)

  const activeCount = s.commercialRecords.filter(
    r => !['archive', 'termine'].includes(r.qualification)
  ).length

  const conversionBase = Math.max(
    1,
    s.commercialRecords.filter(r => r.qualification !== 'archive').length
  )

  const conversion = Math.round(
    (s.commercialRecords.filter(r => r.qualification === 'termine').length /
      conversionBase) *
      100
  )

  /*
   * ==========================================================
   * BRAIN - NIVEAU 3 · INFORME
   * ==========================================================
   *
   * Brain observe les faits déjà persistés dans HB+
   * et les transforme en signaux.
   *
   * Aucune préparation ni exécution autonome
   * n'appartient à ce niveau.
   */

  const brainLevel3Signals =
    buildBrainLevel3Signals({
      commercialRecords:
        s.commercialRecords || [],
      contacts:
        s.contacts || [],
      quotes:
        s.quotes || [],
      invoices:
        s.invoices || [],
      meetings:
        s.meetings || [],
    })

  const brainLevel3Groups =
    groupBrainLevel3Signals(
      brainLevel3Signals
    )

  function Nav() {
    return (
      <div className="crm-assistant-nav">
        <button
          className={section === 'today' ? 'active' : ''}
          onClick={() => setSection('today')}
        >
          Aujourd’hui
        </button>
        <button
          className={section === 'table' ? 'active' : ''}
          onClick={() => setSection('table')}
        >
          Tableau commercial
        </button>
        <button
          className={section === 'contacts' ? 'active' : ''}
          onClick={() => setSection('contacts')}
        >
          Contacts
        </button>
        <button
          className={section === 'automations' ? 'active' : ''}
          onClick={() => setSection('automations')}
        >
          Automations
        </button>
      </div>
    )
  }

  function Today() {
    return (
      <>
        <div className="crm-assistant-kpis">
          <button onClick={() => openTable()}>
            <small>PIPELINE ACTIF</small>
            <strong>{money(activeAmount)}</strong>
            <span>{activeCount} opportunités suivies</span>
          </button>

          <button onClick={() => openTable('a_relancer')}>
            <small>À RELANCER</small>
            <strong>{counts.a_relancer}</strong>
            <span>
              {Math.min(counts.a_relancer, 2)} méritent ton attention
              aujourd’hui
            </span>
          </button>

          <div>
            <small>CONVERSION</small>
            <strong>{conversion}%</strong>
            <span>sur les relations commerciales</span>
          </div>
        </div>

        <div className="crm-today-commercial-grid">
          <section className="crm-assistant-section crm-assistant-preview">
            <div className="crm-section-head">
              <div>
                <span className="crm-kicker">ACTIVITÉ COMMERCIALE</span>
                <h2>Où en est ton business.</h2>
                <p>
                  {previewRows.length} relations méritent d’être visibles
                  maintenant. Les autres restent suivies par Brain.
                </p>
              </div>

              <button className="crm-btn" onClick={() => openTable()}>
                Ouvrir tout le tableau →
              </button>
            </div>

            <div className="crm-preview-table-wrap">
              <table className="crm-preview-table">
                <thead>
                  <tr>
                    <th>N°</th>
                    <th>Contact</th>
                    <th>Prestation</th>
                    <th>Montant</th>
                    <th>Qualification</th>
                  </tr>
                </thead>

                <tbody>
                  {previewRows.map(r => {
                    const c = contact(r.contactId)
                    const p = offer(r.serviceId)

                    return (
                      <tr key={r.id} onClick={() => openOpportunity(r.id)}>
                        <td>
                          <div className="crm-id-with-new">
                            {r.isNew && (
                              <span className="crm-new-badge">
                                NEW
                              </span>
                            )}
                            <b>{r.id}</b>
                          </div>
                        </td>
                        <td>
                          {c?.firstName} {c?.lastName}
                          <small>{r.company || c?.company}</small>
                        </td>
                        <td>{p?.name || r.serviceName || '-'}</td>
                        <td>{money(r.amount)}</td>
                        <td>
                          <span
                            className={`crm-status crm-status-${r.qualification}`}
                          >
                            {labelQualification(r.qualification)}
                          </span>
                        </td>
                      </tr>
                    )
                  })}

                  {!previewRows.length && (
                    <tr>
                      <td colSpan="5" className="crm-v5-empty">
                        <strong>Rien à afficher pour le moment.</strong>
                        <span>
                          Les relations commerciales apparaîtront ici dès
                          qu’elles seront ajoutées au CRM.
                        </span>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="crm-assistant-section crm-brain-commercial-side crm-brain-unified">
            <div className="crm-section-head">
              <div>
                <span className="crm-kicker">
                  BRAIN
                </span>

                <h2>
                  Je garde le fil et je prépare ce qui peut l’être.
                </h2>
              </div>

              <span className="crm-live">
                informe · prépare
              </span>
            </div>

            <div className="crm-brain-group">
              <span className="crm-brain-group-label">
                À VALIDER
              </span>

              {brainPreparedActions.filter(
                action =>
                  action.status ===
                  BRAIN_PREPARED_ACTION_STATUSES
                    .PREPARED
              ).length ? (
                brainPreparedActions
                  .filter(
                    action =>
                      action.status ===
                      BRAIN_PREPARED_ACTION_STATUSES
                        .PREPARED
                  )
                  .slice(0, 5)
                  .map(action => (
                    <button
                      key={action.id}
                      type="button"
                      className="crm-brain-item is-human"
                      onClick={() => {
                        if (
                          action.opportunityId != null
                        ) {
                          openOpportunity(
                            action.opportunityId
                          )
                        }
                      }}
                    >
                      <b>
                        {action.title}
                      </b>

                      <span>
                        {action.rationale ||
                          'Brain a préparé cette action. Aucune action externe n’a encore été exécutée.'}
                      </span>
                    </button>
                  ))
              ) : (
                <div className="crm-brain-item">
                  <b>
                    Rien à valider pour le moment.
                  </b>

                  <span>
                    Brain n’a actuellement aucune action préparée en attente de ta validation.
                  </span>
                </div>
              )}
            </div>

            <div className="crm-brain-group">
              <span className="crm-brain-group-label">
                À TON ATTENTION
              </span>

              {brainLevel3Groups.attention.length ? (
                brainLevel3Groups.attention
                  .slice(0, 5)
                  .map(signal => (
                    <button
                      key={signal.id}
                      type="button"
                      className="crm-brain-item is-human"
                      onClick={() => {
                        if (signal.opportunityId != null) {
                          openOpportunity(signal.opportunityId)
                        }
                      }}
                    >
                      <b>
                        {signal.title}
                      </b>

                      <span>
                        {signal.message}
                      </span>
                    </button>
                  ))
              ) : (
                <div className="crm-brain-item">
                  <b>
                    Rien ne demande ton attention immédiate.
                  </b>

                  <span>
                    Aucun signal prioritaire n’est détecté dans l’état actuel du CRM.
                  </span>
                </div>
              )}
            </div>

            <div className="crm-brain-group">
              <span className="crm-brain-group-label">
                JE SURVEILLE
              </span>

              {brainLevel3Groups.watching.length ? (
                brainLevel3Groups.watching
                  .slice(0, 5)
                  .map(signal => (
                    <button
                      key={signal.id}
                      type="button"
                      className="crm-brain-item"
                      onClick={() => {
                        if (signal.opportunityId != null) {
                          openOpportunity(signal.opportunityId)
                        }
                      }}
                    >
                      <b>
                        {signal.title}
                      </b>

                      <span>
                        {signal.message}
                      </span>
                    </button>
                  ))
              ) : (
                <div className="crm-brain-item">
                  <b>
                    Rien à surveiller pour le moment.
                  </b>

                  <span>
                    Aucun devis ou paiement en attente n’est actuellement signalé.
                  </span>
                </div>
              )}
            </div>

            <div className="crm-brain-group">
              <span className="crm-brain-group-label">
                À VENIR
              </span>

              {brainLevel3Groups.upcoming.length ? (
                brainLevel3Groups.upcoming
                  .slice(0, 5)
                  .map(signal => (
                    <button
                      key={signal.id}
                      type="button"
                      className="crm-brain-item"
                      onClick={() => {
                        if (signal.opportunityId != null) {
                          openOpportunity(signal.opportunityId)
                        }
                      }}
                    >
                      <b>
                        {signal.title}
                      </b>

                      <span>
                        {signal.message}
                      </span>
                    </button>
                  ))
              ) : (
                <div className="crm-brain-item">
                  <b>
                    Rien de particulier à venir.
                  </b>

                  <span>
                    Aucun rendez-vous ou prochaine action future n’est détecté.
                  </span>
                </div>
              )}
            </div>
          </section>
        </div>
      </>
    )
  }

  function Table() {
    const showQuoteColumn = [
      'devis',
      'a_relancer',
      'a_planifier',
      'planifie',
      'termine',
      'archive',
    ].includes(qtab)

    const showInvoiceColumn = [
      'planifie',
      'termine',
      'archive',
    ].includes(qtab)

    return (
      <section className="crm-table-workspace">
        <div className="crm-section-head crm-table-title">
          <div>
            <span className="crm-kicker">MA PARTIE COMMERCIALE</span>
            <h2>Toutes tes relations commerciales.</h2>
            <p>
              Une relation = une ligne. Brain garde le fil, tu gardes la vue
              d’ensemble.
            </p>
          </div>

          <label className="crm-table-global-search">
            <input
              aria-label="Rechercher dans les relations commerciales"
              placeholder="Rechercher par nom, téléphone, mail, secteur…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </label>
        </div>

        <div className="crm-v5-tabs">
          {QUALIFICATIONS.map(([key, label]) => (
            <button
              key={key}
              className={qtab === key ? 'active' : ''}
              onClick={() => setQtab(key)}
            >
              {label}
              <span>{counts[key]}</span>
            </button>
          ))}
        </div>

        <div className="crm-v5-table-wrap">
          <table className="crm-v5-table">
            <thead>
              <tr>
                <th>N°</th>
                <th>Contact</th>
                <th>Coordonnée</th>
                <th>Secteur</th>
                <th>Prestation</th>
                <th>Montant</th>
                {showQuoteColumn && <th>Devis</th>}
                {showInvoiceColumn && <th>Facture</th>}
                <th>Qualification</th>
              </tr>
            </thead>

            <tbody>
              {filteredRows.map(r => {
                const c = contact(r.contactId)
                const p = offer(r.serviceId)

                const rowQuote =
                  s.quotes
                    .filter(x => x.recordId === r.id)
                    .slice()
                    .sort(
                      (a, b) =>
                        new Date(
                          b.acceptedAt ||
                          b.sentAt ||
                          b.issuedAt ||
                          0
                        ) -
                        new Date(
                          a.acceptedAt ||
                          a.sentAt ||
                          a.issuedAt ||
                          0
                        )
                    )[0] || null

                const rowInvoice =
                  s.invoices
                    .filter(x => x.recordId === r.id)
                    .slice()
                    .sort(
                      (a, b) =>
                        new Date(
                          b.paidAt ||
                          b.sentAt ||
                          b.issuedAt ||
                          0
                        ) -
                        new Date(
                          a.paidAt ||
                          a.sentAt ||
                          a.issuedAt ||
                          0
                        )
                    )[0] || null

                const devisIndicator =
                  documentIndicator(rowQuote, 'quote')

                const factureIndicator =
                  documentIndicator(rowInvoice, 'invoice')

                return (
                  <tr key={r.id}>
                    <td className="crm-col-id">
                      <div className="crm-id-with-new">
                        {r.isNew && (
                          <span className="crm-new-badge">
                            NEW
                          </span>
                        )}
                        <b>{r.id}</b>
                      </div>
                    </td>

                    <td className="crm-col-contact">
                      <button
                        className="crm-v5-contact"
                        onClick={() => openOpportunity(r.id)}
                      >
                        {c?.firstName} {c?.lastName}
                        <small>{r.company || c?.company}</small>
                      </button>
                    </td>

                    <td className="crm-col-coordinate">
                      <button
                        className="crm-v5-coordinate"
                        onClick={() => {
                          openOpportunity(r.id)

                          if (
                            s.contactDisplay !==
                            'phone'
                          ) {
                            prepareEmail(r, c)
                          }
                        }}
                      >
                        {s.contactDisplay === 'phone'
                          ? c?.phone
                          : c?.email}
                      </button>
                    </td>

                    <td className="crm-col-sector">
                      {r.city || c?.city}
                      <small>{r.department || c?.department}</small>
                    </td>

                    <td className="crm-col-service">
                      {p?.name || r.serviceName || '-'}
                    </td>

                    <td className="crm-col-amount">{money(r.amount)}</td>

                    {showQuoteColumn && (
                      <td className="crm-document-status-cell">
                        {devisIndicator ? (
                          <span
                            className={`crm-document-state is-${devisIndicator.tone}`}
                            title={devisIndicator.title}
                            aria-label={devisIndicator.title}
                          >
                            {devisIndicator.symbol}
                          </span>
                        ) : (
                          <span
                            className="crm-document-state is-empty"
                            title="Aucun devis envoyé"
                          >
                            -
                          </span>
                        )}
                      </td>
                    )}

                    {showInvoiceColumn && (
                      <td className="crm-document-status-cell">
                        {factureIndicator ? (
                          <span
                            className={`crm-document-state is-${factureIndicator.tone}`}
                            title={factureIndicator.title}
                            aria-label={factureIndicator.title}
                          >
                            {factureIndicator.symbol}
                          </span>
                        ) : (
                          <span
                            className="crm-document-state is-empty"
                            title="Aucune facture envoyée"
                          >
                            -
                          </span>
                        )}
                      </td>
                    )}

                    <td className="crm-col-qualification">
                      <select
                        value={r.qualification}
                        onChange={e =>
                          changeQualification(r.id, e.target.value)
                        }
                      >
                        {QUALIFICATIONS.map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                )
              })}

              {!filteredRows.length && (
                <tr>
                  <td
                    colSpan={
                      7 +
                      Number(showQuoteColumn) +
                      Number(showInvoiceColumn)
                    }
                    className="crm-v5-empty"
                  >
                    <strong>Rien ici pour le moment.</strong>
                    <span>
                      Les relations correspondant à cette qualification
                      apparaîtront ici.
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    )
  }

  function Contacts() {
    return (
      <section className="crm-assistant-section">
        <div className="crm-section-head">
          <div>
            <span className="crm-kicker">CONTACTS</span>
            <h2>Une seule fiche par personne.</h2>
            <p>Les mêmes contacts alimentent Mon Réseau et le CRM.</p>
          </div>
        </div>

        <div className="crm-contact-list">
          {s.contacts.map(c => {
            const r = s.commercialRecords.find(x => x.contactId === c.id)

            return (
              <button
                key={c.id}
                onClick={() => r && openOpportunity(r.id)}
              >
                <div>
                  <b>
                    {c.firstName} {c.lastName}
                  </b>
                  <span>{r?.company || c.company}</span>
                </div>

                <div>
                  <span>{c.phone}</span>
                  <span>{c.email}</span>
                </div>

                <em>
                  {r ? labelQualification(r.qualification) : 'Réseau'}
                </em>
              </button>
            )
          })}

          {!s.contacts.length && (
            <div className="crm-v5-empty">
              <strong>Aucun contact pour le moment.</strong>
              <span>
                Les contacts créés dans Mon Réseau apparaîtront également ici.
              </span>
            </div>
          )}
        </div>
      </section>
    )
  }

  function humanizeCRMHistory(item) {
    const raw = String(item?.summary || '').trim()
    const type =
      String(item?.type || '').toLowerCase()

    if (type === 'decharge') {
      return {
        title: 'Décharge',
        detail: raw,
      }
    }

    if (!raw) {
      return {
        title: 'Activité commerciale',
        detail: '',
      }
    }

    const lower = raw.toLowerCase()

    const amountMatch = raw.match(
      /(?:montant|devis|facture)[^0-9]{0,20}([0-9][0-9\s.,]*)\s*€/i
    )

    const amount = amountMatch?.[1]
      ? amountMatch[1].replace(/\s+/g, ' ').trim()
      : null

    if (
      lower.includes('facture') &&
      (
        lower.includes('paid') ||
        lower.includes('payé') ||
        lower.includes('paiement reçu')
      )
    ) {
      return {
        title: 'Paiement reçu',
        detail: amount ? `${amount} €` : '',
      }
    }

    if (
      lower.includes('facture') &&
      (
        lower.includes('envoy') ||
        lower.includes('sent')
      )
    ) {
      return {
        title: 'Facture envoyée',
        detail: amount ? `${amount} €` : '',
      }
    }

    if (
      lower.includes('devis') &&
      (
        lower.includes('accept') ||
        lower.includes('accepted')
      )
    ) {
      return {
        title: 'Devis accepté',
        detail: amount ? `${amount} €` : '',
      }
    }

    if (
      lower.includes('devis') &&
      (
        lower.includes('refus') ||
        lower.includes('refused')
      )
    ) {
      return {
        title: 'Devis refusé',
        detail: amount ? `${amount} €` : '',
      }
    }

    if (
      lower.includes('devis') &&
      (
        lower.includes('envoy') ||
        lower.includes('sent')
      )
    ) {
      return {
        title: 'Devis envoyé',
        detail: amount ? `${amount} €` : '',
      }
    }

    if (
      lower.includes('qualification : devis') ||
      (
        lower.includes('devis') &&
        (
          lower.includes('produire') ||
          lower.includes('préparer') ||
          lower.includes('faire un devis')
        )
      )
    ) {
      return {
        title: 'Devis à préparer',
        detail: amount ? `${amount} €` : '',
      }
    }

    if (
      lower.includes('relance') ||
      lower.includes('a_relancer')
    ) {
      return {
        title: 'Relance commerciale',
        detail: raw,
      }
    }

    if (
      lower.includes('planifi') ||
      lower.includes('rendez-vous') ||
      lower.includes('rendez vous')
    ) {
      return {
        title: 'Prestation planifiée',
        detail: '',
      }
    }

    if (
      lower.includes('termin') &&
      lower.includes('prestation')
    ) {
      return {
        title: 'Prestation terminée',
        detail: '',
      }
    }

    if (
      lower.includes('archiv') ||
      lower.includes('dossier commercial terminé')
    ) {
      return {
        title: 'Dossier commercial terminé',
        detail: '',
      }
    }

    if (
      String(item?.type || '').toLowerCase() === 'brain'
    ) {
      return {
        title: 'Mise à jour par Brain',
        detail: '',
      }
    }

    return {
      title: raw,
      detail: '',
    }
  }

  async function removeCommercialNote(item) {
    if (
      !item?.id ||
      String(item?.type || '').toLowerCase() !==
        'note'
    ) {
      return
    }

    const confirmed = window.confirm(
      'Supprimer définitivement cette note ?'
    )

    if (!confirmed) return

    try {
      await deleteCRMNote(item.id)

      await refreshCRM({
        silent: true,
      })

      setNotice('Note supprimée.')
    } catch (error) {
      console.error(
        '[HB+ CRM] Suppression note impossible',
        error
      )

      setNotice(
        'La note n’a pas pu être supprimée.'
      )
    }
  }


  async function addCommercialNote() {
    const note = commercialNote.trim()

    if (
      commercialNoteSaving ||
      rec?.id == null ||
      note.length === 0
    ) {
      return
    }

    setCommercialNoteSaving(true)

    try {
      /*
       * La note est TOUJOURS enregistrée.
       *
       * Son éventuelle interprétation opérationnelle
       * est un comportement supplémentaire et ne doit
       * jamais empêcher la conservation de la note.
       */
      await addCRMInteraction(
        rec.id,
        {
          type: 'note',
          channel: 'crm',
          summary: note,
        }
      )

      /*
       * Une note CRM est un élément d'historique uniquement.
       *
       * Elle ne déclenche aucune mutation automatique du dossier :
       * ni prochaine action, ni échéance, ni changement d'état.
       */
      setCommercialNote('')

      await refreshCRM({
        silent: true,
      })

      setNotice('Note ajoutée à l’historique.')
    } catch (error) {
      console.error(
        '[HB+ CRM] Ajout note impossible',
        error
      )

      setNotice(
        'La note n’a pas pu être ajoutée.'
      )
    } finally {
      setCommercialNoteSaving(false)
    }
  }

  function normalizeCreditNoteEditor(
    creditNote,
    lines = []
  ) {
    return {
      creditNote,

      lines:
        lines.map(line => ({
          ...line,

          quantite:
            String(
              line.quantite ?? 1
            ),

          prix_unitaire_ht:
            String(
              line.prix_unitaire_ht ?? 0
            ),

          taux_tva:
            String(
              line.taux_tva ?? 0
            ),

          remise_ht:
            String(
              line.remise_ht ?? 0
            ),
        })),
    }
  }


  async function openCreditNoteEditor(
    creditNoteId
  ) {
    if (
      !creditNoteId ||
      creditNoteEditorLoading
    ) {
      return
    }

    setCreditNoteEditorLoading(true)

    try {
      const document =
        await loadCreditNoteDocument(
          creditNoteId
        )

      setCreditNoteEditor(
        normalizeCreditNoteEditor(
          document.creditNote,
          document.lines || []
        )
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Ouverture avoir impossible',
        error
      )

      setNotice(
        error?.message ||
          "L’avoir n’a pas pu être ouvert."
      )
    } finally {
      setCreditNoteEditorLoading(false)
    }
  }


  async function createCreditNoteFromInvoice(
    invoice
  ) {
    if (
      !invoice?.id ||
      !invoice?.number ||
      creditNoteCreating
    ) {
      return
    }

    setCreditNoteCreating(true)

    try {
      const result =
        await createCreditNoteDraftFromInvoice(
          invoice.id
        )

      setCreditNoteEditor(
        normalizeCreditNoteEditor(
          result.creditNote,
          result.lines || []
        )
      )

      await refreshCRM({
        silent: true,
      })

      setNotice(
        result.created
          ? `Brouillon d’avoir créé depuis la facture ${invoice.number}.`
          : `Brouillon d’avoir existant ouvert pour la facture ${invoice.number}.`
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Création avoir impossible',
        error
      )

      setNotice(
        error?.message ||
          "L’avoir n’a pas pu être créé."
      )
    } finally {
      setCreditNoteCreating(false)
    }
  }


  function updateCreditNoteEditorLine(
    index,
    field,
    value
  ) {
    setCreditNoteEditor(current => {
      if (!current) return current

      return {
        ...current,

        lines:
          current.lines.map(
            (line, lineIndex) =>
              lineIndex === index
                ? {
                    ...line,
                    [field]: value,
                  }
                : line
          ),
      }
    })
  }


  function updateCreditNoteReason(
    value
  ) {
    setCreditNoteEditor(current => {
      if (!current) return current

      return {
        ...current,

        creditNote: {
          ...current.creditNote,
          motif: value,
        },
      }
    })
  }


  function addCreditNoteEditorLine() {
    setCreditNoteEditor(current => {
      if (!current) return current

      return {
        ...current,

        lines: [
          ...current.lines,
          {
            description:
              'Nouvelle ligne d’avoir',

            quantite:
              '1',

            unite:
              '',

            prix_unitaire_ht:
              '0',

            /*
             * Aucun taux de TVA inventé
             * sur une ligne manuelle.
             */
            taux_tva:
              '0',

            remise_ht:
              '0',

            metadata: {
              source:
                'manual_credit_note',
            },
          },
        ],
      }
    })
  }


  function removeCreditNoteEditorLine(
    index
  ) {
    setCreditNoteEditor(current => {
      if (
        !current ||
        current.lines.length <= 1
      ) {
        return current
      }

      return {
        ...current,

        lines:
          current.lines.filter(
            (_, lineIndex) =>
              lineIndex !== index
          ),
      }
    })
  }


  function creditNoteEditorLinesForSave() {
    return (
      creditNoteEditor?.lines || []
    ).map(
      line => ({
        ...line,

        quantite:
          Number(
            line.quantite || 1
          ),

        prix_unitaire_ht:
          Number(
            line.prix_unitaire_ht || 0
          ),

        taux_tva:
          Number(
            line.taux_tva || 0
          ),

        remise_ht:
          Number(
            line.remise_ht || 0
          ),
      })
    )
  }


  async function saveCurrentCreditNoteDraft() {
    if (
      !creditNoteEditor
        ?.creditNote
        ?.id ||
      creditNoteEditorLoading
    ) {
      return
    }

    setCreditNoteEditorLoading(true)

    try {
      const result =
        await saveCreditNoteDraft(
          creditNoteEditor
            .creditNote
            .id,
          {
            lines:
              creditNoteEditorLinesForSave(),

            reason:
              creditNoteEditor
                .creditNote
                ?.motif ||
              '',
          }
        )

      setCreditNoteEditor(
        normalizeCreditNoteEditor(
          result.creditNote,
          result.lines || []
        )
      )

      await refreshCRM({
        silent: true,
      })

      setNotice(
        "Brouillon d’avoir enregistré."
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Sauvegarde avoir impossible',
        error
      )

      setNotice(
        error?.message ||
          "L’avoir n’a pas pu être enregistré."
      )
    } finally {
      setCreditNoteEditorLoading(false)
    }
  }


  async function issueCurrentCreditNote() {
    if (
      !creditNoteEditor
        ?.creditNote
        ?.id ||
      creditNoteIssuing
    ) {
      return
    }

    setCreditNoteIssuing(true)

    try {
      const currentCreditNote =
        creditNoteEditor.creditNote

      /*
       * Comme pour la facture :
       * on sauvegarde les dernières
       * modifications avant émission.
       */
      if (
        currentCreditNote
          ?.statut === 'draft' &&
        !currentCreditNote
          ?.locked_at
      ) {
        await saveCreditNoteDraft(
          currentCreditNote.id,
          {
            lines:
              creditNoteEditorLinesForSave(),

            reason:
              currentCreditNote
                ?.motif ||
              '',
          }
        )
      }

      await issueCreditNote(
        currentCreditNote.id
      )

      await reevaluerApresEvenementCRMSansBloquer({
        opportunityId:
          currentCreditNote
            ?.opportunite_id ||
          currentCreditNote
            ?.opportunityId ||
          rec?.id,
        type:
          'credit_note_issued',
        details: {
          avoir_id:
            currentCreditNote.id,
        },
      })

      const document =
        await loadCreditNoteDocument(
          currentCreditNote.id
        )

      setCreditNoteEditor(
        normalizeCreditNoteEditor(
          document.creditNote,
          document.lines || []
        )
      )

      await refreshCRM({
        silent: true,
      })

      setNotice(
        document.creditNote?.numero
          ? `Avoir ${document.creditNote.numero} émis.`
          : 'Avoir émis.'
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Émission avoir impossible',
        error
      )

      setNotice(
        error?.message ||
          "L’avoir n’a pas pu être émis."
      )
    } finally {
      setCreditNoteIssuing(false)
    }
  }


  async function openInvoiceEditor(invoiceId) {
    if (
      !invoiceId ||
      invoiceEditorLoading
    ) {
      return
    }

    setInvoiceEditorLoading(true)

    try {
      const document =
        await loadInvoiceDocument(
          invoiceId
        )

      setInvoiceEditor({
        invoice:
          document.invoice,

        lines:
          (document.lines || []).map(
            line => ({
              ...line,

              quantite:
                String(
                  line.quantite ?? 1
                ),

              prix_unitaire_ht:
                String(
                  line.prix_unitaire_ht ?? 0
                ),

              taux_tva:
                String(
                  line.taux_tva ?? 0
                ),

              remise_ht:
                String(
                  line.remise_ht ?? 0
                ),
            })
          ),

        generalDiscountType:
          document.invoice
            ?.remise_generale_type ||
          '',

        generalDiscountValue:
          String(
            document.invoice
              ?.remise_generale_valeur ??
            0
          ),

        conditions: {
          ...(
            document.invoice
              ?.conditions_snapshot ||
            {}
          ),
        },
      })
    } catch (error) {
      console.error(
        '[HB+ CRM] Ouverture facture impossible',
        error
      )

      setNotice(
        error?.message ||
          'La facture n’a pas pu être ouverte.'
      )
    } finally {
      setInvoiceEditorLoading(false)
    }
  }


  function updateInvoiceEditorLine(
    index,
    field,
    value
  ) {
    setInvoiceEditor(current => {
      if (!current) return current

      return {
        ...current,

        lines:
          current.lines.map(
            (line, lineIndex) =>
              lineIndex === index
                ? {
                    ...line,
                    [field]: value,
                  }
                : line
          ),
      }
    })
  }


  function addInvoiceEditorLine() {
    setInvoiceEditor(current => {
      if (!current) return current

      return {
        ...current,

        lines: [
          ...current.lines,
          {
            description:
              'Nouvelle prestation',

            quantite:
              '1',

            unite:
              '',

            prix_unitaire_ht:
              '0',

            /*
             * Ligne manuelle :
             * aucun taux fiscal inventé.
             */
            taux_tva:
              '0',

            remise_ht:
              '0',

            catalogue_id:
              null,

            metadata: {
              source:
                'manual',
            },
          },
        ],
      }
    })
  }


  function removeInvoiceEditorLine(
    index
  ) {
    setInvoiceEditor(current => {
      if (
        !current ||
        current.lines.length <= 1
      ) {
        return current
      }

      return {
        ...current,

        lines:
          current.lines.filter(
            (_, lineIndex) =>
              lineIndex !== index
          ),
      }
    })
  }


  async function saveCurrentInvoiceDraft() {
    if (
      !invoiceEditor?.invoice?.id ||
      invoiceEditorSaving
    ) {
      return
    }

    setInvoiceEditorSaving(true)

    try {
      const result =
        await saveInvoiceDraft(
          invoiceEditor.invoice.id,
          {
            lines:
              invoiceEditor.lines.map(
                line => ({
                  ...line,

                  quantite:
                    Number(
                      line.quantite ||
                      1
                    ),

                  prix_unitaire_ht:
                    Number(
                      line
                        .prix_unitaire_ht ||
                      0
                    ),

                  taux_tva:
                    Number(
                      line.taux_tva ||
                      0
                    ),

                  remise_ht:
                    Number(
                      line.remise_ht ||
                      0
                    ),
                })
              ),

            conditions:
              invoiceEditor.conditions,

            generalDiscount: {
              type:
                invoiceEditor
                  .generalDiscountType ||
                null,

              value:
                Number(
                  invoiceEditor
                    .generalDiscountValue ||
                  0
                ),
            },
          }
        )

      setInvoiceEditor({
        invoice:
          result.invoice,

        lines:
          (result.lines || []).map(
            line => ({
              ...line,

              quantite:
                String(
                  line.quantite ?? 1
                ),

              prix_unitaire_ht:
                String(
                  line.prix_unitaire_ht ?? 0
                ),

              taux_tva:
                String(
                  line.taux_tva ?? 0
                ),

              remise_ht:
                String(
                  line.remise_ht ?? 0
                ),
            })
          ),

        generalDiscountType:
          result.invoice
            ?.remise_generale_type ||
          '',

        generalDiscountValue:
          String(
            result.invoice
              ?.remise_generale_valeur ??
            0
          ),

        conditions: {
          ...(
            result.invoice
              ?.conditions_snapshot ||
            {}
          ),
        },
      })

      await refreshCRM({
        silent: true,
      })

      setNotice(
        'Brouillon de facture enregistré.'
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Sauvegarde facture impossible',
        error
      )

      setNotice(
        error?.message ||
          'La facture n’a pas pu être enregistrée.'
      )
    } finally {
      setInvoiceEditorSaving(false)
    }
  }


  async function downloadCurrentInvoicePdf() {
    if (
      !invoiceEditor?.invoice?.id ||
      !invoiceEditor?.invoice?.numero ||
      invoicePdfDownloading
    ) {
      return
    }

    setInvoicePdfDownloading(true)

    try {
      await downloadInvoicePdf(
        invoiceEditor.invoice.id,
        invoiceEditor.invoice.numero
      )

      setNotice(
        `PDF de la facture ${invoiceEditor.invoice.numero} téléchargé.`
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Téléchargement PDF facture impossible',
        error
      )

      setNotice(
        error?.message ||
          'Le PDF de la facture n’a pas pu être téléchargé.'
      )
    } finally {
      setInvoicePdfDownloading(false)
    }
  }


  async function issueCurrentInvoice() {
    if (
      !invoiceEditor?.invoice?.id ||
      invoiceIssuing
    ) {
      return
    }

    setInvoiceIssuing(true)

    try {
      /*
       * On sauvegarde les dernières modifications
       * du brouillon avant de l'émettre.
       */
      if (
        invoiceEditor.invoice
          ?.statut === 'draft' &&
        !invoiceEditor.invoice
          ?.locked_at
      ) {
        await saveInvoiceDraft(
          invoiceEditor.invoice.id,
          {
            lines:
              invoiceEditor.lines.map(
                line => ({
                  ...line,

                  quantite:
                    Number(
                      line.quantite ||
                      1
                    ),

                  prix_unitaire_ht:
                    Number(
                      line
                        .prix_unitaire_ht ||
                      0
                    ),

                  taux_tva:
                    Number(
                      line.taux_tva ||
                      0
                    ),

                  remise_ht:
                    Number(
                      line.remise_ht ||
                      0
                    ),
                })
              ),

            conditions:
              invoiceEditor.conditions,

            generalDiscount: {
              type:
                invoiceEditor
                  .generalDiscountType ||
                null,

              value:
                Number(
                  invoiceEditor
                    .generalDiscountValue ||
                  0
                ),
            },
          }
        )
      }

      const result =
        await issueInvoice(
          invoiceEditor.invoice.id
        )

      await reevaluerApresEvenementCRMSansBloquer({
        opportunityId:
          invoiceEditor.invoice
            ?.opportunite_id ||
          invoiceEditor.invoice
            ?.opportunityId ||
          rec?.id,
        type:
          'invoice_issued',
        details: {
          facture_id:
            result.invoice?.id ||
            invoiceEditor.invoice.id,
          numero:
            result.invoice?.numero ||
            null,
        },
      })

      setInvoiceEditor({
        invoice:
          result.invoice,

        generalDiscountType:
          result.invoice
            ?.remise_generale_type ||
          '',

        generalDiscountValue:
          String(
            result.invoice
              ?.remise_generale_valeur ??
            0
          ),

        lines:
          (result.lines || []).map(
            line => ({
              ...line,

              quantite:
                String(
                  line.quantite ?? 1
                ),

              prix_unitaire_ht:
                String(
                  line.prix_unitaire_ht ??
                  0
                ),

              taux_tva:
                String(
                  line.taux_tva ?? 0
                ),

              remise_ht:
                String(
                  line.remise_ht ?? 0
                ),
            })
          ),

        conditions: {
          ...(
            result.invoice
              ?.conditions_snapshot ||
            {}
          ),
        },
      })

      await refreshCRM({
        silent: true,
      })

      setNotice(
        result.invoice?.numero
          ? `Facture ${result.invoice.numero} émise.`
          : 'Facture émise.'
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Émission facture impossible',
        error
      )

      setNotice(
        error?.message ||
          'La facture n’a pas pu être émise.'
      )
    } finally {
      setInvoiceIssuing(false)
    }
  }


  useEffect(() => {
    let active = true

    const invoices = s.invoices || []

    if (!invoices.length) {
      setInvoicePaymentsById({})
      setInvoiceRefundsById({})

      return () => {
        active = false
      }
    }

    ;(async () => {
      try {
        const entries = await Promise.all(
          invoices.map(async invoice => {
            const [
              payments,
              refunds,
            ] = await Promise.all([
              loadInvoicePayments(invoice.id),
              loadInvoiceRefunds(invoice.id),
            ])

            return {
              invoiceId: String(invoice.id),
              payments,
              refunds,
            }
          })
        )

        if (!active) return

        setInvoicePaymentsById(
          Object.fromEntries(
            entries.map(entry => [
              entry.invoiceId,
              entry.payments,
            ])
          )
        )

        setInvoiceRefundsById(
          Object.fromEntries(
            entries.map(entry => [
              entry.invoiceId,
              entry.refunds,
            ])
          )
        )
      } catch (error) {
        console.error(
          '[HB+ CRM] Chargement automatique des règlements impossible',
          error
        )
      }
    })()

    return () => {
      active = false
    }
  }, [s.invoices])

  function getInvoicePaymentState(invoice) {
    const invoiceId =
      invoice?.id

    const payments =
      invoiceId
        ? invoicePaymentsById[
            String(invoiceId)
          ] || []
        : []

    const creditNotes =
      invoiceId
        ? (s.creditNotes || []).filter(
            creditNote =>
              Number(
                creditNote.invoiceId ??
                  creditNote.facture_id
              ) === Number(invoiceId)
          )
        : []

    const refunds =
      invoiceId
        ? invoiceRefundsById[
            String(invoiceId)
          ] || []
        : []

    return computeInvoicePaymentState(
      invoice,
      payments,
      creditNotes,
      refunds
    )
  }

  async function refreshInvoicePayments(invoiceId) {
    if (!invoiceId) return []

    const payments =
      await loadInvoicePayments(invoiceId)

    setInvoicePaymentsById(current => ({
      ...current,
      [String(invoiceId)]: payments,
    }))

    return payments
  }

  async function refreshInvoiceRefunds(invoiceId) {
    if (!invoiceId) return []

    const refunds =
      await loadInvoiceRefunds(invoiceId)

    setInvoiceRefundsById(current => ({
      ...current,
      [String(invoiceId)]: refunds,
    }))

    return refunds
  }


  async function openInvoicePaymentModal(invoice) {
    if (!invoice?.id) return

    setInvoicePaymentModal(invoice)
    setInvoicePaymentLoading(true)

    setInvoicePaymentDraft({
      amount: '',
      date: new Date()
        .toISOString()
        .slice(0, 10),
      method: 'Virement',
      reference: '',
      note: '',
    })

    setInvoiceRefundDraft({
      amount: '',
      date: new Date()
        .toISOString()
        .slice(0, 10),
      method: 'Virement',
      reference: '',
      note: '',
    })

    try {
      await Promise.all([
        refreshInvoicePayments(invoice.id),
        refreshInvoiceRefunds(invoice.id),
      ])
    } catch (error) {
      console.error(
        '[HB+ CRM] Chargement paiements impossible',
        error
      )

      setNotice(
        error?.message ||
          'Impossible de charger les paiements.'
      )
    } finally {
      setInvoicePaymentLoading(false)
    }
  }

  async function saveInvoicePayment() {

    if (
      !invoicePaymentModal?.id ||
      invoicePaymentSaving
    ) {
      return
    }

    const state =
      getInvoicePaymentState(invoicePaymentModal)

    const amount = Number(
      String(invoicePaymentDraft.amount || '')
        .replace(',', '.')
    )

    if (
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setNotice(
        'Renseigne un montant de paiement valide.'
      )
      return
    }

    setInvoicePaymentSaving(true)

    try {

      await addInvoicePayment(
        invoicePaymentModal.id,
        {
          amount,
          date: invoicePaymentDraft.date,
          method: invoicePaymentDraft.method,
          reference:
            invoicePaymentDraft.reference,
          note: invoicePaymentDraft.note,
        }
      )

      const payments =
        await refreshInvoicePayments(
          invoicePaymentModal.id
        )

      const newState =
        computeInvoicePaymentState(
          invoicePaymentModal,
          payments,
          (s.creditNotes || []).filter(
            creditNote =>
              Number(
                creditNote.invoiceId ??
                  creditNote.facture_id
              ) ===
              Number(
                invoicePaymentModal.id
              )
          ),
          invoiceRefundsById[
            String(invoicePaymentModal.id)
          ] || []
        )

      setInvoicePaymentDraft({
        amount: '',
        date: new Date()
          .toISOString()
          .slice(0, 10),
        method: 'Virement',
        reference: '',
        note: '',
      })

      await reevaluerApresEvenementCRMSansBloquer({
        opportunityId:
          invoicePaymentModal.recordId ||
          invoicePaymentModal.opportunityId ||
          rec?.id,
        type:
          'payment_added',
        details: {
          facture_id:
            invoicePaymentModal.id,
          montant:
            amount,
          statut_financier:
            newState.status,
          reste_a_payer:
            newState.remainingAmount,
        },
      })

      const refreshedCRM =
        await refreshCRM({ silent: true })

      const refreshedInvoice =
        refreshedCRM?.invoices?.find(
          invoice =>
            Number(invoice.id) ===
            Number(invoicePaymentModal.id)
        ) || null

      if (refreshedInvoice) {
        setInvoicePaymentModal(current =>
          Number(current?.id) ===
          Number(refreshedInvoice.id)
            ? refreshedInvoice
            : current
        )
      }

      setNotice(
        newState.status === 'paid'
          ? 'Facture entièrement payée.'
          : 'Paiement enregistré.'
      )
    } catch (error) {

      console.error(
        '[HB+ CRM] Enregistrement paiement impossible',
        error
      )

      setNotice(
        error?.message ||
          'Impossible d’enregistrer le paiement.'
      )
    } finally {
      setInvoicePaymentSaving(false)
    }
  }

  async function removeInvoicePayment(payment) {

    if (
      !payment?.id ||
      invoicePaymentDeleting
    ) {
      return
    }

    if (
      !window.confirm(
        `Supprimer le paiement de ${money(
          payment.montant
        )} ?`
      )
    ) {
      return
    }

    setInvoicePaymentDeleting(payment.id)

    try {

      await deleteInvoicePayment(payment.id)

      await refreshInvoicePayments(
        payment.facture_id
      )

      await reevaluerApresEvenementCRMSansBloquer({
        opportunityId:
          invoicePaymentModal?.recordId ||
          invoicePaymentModal?.opportunityId ||
          rec?.id,
        type:
          'payment_removed',
        details: {
          facture_id:
            payment.facture_id,
          paiement_id:
            payment.id,
        },
      })

      const refreshedCRM =
        await refreshCRM({ silent: true })

      const refreshedInvoice =
        refreshedCRM?.invoices?.find(
          invoice =>
            Number(invoice.id) ===
            Number(payment.facture_id)
        ) || null

      if (refreshedInvoice) {
        setInvoicePaymentModal(current =>
          Number(current?.id) ===
          Number(refreshedInvoice.id)
            ? refreshedInvoice
            : current
        )
      }

      setNotice('Paiement supprimé.')
    } catch (error) {
      console.error(
        '[HB+ CRM] Suppression paiement impossible',
        error
      )

      setNotice(
        error?.message ||
          'Impossible de supprimer le paiement.'
      )
    } finally {
      setInvoicePaymentDeleting(null)
    }
  }

  async function saveInvoiceRefund() {
    if (
      !invoicePaymentModal?.id ||
      invoiceRefundSaving
    ) {
      return
    }

    const state =
      getInvoicePaymentState(invoicePaymentModal)

    const amount = Number(
      String(invoiceRefundDraft.amount || '')
        .replace(',', '.')
    )

    if (
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setNotice(
        'Renseigne un montant de remboursement valide.'
      )
      return
    }

    if (
      amount >
      state.overpaidAmount + 0.005
    ) {
      setNotice(
        `Le remboursement ne peut pas dépasser ${money(
          state.overpaidAmount
        )}.`
      )
      return
    }

    setInvoiceRefundSaving(true)

    try {
      await addInvoiceRefund(
        invoicePaymentModal.id,
        {
          amount,
          date: invoiceRefundDraft.date,
          method: invoiceRefundDraft.method,
          reference:
            invoiceRefundDraft.reference,
          note: invoiceRefundDraft.note,
        }
      )

      await refreshInvoiceRefunds(
        invoicePaymentModal.id
      )

      setInvoiceRefundDraft({
        amount: '',
        date: new Date()
          .toISOString()
          .slice(0, 10),
        method: 'Virement',
        reference: '',
        note: '',
      })

      await reevaluerApresEvenementCRMSansBloquer({
        opportunityId:
          invoicePaymentModal.recordId ||
          invoicePaymentModal.opportunityId ||
          rec?.id,
        type:
          'refund_added',
        details: {
          facture_id:
            invoicePaymentModal.id,
          montant:
            amount,
        },
      })

      const refreshedCRM =
        await refreshCRM({ silent: true })

      const refreshedInvoice =
        refreshedCRM?.invoices?.find(
          invoice =>
            Number(invoice.id) ===
            Number(invoicePaymentModal.id)
        ) || null

      if (refreshedInvoice) {
        setInvoicePaymentModal(current =>
          Number(current?.id) ===
          Number(refreshedInvoice.id)
            ? refreshedInvoice
            : current
        )
      }

      setNotice('Remboursement enregistré.')
    } catch (error) {
      console.error(
        '[HB+ CRM] Enregistrement remboursement impossible',
        error
      )

      setNotice(
        error?.message ||
          'Impossible d’enregistrer le remboursement.'
      )
    } finally {
      setInvoiceRefundSaving(false)
    }
  }

  async function removeInvoiceRefund(refund) {
    if (
      !refund?.id ||
      invoiceRefundDeleting
    ) {
      return
    }

    if (
      !window.confirm(
        `Supprimer le remboursement de ${money(
          refund.montant
        )} ?`
      )
    ) {
      return
    }

    setInvoiceRefundDeleting(refund.id)

    try {
      await deleteInvoiceRefund(refund.id)

      await refreshInvoiceRefunds(
        refund.facture_id
      )

      await reevaluerApresEvenementCRMSansBloquer({
        opportunityId:
          invoicePaymentModal?.recordId ||
          invoicePaymentModal?.opportunityId ||
          rec?.id,
        type:
          'refund_removed',
        details: {
          facture_id:
            refund.facture_id,
          remboursement_id:
            refund.id,
        },
      })

      const refreshedCRM =
        await refreshCRM({ silent: true })

      const refreshedInvoice =
        refreshedCRM?.invoices?.find(
          invoice =>
            Number(invoice.id) ===
            Number(refund.facture_id)
        ) || null

      if (refreshedInvoice) {
        setInvoicePaymentModal(current =>
          Number(current?.id) ===
          Number(refreshedInvoice.id)
            ? refreshedInvoice
            : current
        )
      }

      setNotice('Remboursement supprimé.')
    } catch (error) {
      console.error(
        '[HB+ CRM] Suppression remboursement impossible',
        error
      )

      setNotice(
        error?.message ||
          'Impossible de supprimer le remboursement.'
      )
    } finally {
      setInvoiceRefundDeleting(null)
    }
  }

  async function applyInvoiceAction(status) {
    if (!rec?.id || invoiceSaving) return

    setInvoiceSaving(true)

    try {
      /*
       * La facture reste un axe documentaire.
       *
       * Elle ne modifie pas arbitrairement
       * l'avancement de la prestation.
       */
      const result =
        status === 'draft'
          ? await createInvoiceDraftFromOpportunity(
              rec.id
            )
          : await setCRMInvoiceStatusForOpportunity(
              rec.id,
              status
            )

      /*
       * RÈGLE DE CLÔTURE :
       *
       * paiement + prestation terminée
       * = cycle commercial terminé.
       *
       * Si la prestation n'est pas encore terminée,
       * le paiement est enregistré sans archiver.
       */
      await addCRMInteraction(
        rec.id,
        {
          type: 'commercial',
          channel: 'crm',
          summary:
            status === 'draft'
              ? 'Facture préparée.'
              : status === 'sent'
                ? 'Facture envoyée.'
                : status === 'paid'
                  ? 'Paiement reçu.'
                  : status === 'late'
                    ? 'Paiement en retard.'
                    : status === 'cancelled'
                      ? 'Facture annulée.'
                      : `Facture : ${status}.`,
        }
      )

      const invoiceBrainEventType =
        status === 'draft'
          ? 'invoice_draft'
          : status === 'sent'
          ? 'invoice_sent'
          : status === 'paid'
          ? 'invoice_paid'
          : status === 'late'
          ? 'invoice_late'
          : status === 'cancelled'
          ? 'invoice_cancelled'
          : null

      if (invoiceBrainEventType) {
        await reevaluerApresEvenementCRMSansBloquer({
          opportunityId: rec.id,
          type: invoiceBrainEventType,
          details: {
            statut_facture: status,
          },
        })
      }

      await refreshCRM({
        silent: true,
      })

      setNotice(
        status === 'draft'
          ? 'Facture préparée.'
          : status === 'sent'
            ? 'Facture marquée comme envoyée.'
            : status === 'paid'
              ? 'Paiement reçu.'
              : status === 'late'
                ? 'Facture marquée en retard.'
                : status === 'cancelled'
                  ? 'Facture annulée.'
                  : 'Facture mise à jour.'
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Action facture impossible',
        error
      )

      setNotice(
        error?.message ||
          'La facture n’a pas pu être mise à jour.'
      )
    } finally {
      setInvoiceSaving(false)
    }
  }

  async function registerFollowupNoAnswer() {
    if (
      !rec?.id ||
      rec.nextActionType !== 'quote_followup' ||
      followupSaving
    ) return

    setFollowupSaving(true)

    try {
      const result =
        await processCRMFollowupNoAnswer(
          rec.id,
          {
            expectedNextAction:
              rec.nextAction || null,
            expectedNextActionAt:
              rec.nextActionAt || null,
          }
        )

      if (result?.applied !== true) {
        await refreshCRM({
          silent: true,
        })

        setNotice(
          result?.reason === 'stale_next_action'
            ? 'Le dossier a changé entre-temps. HB+ l’a actualisé sans écraser la nouvelle prochaine action.'
            : result?.reason === 'no_active_followup'
              ? 'Aucune relance active à clôturer.'
              : result?.reason === 'not_quote_followup'
                ? 'Cette prochaine action n’est pas une relance de devis.'
                : 'La relance n’a pas été modifiée.'
        )

        return
      }

      await refreshCRM({
        silent: true,
      })

      setNotice(
        'Pas de réponse enregistré. La prochaine relance reste à programmer.'
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Relance sans réponse impossible',
        error
      )

      setNotice(
        error?.message ||
          'La relance n’a pas pu être enregistrée.'
      )
    } finally {
      setFollowupSaving(false)
    }
  }

  async function rescheduleFollowup() {
    if (
      !rec?.id ||
      followupSaving ||
      !followupNextAt
    ) {
      return
    }

    setFollowupSaving(true)

    try {
      const nextAt =
        new Date(
          followupNextAt
        ).toISOString()

      const result =
        await rescheduleCRMFollowup(
          rec.id,
          nextAt,
          {
            expectedNextAction:
              rec.nextAction || null,
            expectedNextActionAt:
              rec.nextActionAt || null,
          }
        )

      if (result?.applied !== true) {
        await refreshCRM({
          silent: true,
        })

        setNotice(
          result?.reason === 'stale_next_action'
            ? 'Le dossier a changé entre-temps. HB+ l’a actualisé sans écraser la nouvelle prochaine action.'
            : result?.reason ===
                'active_non_followup_action'
              ? 'Une autre prochaine action est déjà active. HB+ ne l’a pas remplacée par une relance.'
              : 'La relance n’a pas été reprogrammée.'
        )

        return
      }

      setFollowupNextAt('')

      await refreshCRM({
        silent: true,
      })

      setNotice(
        'Prochaine relance programmée.'
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Reprogrammation relance impossible',
        error
      )

      setNotice(
        error?.message ||
          'La relance n’a pas pu être reprogrammée.'
      )
    } finally {
      setFollowupSaving(false)
    }
  }


  async function openQuoteEditor(
    quoteId,
    { previewOnly = false } = {}
  ) {
    if (!quoteId || quoteEditorLoading) return

    setQuotePreviewOnly(previewOnly)

    setQuoteEditorLoading(true)

    try {
      let document =
        await loadQuoteDocument(
          quoteId
        )

      /*
       * Un brouillon éditable reste synchronisé
       * avec les Missions de l'opportunité.
       *
       * createQuoteDraftFromOpportunity fusionne :
       * - les Missions actuellement sélectionnées ;
       * - le chiffrage déjà saisi dans le devis ;
       * - les éventuelles lignes libres.
       */
      if (
        !previewOnly &&
        document.quote?.statut === 'draft' &&
        document.quote?.opportunite_id
      ) {
        await createQuoteDraftFromOpportunity(
          document.quote.opportunite_id
        )

        document =
          await loadQuoteDocument(
            quoteId
          )
      }

      setQuoteEditor({
        quote: document.quote,

        lines:
          (document.lines || []).map(
            line => ({
              ...line,

              quantite:
                String(
                  line.quantite ?? 1
                ),

              prix_unitaire_ht:
                String(
                  line.prix_unitaire_ht ?? 0
                ),

              taux_tva:
                String(
                  line.taux_tva ?? 0
                ),

              remise_ht:
                String(
                  line.remise_ht ?? 0
                ),
            })
          ),

        generalDiscountType:
          document.quote
            ?.remise_generale_type ||
          '',

        generalDiscountValue:
          String(
            document.quote
              ?.remise_generale_valeur ??
            0
          ),

        conditions: {
          ...(
            document.quote
              ?.conditions_snapshot ||
            {}
          ),
        },
      })
    } catch (error) {
      console.error(
        '[HB+ CRM] Ouverture devis impossible',
        error
      )

      setNotice(
        'Le devis n’a pas pu être ouvert.'
      )
    } finally {
      setQuoteEditorLoading(false)
    }
  }


  function quoteMissionCatalogIds(editor = quoteEditor) {
    return Array.from(
      new Set(
        (editor?.lines || [])
          .map(line => Number(line.catalogue_id))
          .filter(id =>
            Number.isFinite(id) &&
            id > 0
          )
      )
    )
  }


  function quoteMissionPayloadForCatalogIds(
    catalogIds
  ) {
    const existingMissions =
      missionsForRecord(rec)

    return (catalogIds || [])
      .map(catalogId => {
        const existing =
          existingMissions.find(
            line =>
              Number(line.catalogId) ===
              Number(catalogId)
          )

        const product =
          s.catalog.find(
            item =>
              Number(item.id) ===
              Number(catalogId)
          )

        if (!existing && !product) {
          return null
        }

        return {
          catalogId,

          reference:
            String(
              existing?.reference ||
              product?.reference ||
              ''
            )
              .trim()
              .toUpperCase(),

          name:
            existing?.name ||
            product?.name ||
            '',

          description:
            existing?.description ||
            product?.description ||
            '',

          quantity:
            Number(
              existing?.quantity ||
              1
            ),

          unit:
            existing?.unit ||
            '',

          priceHt:
            Number(
              existing?.priceHt ??
              product?.priceHt ??
              0
            ),

          vatRate:
            Number(
              existing?.vatRate ??
              product?.vatRate ??
              0
            ),
        }
      })
      .filter(Boolean)
  }


  function quoteEditorLineFromProduct(
    product
  ) {
    return {
      catalogue_id:
        product.id,

      description:
        product.description ||
        product.name ||
        'Prestation',

      quantite:
        '1',

      unite:
        '',

      prix_unitaire_ht:
        String(
          Number(product.priceHt || 0)
        ),

      taux_tva:
        String(
          Number(product.vatRate || 0)
        ),

      remise_ht:
        '0',

      metadata: {
        source:
          'opportunity_mission',

        reference:
          String(
            product.reference || ''
          )
            .trim()
            .toUpperCase(),

        product_name:
          product.name || '',
      },
    }
  }


  async function setQuoteMissionSelection(
    catalogId,
    selected,
    product = null
  ) {
    if (
      !quoteEditor?.quote?.id ||
      !quoteEditor?.quote?.opportunite_id ||
      quoteMissionSaving
    ) {
      return
    }

    const normalizedCatalogId =
      Number(catalogId)

    if (
      !Number.isFinite(normalizedCatalogId) ||
      normalizedCatalogId <= 0
    ) {
      return
    }

    const currentLines =
      quoteEditor.lines || []

    const alreadySelected =
      currentLines.some(
        line =>
          Number(line.catalogue_id) ===
          normalizedCatalogId
      )

    if (
      selected &&
      alreadySelected
    ) {
      return
    }

    if (
      !selected &&
      !alreadySelected
    ) {
      return
    }

    const catalogProduct =
      product ||
      s.catalog.find(
        item =>
          Number(item.id) ===
          normalizedCatalogId
      )

    if (
      selected &&
      !catalogProduct
    ) {
      setNotice(
        'Cette prestation est introuvable dans le catalogue.'
      )
      return
    }

    if (
      selected &&
      !String(
        catalogProduct.reference || ''
      ).trim()
    ) {
      setNotice(
        `Ajoute d’abord une référence / abréviation pour « ${
          catalogProduct.name ||
          'cette prestation'
        } » dans Produits / Services.`
      )
      return
    }

    const nextLines =
      selected
        ? [
            ...currentLines,
            quoteEditorLineFromProduct(
              catalogProduct
            ),
          ]
        : currentLines.filter(
            line =>
              Number(line.catalogue_id) !==
              normalizedCatalogId
          )

    const nextCatalogIds =
      Array.from(
        new Set(
          nextLines
            .map(line =>
              Number(line.catalogue_id)
            )
            .filter(id =>
              Number.isFinite(id) &&
              id > 0
            )
        )
      )

    const nextMissions =
      quoteMissionPayloadForCatalogIds(
        nextCatalogIds
      )

    setQuoteMissionSaving(true)

    try {
      await replaceCRMOpportunityMissions(
        quoteEditor.quote.opportunite_id,
        nextMissions
      )

      const result =
        await saveQuoteDraft(
          quoteEditor.quote.id,
          {
            lines:
              nextLines.map(
                line => ({
                  ...line,

                  quantite:
                    Number(
                      line.quantite || 1
                    ),

                  prix_unitaire_ht:
                    Number(
                      line.prix_unitaire_ht || 0
                    ),

                  taux_tva:
                    Number(
                      line.taux_tva || 0
                    ),

                  remise_ht:
                    Number(
                      line.remise_ht || 0
                    ),
                })
              ),

            generalDiscount: {
              type:
                quoteEditor
                  .generalDiscountType ||
                null,

              value:
                Number(
                  quoteEditor
                    .generalDiscountValue ||
                  0
                ),
            },

            conditions:
              quoteEditor.conditions,
          }
        )

      setQuoteEditor(current => {
        if (!current) return current

        return {
          ...current,

          quote:
            result.quote,

          lines:
            (result.lines || []).map(
              line => ({
                ...line,

                quantite:
                  String(
                    line.quantite ?? 1
                  ),

                prix_unitaire_ht:
                  String(
                    line.prix_unitaire_ht ?? 0
                  ),

                taux_tva:
                  String(
                    line.taux_tva ?? 0
                  ),

                remise_ht:
                  String(
                    line.remise_ht ?? 0
                  ),
              })
            ),

          generalDiscountType:
            result.quote
              ?.remise_generale_type ||
            '',

          generalDiscountValue:
            String(
              result.quote
                ?.remise_generale_valeur ??
              0
            ),

          conditions: {
            ...(
              result.quote
                ?.conditions_snapshot ||
              {}
            ),
          },
        }
      })

      /*
       * Le brouillon vient d'être recalculé par saveQuoteDraft.
       * On reflète immédiatement ses nouveaux totaux dans
       * l'état CRM afin que le montant affiché hors pop-up
       * soit cohérent sans attendre le rechargement complet.
       */
      setS(current => ({
        ...current,

        quotes:
          (current.quotes || []).map(
            item =>
              String(item.id) ===
              String(result.quote.id)
                ? {
                    ...item,

                    amountHt:
                      Number(
                        result.quote
                          ?.montant_ht || 0
                      ),

                    vatRate:
                      Number(
                        result.quote
                          ?.taux_tva || 0
                      ),

                    totalTtc:
                      Number(
                        result.quote
                          ?.montant_ttc || 0
                      ),

                    status:
                      result.quote
                        ?.statut ||
                      item.status,

                    updatedAt:
                      result.quote
                        ?.updated_at ||
                      item.updatedAt,
                  }
                : item
          ),
      }))
    } catch (error) {
      console.error(
        '[HB+ CRM] Synchronisation Mission / devis impossible',
        error
      )

      setNotice(
        error?.message ||
        'La prestation n’a pas pu être synchronisée avec la Mission.'
      )
    } finally {
      setQuoteMissionSaving(false)
    }
  }


  function updateQuoteEditorLine(
    index,
    field,
    value
  ) {
    setQuoteEditor(current => {
      if (!current) return current

      return {
        ...current,

        lines:
          current.lines.map(
            (line, lineIndex) =>
              lineIndex === index
                ? {
                    ...line,
                    [field]: value,
                  }
                : line
          ),
      }
    })
  }


  function addQuoteEditorLine() {
    setQuoteEditor(current => {
      if (!current) return current

      return {
        ...current,

        lines: [
          ...current.lines,
          {
            description:
              'Nouvelle prestation',

            quantite: '1',

            unite: '',

            prix_unitaire_ht:
              '0',

            /*
             * Une ligne manuelle n'invente jamais
             * de TVA.
             *
             * Le taux fiscal provient uniquement
             * du produit/prestation enregistré
             * dans le catalogue.
             */
            taux_tva:
              '0',

            remise_ht:
              '0',

            catalogue_id:
              null,

            metadata: {
              source:
                'manual',
            },
          },
        ],
      }
    })
  }


  async function removeQuoteEditorLine(
    index
  ) {
    const line =
      quoteEditor?.lines?.[index]

    if (!line) return

    if (line.catalogue_id) {
      await setQuoteMissionSelection(
        line.catalogue_id,
        false
      )
      return
    }

    setQuoteEditor(current => {
      if (!current) {
        return current
      }

      return {
        ...current,

        lines:
          current.lines.filter(
            (_, lineIndex) =>
              lineIndex !== index
          ),
      }
    })
  }


  function updateQuoteEditorCondition(
    field,
    value
  ) {
    setQuoteEditor(current => {
      if (!current) return current

      return {
        ...current,

        conditions: {
          ...current.conditions,
          [field]: value,
        },
      }
    })
  }


  async function downloadCurrentQuotePdf() {
    if (
      !quoteEditor?.quote?.id ||
      !quoteEditor?.quote?.numero ||
      quotePdfDownloading
    ) {
      return
    }

    setQuotePdfDownloading(true)

    try {
      await downloadQuotePdf(
        quoteEditor.quote.id,
        quoteEditor.quote.numero
      )

      setNotice(
        `PDF du devis ${quoteEditor.quote.numero} téléchargé.`
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Téléchargement PDF devis impossible',
        error
      )

      setNotice(
        error?.message ||
          'Le PDF du devis n’a pas pu être téléchargé.'
      )
    } finally {
      setQuotePdfDownloading(false)
    }
  }


  async function issueCurrentQuote() {
    if (
      !quoteEditor?.quote?.id ||
      quoteIssuing
    ) {
      return
    }

    setQuoteIssuing(true)

    try {
      /*
       * On sauvegarde d'abord les dernières
       * modifications visibles avant émission.
       */
      if (
        ['draft', 'sent'].includes(
          quoteEditor.quote?.statut
        ) &&
        !quoteEditor.quote?.locked_at
      ) {
        await saveQuoteDraft(
          quoteEditor.quote.id,
          {
            lines:
              quoteEditor.lines.map(
                line => ({
                  ...line,

                  quantite:
                    Number(
                      line.quantite ||
                      1
                    ),

                  prix_unitaire_ht:
                    Number(
                      line
                        .prix_unitaire_ht ||
                      0
                    ),

                  taux_tva:
                    Number(
                      line.taux_tva ||
                      0
                    ),

                  remise_ht:
                    Number(
                      line.remise_ht ||
                      0
                    ),
                })
              ),

            generalDiscount: {
              type:
                quoteEditor
                  .generalDiscountType ||
                null,

              value:
                Number(
                  quoteEditor
                    .generalDiscountValue ||
                  0
                ),
            },

            conditions:
              quoteEditor.conditions,
          }
        )
      }

      const result =
        await issueQuote(
          quoteEditor.quote.id
        )

      await reevaluerApresEvenementCRMSansBloquer({
        opportunityId:
          quoteEditor.quote?.opportunite_id ||
          quoteEditor.quote?.opportunityId ||
          rec?.id,
        type:
          'quote_issued',
        details: {
          devis_id:
            result.quote?.id ||
            quoteEditor.quote.id,
          numero:
            result.quote?.numero ||
            null,
        },
      })

      setQuoteEditor({
        quote:
          result.quote,

        lines:
          (result.lines || []).map(
            line => ({
              ...line,

              quantite:
                String(
                  line.quantite ?? 1
                ),

              prix_unitaire_ht:
                String(
                  line.prix_unitaire_ht ?? 0
                ),

              taux_tva:
                String(
                  line.taux_tva ?? 0
                ),

              remise_ht:
                String(
                  line.remise_ht ?? 0
                ),
            })
          ),

        generalDiscountType:
          result.quote
            ?.remise_generale_type ||
          '',

        generalDiscountValue:
          String(
            result.quote
              ?.remise_generale_valeur ??
            0
          ),

        conditions: {
          ...(
            result.quote
              ?.conditions_snapshot ||
            {}
          ),
        },
      })

      await refreshCRM({
        silent: true,
      })

      setNotice(
        result.quote?.numero
          ? `Devis ${result.quote.numero} émis.`
          : 'Devis émis.'
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Émission devis impossible',
        error
      )

      setNotice(
        error?.message ||
        'Le devis n’a pas pu être émis.'
      )
    } finally {
      setQuoteIssuing(false)
    }
  }


  async function saveCurrentQuoteDraft() {
    if (
      !quoteEditor?.quote?.id ||
      quoteEditorSaving
    ) {
      return
    }

    setQuoteEditorSaving(true)

    try {
      const result =
        await saveQuoteDraft(
          quoteEditor.quote.id,
          {
            lines:
              quoteEditor.lines.map(
                line => ({
                  ...line,

                  quantite:
                    Number(
                      line.quantite ||
                      1
                    ),

                  prix_unitaire_ht:
                    Number(
                      line
                        .prix_unitaire_ht ||
                      0
                    ),

                  taux_tva:
                    Number(
                      line.taux_tva ||
                      0
                    ),

                  remise_ht:
                    Number(
                      line.remise_ht ||
                      0
                    ),
                })
              ),

            generalDiscount: {
              type:
                quoteEditor
                  .generalDiscountType ||
                null,

              value:
                Number(
                  quoteEditor
                    .generalDiscountValue ||
                  0
                ),
            },

            conditions:
              quoteEditor.conditions,
          }
        )

      setQuoteEditor({
        quote:
          result.quote,

        lines:
          (result.lines || []).map(
            line => ({
              ...line,

              quantite:
                String(
                  line.quantite ?? 1
                ),

              prix_unitaire_ht:
                String(
                  line.prix_unitaire_ht ?? 0
                ),

              taux_tva:
                String(
                  line.taux_tva ?? 0
                ),

              remise_ht:
                String(
                  line.remise_ht ?? 0
                ),
            })
          ),

        generalDiscountType:
          result.quote
            ?.remise_generale_type ||
          '',

        generalDiscountValue:
          String(
            result.quote
              ?.remise_generale_valeur ??
            0
          ),

        conditions: {
          ...(
            result.quote
              ?.conditions_snapshot ||
            {}
          ),
        },
      })

      await refreshCRM({
        silent: true,
      })

      setNotice(
        'Brouillon de devis enregistré.'
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Sauvegarde devis impossible',
        error
      )

      setNotice(
        error?.message ||
        'Le brouillon n’a pas pu être enregistré.'
      )
    } finally {
      setQuoteEditorSaving(false)
    }
  }


  function persistedMissionsForRecord(recordId) {
    return (s.missionLines || [])
      .filter(
        line =>
          Number(line.opportunityId) ===
          Number(recordId)
      )
      .sort(
        (a, b) =>
          Number(a.position || 0) -
          Number(b.position || 0)
      )
  }

  function legacyMissionForRecord(record) {
    if (!record?.serviceId) return []

    const product = offer(record.serviceId)

    if (!product) return []

    return [
      {
        catalogId: product.id,
        reference: product.reference || '',
        name: product.name || '',
        description: product.description || '',
        quantity: 1,
        unit: '',
        priceHt: Number(product.priceHt || 0),
        vatRate: Number(product.vatRate || 0),
        position: 1,
      },
    ]
  }

  function missionsForRecord(record) {
    if (!record?.id) return []

    const persisted =
      persistedMissionsForRecord(record.id)

    if (persisted.length) {
      return persisted
    }

    /*
     * Compatibilité avec les dossiers créés avant
     * crm_opportunite_lignes.
     *
     * L'ancienne mission reste visible et sera convertie
     * en ligne de mission au prochain enregistrement.
     */
    return legacyMissionForRecord(record)
  }

  function openMissionEditor() {
    if (!rec?.id) return

    setMissionError('')

    setMissionDraft(
      missionsForRecord(rec).map(line => ({
        catalogId: line.catalogId,
        reference: line.reference || '',
        name: line.name || '',
        description: line.description || '',
        quantity: Number(line.quantity || 1),
        unit: line.unit || '',
        priceHt: Number(line.priceHt || 0),
        vatRate: Number(line.vatRate || 0),
      }))
    )

    setMissionModalOpen(true)
  }

  function missionDraftLine(productId) {
    return missionDraft.find(
      line =>
        Number(line.catalogId) ===
        Number(productId)
    )
  }

  function addMissionProduct(product) {
    if (!product?.id) return

    if (!String(product.reference || '').trim()) {
      setMissionError(
        `Renseigne d’abord une référence / abréviation pour « ${product.name} » dans Produits / Services.`
      )
      return
    }

    setMissionError('')

    setMissionDraft(current => {
      const existing = current.find(
        line =>
          Number(line.catalogId) ===
          Number(product.id)
      )

      if (existing) {
        return current.map(line =>
          Number(line.catalogId) ===
          Number(product.id)
            ? {
                ...line,
                quantity:
                  Number(line.quantity || 1) + 1,
              }
            : line
        )
      }

      return [
        ...current,
        {
          catalogId: product.id,
          reference:
            String(product.reference || '')
              .trim()
              .toUpperCase(),
          name: product.name || '',
          description: product.description || '',
          quantity: 1,
          unit: '',
          priceHt: Number(product.priceHt || 0),
          vatRate: Number(product.vatRate || 0),
        },
      ]
    })
  }

  function changeMissionQuantity(productId, delta) {
    setMissionDraft(current =>
      current
        .map(line => {
          if (
            Number(line.catalogId) !==
            Number(productId)
          ) {
            return line
          }

          return {
            ...line,
            quantity: Math.max(
              0,
              Number(line.quantity || 0) +
                Number(delta || 0)
            ),
          }
        })
        .filter(
          line =>
            Number(line.quantity || 0) > 0
        )
    )
  }

  function removeMissionProduct(productId) {
    setMissionDraft(current =>
      current.filter(
        line =>
          Number(line.catalogId) !==
          Number(productId)
      )
    )

    setMissionError('')
  }

  function missionTotals(lines) {
    return (lines || []).reduce(
      (totals, line) => {
        const quantity =
          Number(line.quantity || 0)

        const priceHt =
          Number(line.priceHt || 0)

        const vatRate =
          Number(line.vatRate || 0)

        const lineHT =
          quantity * priceHt

        const lineVAT =
          lineHT * vatRate / 100

        totals.ht += lineHT
        totals.vat += lineVAT
        totals.ttc += lineHT + lineVAT

        return totals
      },
      {
        ht: 0,
        vat: 0,
        ttc: 0,
      }
    )
  }

  async function saveCommercialMissions() {
    if (!rec?.id || missionSaving) return

    if (!missionDraft.length) {
      setMissionError(
        'Ajoute au moins une mission avant de valider.'
      )
      return
    }

    const missingReference =
      missionDraft.find(
        line =>
          !String(line.reference || '').trim()
      )

    if (missingReference) {
      setMissionError(
        `La mission « ${missingReference.name} » n’a pas de référence / abréviation.`
      )
      return
    }

    setMissionSaving(true)
    setMissionError('')

    try {
      const result =
        await replaceCRMOpportunityMissions(
          rec.id,
          missionDraft
        )

      const summary =
        missionDraft
          .map(line => {
            const reference =
              String(line.reference || '').trim()

            return `${reference} × ${Number(
              line.quantity || 1
            ).toLocaleString('fr-FR')}`
          })
          .join(', ')

      await addCRMInteraction(
        rec.id,
        {
          type: 'commercial',
          channel: 'crm',
          summary:
            `Missions mises à jour : ${summary}.`,
        }
      )

      await refreshCRM({
        silent: true,
      })

      setMissionModalOpen(false)

      setNotice(
        `Missions enregistrées · ${money(
          result.totalHT
        )} HT`
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Sauvegarde missions impossible',
        error
      )

      setMissionError(
        error?.message ||
        'Les missions n’ont pas pu être enregistrées.'
      )
    } finally {
      setMissionSaving(false)
    }
  }


  async function applyQuoteAction(status) {
    if (!rec?.id || quoteSaving) return

    const currentOpportunityQuotes =
      (s.quotes || []).filter(
        item => item.recordId === rec.id
      )

    const currentLatestQuote =
      currentOpportunityQuotes.length
        ? currentOpportunityQuotes[
            currentOpportunityQuotes.length - 1
          ]
        : null

    setQuoteSaving(true)

    try {
      /*
       * Le brouillon est désormais un vrai document HB+ :
       * snapshots vendeur/client + lignes + calcul fiscal.
       *
       * Les autres statuts restent gérés par la machine
       * documentaire CRM existante.
       */
      if (status === 'draft') {
        await createQuoteDraftFromOpportunity(
          rec.id
        )

        await updateCRMOpportunity(
          rec.id,
          {
            qualification: 'devis',
          }
        )
      } else if (status === 'sent') {
        if (!currentLatestQuote?.id) {
          throw new Error(
            'Identifiant du devis courant introuvable'
          )
        }

        await markCRMQuoteSent(
          currentLatestQuote.id,
          rec.id
        )
      } else {
        await setCRMQuoteStatusForOpportunity(
          rec.id,
          status
        )
      }

      if (status === 'accepted') {
        await updateCRMOpportunity(
          rec.id,
          {
            qualification: 'a_planifier',
            nextAction:
              'Planifier la prestation',
            nextActionAt: null,
            nextActionSource:
              'rule',
          }
        )

        if (rec.relationId) {
          await updateCRMRelationStatus(
            rec.relationId,
            'client'
          )
        }
      }

      if (status === 'refused') {
        await updateCRMOpportunity(
          rec.id,
          {
            qualification: 'archive',
            nextAction: null,
            nextActionAt: null,
          }
        )
      }

      /*
       * Le statut SENT est déjà historisé dans la même
       * transaction PostgreSQL que l'envoi + la relance.
       *
       * On évite donc un deuxième événement "Devis envoyé.".
       */
      if (status !== 'sent') {
        await addCRMInteraction(
          rec.id,
          {
            type: 'commercial',
            channel: 'crm',
            summary:
              status === 'draft'
                ? 'Devis préparé.'
                : status === 'accepted'
                  ? 'Devis accepté.'
                  : status === 'refused'
                    ? 'Devis refusé.'
                    : `Devis : ${status}.`,
          }
        )
      }

      /*
       * Refused = clôture déterministe du dossier.
       * Aucun besoin de demander à Brain d'inventer une suite.
       */
      if (status !== 'refused') {
        const quoteBrainEventType =
          status === 'draft'
            ? 'quote_draft'
            : status === 'sent'
            ? 'quote_sent'
            : status === 'accepted'
            ? 'quote_accepted'
            : null

        if (quoteBrainEventType) {
          await reevaluerApresEvenementCRMSansBloquer({
            opportunityId:
              rec.id,
            type:
              quoteBrainEventType,
            details: {
              statut_devis:
                status,
            },
          })
        }
      }

      await refreshCRM({
        silent: true,
      })

      setNotice(
        status === 'draft'
          ? 'Devis préparé.'
          : status === 'sent'
            ? 'Devis marqué comme envoyé.'
            : status === 'accepted'
              ? 'Devis accepté. La prestation est à planifier.'
              : status === 'refused'
                ? 'Devis refusé. Affaire archivée.'
                : 'Devis mis à jour.'
      )
    } catch (error) {
      console.error(
        '[HB+ CRM] Action devis impossible',
        error
      )

      setNotice(
        'Le devis n’a pas pu être mis à jour.'
      )
    } finally {
      setQuoteSaving(false)
    }
  }

  async function cancelCommercialMeeting(
    meeting
  ) {
    const opportunityId =
      meeting?.opportunityId ||
      meeting?.recordId ||
      rec?.id ||
      null

    if (
      !meeting?.id ||
      !opportunityId ||
      meetingEditSaving
    ) {
      return
    }

    const confirmed =
      window.confirm(
        'Annuler ce rendez-vous ?'
      )

    if (!confirmed) return

    setMeetingEditSaving(true)

    try {
      const result =
        await cancelCRMMeeting(
          opportunityId,
          meeting.id
        )

      if (!result?.applied) {
        setNotice(
          result?.reason ===
            'meeting_not_found'
            ? 'Ce rendez-vous n’existe plus.'
            : 'Le rendez-vous n’a pas pu être annulé.'
        )

        await refreshCRM({
          silent: true,
        })

        return
      }

      await reevaluerApresEvenementCRMSansBloquer({
        opportunityId,
        type:
          'meeting_cancelled',
        details: {
          rendez_vous_id:
            meeting.id,
          date:
            meeting.date ||
            null,
          heure:
            meeting.time ||
            null,
        },
      })

      setMeetingEditOpen(false)

      setNotice(
        'Rendez-vous annulé.'
      )

      await refreshCRM({
        silent: true,
      })

      emitUpdate({
        type:
          'meeting',
        recordId:
          opportunityId,
      })
    } catch (error) {
      console.error(
        '[HB+ CRM] Rendez-vous non annulé',
        error
      )

      setNotice(
        'Le rendez-vous n’a pas pu être annulé.'
      )
    } finally {
      setMeetingEditSaving(false)
    }
  }


  async function saveCommercialMeeting(
    meeting
  ) {
    if (
      !meeting?.id ||
      !meetingEditDate ||
      meetingEditSaving
    ) {
      return
    }

    setMeetingEditSaving(true)

    try {
      /*
       * Un déplacement manuel doit respecter le même
       * contrat calendrier que la Décharge / Brain.
       *
       * Le rendez-vous courant et son opportunité sont
       * exclus afin qu'ils ne se détectent pas eux-mêmes.
       *
       * Un rendez-vous sans heure reste autorisé :
       * getCalendarConflicts retourne alors [].
       */
      const conflicts =
        await getCalendarConflicts({
          date:
            meetingEditDate,
          time:
            meetingEditTime ||
            null,
          durationMinutes:
            Number(
              meeting.durationMinutes ||
              60
            ) || 60,
          excludeEventId:
            meeting.id,
          excludeOpportunityId:
            meeting.opportunityId ||
            meeting.recordId ||
            rec?.id ||
            null,
        })

      if (conflicts.length > 0) {
        setNotice(
          'Ce créneau chevauche déjà un autre événement. Choisis un autre horaire.'
        )
        return
      }

      await updateCRMMeeting(
        meeting.id,
        {
          date:
            meetingEditDate,
          time:
            meetingEditTime ||
            null,
        }
      )

      await reevaluerApresEvenementCRMSansBloquer({
        opportunityId:
          meeting.opportunityId ||
          meeting.recordId ||
          rec?.id,
        type:
          'meeting_updated',
        details: {
          rendez_vous_id:
            meeting.id,
          date:
            meetingEditDate,
          heure:
            meetingEditTime || null,
        },
      })

      setMeetingEditOpen(false)

      setNotice(
        'Rendez-vous mis à jour.'
      )

      await refreshCRM({
        silent: true,
      })

      emitUpdate({
        type:
          'meeting',
        recordId:
          rec?.id,
      })
    } catch (error) {
      console.error(
        '[HB+ CRM] Rendez-vous non modifié',
        error
      )

      setNotice(
        'Le rendez-vous n’a pas pu être modifié.'
      )
    } finally {
      setMeetingEditSaving(false)
    }
  }


  async function validateAndExecuteBrainAction(
    action
  ) {
    if (
      !action?.id ||
      brainActionExecutingId
    ) {
      return
    }

    setBrainActionExecutingId(
      action.id
    )

    let approved = false

    try {
      const approval =
        await approvePreparedAction(
          action.id
        )

      const approvedAction =
        approval?.action

      if (
        approvedAction?.status !==
        BRAIN_PREPARED_ACTION_STATUSES
          .APPROVED
      ) {
        throw new Error(
          'Brain n’a pas pu confirmer la validation de cette action.'
        )
      }

      approved = true

      const execution =
        await executePreparedEmail(
          action.id
        )

      if (
        execution.executionState ===
        'uncertain'
      ) {
        setNotice(
          execution.warning ||
            'L’état de l’envoi est incertain. Ne renvoie pas cet email automatiquement.'
        )

        await refreshCRM({
          silent: true,
        })

        return
      }

      setNotice(
        execution.recipient
          ? `Email envoyé avec succès à ${execution.recipient}.`
          : 'Email envoyé avec succès.'
      )

      if (
        execution.crmStateUpdated === true
      ) {
        await reevaluerApresEvenementCRMSansBloquer({
          opportunityId:
            execution.opportunityId ||
            action.opportunityId ||
            null,
          type:
            'quote_followup_sent',
          details: {
            brain_action_id:
              execution.actionId ||
              action.id,
            destinataire:
              execution.recipient ||
              action.payload?.to ||
              null,
            message_id:
              execution.messageId ||
              null,
          },
        })
      }

      await refreshCRM({
        silent: true,
      })

      emitUpdate({
        type:
          'brain_action_executed',
        recordId:
          execution.opportunityId ||
          action.opportunityId ||
          null,
        actionId:
          execution.actionId ||
          action.id,
      })
    } catch (error) {
      console.error(
        '[HB+ CRM] Action Brain non exécutée',
        error
      )

      if (!approved) {
        setNotice(
          error?.message ||
            'La validation de l’action Brain a échoué. Aucun envoi n’a été déclenché.'
        )
      } else {
        /*
         * IMPORTANT :
         * après validation, une erreur réseau ou serveur
         * ne permet pas toujours de savoir avec certitude
         * si le fournisseur SMTP a reçu le message.
         *
         * On ne prétend donc ni "envoyé",
         * ni "échec d’envoi".
         */
        setNotice(
          'Impossible de confirmer l’état de l’envoi. Vérifie le dossier avant toute nouvelle tentative.'
        )
      }

      try {
        await refreshCRM({
          silent: true,
        })
      } catch {}
    } finally {
      setBrainActionExecutingId(
        null
      )
    }
  }


  function CommercialFile() {
    if (!rec || !person) return null

    const commercialCompany =
      String(
        rec.company ||
        person.company ||
        ''
      ).trim()

    const commercialContactName =
      [
        person.lastName,
        person.firstName,
      ]
        .filter(Boolean)
        .join(' ')
        .trim()

    /*
     * Les contacts actuels ne possèdent pas encore
     * systématiquement une adresse de facturation.
     * On affiche uniquement une donnée réellement connue.
     */
    const billingAddress =
      String(
        person.billingAddress ||
        person.billing_address ||
        rec.billingAddress ||
        rec.billing_address ||
        person.address ||
        rec.address ||
        ''
      ).trim()

    const commercialMissions =
      missionsForRecord(rec)

    const commercialMissionTotals =
      missionTotals(commercialMissions)

    const qualificationDisplay = {
      prospecter: {
        label: 'À PROSPECTER',
        tone: 'waiting',
      },
      devis: {
        label: 'EN DISCUSSION',
        tone: 'waiting',
      },
      a_relancer: {
        label: 'À RELANCER',
        tone: 'warning',
      },
      a_planifier: {
        label: 'À PLANIFIER',
        tone: 'planning',
      },
      planifie: {
        label: 'PLANIFIÉ',
        tone: 'planned',
      },
      termine: {
        label: 'TERMINÉ',
        tone: 'success',
      },
      archive: {
        label: 'ARCHIVÉ',
        tone: 'neutral',
      },
    }[
      rec.qualification
    ] || {
      label:
        labelQualification(
          rec.qualification
        ).toUpperCase(),
      tone: 'waiting',
    }

    const opportunityQuotes =
      s.quotes.filter(
        item => item.recordId === rec.id
      )

    const opportunityInvoices =
      s.invoices.filter(
        item => item.recordId === rec.id
      )

    /*
     * Chronologie documentaire de facturation.
     *
     * Une facture et un avoir sont deux
     * documents distincts.
     *
     * L'avoir conserve invoiceId afin de
     * savoir quelle facture il corrige.
     */
    const opportunityInvoiceIds =
      new Set(
        opportunityInvoices.map(
          item => item.id
        )
      )

    const opportunityCreditNotes =
      (s.creditNotes || []).filter(
        item =>
          opportunityInvoiceIds.has(
            item.invoiceId
          )
      )

    const billingDocuments = [
      ...opportunityInvoices.map(
        item => ({
          ...item,
          documentType: 'invoice',
        })
      ),

      ...opportunityCreditNotes.map(
        item => ({
          ...item,
          documentType: 'credit_note',
        })
      ),
    ].sort((a, b) => {
      const aId = Number(a.id || 0)
      const bId = Number(b.id || 0)

      const aDate =
        a.issuedAt ||
        a.createdAt ||
        a.created_at ||
        ''

      const bDate =
        b.issuedAt ||
        b.createdAt ||
        b.created_at ||
        ''

      if (aDate && bDate) {
        const dateDiff =
          new Date(aDate).getTime() -
          new Date(bDate).getTime()

        if (dateDiff !== 0) {
          return dateDiff
        }
      }

      /*
       * Les identifiants facture et avoir
       * viennent de tables différentes.
       * Ils ne servent donc qu'à stabiliser
       * l'ordre à type identique.
       */
      if (
        a.documentType ===
        b.documentType
      ) {
        return aId - bId
      }

      /*
       * Lorsqu'aucune date exploitable
       * ne départage les documents,
       * un avoir est placé juste après
       * sa facture source.
       */
      if (
        a.documentType === 'invoice' &&
        b.documentType === 'credit_note' &&
        b.invoiceId === a.id
      ) {
        return -1
      }

      if (
        a.documentType === 'credit_note' &&
        b.documentType === 'invoice' &&
        a.invoiceId === b.id
      ) {
        return 1
      }

      return 0
    })

    const latestQuote =
      opportunityQuotes.length
        ? opportunityQuotes[
            opportunityQuotes.length - 1
          ]
        : null

    const latestInvoice =
      opportunityInvoices.length
        ? opportunityInvoices[
            opportunityInvoices.length - 1
          ]
        : null

    const activeInvoiceDraft =
      opportunityInvoices.find(
        item => item.status === 'draft'
      ) || null

    const quoteActivityLabel = item => {
      if (!item) return ''

      const sentDate =
        item.sentAt ||
        item.sent_at ||
        null

      const updatedDate =
        item.updatedAt ||
        item.updated_at ||
        item.createdAt ||
        item.created_at ||
        null

      const source =
        sentDate || updatedDate

      if (!source) {
        return item.status === 'sent'
          ? 'Devis envoyé'
          : 'Devis enregistré'
      }

      const date = new Date(source)

      if (Number.isNaN(date.getTime())) {
        return item.status === 'sent'
          ? 'Devis envoyé'
          : 'Devis enregistré'
      }

      const formatted = date.toLocaleString(
        'fr-FR',
        {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }
      )

      return sentDate
        ? `Dernier envoi · ${formatted}`
        : `Dernière modification · ${formatted}`
    }

    const invoiceActivityLabel = item => {
      if (!item) return ''
      const sentDate = item.sentAt || item.sent_at || null
      const updatedDate = item.updatedAt || item.updated_at || item.createdAt || item.created_at || null
      const source = sentDate || updatedDate
      if (!source) return item.status === 'sent' ? 'Facture envoyée' : 'Facture enregistrée'
      const date = new Date(source)
      if (Number.isNaN(date.getTime())) return item.status === 'sent' ? 'Facture envoyée' : 'Facture enregistrée'
      const formatted = date.toLocaleString('fr-FR', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' })
      return sentDate ? `Dernier envoi · ${formatted}` : `Dernière modification · ${formatted}`
    }

    const opportunityHistory =
      history(rec.id)

    const opportunityMeetings =
      s.meetings
        .filter(
          item =>
            item.recordId === rec.id
        )
        .slice()
        .sort((a, b) => {
          const left =
            `${a.date || ''}T${String(
              a.time || '00:00'
            ).slice(0, 8)}`

          const right =
            `${b.date || ''}T${String(
              b.time || '00:00'
            ).slice(0, 8)}`

          return left.localeCompare(right)
        })

    const today =
      new Date()
        .toISOString()
        .slice(0, 10)

    const nextMeeting =
      opportunityMeetings.find(
        item =>
          item.date &&
          item.date >= today
      ) ||
      opportunityMeetings[
        opportunityMeetings.length - 1
      ] ||
      null

    const formatMeetingDate = meeting => {
      if (!meeting?.date) return ''

      const [year, month, day] =
        meeting.date
          .split('-')
          .map(Number)

      if (!year || !month || !day) {
        return meeting.date
      }

      const label =
        new Intl.DateTimeFormat(
          'fr-FR',
          {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }
        ).format(
          new Date(
            year,
            month - 1,
            day
          )
        )

      const time =
        meeting.time
          ? String(
              meeting.time
            ).slice(0, 5)
          : ''

      return time
        ? `${label} · ${time}`
        : label
    }

    const commercialTabs = [
      ['document', 'Documents commerciaux'],
      ['invoice', 'Factures'],
      ['followup', 'Relances'],
    ]

    const commercialBrainActions =
      brainPreparedActions.filter(
        action =>
          Number(
            action.opportunityId
          ) === Number(rec.id)
      )

    return (
      <div className="crm-commercial-file">
        <button
          type="button"
          className="crm-commercial-back"
          onClick={() => {
            closeOpportunity()
            setCommercialTab('document')
          }}
        >
          ← Tableau commercial
        </button>

        {commercialBrainActions.length > 0 && (
          <section className="crm-commercial-brain-actions">
            <div className="crm-commercial-brain-actions-head">
              <div>
                <span className="crm-kicker">
                  BRAIN
                </span>

                <h2>
                  Suivi Brain pour ce dossier.
                </h2>
              </div>

              <span className="crm-live">
                niveau 2
              </span>
            </div>

            {commercialBrainActions.map(
              action => {
                const isPrepared =
                  action.status ===
                  BRAIN_PREPARED_ACTION_STATUSES
                    .PREPARED

                const isApproved =
                  action.status ===
                  BRAIN_PREPARED_ACTION_STATUSES
                    .APPROVED

                const isExecuting =
                  action.status ===
                  BRAIN_PREPARED_ACTION_STATUSES
                    .EXECUTING

                const isFailed =
                  action.status ===
                  BRAIN_PREPARED_ACTION_STATUSES
                    .FAILED

                const isBusy =
                  brainActionExecutingId ===
                  action.id

                return (
                  <article
                    key={action.id}
                    className={`crm-commercial-brain-action${
                      isFailed
                        ? ' is-failed'
                        : ''
                    }`}
                  >
                    <div className="crm-commercial-brain-action-meta">
                      <strong>
                        {action.title ||
                          'Action Brain'}
                      </strong>

                      <span>
                        {isPrepared &&
                          'En attente de ta validation.'}

                        {isApproved &&
                          'Validée. L’envoi reste à exécuter.'}

                        {isExecuting &&
                          'Exécution en cours. Aucun nouvel envoi ne doit être lancé.'}

                        {isFailed &&
                          'Je n’ai pas pu exécuter cette action.'}
                      </span>
                    </div>

                    {action.rationale && (
                      <p className="crm-commercial-brain-rationale">
                        {action.rationale}
                      </p>
                    )}

                    {action.actionType ===
                      BRAIN_PREPARED_ACTION_TYPES.EMAIL && (
                      <div className="crm-commercial-brain-email">
                        <div>
                          <small>
                            DESTINATAIRE
                          </small>

                          <strong>
                            {action.payload?.to ||
                              'Non renseigné'}
                          </strong>
                        </div>

                        <div>
                          <small>
                            OBJET
                          </small>

                          <strong>
                            {action.payload?.subject ||
                              'Sans objet'}
                          </strong>
                        </div>

                        <div className="crm-commercial-brain-email-body">
                          <small>
                            MESSAGE
                          </small>

                          <pre>
                            {action.payload?.body ||
                              'Message vide'}
                          </pre>
                        </div>
                      </div>
                    )}

                    {isFailed &&
                      action.errorMessage && (
                        <div className="crm-commercial-brain-error">
                          {action.errorMessage}
                        </div>
                      )}

                    {(isPrepared ||
                      isApproved) && (
                      <div className="crm-commercial-brain-action-buttons">
                        <button
                          type="button"
                          className="crm-btn"
                          disabled={
                            Boolean(
                              brainActionExecutingId
                            )
                          }
                          onClick={() =>
                            validateAndExecuteBrainAction(
                              action
                            )
                          }
                        >
                          {isBusy
                            ? 'Exécution…'
                            : isPrepared
                              ? 'Valider et envoyer'
                              : 'Envoyer maintenant'}
                        </button>
                      </div>
                    )}
                  </article>
                )
              }
            )}
          </section>
        )}

        <section className="crm-commercial-overview">
          <article className="crm-commercial-overview-card crm-commercial-identity-card">
            <span className="crm-commercial-overview-label">
              {rec.statusRelation === 'client'
                ? 'CLIENT'
                : 'PROSPECT'}
            </span>

            {commercialCompany && (
              <strong className="crm-commercial-company-name">
                {commercialCompany.toUpperCase()}
              </strong>
            )}

            <strong className="crm-commercial-contact-name">
              {commercialContactName ||
                'Contact non renseigné'}
            </strong>

            <p className="crm-commercial-address">
              {billingAddress ||
                'Adresse de facturation non renseignée'}
            </p>

            {person.phone ? (
              <a
                className="crm-commercial-contact-link"
                href={`tel:${String(
                  person.phone
                ).replace(/\s+/g, '')}`}
              >
                {person.phone}
              </a>
            ) : (
              <span className="crm-commercial-contact-empty">
                Téléphone non renseigné
              </span>
            )}

            {person.email ? (
              <button
                type="button"
                className="crm-commercial-email-link"
                onClick={() =>
                  prepareEmail(
                    rec,
                    person
                  )
                }
              >
                {person.email}
              </button>
            ) : (
              <span className="crm-commercial-contact-empty">
                Email non renseigné
              </span>
            )}
          <div className="crm-client-project">
              <div className="crm-client-project-heading">
                <small>PROJET CLIENT</small>

                {!projectLinksLoading && (
                  <button
                    type="button"
                    className="crm-client-project-toggle"
                    disabled={projectLinkSaving}
                    onClick={() =>
                      setProjectPickerOpen(
                        current => !current
                      )
                    }
                  >
                    {projectPickerOpen
                      ? 'Fermer'
                      : linkedProjects.length
                        ? '+ Associer'
                        : '+ Associer un projet'}
                  </button>
                )}
              </div>

              {projectLinksError && (
                <span className="crm-client-project-error">
                  {projectLinksError}
                </span>
              )}

              {projectLinksLoading ? (
                <span className="crm-client-project-loading">
                  Chargement…
                </span>
              ) : linkedProjects.length ? (
                <div className="crm-client-project-list">
                  {linkedProjects.map(project => (
                    <div
                      key={project.id}
                      className="crm-client-project-item"
                    >
                      <div className="crm-client-project-info">
                        <span className="crm-client-project-icon">
                          {project.emoji || '🎯'}
                        </span>

                        <div>
                          <strong>
                            {project.nom ||
                              'Projet sans nom'}
                          </strong>

                          <span>
                            {project.statut ||
                              'En cours'}

                            {project.deadline
                              ? ` · ${new Date(
                                  `${String(
                                    project.deadline
                                  ).slice(
                                    0,
                                    10
                                  )}T00:00:00`
                                ).toLocaleDateString(
                                  'fr-FR',
                                  {
                                    day: 'numeric',
                                    month: 'short',
                                  }
                                )}`
                              : ''}
                          </span>
                        </div>
                      </div>

                      <div className="crm-client-project-actions">
                        <button
                          type="button"
                          onClick={() =>
                            openCRMProject(
                              project
                            )
                          }
                        >
                          Ouvrir le projet client
                        </button>

                        <button
                          type="button"
                          className="is-unlink"
                          disabled={
                            projectLinkSaving
                          }
                          onClick={() =>
                            unlinkProjectFromCurrentCRM(
                              project
                            )
                          }
                        >
                          Détacher
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="crm-client-project-none">
                  <span>
                    Aucun projet client créé
                  </span>

                  <button
                    type="button"
                    className="crm-client-project-toggle is-create"
                    disabled={projectLinkSaving}
                    onClick={
                      createClientProjectFromCurrentCRM
                    }
                  >
                    {projectLinkSaving
                      ? 'Création…'
                      : 'Créer mon projet client'}
                  </button>
                </div>
              )}

              {projectPickerOpen && (
                <div className="crm-client-project-picker">
                  {availableProjects.length ? (
                    availableProjects.map(
                      project => (
                        <button
                          key={project.id}
                          type="button"
                          disabled={
                            projectLinkSaving
                          }
                          onClick={() =>
                            linkProjectToCurrentCRM(
                              project.id
                            )
                          }
                        >
                          <span>
                            {project.emoji ||
                              '🎯'}
                          </span>

                          <span>
                            <strong>
                              {project.nom ||
                                'Projet sans nom'}
                            </strong>

                            <small>
                              {project.statut ||
                                'En cours'}
                            </small>
                          </span>

                          <span className="crm-client-project-picker-action">
                            Associer
                          </span>
                        </button>
                      )
                    )
                  ) : (
                    <span className="crm-client-project-picker-empty">
                      Aucun projet disponible
                    </span>
                  )}
                </div>
              )}
            </div>

          </article>

          <article className="crm-commercial-overview-card crm-commercial-mission-card">
            <div className="crm-commercial-card-heading">
              <span className="crm-commercial-overview-label">
                PÉRIMÈTRE DE LA MISSION
              </span>

              {nextMeeting && (
                <button
                  type="button"
                  className="crm-commercial-edit-meeting"
                  title="Modifier le rendez-vous"
                  aria-label="Modifier le rendez-vous"
                  onClick={() => {
                    setMeetingEditDate(
                      nextMeeting.date ||
                      ''
                    )

                    setMeetingEditTime(
                      String(
                        nextMeeting.time ||
                        ''
                      ).slice(
                        0,
                        5
                      )
                    )

                    setMeetingEditOpen(
                      value =>
                        !value
                    )
                  }}
                >
                  ✎
                </button>
              )}
            </div>

            <div className="crm-commercial-mission-meeting">
              <small>RENDEZ-VOUS</small>

              {nextMeeting ? (
                <>
                  {!meetingEditOpen ? (
                    <strong>
                      {formatMeetingDate(
                        nextMeeting
                      )}
                    </strong>
                  ) : (
                    <div className="crm-commercial-meeting-editor">
                      <input
                        type="date"
                        value={
                          meetingEditDate
                        }
                        onChange={e =>
                          setMeetingEditDate(
                            e.target.value
                          )
                        }
                      />

                      <input
                        type="time"
                        value={
                          meetingEditTime
                        }
                        onChange={e =>
                          setMeetingEditTime(
                            e.target.value
                          )
                        }
                      />

                      <div className="crm-commercial-meeting-editor-actions">
                        <button
                          type="button"
                          onClick={() =>
                            cancelCommercialMeeting(
                              nextMeeting
                            )
                          }
                          disabled={
                            meetingEditSaving
                          }
                          title="Annuler le rendez-vous"
                        >
                          Annuler le rendez-vous
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setMeetingEditOpen(
                              false
                            )
                          }
                          disabled={
                            meetingEditSaving
                          }
                        >
                          Annuler
                        </button>

                        <button
                          type="button"
                          className="is-primary"
                          onClick={() =>
                            saveCommercialMeeting(
                              nextMeeting
                            )
                          }
                          disabled={
                            !meetingEditDate ||
                            meetingEditSaving
                          }
                        >
                          {meetingEditSaving
                            ? 'Enregistrement...'
                            : 'Enregistrer'}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <span>
                  Aucun rendez-vous planifié
                </span>
              )}
            </div>

            <div className="crm-commercial-mission-name">
              <div className="crm-commercial-mission-heading">
                <small>MISSION(S)</small>
              </div>

              {commercialMissions.length ? (
                <div className="crm-commercial-mission-list">
                  {commercialMissions.map(
                    (mission, index) => (
                      <div
                        key={
                          mission.id ||
                          `${mission.catalogId}-${index}`
                        }
                        className="crm-commercial-mission-compact"
                      >
                        <strong>
                          {mission.name ||
                            mission.reference ||
                            'Mission'}
                        </strong>
                      </div>
                    )
                  )}
                </div>
              ) : (
                <span className="crm-commercial-mission-empty">
                  Aucune mission sélectionnée
                </span>
              )}
            </div>
          </article>

          <article className="crm-commercial-overview-card crm-commercial-state-card">
            <span className="crm-commercial-overview-label">
              ÉTAT DU DOSSIER
            </span>

            <strong
              className={`crm-commercial-state is-${qualificationDisplay.tone}`}
            >
              {qualificationDisplay.label}
            </strong>

            {latestInvoice && (
              <div className="crm-commercial-payment-state">
                <small>ÉTAT DU RÈGLEMENT</small>

                <strong
                  className={`is-${getInvoicePaymentState(latestInvoice).status}`}
                >
                  {getInvoicePaymentState(latestInvoice).label}
                </strong>

                {getInvoicePaymentState(latestInvoice).status ===
                  'partial' && (
                  <span>
                    {money(
                      getInvoicePaymentState(latestInvoice)
                        .paidAmount
                    )}{' '}
                    encaissé ·{' '}
                    {money(
                      getInvoicePaymentState(latestInvoice)
                        .remainingAmount
                    )}{' '}
                    restant
                  </span>
                )}

                {getInvoicePaymentState(latestInvoice).dueAt &&
                  getInvoicePaymentState(latestInvoice).status !==
                    'paid' && (
                    <span
                      className={
                        getInvoicePaymentState(latestInvoice)
                          .overdue
                          ? 'is-overdue'
                          : ''
                      }
                    >
                      {getInvoicePaymentState(latestInvoice)
                        .overdue && (
                        <>
                          <strong>EN RETARD</strong>
                          {' · '}
                        </>
                      )}

                      Échéance :{' '}
                      {new Date(
                        `${String(
                          getInvoicePaymentState(latestInvoice)
                            .dueAt
                        ).slice(0, 10)}T00:00:00`
                      ).toLocaleDateString('fr-FR', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}

                      {getInvoicePaymentState(latestInvoice)
                        .dueLabel && (
                        <>
                          {' · '}
                          {
                            getInvoicePaymentState(latestInvoice)
                              .dueLabel
                          }
                        </>
                      )}
                    </span>
                  )}
              </div>
            )}

            {Array.isArray(rec.actions) &&
              rec.actions.some(
                action =>
                  action.status === 'pending'
              ) && (
                <div className="crm-commercial-current-actions">
                  <small className="crm-commercial-current-actions-label">
                    ACTIONS EN COURS
                  </small>

                  <div className="crm-commercial-current-actions-list">
                    {rec.actions
                      .filter(
                        action =>
                          action.status === 'pending'
                      )
                      .map(action => (
                        <div
                          key={action.id}
                          className="crm-commercial-current-action"
                        >
                          <button
                            type="button"
                            className="crm-commercial-current-action-marker"
                            onClick={() =>
                              completeCRMAction(action)
                            }
                            disabled={
                              crmActionCompletingId != null
                            }
                            aria-label={`Marquer comme faite : ${action.title}`}
                            title="Marquer comme faite"
                          >
                            {crmActionCompletingId ===
                            action.id
                              ? '…'
                              : ''}
                          </button>

                          <div className="crm-commercial-current-action-content">
                            <strong>
                              {action.title}
                            </strong>

                            {action.dueAt && (
                              <span>
                                {action.hasTime === false
                                  ? new Date(
                                      action.dueAt
                                    ).toLocaleDateString(
                                      'fr-FR',
                                      {
                                        dateStyle:
                                          'medium',
                                      }
                                    )
                                  : new Date(
                                      action.dueAt
                                    ).toLocaleString(
                                      'fr-FR',
                                      {
                                        dateStyle:
                                          'medium',
                                        timeStyle:
                                          'short',
                                        hour12:
                                          false,
                                      }
                                    )}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

            <div className="crm-commercial-health-next">
              <small>
                PROCHAINE ACTION
              </small>

              <strong>
                {rec.nextAction ||
                  'Aucune prochaine action'}
              </strong>

              {rec.nextActionAt && (
                <span>
                  {rec.nextActionHasTime === false
                    ? new Date(
                        rec.nextActionAt
                      ).toLocaleDateString(
                        'fr-FR',
                        {
                          dateStyle:
                            'medium',
                        }
                      )
                    : new Date(
                        rec.nextActionAt
                      ).toLocaleString(
                        'fr-FR',
                        {
                          dateStyle:
                            'medium',
                          timeStyle:
                            'short',
                          hour12:
                            false,
                        }
                      )}
                </span>
              )}

              {rec.nextAction ? (
                <button
                  type="button"
                  onClick={openNextActionClose}
                  style={{
                    marginTop: '6px',
                    padding: 0,
                    border: 0,
                    background: 'transparent',
                    font: 'inherit',
                    fontSize: '12px',
                    fontStyle: 'italic',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    opacity: 0.62,
                  }}
                >
                  Mettre à jour cette action
                </button>
              ) : (
                <button
                  type="button"
                  onClick={openNextActionAdd}
                  style={{
                    marginTop: '6px',
                    padding: 0,
                    border: 0,
                    background: 'transparent',
                    font: 'inherit',
                    fontSize: '12px',
                    fontStyle: 'italic',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    opacity: 0.62,
                  }}
                >
                  Ajouter une prochaine action
                </button>
              )}
            </div>
          </article>
        </section>

        <section className="crm-commercial-management">
          <div className="crm-commercial-management-head">
            <div>
              <span className="crm-kicker">
                GESTION COMMERCIALE
              </span>
              <h2>Documents et suivi.</h2>
            </div>
          </div>

          <div className="crm-commercial-tabs">
            {commercialTabs.map(
              ([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={
                    commercialTab === key
                      ? 'active'
                      : ''
                  }
                  onClick={() =>
                    setCommercialTab(key)
                  }
                >
                  {label}
                </button>
              )
            )}
          </div>

          <div className="crm-commercial-tab-content">
            {commercialTab === 'quote' && (
              <div>
                {opportunityQuotes.map(item => {
                  const quoteGenerated =
                    Boolean(item.number)

                  const quoteCanEmail =
                    quoteGenerated

                  const responseMetadata =
                    item.metadata || {}

                  const responseAt =
                    responseMetadata.client_response_at ||
                    item.acceptedAt ||
                    null

                  const responseIp =
                    responseMetadata.client_response_ip ||
                    ''

                  const hasClientResponse =
                    ['accepted', 'refused'].includes(
                      item.status
                    ) &&
                    Boolean(responseAt)

                  const formattedResponseAt =
                    responseAt
                      ? new Date(
                          responseAt
                        ).toLocaleString(
                          'fr-FR',
                          {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          }
                        )
                      : ''

                  return (
                    <article
                      key={item.id}
                      className="crm-quote-row-v2"
                    >
                      <div className="crm-quote-row-v2-main">
                        <div className="crm-quote-row-v2-identity">
                          <div className="crm-quote-row-v2-number">
                            <small>
                              DEVIS
                            </small>

                            <strong>
                              {item.number ||
                                'Devis en cours'}
                            </strong>
                          </div>

                          <span
                            className={`crm-quote-row-v2-status is-${
                              item.status || 'draft'
                            }`}
                          >
                            {item.status === 'draft'
                              ? 'Brouillon'
                              : item.status === 'sent'
                              ? 'Envoyé'
                              : item.status === 'accepted'
                              ? 'Accepté'
                              : item.status === 'refused'
                              ? 'Refusé'
                              : item.status === 'expired'
                              ? 'Expiré'
                              : item.status}
                          </span>

                          {hasClientResponse && (
                            <div className="crm-quote-row-v2-proof">
                              <strong>
                                {item.status ===
                                'accepted'
                                  ? 'Accepté'
                                  : 'Refusé'}{' '}
                                le{' '}
                                {formattedResponseAt}
                              </strong>

                              <span>
                                Réponse client par email
                                {responseIp
                                  ? ` · IP : ${responseIp}`
                                  : ''}
                              </span>
                            </div>
                          )}

                          <div className="crm-quote-row-v2-edit-actions">
                            <button
                              type="button"
                              onClick={() =>
                                openQuoteEditor(
                                  item.id,
                                  {
                                    previewOnly: false,
                                  }
                                )
                              }
                            >
                              Modifier
                            </button>

                            <button
                              type="button"
                              disabled={
                                !quoteGenerated ||
                                quotePdfDownloading
                              }
                              onClick={async () => {
                                if (
                                  !item.id ||
                                  !item.number
                                ) {
                                  setNotice(
                                    'Le devis doit être généré avant de pouvoir régénérer son PDF.'
                                  )
                                  return
                                }

                                try {
                                  await downloadQuotePdf(
                                    item.id,
                                    item.number
                                  )

                                  setNotice(
                                    `PDF du devis ${item.number} régénéré.`
                                  )
                                } catch (error) {
                                  console.error(
                                    '[HB+ CRM] Régénération PDF devis impossible',
                                    error
                                  )

                                  setNotice(
                                    'Le PDF du devis n’a pas pu être régénéré.'
                                  )
                                }
                              }}
                            >
                              Régénérer
                            </button>
                          </div>
                        </div>

                        <div className="crm-quote-row-v2-signals">
                          <div className="crm-quote-row-v2-icons">

                            <button
                              type="button"
                              className={`crm-quote-signal ${
                                quoteGenerated
                                  ? 'is-active'
                                  : 'is-disabled'
                              }`}
                              disabled={!quoteGenerated}
                              aria-label="Aperçu du devis"
                              title={
                                quoteGenerated
                                  ? 'Aperçu du devis'
                                  : 'Le devis doit être généré'
                              }
                              onClick={async () => {
                                if (
                                  !item.id ||
                                  !item.number ||
                                  quotePdfPreviewLoading
                                ) {
                                  if (
                                    !item.number
                                  ) {
                                    setNotice(
                                      'Le devis doit être généré avant de pouvoir être prévisualisé.'
                                    )
                                  }

                                  return
                                }

                                setQuotePdfPreviewLoading(
                                  true
                                )

                                try {
                                  const url =
                                    await previewQuotePdf(
                                      item.id
                                    )

                                  setQuotePdfPreview({
                                    url,
                                    number:
                                      item.number,
                                  })
                                } catch (error) {
                                  console.error(
                                    '[HB+ CRM] Aperçu PDF devis impossible',
                                    error
                                  )

                                  setNotice(
                                    error?.message ||
                                      'Le PDF du devis n’a pas pu être ouvert.'
                                  )
                                } finally {
                                  setQuotePdfPreviewLoading(
                                    false
                                  )
                                }
                              }}
                            >
                              <svg
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                              >
                                <circle
                                  cx="11"
                                  cy="11"
                                  r="6"
                                />
                                <path d="M16 16l4 4" />
                              </svg>
                            </button>

                            <button
                              type="button"
                              className={`crm-quote-signal ${
                                quoteCanEmail
                                  ? 'is-active'
                                  : 'is-disabled'
                              }`}
                              aria-label="Préparer l’email du devis"
                              title={
                                quoteGenerated
                                  ? 'Préparer l’email du devis'
                                  : 'Le devis doit être généré'
                              }
                              onClick={() => {
                                if (!quoteGenerated) {
                                  setNotice(
                                    'Le devis doit être généré avant de pouvoir préparer son email.'
                                  )
                                  return
                                }

                                if (!person?.email) {
                                  setNotice(
                                    'Aucune adresse email n’est renseignée pour ce contact.'
                                  )
                                  return
                                }

                                setComposer({
                                  recordId: rec.id,
                                  quoteId: item.id,
                                  quoteNumber:
                                    item.number,
                                  mode:
                                    'quote-send',
                                  to: person.email,
                                  contactFirstName:
                                    person.firstName || '',
                                  contactLastName:
                                    person.lastName || '',
                                  contactCompany:
                                    person.company || '',
                                  subject:
                                    `Votre devis ${item.number}`,
                                  body:
                                    `Bonjour ${person.firstName || ''},

Veuillez trouver ci-joint votre devis ${item.number}.

Bien à vous,`,
                                })
                              }}
                            >
                              <svg
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                              >
                                <rect
                                  x="3"
                                  y="5"
                                  width="18"
                                  height="14"
                                  rx="2"
                                />
                                <path d="M4 7l8 6 8-6" />
                              </svg>
                            </button>
                          </div>

                          <em>
                            {quoteActivityLabel(item)}
                          </em>
                        </div>

                        <div className="crm-quote-row-v2-amount">
                          <small>
                            MONTANT
                          </small>

                          <strong>
                            {money(item.totalTtc)}
                          </strong>
                        </div>
                      </div>
                    </article>
                  )
                })}

                {!opportunityQuotes.length && (
                  <div className="crm-commercial-empty">
                    <p>
                      Aucun devis enregistré pour
                      cette affaire.
                    </p>

                    <button
                      type="button"
                      className="crm-commercial-action-btn"
                      disabled={quoteSaving}
                      onClick={() =>
                        applyQuoteAction('draft')
                      }
                    >
                      {quoteSaving
                        ? 'Enregistrement…'
                        : 'Préparer le devis'}
                    </button>
                  </div>
                )}

                {latestQuote && (
                  <div className="crm-commercial-document-actions">
                    {latestQuote.status === 'draft' && (
                      <button
                        type="button"
                        className="crm-commercial-action-btn"
                        disabled={quoteSaving}
                        onClick={() =>
                          applyQuoteAction('sent')
                        }
                      >
                        Marquer comme envoyé
                      </button>
                    )}

                    {latestQuote.status === 'sent' && (
                      <>
                        <button
                          type="button"
                          className="crm-commercial-action-btn"
                          disabled={quoteSaving}
                          onClick={() =>
                            applyQuoteAction(
                              'accepted'
                            )
                          }
                        >
                          Devis accepté
                        </button>

                        <button
                          type="button"
                          className="crm-commercial-action-btn is-secondary"
                          disabled={quoteSaving}
                          onClick={() =>
                            applyQuoteAction(
                              'refused'
                            )
                          }
                        >
                          Devis refusé
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            {commercialTab === 'invoice' && (
              <div>
                <div className="crm-commercial-tab-title">
                  <div>
                    <h3>Factures & paiements</h3>
                    <p>
                      Facturation, règlement et
                      acquittement de la facture.
                    </p>
                  </div>
                </div>

                {opportunityInvoices.map(item => {
                  const invoiceGenerated = Boolean(item.number)

                  const invoiceEditable =
                    item.status === 'draft' &&
                    !invoiceGenerated

                  const invoiceCanCreateCreditNote =
                    invoiceGenerated

                  const invoicePaymentState =
                    getInvoicePaymentState(item)

                  const invoiceCreditNotes =
                    opportunityCreditNotes.filter(
                      creditNote =>
                        creditNote.invoiceId === item.id
                    )

                  return (
                    <React.Fragment key={`invoice-${item.id}`}>
                      <article className="crm-quote-row-v2">
                      <div className="crm-quote-row-v2-main">
                        <div className="crm-quote-row-v2-identity">
                          <div className="crm-quote-row-v2-number">
                            <small>FACTURE</small>
                            <strong>{item.number || 'Facture en cours'}</strong>
                          </div>

                          <span className={`crm-quote-row-v2-status is-${item.status || 'draft'}`}>
                            {item.status === 'draft' ? 'Brouillon'
                              : item.status === 'sent' ? 'Envoyée'
                              : item.status === 'paid' ? 'Payée'
                              : item.status === 'late' ? 'En retard'
                              : item.status === 'cancelled' ? 'Annulée'
                              : item.status}
                          </span>

                          <div className="crm-quote-row-v2-edit-actions">
                            <button
                              type="button"
                              onClick={() =>
                                openInvoiceEditor(item.id)
                              }
                            >
                              {invoiceEditable
                                ? 'Modifier'
                                : 'Consulter'}
                            </button>

                            {invoiceCanCreateCreditNote && (
                              <button
                                type="button"
                                disabled={
                                  creditNoteCreating
                                }
                                onClick={() =>
                                  createCreditNoteFromInvoice(
                                    item
                                  )
                                }
                              >
                                {creditNoteCreating
                                  ? 'Création…'
                                  : 'Créer un avoir'}
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={!invoiceGenerated || invoicePdfDownloading}
                              onClick={async () => {
                                if (!item.id || !item.number) {
                                  setNotice('La facture doit être générée avant de pouvoir régénérer son PDF.')
                                  return
                                }
                                try {
                                  await downloadInvoicePdf(item.id, item.number)
                                  setNotice(`PDF de la facture ${item.number} régénéré.`)
                                } catch (error) {
                                  console.error('[HB+ CRM] Régénération PDF facture impossible', error)
                                  setNotice(error?.message || 'Le PDF de la facture n’a pas pu être régénéré.')
                                }
                              }}
                            >Régénérer</button>
                          </div>
                        </div>

                        <div className="crm-quote-row-v2-signals">
                          <div className="crm-quote-row-v2-icons">
                            <button
                              type="button"
                              className={`crm-quote-signal ${invoiceGenerated ? 'is-active' : 'is-disabled'}`}
                              disabled={!invoiceGenerated}
                              aria-label="Aperçu de la facture"
                              title={invoiceGenerated ? 'Aperçu de la facture' : 'La facture doit être générée'}
                              onClick={async () => {
                                if (!item.id || !item.number || invoicePdfPreviewLoading) return
                                setInvoicePdfPreviewLoading(true)
                                try {
                                  const url = await previewInvoicePdf(item.id)
                                  setInvoicePdfPreview({ url, number: item.number })
                                } catch (error) {
                                  console.error('[HB+ CRM] Aperçu PDF facture impossible', error)
                                  setNotice(error?.message || 'Le PDF de la facture n’a pas pu être ouvert.')
                                } finally { setInvoicePdfPreviewLoading(false) }
                              }}
                            >
                              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/></svg>
                            </button>

                            <button
                              type="button"
                              className={`crm-quote-signal ${invoiceGenerated ? 'is-active' : 'is-disabled'}`}
                              disabled={!invoiceGenerated}
                              aria-label="Préparer l’email de la facture"
                              title={invoiceGenerated ? 'Préparer l’email de la facture' : 'La facture doit être générée'}
                              onClick={() => {
                                if (!invoiceGenerated) return
                                if (!person?.email) { setNotice('Aucune adresse email n’est renseignée pour ce contact.'); return }
                                setComposer({
                                  recordId: rec.id,
                                  invoiceId: item.id,
                                  invoiceNumber: item.number,
                                  mode: 'invoice-send',
                                  to: person.email,
                                  contactFirstName:
                                    person.firstName || '',
                                  contactLastName:
                                    person.lastName || '',
                                  contactCompany:
                                    person.company || '',
                                  subject: `Votre facture ${item.number}`,
                                  body: `Bonjour ${person.firstName || ''},\n\nVeuillez trouver ci-joint votre facture ${item.number}.\n\nBien à vous,`,
                                })
                              }}
                            >
                              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M4 7l8 6 8-6"/></svg>
                            </button>
                          </div>
                          <em>{invoiceActivityLabel(item)}</em>
                        </div>

                        <div className="crm-quote-row-v2-amount">
                          <small>MONTANT</small>
                          <strong>{money(item.totalTtc)}</strong>

                          <button
                            type="button"
                            className={`crm-invoice-payment-link is-${invoicePaymentState.status}`}
                            disabled={!invoiceGenerated}
                            onClick={() =>
                              openInvoicePaymentModal(item)
                            }
                          >
                            {invoicePaymentState.overpaidAmount > 0.005
                              ? `Trop-perçu · ${money(
                                  invoicePaymentState.overpaidAmount
                                )} à rembourser`
                              : invoicePaymentState.overdue &&
                                  invoicePaymentState.remainingAmount > 0.005
                                ? `En retard · reste ${money(
                                    invoicePaymentState.remainingAmount
                                  )}`
                                : invoicePaymentState.status === 'partial'
                                  ? `Partiellement acquittée · reste ${money(
                                      invoicePaymentState.remainingAmount
                                    )}`
                                  : invoicePaymentState.status === 'paid'
                                    ? 'Payée'
                                    : invoicePaymentState.label}
                          </button>
                        </div>
                      </div>
                    </article>

                    {invoiceCreditNotes.map(
                      creditNote => (
                        <article
                          key={`credit-note-${creditNote.id}`}
                          className="crm-quote-row-v2"
                        >
                          <div className="crm-quote-row-v2-main">
                            <div className="crm-quote-row-v2-identity">
                              <div className="crm-quote-row-v2-number">
                                <small>AVOIR</small>

                                <strong>
                                  {creditNote.number ||
                                    'Avoir en cours'}
                                </strong>
                              </div>

                              <span
                                className={`crm-quote-row-v2-status is-${
                                  creditNote.status || 'draft'
                                }`}
                              >
                                {creditNote.status === 'draft'
                                  ? 'Brouillon'
                                  : creditNote.status === 'issued'
                                    ? 'Émis'
                                    : creditNote.status === 'sent'
                                      ? 'Envoyé'
                                      : creditNote.status === 'refunded'
                                        ? 'Remboursé'
                                        : creditNote.status === 'cancelled'
                                          ? 'Annulé'
                                          : creditNote.status}
                              </span>

                              <div className="crm-quote-row-v2-edit-actions">
                                <button
                                  type="button"
                                  disabled={
                                    creditNoteEditorLoading
                                  }
                                  onClick={() =>
                                    openCreditNoteEditor(
                                      creditNote.id
                                    )
                                  }
                                >
                                  {creditNoteEditorLoading
                                    ? 'Ouverture…'
                                    : 'Modifier'}
                                </button>
                              </div>
                            </div>

                            <div className="crm-quote-row-v2-signals">
                              <div className="crm-quote-row-v2-signal-icons">
                                <button
                                  type="button"
                                  className={`crm-quote-signal ${
                                    creditNote.number
                                      ? 'is-active'
                                      : 'is-disabled'
                                  }`}
                                  disabled={!creditNote.number}
                                  aria-label="Aperçu de l’avoir"
                                  title={
                                    creditNote.number
                                      ? 'Aperçu de l’avoir'
                                      : 'L’avoir doit être émis'
                                  }
                                  onClick={async () => {
                                    if (!creditNote.number) {
                                      return
                                    }

                                    const previewWindow =
                                      window.open(
                                        '',
                                        '_blank'
                                      )

                                    if (!previewWindow) {
                                      setNotice(
                                        'Le navigateur bloque l’ouverture du PDF. Autorise les fenêtres pop-up pour HB+.'
                                      )
                                      return
                                    }

                                    try {
                                      previewWindow.document.title =
                                        'Chargement de l’avoir…'

                                      previewWindow.document.body.innerHTML =
                                        '<p style="font-family:Arial,sans-serif;padding:24px">Chargement de l’avoir…</p>'

                                      const url =
                                        await previewCreditNotePdf(
                                          creditNote.id
                                        )

                                      previewWindow.location.href =
                                        url
                                    } catch (error) {
                                      previewWindow.close()

                                      console.error(
                                        '[HB+ CRM] Aperçu PDF avoir impossible',
                                        error
                                      )

                                      setNotice(
                                        error?.message ||
                                          'Le PDF de l’avoir n’a pas pu être ouvert.'
                                      )
                                    }
                                  }}
                                >
                                  <svg
                                    viewBox="0 0 24 24"
                                    aria-hidden="true"
                                  >
                                    <circle
                                      cx="11"
                                      cy="11"
                                      r="6"
                                    />
                                    <path d="M16 16l4 4" />
                                  </svg>
                                </button>

                                <button
                                  type="button"
                                  className={`crm-quote-signal ${
                                    creditNote.number
                                      ? 'is-active'
                                      : 'is-disabled'
                                  }`}
                                  disabled={!creditNote.number}
                                  aria-label="Préparer l’email de l’avoir"
                                  title={
                                    creditNote.number
                                      ? 'Préparer l’email de l’avoir'
                                      : 'L’avoir doit être émis'
                                  }
                                  onClick={() => {
                                    if (!creditNote.number) {
                                      return
                                    }

                                    if (!person?.email) {
                                      setNotice(
                                        'Aucune adresse email n’est renseignée pour ce contact.'
                                      )
                                      return
                                    }

                                    setComposer({
                                      recordId:
                                        rec.id,

                                      creditNoteId:
                                        creditNote.id,

                                      creditNoteNumber:
                                        creditNote.number,

                                      mode:
                                        'credit-note-send',

                                      to:
                                        person.email,

                                      contactFirstName:
                                        person.firstName || '',

                                      contactLastName:
                                        person.lastName || '',

                                      contactCompany:
                                        person.company || '',

                                      subject:
                                        `Votre avoir ${creditNote.number}`,

                                      body:
                                        `Bonjour ${person.firstName || ''},\n\nVeuillez trouver ci-joint votre avoir ${creditNote.number}, relatif à la facture ${item.number || ''}.\n\nBien à vous,`,
                                    })
                                  }}
                                >
                                  <svg
                                    viewBox="0 0 24 24"
                                    aria-hidden="true"
                                  >
                                    <rect
                                      x="3"
                                      y="5"
                                      width="18"
                                      height="14"
                                      rx="2"
                                    />
                                    <path d="M4 7l8 6 8-6" />
                                  </svg>
                                </button>
                              </div>

                              <em>
                                {creditNote.number
                                  ? `Avoir sur ${item.number || `facture ${item.id}`}`
                                  : `Brouillon d’avoir sur ${item.number || `facture ${item.id}`}`}
                              </em>
                            </div>

                            <div className="crm-quote-row-v2-amount">
                              <small>MONTANT</small>

                              <strong>
                                - {money(creditNote.totalTtc)}
                              </strong>
                            </div>
                          </div>
                        </article>
                      )
                    )}
                    </React.Fragment>
                  )
                })}

                {opportunityInvoices.length > 0 &&
                  !activeInvoiceDraft &&
                  latestQuote && (
                    <div className="crm-commercial-document-action">
                      <button
                        type="button"
                        className="crm-commercial-action-btn"
                        disabled={invoiceSaving}
                        onClick={() =>
                          applyInvoiceAction('draft')
                        }
                      >
                        {invoiceSaving
                          ? 'Enregistrement…'
                          : 'Préparer une nouvelle facture'}
                      </button>
                    </div>
                  )}

                {!opportunityInvoices.length && (
                  <div className="crm-commercial-empty">
                    <p>
                      Aucune facture enregistrée pour
                      cette affaire.
                    </p>

                    {latestQuote ? (
                      <button
                        type="button"
                        className="crm-commercial-action-btn"
                        disabled={invoiceSaving}
                        onClick={() =>
                          applyInvoiceAction('draft')
                        }
                      >
                        {invoiceSaving
                          ? 'Enregistrement…'
                          : 'Préparer la facture'}
                      </button>
                    ) : (
                      <span>
                        Un devis doit être enregistré
                        avant de créer une facture.
                      </span>
                    )}
                  </div>
                )}


              </div>
            )}

            {invoicePaymentModal && (
              <div
                className="crm-v4-doc-backdrop"
                role="dialog"
                aria-modal="true"
                aria-label="Enregistrer un paiement"
                onMouseDown={event => {
                  if (
                    event.target ===
                    event.currentTarget
                  ) {
                    setInvoicePaymentModal(null)
                  }
                }}
              >
                <div className="crm-invoice-payment-modal">
                  <header className="crm-invoice-payment-header">
                    <div>
                      <small>RÈGLEMENT FACTURE</small>

                      <h2>
                        {invoicePaymentModal.number ||
                          invoicePaymentModal.numero ||
                          `Facture ${invoicePaymentModal.id}`}
                      </h2>

                      <strong
                        className={`crm-invoice-payment-status is-${getInvoicePaymentState(invoicePaymentModal).status}`}
                      >
                        {
                          getInvoicePaymentState(
                            invoicePaymentModal
                          ).label
                        }
                      </strong>

                      {getInvoicePaymentState(
                        invoicePaymentModal
                      ).overdue && (
                        <strong className="crm-invoice-overdue-badge">
                          EN RETARD
                        </strong>
                      )}
                    </div>

                    <button
                      type="button"
                      className="crm-invoice-payment-close"
                      aria-label="Fermer"
                      onClick={() =>
                        setInvoicePaymentModal(null)
                      }
                    >
                      ×
                    </button>
                  </header>

                  {invoicePaymentLoading ? (
                    <div className="crm-invoice-payment-empty">
                      Chargement des paiements…
                    </div>
                  ) : (
                    <>
                      <div className="crm-invoice-payment-summary">
                        <div>
                          <small>TOTAL FACTURE</small>
                          <strong>
                            {money(
                              getInvoicePaymentState(
                                invoicePaymentModal
                              ).totalTtc
                            )}
                          </strong>
                        </div>

                        {getInvoicePaymentState(
                          invoicePaymentModal
                        ).creditedAmount > 0.005 && (
                          <>
                            <div>
                              <small>AVOIRS</small>
                              <strong>
                                -{' '}
                                {money(
                                  getInvoicePaymentState(
                                    invoicePaymentModal
                                  ).creditedAmount
                                )}
                              </strong>
                            </div>

                            <div>
                              <small>NET À RÉGLER</small>
                              <strong>
                                {money(
                                  getInvoicePaymentState(
                                    invoicePaymentModal
                                  ).netAmount
                                )}
                              </strong>
                            </div>
                          </>
                        )}

                        <div>
                          <small>DÉJÀ ENCAISSÉ</small>
                          <strong>
                            {money(
                              getInvoicePaymentState(
                                invoicePaymentModal
                              ).paidAmount
                            )}
                          </strong>
                        </div>

                        {getInvoicePaymentState(
                          invoicePaymentModal
                        ).refundedAmount > 0.005 && (
                          <>
                            <div>
                              <small>REMBOURSÉ</small>
                              <strong>
                                -{' '}
                                {money(
                                  getInvoicePaymentState(
                                    invoicePaymentModal
                                  ).refundedAmount
                                )}
                              </strong>
                            </div>

                            <div>
                              <small>NET ENCAISSÉ</small>
                              <strong>
                                {money(
                                  getInvoicePaymentState(
                                    invoicePaymentModal
                                  ).netPaidAmount
                                )}
                              </strong>
                            </div>
                          </>
                        )}

                        <div>
                          <small>
                            {getInvoicePaymentState(
                              invoicePaymentModal
                            ).remainingAmount > 0.005
                              ? 'RESTE À PAYER'
                              : 'SOLDE À PAYER'}
                          </small>

                          <strong>
                            {money(
                              getInvoicePaymentState(
                                invoicePaymentModal
                              ).remainingAmount
                            )}
                          </strong>
                        </div>

                        {getInvoicePaymentState(
                          invoicePaymentModal
                        ).overpaidAmount > 0.005 && (
                          <div className="is-overpaid">
                            <small>
                              RESTE À REMBOURSER
                            </small>

                            <strong>
                              {money(
                                getInvoicePaymentState(
                                  invoicePaymentModal
                                ).overpaidAmount
                              )}
                            </strong>

                            <span>
                              Trop-perçu encore détenu.
                            </span>
                          </div>
                        )}

                        {getInvoicePaymentState(
                          invoicePaymentModal
                        ).dueAt && (
                          <div
                            className={
                              getInvoicePaymentState(
                                invoicePaymentModal
                              ).overdue
                                ? 'is-overdue'
                                : ''
                            }
                          >
                            <small>ÉCHÉANCE</small>

                            <strong>
                              {new Date(
                                `${String(
                                  getInvoicePaymentState(
                                    invoicePaymentModal
                                  ).dueAt
                                ).slice(0, 10)}T00:00:00`
                              ).toLocaleDateString('fr-FR', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </strong>

                            {getInvoicePaymentState(
                              invoicePaymentModal
                            ).dueLabel && (
                              <span>
                                {
                                  getInvoicePaymentState(
                                    invoicePaymentModal
                                  ).dueLabel
                                }
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {getInvoicePaymentState(
                        invoicePaymentModal
                      ).status !== 'paid' && (
                        <section className="crm-invoice-payment-form">
                          <div className="crm-invoice-payment-form-title">
                            <strong>
                              Enregistrer un paiement
                            </strong>

                            <span>
                              Tu peux enregistrer plusieurs
                              versements sur cette facture.
                            </span>
                          </div>

                          <div className="crm-invoice-payment-fields">
                            <label>
                              <span>Montant</span>

                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={
                                  invoicePaymentDraft.amount
                                }
                                placeholder={String(
                                  Number(
                                    getInvoicePaymentState(
                                      invoicePaymentModal
                                    ).remainingAmount.toFixed(2)
                                  )
                                )}
                                onChange={event =>
                                  setInvoicePaymentDraft(
                                    current => ({
                                      ...current,
                                      amount:
                                        event.target.value,
                                    })
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>Date du paiement</span>

                              <input
                                type="date"
                                value={
                                  invoicePaymentDraft.date
                                }
                                onChange={event =>
                                  setInvoicePaymentDraft(
                                    current => ({
                                      ...current,
                                      date:
                                        event.target.value,
                                    })
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>Mode de paiement</span>

                              <select
                                value={
                                  invoicePaymentDraft.method
                                }
                                onChange={event =>
                                  setInvoicePaymentDraft(
                                    current => ({
                                      ...current,
                                      method:
                                        event.target.value,
                                    })
                                  )
                                }
                              >
                                <option value="Virement">
                                  Virement
                                </option>

                                <option value="Carte bancaire">
                                  Carte bancaire
                                </option>

                                <option value="Chèque">
                                  Chèque
                                </option>

                                <option value="Espèces">
                                  Espèces
                                </option>

                                <option value="Prélèvement">
                                  Prélèvement
                                </option>

                                <option value="Autre">
                                  Autre
                                </option>
                              </select>
                            </label>

                            <label>
                              <span>Référence</span>

                              <input
                                type="text"
                                placeholder="Optionnel"
                                value={
                                  invoicePaymentDraft.reference
                                }
                                onChange={event =>
                                  setInvoicePaymentDraft(
                                    current => ({
                                      ...current,
                                      reference:
                                        event.target.value,
                                    })
                                  )
                                }
                              />
                            </label>
                          </div>

                          <label className="crm-invoice-payment-note">
                            <span>Note</span>

                            <textarea
                              placeholder="Optionnel"
                              value={
                                invoicePaymentDraft.note
                              }
                              onChange={event =>
                                setInvoicePaymentDraft(
                                  current => ({
                                    ...current,
                                    note:
                                      event.target.value,
                                  })
                                )
                              }
                            />
                          </label>

                          <button
                            type="button"
                            className="crm-commercial-action-btn"
                            disabled={invoicePaymentSaving}
                            onClick={saveInvoicePayment}
                          >
                            {invoicePaymentSaving
                              ? 'Enregistrement…'
                              : 'Enregistrer le paiement'}
                          </button>
                        </section>
                      )}

                      {getInvoicePaymentState(
                        invoicePaymentModal
                      ).overpaidAmount > 0.005 && (
                        <section className="crm-invoice-payment-form">
                          <div className="crm-invoice-payment-form-title">
                            <strong>
                              Enregistrer un remboursement
                            </strong>

                            <span>
                              Trop-perçu disponible :{' '}
                              {money(
                                getInvoicePaymentState(
                                  invoicePaymentModal
                                ).overpaidAmount
                              )}
                            </span>
                          </div>

                          <div className="crm-invoice-payment-fields">
                            <label>
                              <span>Montant</span>

                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                max={getInvoicePaymentState(
                                  invoicePaymentModal
                                ).overpaidAmount}
                                value={
                                  invoiceRefundDraft.amount
                                }
                                placeholder={String(
                                  Number(
                                    getInvoicePaymentState(
                                      invoicePaymentModal
                                    ).overpaidAmount.toFixed(2)
                                  )
                                )}
                                onChange={event =>
                                  setInvoiceRefundDraft(
                                    current => ({
                                      ...current,
                                      amount:
                                        event.target.value,
                                    })
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>
                                Date du remboursement
                              </span>

                              <input
                                type="date"
                                value={
                                  invoiceRefundDraft.date
                                }
                                onChange={event =>
                                  setInvoiceRefundDraft(
                                    current => ({
                                      ...current,
                                      date:
                                        event.target.value,
                                    })
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>
                                Mode de remboursement
                              </span>

                              <select
                                value={
                                  invoiceRefundDraft.method
                                }
                                onChange={event =>
                                  setInvoiceRefundDraft(
                                    current => ({
                                      ...current,
                                      method:
                                        event.target.value,
                                    })
                                  )
                                }
                              >
                                <option value="Virement">
                                  Virement
                                </option>

                                <option value="Carte bancaire">
                                  Carte bancaire
                                </option>

                                <option value="Chèque">
                                  Chèque
                                </option>

                                <option value="Espèces">
                                  Espèces
                                </option>

                                <option value="Autre">
                                  Autre
                                </option>
                              </select>
                            </label>

                            <label>
                              <span>Référence</span>

                              <input
                                type="text"
                                placeholder="Optionnel"
                                value={
                                  invoiceRefundDraft.reference
                                }
                                onChange={event =>
                                  setInvoiceRefundDraft(
                                    current => ({
                                      ...current,
                                      reference:
                                        event.target.value,
                                    })
                                  )
                                }
                              />
                            </label>
                          </div>

                          <label className="crm-invoice-payment-note">
                            <span>Note</span>

                            <textarea
                              placeholder="Optionnel"
                              value={
                                invoiceRefundDraft.note
                              }
                              onChange={event =>
                                setInvoiceRefundDraft(
                                  current => ({
                                    ...current,
                                    note:
                                      event.target.value,
                                  })
                                )
                              }
                            />
                          </label>

                          <button
                            type="button"
                            className="crm-commercial-action-btn"
                            disabled={invoiceRefundSaving}
                            onClick={saveInvoiceRefund}
                          >
                            {invoiceRefundSaving
                              ? 'Enregistrement…'
                              : 'Enregistrer le remboursement'}
                          </button>
                        </section>
                      )}

                      <section className="crm-invoice-payment-history">
                        <div className="crm-invoice-payment-history-title">
                          <strong>
                            Historique des paiements
                          </strong>

                          <span>
                            {
                              (
                                invoicePaymentsById[
                                  String(
                                    invoicePaymentModal.id
                                  )
                                ] || []
                              ).length
                            }{' '}
                            versement(s)
                          </span>
                        </div>

                        {(
                          invoicePaymentsById[
                            String(invoicePaymentModal.id)
                          ] || []
                        ).map(payment => (
                          <div
                            key={payment.id}
                            className="crm-invoice-payment-row"
                          >
                            <div>
                              <strong>
                                {money(payment.montant)}
                              </strong>

                              <span>
                                {payment.date_paiement}

                                {payment.mode_paiement
                                  ? ` · ${payment.mode_paiement}`
                                  : ''}
                              </span>

                              {payment.reference && (
                                <small>
                                  Réf. {payment.reference}
                                </small>
                              )}

                              {payment.note && (
                                <small>
                                  {payment.note}
                                </small>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={
                                invoicePaymentDeleting ===
                                payment.id
                              }
                              onClick={() =>
                                removeInvoicePayment(payment)
                              }
                            >
                              {invoicePaymentDeleting ===
                              payment.id
                                ? 'Suppression…'
                                : 'Supprimer'}
                            </button>
                          </div>
                        ))}

                        {!(
                          invoicePaymentsById[
                            String(invoicePaymentModal.id)
                          ] || []
                        ).length && (
                          <div className="crm-invoice-payment-empty">
                            Aucun paiement enregistré.
                          </div>
                        )}
                      </section>

                      <section className="crm-invoice-payment-history">
                        <div className="crm-invoice-payment-history-title">
                          <strong>
                            Historique des remboursements
                          </strong>

                          <span>
                            {
                              (
                                invoiceRefundsById[
                                  String(
                                    invoicePaymentModal.id
                                  )
                                ] || []
                              ).length
                            }{' '}
                            remboursement(s)
                          </span>
                        </div>

                        {(
                          invoiceRefundsById[
                            String(invoicePaymentModal.id)
                          ] || []
                        ).map(refund => (
                          <div
                            key={refund.id}
                            className="crm-invoice-payment-row"
                          >
                            <div>
                              <strong>
                                - {money(refund.montant)}
                              </strong>

                              <span>
                                {refund.date_remboursement}

                                {refund.mode_remboursement
                                  ? ` · ${refund.mode_remboursement}`
                                  : ''}
                              </span>

                              {refund.reference && (
                                <small>
                                  Réf. {refund.reference}
                                </small>
                              )}

                              {refund.note && (
                                <small>
                                  {refund.note}
                                </small>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={
                                invoiceRefundDeleting ===
                                refund.id
                              }
                              onClick={() =>
                                removeInvoiceRefund(refund)
                              }
                            >
                              {invoiceRefundDeleting ===
                              refund.id
                                ? 'Suppression…'
                                : 'Supprimer'}
                            </button>
                          </div>
                        ))}

                        {!(
                          invoiceRefundsById[
                            String(invoicePaymentModal.id)
                          ] || []
                        ).length && (
                          <div className="crm-invoice-payment-empty">
                            Aucun remboursement enregistré.
                          </div>
                        )}
                      </section>
                    </>
                  )}
                </div>
              </div>
            )}

            {creditNoteEditor && (
              <div
                className="crm-v4-doc-backdrop"
                onMouseDown={event => {
                  if (
                    event.target ===
                    event.currentTarget
                  ) {
                    setCreditNoteEditor(null)
                  }
                }}
              >
                <div className="crm-v4-doc-sheet crm-quote-editor">
                  <header>
                    <div>
                      <small>
                        {creditNoteEditor.creditNote?.statut === 'draft'
                          ? 'AVOIR · BROUILLON'
                          : creditNoteEditor.creditNote?.statut === 'sent'
                            ? 'AVOIR · ENVOYÉ'
                            : creditNoteEditor.creditNote?.statut === 'refunded'
                              ? 'AVOIR · REMBOURSÉ'
                              : creditNoteEditor.creditNote?.statut === 'cancelled'
                                ? 'AVOIR · ANNULÉ'
                                : 'AVOIR · ÉMIS'}
                      </small>

                      <h2>
                        {creditNoteEditor
                          .creditNote
                          ?.numero ||
                          'Avoir'}
                      </h2>

                      <span className="crm-quote-editor-state">
                        {creditNoteEditor
                          .creditNote
                          ?.numero
                          ? `${
                              creditNoteEditor
                                .creditNote
                                .numero
                            } · émis le ${
                              creditNoteEditor
                                .creditNote
                                .date_emission ||
                              '-'
                            }`
                          : 'Non émis · aucun numéro définitif'}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="crm-v5-close"
                      onClick={() =>
                        setCreditNoteEditor(null)
                      }
                      aria-label="Fermer"
                    >
                      ×
                    </button>
                  </header>

                  <div className="crm-v4-doc-parties">
                    <div>
                      <small>
                        ÉMETTEUR
                      </small>

                      <strong>
                        {creditNoteEditor
                          .creditNote
                          ?.vendeur_snapshot
                          ?.raison_sociale ||
                          creditNoteEditor
                            .creditNote
                            ?.vendeur_snapshot
                            ?.nom_commercial ||
                          '-'}
                      </strong>

                      <span>
                        {[
                          creditNoteEditor
                            .creditNote
                            ?.vendeur_snapshot
                            ?.adresse_ligne1,

                          creditNoteEditor
                            .creditNote
                            ?.vendeur_snapshot
                            ?.code_postal,

                          creditNoteEditor
                            .creditNote
                            ?.vendeur_snapshot
                            ?.ville,
                        ]
                          .filter(Boolean)
                          .join(' · ') ||
                          'Adresse non renseignée'}
                      </span>
                    </div>

                    <div>
                      <small>
                        CLIENT
                      </small>

                      <strong>
                        {[
                          creditNoteEditor
                            .creditNote
                            ?.client_snapshot
                            ?.prenom,

                          creditNoteEditor
                            .creditNote
                            ?.client_snapshot
                            ?.nom,
                        ]
                          .filter(Boolean)
                          .join(' ') ||
                          '-'}
                      </strong>

                      <span>
                        {creditNoteEditor
                          .creditNote
                          ?.client_snapshot
                          ?.email ||
                          'Email non renseigné'}
                      </span>
                    </div>
                  </div>

                  <div className="crm-v4-doc-notes">
                    <strong>
                      Facture d’origine
                    </strong>

                    <div>
                      {(() => {
                        const sourceInvoice =
                          s.invoices.find(
                            invoice =>
                              invoice.id ===
                              creditNoteEditor
                                .creditNote
                                ?.facture_id
                          )

                        return (
                          sourceInvoice?.number ||
                          `Facture ${
                            creditNoteEditor
                              .creditNote
                              ?.facture_id ||
                            '-'
                          }`
                        )
                      })()}
                    </div>
                  </div>

                  <div className="crm-v4-doc-notes">
                    <label>
                      <strong>
                        Motif de l’avoir
                      </strong>

                      <input
                        value={
                          creditNoteEditor
                            .creditNote
                            ?.motif ||
                          ''
                        }
                        disabled={
                          creditNoteEditor
                            .creditNote
                            ?.statut !==
                          'draft'
                        }
                        placeholder="Ex. annulation partielle, remise commerciale…"
                        onChange={event =>
                          updateCreditNoteReason(
                            event.target.value
                          )
                        }
                      />
                    </label>
                  </div>

                  <div className="crm-quote-editor-lines">
                    <div className="crm-quote-editor-lines-head">
                      <div>
                        <strong>
                          Lignes de l’avoir
                        </strong>

                        <small>
                          Conservez uniquement les éléments à créditer.
                        </small>
                      </div>

                      {creditNoteEditor
                        .creditNote
                        ?.statut ===
                        'draft' && (
                        <button
                          type="button"
                          className="crm-commercial-action-btn is-secondary"
                          onClick={
                            addCreditNoteEditorLine
                          }
                        >
                          + Ajouter une ligne
                        </button>
                      )}
                    </div>

                    {creditNoteEditor.lines.map(
                      (line, index) => {
                        const locked =
                          creditNoteEditor
                            .creditNote
                            ?.statut !==
                          'draft'

                        const franchiseBase =
                          creditNoteEditor
                            .creditNote
                            ?.vendeur_snapshot
                            ?.regime_tva ===
                          'franchise_base'

                        return (
                          <div
                            className="crm-quote-editor-line"
                            key={
                              line.id ||
                              `credit-note-line-${index}`
                            }
                          >
                            <label className="is-description">
                              <span>
                                Description
                              </span>

                              <input
                                value={
                                  line.description ||
                                  ''
                                }
                                disabled={locked}
                                onChange={event =>
                                  updateCreditNoteEditorLine(
                                    index,
                                    'description',
                                    event.target.value
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>Qté</span>

                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={
                                  line.quantite
                                }
                                disabled={locked}
                                onChange={event =>
                                  updateCreditNoteEditorLine(
                                    index,
                                    'quantite',
                                    event.target.value
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>Unité</span>

                              <input
                                value={
                                  line.unite ||
                                  ''
                                }
                                disabled={locked}
                                placeholder="heure, jour…"
                                onChange={event =>
                                  updateCreditNoteEditorLine(
                                    index,
                                    'unite',
                                    event.target.value
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>
                                Prix HT
                              </span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  line.prix_unitaire_ht
                                }
                                disabled={locked}
                                onChange={event =>
                                  updateCreditNoteEditorLine(
                                    index,
                                    'prix_unitaire_ht',
                                    event.target.value
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>TVA %</span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  franchiseBase
                                    ? '0'
                                    : line.taux_tva
                                }
                                disabled={
                                  locked ||
                                  franchiseBase
                                }
                                onChange={event =>
                                  updateCreditNoteEditorLine(
                                    index,
                                    'taux_tva',
                                    event.target.value
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>
                                Remise HT
                              </span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  line.remise_ht ||
                                  0
                                }
                                disabled={locked}
                                onChange={event =>
                                  updateCreditNoteEditorLine(
                                    index,
                                    'remise_ht',
                                    event.target.value
                                  )
                                }
                              />
                            </label>

                            {!locked &&
                              creditNoteEditor
                                .lines
                                .length > 1 && (
                                <button
                                  type="button"
                                  className="crm-quote-editor-remove"
                                  onClick={() =>
                                    removeCreditNoteEditorLine(
                                      index
                                    )
                                  }
                                  aria-label="Supprimer la ligne"
                                >
                                  ×
                                </button>
                              )}
                          </div>
                        )
                      }
                    )}
                  </div>

                  <div className="crm-quote-editor-totals">
                    <div>
                      <span>
                        Total HT enregistré
                      </span>

                      <strong>
                        - {money(
                          creditNoteEditor
                            .creditNote
                            ?.montant_ht
                        )}
                      </strong>
                    </div>

                    <div>
                      <span>
                        TVA enregistrée
                      </span>

                      <strong>
                        - {money(
                          creditNoteEditor
                            .creditNote
                            ?.total_tva
                        )}
                      </strong>
                    </div>

                    <div className="total">
                      <span>
                        Total TTC de l’avoir
                      </span>

                      <strong>
                        - {money(
                          creditNoteEditor
                            .creditNote
                            ?.montant_ttc
                        )}
                      </strong>
                    </div>

                    <small>
                      Les totaux sont recalculés à l’enregistrement.
                    </small>
                  </div>

                  <div className="crm-quote-editor-footer-actions">
                    <button
                      type="button"
                      className="crm-commercial-action-btn is-secondary"
                      onClick={() =>
                        setCreditNoteEditor(null)
                      }
                    >
                      Fermer
                    </button>

                    {creditNoteEditor
                      .creditNote
                      ?.statut ===
                      'draft' && (
                      <>
                        <button
                          type="button"
                          className="crm-commercial-action-btn is-secondary"
                          disabled={
                            creditNoteEditorLoading ||
                            creditNoteIssuing
                          }
                          onClick={
                            saveCurrentCreditNoteDraft
                          }
                        >
                          {creditNoteEditorLoading
                            ? 'Enregistrement…'
                            : 'Enregistrer'}
                        </button>

                        {!creditNoteEditor
                          .creditNote
                          ?.numero && (
                          <button
                            type="button"
                            className="crm-commercial-action-btn"
                            disabled={
                              creditNoteIssuing ||
                              creditNoteEditorLoading
                            }
                            onClick={
                              issueCurrentCreditNote
                            }
                          >
                            {creditNoteIssuing
                              ? 'Émission…'
                              : 'Émettre l’avoir'}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}


            {invoiceEditor && (
              <div
                className="crm-v4-doc-backdrop"
                onMouseDown={event => {
                  if (
                    event.target ===
                    event.currentTarget
                  ) {
                    setInvoiceEditor(null)
                  }
                }}
              >
                <div className="crm-v4-doc-sheet crm-quote-editor">
                  <header>
                    <div>
                      <small>
                        {invoiceEditor.invoice?.statut === 'draft'
                          ? 'FACTURE · BROUILLON'
                          : invoiceEditor.invoice?.statut === 'paid'
                            ? 'FACTURE · PAYÉE'
                            : invoiceEditor.invoice?.statut === 'late'
                              ? 'FACTURE · EN RETARD'
                              : invoiceEditor.invoice?.statut === 'cancelled'
                                ? 'FACTURE · ANNULÉE'
                                : 'FACTURE · ÉMISE'}
                      </small>

                      <h2>
                        {invoiceEditor.invoice
                          ?.libelle ||
                          'Facture'}
                      </h2>

                      <span className="crm-quote-editor-state">
                        {invoiceEditor.invoice
                          ?.numero
                          ? `${
                              invoiceEditor
                                .invoice
                                .numero
                            } · émise le ${
                              invoiceEditor
                                .invoice
                                .date_emission ||
                              '-'
                            }`
                          : 'Non émise · aucun numéro définitif'}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="crm-v5-close"
                      onClick={() =>
                        setInvoiceEditor(null)
                      }
                      aria-label="Fermer"
                    >
                      ×
                    </button>
                  </header>

                  <div className="crm-v4-doc-parties">
                    <div>
                      <small>
                        ÉMETTEUR
                      </small>

                      <strong>
                        {invoiceEditor.invoice
                          ?.vendeur_snapshot
                          ?.raison_sociale ||
                          invoiceEditor.invoice
                            ?.vendeur_snapshot
                            ?.nom_commercial ||
                          '-'}
                      </strong>

                      <span>
                        {[
                          invoiceEditor.invoice
                            ?.vendeur_snapshot
                            ?.adresse_ligne1,

                          invoiceEditor.invoice
                            ?.vendeur_snapshot
                            ?.code_postal,

                          invoiceEditor.invoice
                            ?.vendeur_snapshot
                            ?.ville,
                        ]
                          .filter(Boolean)
                          .join(' · ') ||
                          'Adresse non renseignée'}
                      </span>
                    </div>

                    <div>
                      <small>
                        CLIENT
                      </small>

                      <strong>
                        {[
                          invoiceEditor.invoice
                            ?.client_snapshot
                            ?.prenom,

                          invoiceEditor.invoice
                            ?.client_snapshot
                            ?.nom,
                        ]
                          .filter(Boolean)
                          .join(' ') ||
                          '-'}
                      </strong>

                      <span>
                        {invoiceEditor.invoice
                          ?.client_snapshot
                          ?.email ||
                          'Email non renseigné'}
                      </span>
                    </div>
                  </div>

                  <div className="crm-quote-editor-lines">
                    <div className="crm-quote-editor-lines-head">
                      <div>
                        <strong>
                          Lignes de la facture
                        </strong>

                        <small>
                          Les totaux sont recalculés automatiquement.
                        </small>
                      </div>

                      {invoiceEditor.invoice
                        ?.statut ===
                        'draft' && (
                        <button
                          type="button"
                          className="crm-commercial-action-btn is-secondary"
                          onClick={
                            addInvoiceEditorLine
                          }
                        >
                          + Ajouter une ligne
                        </button>
                      )}
                    </div>

                    {invoiceEditor.lines.map(
                      (line, index) => {
                        const locked =
                          invoiceEditor.invoice
                            ?.statut !==
                          'draft'

                        const franchiseBase =
                          invoiceEditor.invoice
                            ?.vendeur_snapshot
                            ?.regime_tva ===
                          'franchise_base'

                        return (
                          <div
                            className="crm-quote-editor-line"
                            key={
                              line.id ||
                              `invoice-line-${index}`
                            }
                          >
                            <label className="is-description">
                              <span>Description</span>

                              <input
                                value={
                                  line.description ||
                                  ''
                                }
                                disabled={locked}
                                onChange={event =>
                                  updateInvoiceEditorLine(
                                    index,
                                    'description',
                                    event.target.value
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>Qté</span>

                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={line.quantite}
                                disabled={locked}
                                onChange={event =>
                                  updateInvoiceEditorLine(
                                    index,
                                    'quantite',
                                    event.target.value
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>Unité</span>

                              <input
                                value={
                                  line.unite ||
                                  ''
                                }
                                disabled={locked}
                                placeholder="heure, jour…"
                                onChange={event =>
                                  updateInvoiceEditorLine(
                                    index,
                                    'unite',
                                    event.target.value
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>Prix HT</span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  line.prix_unitaire_ht
                                }
                                disabled={locked}
                                onChange={event =>
                                  updateInvoiceEditorLine(
                                    index,
                                    'prix_unitaire_ht',
                                    event.target.value
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>TVA %</span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  franchiseBase
                                    ? '0'
                                    : line.taux_tva
                                }
                                disabled={
                                  locked ||
                                  franchiseBase
                                }
                                onChange={event =>
                                  updateInvoiceEditorLine(
                                    index,
                                    'taux_tva',
                                    event.target.value
                                  )
                                }
                              />
                            </label>

                            <label>
                              <span>Remise HT</span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  line.remise_ht ||
                                  0
                                }
                                disabled={locked}
                                onChange={event =>
                                  updateInvoiceEditorLine(
                                    index,
                                    'remise_ht',
                                    event.target.value
                                  )
                                }
                              />
                            </label>

                            {!locked &&
                              invoiceEditor.lines.length > 1 && (
                                <button
                                  type="button"
                                  className="crm-quote-editor-remove"
                                  onClick={() =>
                                    removeInvoiceEditorLine(
                                      index
                                    )
                                  }
                                  aria-label="Supprimer la ligne"
                                >
                                  ×
                                </button>
                              )}
                          </div>
                        )
                      }
                    )}
                  </div>

                  <div className="crm-quote-editor-totals">
                    <div className="crm-quote-general-discount">
                      <span>
                        Remise générale
                      </span>

                      <div className="crm-quote-general-discount-controls">
                        <select
                          value={
                            invoiceEditor
                              .generalDiscountType ||
                            ''
                          }
                          disabled={
                            invoiceEditor.invoice
                              ?.statut !==
                              'draft' ||
                            Boolean(
                              invoiceEditor.invoice
                                ?.locked_at
                            )
                          }
                          onChange={event => {
                            const type =
                              event.target.value

                            setInvoiceEditor(
                              current => ({
                                ...current,

                                generalDiscountType:
                                  type,

                                generalDiscountValue:
                                  type
                                    ? (
                                        current
                                          .generalDiscountValue ??
                                        '0'
                                      )
                                    : '0',
                              })
                            )
                          }}
                        >
                          <option value="">
                            Aucune
                          </option>

                          <option value="percent">
                            %
                          </option>

                          <option value="amount">
                            € HT
                          </option>
                        </select>

                        {invoiceEditor
                          .generalDiscountType && (
                          <input
                            type="number"
                            min="0"
                            max={
                              invoiceEditor
                                .generalDiscountType ===
                              'percent'
                                ? '100'
                                : undefined
                            }
                            step="0.01"
                            value={
                              invoiceEditor
                                .generalDiscountValue ??
                              ''
                            }
                            disabled={
                              invoiceEditor.invoice
                                ?.statut !==
                                'draft' ||
                              Boolean(
                                invoiceEditor.invoice
                                  ?.locked_at
                              )
                            }
                            onChange={event =>
                              setInvoiceEditor(
                                current => ({
                                  ...current,

                                  generalDiscountValue:
                                    event.target
                                      .value,
                                })
                              )
                            }
                          />
                        )}
                      </div>
                    </div>

                    <div>
                      <span>
                        Sous-total HT
                      </span>

                      <strong>
                        {money(
                          calculateQuoteEditorPricing(
                            invoiceEditor.lines,

                            invoiceEditor
                              .generalDiscountType,

                            invoiceEditor
                              .generalDiscountValue,

                            invoiceEditor.invoice
                              ?.vendeur_snapshot
                              ?.regime_tva ===
                              'franchise_base'
                          ).subtotalHT
                        )}
                      </strong>
                    </div>

                    {calculateQuoteEditorPricing(
                      invoiceEditor.lines,

                      invoiceEditor
                        .generalDiscountType,

                      invoiceEditor
                        .generalDiscountValue,

                      invoiceEditor.invoice
                        ?.vendeur_snapshot
                        ?.regime_tva ===
                        'franchise_base'
                    ).generalDiscountHT >
                      0 && (
                      <div>
                        <span>
                          Remise générale appliquée
                        </span>

                        <strong>
                          −
                          {money(
                            calculateQuoteEditorPricing(
                              invoiceEditor.lines,

                              invoiceEditor
                                .generalDiscountType,

                              invoiceEditor
                                .generalDiscountValue,

                              invoiceEditor.invoice
                                ?.vendeur_snapshot
                                ?.regime_tva ===
                                'franchise_base'
                            ).generalDiscountHT
                          )}
                        </strong>
                      </div>
                    )}

                    <div>
                      <span>
                        Total HT
                      </span>

                      <strong>
                        {money(
                          calculateQuoteEditorPricing(
                            invoiceEditor.lines,

                            invoiceEditor
                              .generalDiscountType,

                            invoiceEditor
                              .generalDiscountValue,

                            invoiceEditor.invoice
                              ?.vendeur_snapshot
                              ?.regime_tva ===
                              'franchise_base'
                          ).totalHT
                        )}
                      </strong>
                    </div>

                    <div>
                      <span>
                        TVA
                      </span>

                      <strong>
                        {money(
                          calculateQuoteEditorPricing(
                            invoiceEditor.lines,

                            invoiceEditor
                              .generalDiscountType,

                            invoiceEditor
                              .generalDiscountValue,

                            invoiceEditor.invoice
                              ?.vendeur_snapshot
                              ?.regime_tva ===
                              'franchise_base'
                          ).totalVAT
                        )}
                      </strong>
                    </div>

                    <div className="total">
                      <span>
                        Total TTC
                      </span>

                      <strong>
                        {money(
                          calculateQuoteEditorPricing(
                            invoiceEditor.lines,

                            invoiceEditor
                              .generalDiscountType,

                            invoiceEditor
                              .generalDiscountValue,

                            invoiceEditor.invoice
                              ?.vendeur_snapshot
                              ?.regime_tva ===
                              'franchise_base'
                          ).totalTTC
                        )}
                      </strong>
                    </div>
                  </div>

                  {!!invoiceEditor.invoice
                    ?.mentions_snapshot
                    ?.length && (
                    <div className="crm-v4-doc-notes">
                      {invoiceEditor.invoice
                        .mentions_snapshot
                        .map(
                          (
                            mention,
                            index
                          ) => (
                            <div
                              key={`${mention}-${index}`}
                            >
                              {mention}
                            </div>
                          )
                        )}
                    </div>
                  )}

                  <div className="crm-quote-editor-footer-actions">
                    <button
                      type="button"
                      className="crm-commercial-action-btn is-secondary"
                      onClick={() =>
                        setInvoiceEditor(null)
                      }
                    >
                      Fermer
                    </button>

                    {invoiceEditor.invoice
                      ?.statut ===
                      'draft' && (
                      <>
                        <button
                          type="button"
                          className="crm-commercial-action-btn is-secondary"
                          disabled={
                            invoiceEditorSaving ||
                            invoiceIssuing
                          }
                          onClick={
                            saveCurrentInvoiceDraft
                          }
                        >
                          {invoiceEditorSaving
                            ? 'Enregistrement…'
                            : 'Enregistrer'}
                        </button>

                        {!invoiceEditor.invoice
                          ?.numero && (
                          <button
                            type="button"
                            className="crm-commercial-action-btn"
                            disabled={
                              invoiceIssuing ||
                              invoiceEditorSaving
                            }
                            onClick={
                              issueCurrentInvoice
                            }
                          >
                            {invoiceIssuing
                              ? 'Émission…'
                              : 'Émettre la facture'}
                          </button>
                        )}
                      </>
                    )}

                    {invoiceEditor.invoice
                      ?.numero && (
                      <button
                        type="button"
                        className="crm-commercial-action-btn is-secondary"
                        disabled={
                          invoicePdfDownloading ||
                          invoiceIssuing ||
                          invoiceEditorSaving
                        }
                        onClick={
                          downloadCurrentInvoicePdf
                        }
                      >
                        {invoicePdfDownloading
                          ? 'Génération du PDF…'
                          : 'Télécharger le PDF'}
                      </button>
                    )}
                  </div>

                </div>
              </div>
            )}

            {invoicePdfPreview && (
              <div
                className="crm-pdf-preview-overlay"
                role="dialog"
                aria-modal="true"
                aria-label={`Aperçu de la facture ${invoicePdfPreview.number || ''}`}
                onClick={() => { URL.revokeObjectURL(invoicePdfPreview.url); setInvoicePdfPreview(null) }}
              >
                <div className="crm-pdf-preview-modal" onClick={event => event.stopPropagation()}>
                  <div className="crm-pdf-preview-head">
                    <div><small>APERÇU DE LA FACTURE</small><strong>{invoicePdfPreview.number}</strong></div>
                    <button type="button" aria-label="Fermer l’aperçu" onClick={() => { URL.revokeObjectURL(invoicePdfPreview.url); setInvoicePdfPreview(null) }}>×</button>
                  </div>
                  <div className="crm-pdf-preview-body">
                    <iframe src={invoicePdfPreview.url} title={`Aperçu de la facture ${invoicePdfPreview.number || ''}`} />
                  </div>
                </div>
              </div>
            )}

            {quotePdfPreview && (
              <div
                className="crm-pdf-preview-overlay"
                role="dialog"
                aria-modal="true"
                aria-label={`Aperçu du devis ${quotePdfPreview.number || ''}`}
                onClick={() => {
                  URL.revokeObjectURL(
                    quotePdfPreview.url
                  )

                  setQuotePdfPreview(
                    null
                  )
                }}
              >
                <div
                  className="crm-pdf-preview-modal"
                  onClick={event =>
                    event.stopPropagation()
                  }
                >
                  <div className="crm-pdf-preview-head">
                    <div>
                      <small>
                        APERÇU DU DEVIS
                      </small>

                      <strong>
                        {quotePdfPreview.number}
                      </strong>
                    </div>

                    <button
                      type="button"
                      aria-label="Fermer l’aperçu"
                      onClick={() => {
                        URL.revokeObjectURL(
                          quotePdfPreview.url
                        )

                        setQuotePdfPreview(
                          null
                        )
                      }}
                    >
                      ×
                    </button>
                  </div>

                  <div className="crm-pdf-preview-body">
                    <iframe
                      src={quotePdfPreview.url}
                      title={`Aperçu du devis ${quotePdfPreview.number || ''}`}
                    />
                  </div>
                </div>
              </div>
            )}

            {quoteEditor && (
              <div
                className="crm-v4-doc-backdrop"
                onMouseDown={event => {
                  if (
                    event.target ===
                    event.currentTarget
                  ) {
                    setQuoteEditor(null)
                  }
                }}
              >
                <div className={`crm-v4-doc-sheet crm-quote-editor${
                  quotePreviewOnly
                    ? ' is-preview'
                    : ''
                }`}>
                  <header>
                    <div>
                      <small>
                        DEVIS · BROUILLON
                      </small>

                      <h2>
                        {quoteEditor.quote
                          ?.libelle ||
                          'Devis'}
                      </h2>

                      <span className="crm-quote-editor-state">
                        {quoteEditor.quote?.numero
                          ? `${quoteEditor.quote.numero} · émis le ${
                              quoteEditor.quote.date_emission ||
                              '-'
                            }`
                          : 'Non émis · aucun numéro définitif'}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="crm-v5-close"
                      onClick={() =>
                        setQuoteEditor(null)
                      }
                      aria-label="Fermer"
                    >
                      ×
                    </button>
                  </header>


                  <div className="crm-v4-doc-parties">
                    <div>
                      <small>
                        ÉMETTEUR
                      </small>

                      <strong>
                        {quoteEditor.quote
                          ?.vendeur_snapshot
                          ?.raison_sociale ||
                          quoteEditor.quote
                            ?.vendeur_snapshot
                            ?.nom_commercial ||
                          '-'}
                      </strong>

                      <span>
                        {[
                          quoteEditor.quote
                            ?.vendeur_snapshot
                            ?.adresse_ligne1,

                          quoteEditor.quote
                            ?.vendeur_snapshot
                            ?.code_postal,

                          quoteEditor.quote
                            ?.vendeur_snapshot
                            ?.ville,
                        ]
                          .filter(Boolean)
                          .join(' · ') ||
                          'Adresse non renseignée'}
                      </span>

                      <span>
                        {quoteEditor.quote
                          ?.vendeur_snapshot
                          ?.siret
                          ? `SIRET ${quoteEditor.quote.vendeur_snapshot.siret}`
                          : 'SIRET non renseigné'}
                      </span>
                    </div>


                    <div>
                      <small>
                        CLIENT
                      </small>

                      <strong>
                        {[
                          quoteEditor.quote
                            ?.client_snapshot
                            ?.prenom,

                          quoteEditor.quote
                            ?.client_snapshot
                            ?.nom,
                        ]
                          .filter(Boolean)
                          .join(' ') ||
                          '-'}
                      </strong>

                      <span>
                        {quoteEditor.quote
                          ?.client_snapshot
                          ?.email ||
                          'Email non renseigné'}
                      </span>

                      <span>
                        {quoteEditor.quote
                          ?.client_snapshot
                          ?.telephone ||
                          'Téléphone non renseigné'}
                      </span>
                    </div>
                  </div>


                  {quoteEditor.quote
                    ?.statut ===
                    'draft' &&
                    !quoteEditor.quote
                      ?.locked_at && (
                    <div className="crm-quote-mission-picker">
                      <div className="crm-quote-mission-picker-head">
                        <div>
                          <strong>
                            Prestations de l'opportunité
                          </strong>

                          <small>
                            Sélectionne les prestations à inclure dans ce devis.
                          </small>
                        </div>

                        <button
                          type="button"
                          className="crm-quote-mission-picker-toggle"
                          disabled={
                            quoteMissionSaving
                          }
                          onClick={() =>
                            setQuoteMissionPickerOpen(
                              current =>
                                !current
                            )
                          }
                        >
                          {
                            quoteMissionCatalogIds()
                              .length
                          }{' '}
                          sélectionnée(s)
                          <span aria-hidden="true">
                            {quoteMissionPickerOpen
                              ? ' ↑'
                              : ' ↓'}
                          </span>
                        </button>
                      </div>

                      {quoteMissionCatalogIds()
                        .length > 0 && (
                        <div className="crm-quote-mission-tags">
                          {quoteMissionCatalogIds()
                            .map(catalogId => {
                              const mission =
                                missionsForRecord(
                                  rec
                                ).find(
                                  line =>
                                    Number(
                                      line.catalogId
                                    ) ===
                                    Number(
                                      catalogId
                                    )
                                )

                              const product =
                                s.catalog.find(
                                  item =>
                                    Number(
                                      item.id
                                    ) ===
                                    Number(
                                      catalogId
                                    )
                                )

                              const label =
                                String(
                                  mission
                                    ?.reference ||
                                  product
                                    ?.reference ||
                                  product?.name ||
                                  catalogId
                                )
                                  .trim()
                                  .toUpperCase()

                              return (
                                <button
                                  type="button"
                                  key={
                                    catalogId
                                  }
                                  className="crm-quote-mission-tag"
                                  disabled={
                                    quoteMissionSaving
                                  }
                                  onClick={() =>
                                    setQuoteMissionSelection(
                                      catalogId,
                                      false
                                    )
                                  }
                                >
                                  <span>
                                    {label}
                                  </span>

                                  <span aria-hidden="true">
                                    ×
                                  </span>
                                </button>
                              )
                            })}
                        </div>
                      )}

                      {quoteMissionPickerOpen && (
                        <div className="crm-quote-mission-dropdown">
                          <div className="crm-quote-mission-search">
                            <input
                              type="search"
                              value={
                                quoteMissionSearch
                              }
                              placeholder="Rechercher une prestation…"
                              onChange={event =>
                                setQuoteMissionSearch(
                                  event.target.value
                                )
                              }
                            />
                          </div>

                          <div className="crm-quote-mission-list">
                            {s.catalog
                              
                              .filter(product => {
                                const query =
                                  quoteMissionSearch
                                    .trim()
                                    .toLowerCase()

                                if (!query) {
                                  return true
                                }

                                return [
                                  product.reference,
                                  product.name,
                                  product.description,
                                ]
                                  .filter(Boolean)
                                  .join(' ')
                                  .toLowerCase()
                                  .includes(query)
                              })
                              .map(product => {
                                const selected =
                                  quoteMissionCatalogIds()
                                    .includes(
                                      Number(
                                        product.id
                                      )
                                    )

                                const hasReference =
                                  Boolean(
                                    String(
                                      product.reference ||
                                      ''
                                    ).trim()
                                  )

                                return (
                                  <label
                                    key={
                                      product.id
                                    }
                                    className={`crm-quote-mission-option${
                                      selected
                                        ? ' is-selected'
                                        : ''
                                    }${
                                      !hasReference
                                        ? ' is-disabled'
                                        : ''
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={
                                        selected
                                      }
                                      disabled={
                                        quoteMissionSaving ||
                                        !hasReference
                                      }
                                      onChange={
                                        event =>
                                          setQuoteMissionSelection(
                                            product.id,
                                            event
                                              .target
                                              .checked,
                                            product
                                          )
                                      }
                                    />

                                    <span className="crm-quote-mission-option-reference">
                                      {product.reference ||
                                        '-'}
                                    </span>

                                    <span className="crm-quote-mission-option-copy">
                                      <strong>
                                        {product.name}
                                      </strong>

                                      {product.description && (
                                        <small>
                                          {
                                            product.description
                                          }
                                        </small>
                                      )}
                                    </span>
                                  </label>
                                )
                              })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="crm-quote-editor-lines">
                    <div className="crm-quote-editor-lines-head">
                      <div>
                        <strong>
                          Lignes du devis
                        </strong>

                        <small>
                          Les montants se recalculent automatiquement.
                        </small>
                      </div>

                      {quoteEditor.quote
                        ?.statut ===
                        'draft' && (
                        <button
                          type="button"
                          className="crm-commercial-action-btn is-secondary"
                          onClick={
                            addQuoteEditorLine
                          }
                        >
                          + Ajouter une ligne
                        </button>
                      )}
                    </div>


                    {quoteEditor.lines.map(
                      (line, index) => {
                        const locked =
                          quoteEditor.quote
                            ?.statut !==
                            'draft' ||
                          Boolean(
                            quoteEditor.quote
                              ?.locked_at
                          )

                        const franchiseBase =
                          quoteEditor.quote
                            ?.vendeur_snapshot
                            ?.regime_tva ===
                          'franchise_base'

                        return (
                          <div
                            className="crm-quote-editor-line"
                            key={
                              line.id ||
                              `line-${index}`
                            }
                          >
                            <label className="is-description">
                              <span>
                                Description
                              </span>

                              <input
                                value={
                                  line.description ||
                                  ''
                                }
                                disabled={
                                  locked
                                }
                                onChange={event =>
                                  updateQuoteEditorLine(
                                    index,
                                    'description',
                                    event.target.value
                                  )
                                }
                              />
                            </label>


                            <label>
                              <span>
                                Qté
                              </span>

                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                value={
                                  line.quantite
                                }
                                disabled={
                                  locked
                                }
                                onChange={event =>
                                  updateQuoteEditorLine(
                                    index,
                                    'quantite',
                                    event.target.value
                                  )
                                }
                              />
                            </label>


                            <label>
                              <span>
                                Unité
                              </span>

                              <input
                                value={
                                  line.unite ||
                                  ''
                                }
                                disabled={
                                  locked
                                }
                                placeholder="heure, jour…"
                                onChange={event =>
                                  updateQuoteEditorLine(
                                    index,
                                    'unite',
                                    event.target.value
                                  )
                                }
                              />
                            </label>


                            <label>
                              <span>
                                Prix HT
                              </span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  line.prix_unitaire_ht
                                }
                                disabled={
                                  locked
                                }
                                onChange={event =>
                                  updateQuoteEditorLine(
                                    index,
                                    'prix_unitaire_ht',
                                    event.target.value
                                  )
                                }
                              />
                            </label>


                            <label>
                              <span>
                                TVA %
                              </span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  franchiseBase
                                    ? '0'
                                    : line.taux_tva
                                }
                                disabled={
                                  locked ||
                                  franchiseBase
                                }
                                onChange={event =>
                                  updateQuoteEditorLine(
                                    index,
                                    'taux_tva',
                                    event.target.value
                                  )
                                }
                              />
                            </label>


                            <label>
                              <span>
                                Remise HT
                              </span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  line.remise_ht
                                }
                                disabled={
                                  locked
                                }
                                onChange={event =>
                                  updateQuoteEditorLine(
                                    index,
                                    'remise_ht',
                                    event.target.value
                                  )
                                }
                              />
                            </label>


                            {!locked && (
                                <button
                                  type="button"
                                  className="crm-quote-editor-remove"
                                  onClick={() =>
                                    removeQuoteEditorLine(
                                      index
                                    )
                                  }
                                  aria-label="Supprimer la ligne"
                                >
                                  ×
                                </button>
                              )}
                          </div>
                        )
                      }
                    )}
                  </div>


                  <div className="crm-quote-editor-totals">
                    <div className="crm-quote-general-discount">
                      <span>
                        Remise générale
                      </span>

                      <div className="crm-quote-general-discount-controls">
                        <select
                          value={
                            quoteEditor
                              .generalDiscountType ||
                            ''
                          }
                          disabled={
                            quoteEditor.quote
                              ?.statut !==
                              'draft' ||
                            Boolean(
                              quoteEditor.quote
                                ?.locked_at
                            )
                          }
                          onChange={event => {
                            const type =
                              event.target.value

                            setQuoteEditor(
                              current => ({
                                ...current,
                                generalDiscountType:
                                  type,
                                generalDiscountValue:
                                  type
                                    ? (
                                        current
                                          .generalDiscountValue ??
                                        '0'
                                      )
                                    : '0',
                              })
                            )
                          }}
                        >
                          <option value="">
                            Aucune
                          </option>

                          <option value="percent">
                            %
                          </option>

                          <option value="amount">
                            € HT
                          </option>
                        </select>

                        {quoteEditor
                          .generalDiscountType && (
                          <input
                            type="number"
                            min="0"
                            max={
                              quoteEditor
                                .generalDiscountType ===
                              'percent'
                                ? '100'
                                : undefined
                            }
                            step="0.01"
                            value={
                              quoteEditor
                                .generalDiscountValue ??
                              ''
                            }
                            disabled={
                              quoteEditor.quote
                                ?.statut !==
                                'draft' ||
                              Boolean(
                                quoteEditor.quote
                                  ?.locked_at
                              )
                            }
                            onChange={event =>
                              setQuoteEditor(
                                current => ({
                                  ...current,
                                  generalDiscountValue:
                                    event.target
                                      .value,
                                })
                              )
                            }
                          />
                        )}
                      </div>
                    </div>

                    <div>
                      <span>
                        Sous-total HT
                      </span>

                      <strong>
                        {money(
                          calculateQuoteEditorPricing(
                            quoteEditor.lines,
                            quoteEditor
                              .generalDiscountType,
                            quoteEditor
                              .generalDiscountValue,
                            quoteEditor.quote
                              ?.vendeur_snapshot
                              ?.regime_tva ===
                              'franchise_base'
                          ).subtotalHT
                        )}
                      </strong>
                    </div>

                    {calculateQuoteEditorPricing(
                      quoteEditor.lines,
                      quoteEditor
                        .generalDiscountType,
                      quoteEditor
                        .generalDiscountValue,
                      quoteEditor.quote
                        ?.vendeur_snapshot
                        ?.regime_tva ===
                        'franchise_base'
                    ).generalDiscountHT >
                      0 && (
                      <div>
                        <span>
                          Remise générale appliquée
                        </span>

                        <strong>
                          −
                          {money(
                            calculateQuoteEditorPricing(
                              quoteEditor.lines,
                              quoteEditor
                                .generalDiscountType,
                              quoteEditor
                                .generalDiscountValue,
                              quoteEditor.quote
                                ?.vendeur_snapshot
                                ?.regime_tva ===
                                'franchise_base'
                            ).generalDiscountHT
                          )}
                        </strong>
                      </div>
                    )}

                    <div>
                      <span>
                        Total HT
                      </span>

                      <strong>
                        {money(
                          calculateQuoteEditorPricing(
                            quoteEditor.lines,
                            quoteEditor
                              .generalDiscountType,
                            quoteEditor
                              .generalDiscountValue,
                            quoteEditor.quote
                              ?.vendeur_snapshot
                              ?.regime_tva ===
                              'franchise_base'
                          ).totalHT
                        )}
                      </strong>
                    </div>

                    <div>
                      <span>
                        TVA
                      </span>

                      <strong>
                        {money(
                          calculateQuoteEditorPricing(
                            quoteEditor.lines,
                            quoteEditor
                              .generalDiscountType,
                            quoteEditor
                              .generalDiscountValue,
                            quoteEditor.quote
                              ?.vendeur_snapshot
                              ?.regime_tva ===
                              'franchise_base'
                          ).totalVAT
                        )}
                      </strong>
                    </div>

                    <div className="total">
                      <span>
                        Total TTC
                      </span>

                      <strong>
                        {money(
                          calculateQuoteEditorPricing(
                            quoteEditor.lines,
                            quoteEditor
                              .generalDiscountType,
                            quoteEditor
                              .generalDiscountValue,
                            quoteEditor.quote
                              ?.vendeur_snapshot
                              ?.regime_tva ===
                              'franchise_base'
                          ).totalTTC
                        )}
                      </strong>
                    </div>
                  </div>


                  <div className="crm-quote-editor-conditions">
                    <label>
                      <span>
                        Conditions de paiement
                      </span>

                      <textarea
                        value={
                          quoteEditor
                            .conditions
                            ?.conditions_paiement ||
                          ''
                        }
                        disabled={
                          quoteEditor.quote
                            ?.statut !==
                            'draft'
                        }
                        onChange={event =>
                          updateQuoteEditorCondition(
                            'conditions_paiement',
                            event.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>
                        Mention escompte
                      </span>

                      <textarea
                        value={
                          quoteEditor
                            .conditions
                            ?.mention_escompte ||
                          ''
                        }
                        disabled={
                          quoteEditor.quote
                            ?.statut !==
                            'draft'
                        }
                        onChange={event =>
                          updateQuoteEditorCondition(
                            'mention_escompte',
                            event.target.value
                          )
                        }
                      />
                    </label>
                  </div>


                  {!!quoteEditor.quote
                    ?.mentions_snapshot
                    ?.length && (
                    <div className="crm-v4-doc-notes">
                      {quoteEditor.quote
                        .mentions_snapshot
                        .map(
                          (
                            mention,
                            index
                          ) => (
                            <div
                              key={
                                `${mention}-${index}`
                              }
                            >
                              {mention}
                            </div>
                          )
                        )}
                    </div>
                  )}


                  <div className="crm-quote-editor-footer-actions">
                    <button
                      type="button"
                      className="crm-commercial-action-btn is-secondary"
                      onClick={() =>
                        setQuoteEditor(null)
                      }
                    >
                      Fermer
                    </button>

                    {['draft', 'sent'].includes(
                      quoteEditor.quote?.statut
                    ) &&
                      !quoteEditor.quote
                        ?.locked_at && (
                        <>
                          <button
                            type="button"
                            className="crm-commercial-action-btn is-secondary"
                            disabled={
                              quoteEditorSaving ||
                              quoteIssuing
                            }
                            onClick={
                              saveCurrentQuoteDraft
                            }
                          >
                            {quoteEditorSaving
                              ? 'Enregistrement…'
                              : 'Enregistrer le brouillon'}
                          </button>

                          <button
                            type="button"
                            className="crm-commercial-action-btn"
                            disabled={
                              quoteIssuing ||
                              quoteEditorSaving
                            }
                            onClick={
                              issueCurrentQuote
                            }
                          >
                            {quoteIssuing
                              ? 'Émission…'
                              : 'Émettre le devis'}
                          </button>
                        </>
                      )}

                    {quoteEditor.quote
                      ?.numero && (
                        <button
                          type="button"
                          className="crm-commercial-action-btn is-secondary"
                          disabled={
                            quotePdfDownloading ||
                            quoteIssuing ||
                            quoteEditorSaving
                          }
                          onClick={
                            downloadCurrentQuotePdf
                          }
                        >
                          {quotePdfDownloading
                            ? 'Génération du PDF…'
                            : 'Télécharger le PDF'}
                        </button>
                      )}

                    {quoteEditor.quote
                      ?.locked_at && (
                        <span className="crm-quote-editor-issued">
                          Devis figé
                        </span>
                      )}
                  </div>
                </div>
              </div>
            )}


            {commercialTab === 'document' && (
              <div className="crm-commercial-document-template-tab">
                <div className="crm-commercial-document-toolbar">
                  <div className="crm-commercial-column-head">
                    <strong>
                      Documents commerciaux
                    </strong>

                    <span>
                      Centralise les documents liés à
                      cette affaire.
                    </span>
                  </div>

                  <button
                    type="button"
                    className="crm-commercial-action-btn"
                    onClick={() => {
                      setCommercialDocumentImportError('')
                      setCommercialDocumentImportOpen(true)
                    }}
                  >
                    + Importer
                  </button>
                </div>

                {commercialDocumentsError && (
                  <div className="crm-client-project-error">
                    {commercialDocumentsError}
                  </div>
                )}

                {commercialDocumentsLoading ? (
                  <div className="crm-commercial-empty">
                    Chargement des documents…
                  </div>
                ) : commercialDocuments.length ? (
                  <div className="crm-commercial-uploaded-list">
                    {commercialDocuments.map(
                      document => {
                        const isUploaded =
                          document.source_type ===
                          'uploaded'

                        const fileSize =
                          Number(
                            document.file_size || 0
                          )

                        const formattedSize =
                          fileSize > 0
                            ? fileSize >=
                              1024 * 1024
                              ? `${(
                                  fileSize /
                                  (1024 * 1024)
                                ).toFixed(1)} Mo`
                              : `${Math.ceil(
                                  fileSize / 1024
                                )} Ko`
                            : ''

                        return (
                          <article
                            key={document.id}
                            className="crm-commercial-uploaded-document"
                          >
                            <div className="crm-commercial-uploaded-document-main">
                              <div className="crm-commercial-uploaded-document-icon">
                                {isUploaded
                                  ? '↥'
                                  : '◇'}
                              </div>

                              <div>
                                <strong>
                                  {document.titre ||
                                    document.file_name ||
                                    'Document'}
                                </strong>

                                <span>
                                  {isUploaded
                                    ? 'Document importé'
                                    : 'Document HB+'}

                                  {document.document_type
                                    ? ` · ${commercialDocumentTypeLabel(
                                         document.document_type
                                       )}`
                                    : ''}

                                  {formattedSize
                                    ? ` · ${formattedSize}`
                                    : ''}
                                </span>

                                <small>
                                  {document.created_at
                                    ? new Date(
                                        document.created_at
                                      ).toLocaleString(
                                        'fr-FR'
                                      )
                                    : ''}
                                </small>

                                <small>
                                  État :{' '}
                                  <strong>
                                    {commercialDocumentVisibleStatus(
                                      document
                                    )}
                                  </strong>
                                </small>
                              </div>
                            </div>

                            {isUploaded ? (
                              <div className="crm-commercial-uploaded-document-actions">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openUploadedCommercialDocument(
                                      document
                                    )
                                  }
                                >
                                  Voir
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadUploadedCommercialDocument(
                                      document
                                    )
                                  }
                                >
                                  Télécharger
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    prepareUploadedCommercialDocumentEmail(
                                      document
                                    )
                                  }
                                >
                                  Envoyer
                                </button>

                                <select
                                  aria-label="État commercial du document"
                                  value={
                                    document.commercial_status ||
                                    'pending'
                                  }
                                  onChange={event =>
                                    changeCommercialDocumentBusinessStatus(
                                      document,
                                      event.target.value
                                    )
                                  }
                                >
                                  <option value="pending">
                                    {document.statut === 'sent' ||
                                    document.sent_at
                                      ? 'Envoyé'
                                      : 'À envoyer'}
                                  </option>

                                  <option value="accepted">
                                    {commercialDocumentAcceptedLabel(
                                      document.document_type
                                    )}
                                  </option>

                                  <option value="refused">
                                    Refusé
                                  </option>

                                  <option value="expired">
                                    Expiré
                                  </option>
                                </select>

                                <button
                                  type="button"
                                  className="is-danger"
                                  disabled={
                                    commercialDocumentDeletingId ===
                                    document.id
                                  }
                                  onClick={() =>
                                    removeUploadedCommercialDocument(
                                      document
                                    )
                                  }
                                >
                                  {commercialDocumentDeletingId ===
                                  document.id
                                    ? 'Suppression…'
                                    : 'Supprimer'}
                                </button>
                              </div>
                            ) : (
                              <div className="crm-commercial-uploaded-document-legacy">
                                Modèle HB+
                              </div>
                            )}
                          </article>
                        )
                      }
                    )}
                  </div>
                ) : (
                  <div className="crm-commercial-document-empty-state">
                    <strong>
                      Aucun document
                    </strong>

                    <span>
                      Importe un devis, contrat,
                      proposition ou autre document
                      lié à cette affaire.
                    </span>

                    <button
                      type="button"
                      className="crm-commercial-action-btn"
                      onClick={() =>
                        setCommercialDocumentImportOpen(
                          true
                        )
                      }
                    >
                      + Importer un document
                    </button>
                  </div>
                )}

                {commercialDocumentImportOpen && (
                  <div
                    className="crm-mission-modal-overlay"
                    onMouseDown={event => {
                      if (
                        event.target ===
                        event.currentTarget &&
                        !commercialDocumentImportSaving
                      ) {
                        resetCommercialDocumentImport()
                      }
                    }}
                  >
                    <div
                      className="crm-mission-modal crm-commercial-import-modal"
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="crm-commercial-import-title"
                    >
                      <header className="crm-mission-modal-header">
                        <div>
                          <h2 id="crm-commercial-import-title">
                            Importer un document
                          </h2>

                          <p>
                            Ajoute un document à ce
                            dossier CRM.
                          </p>
                        </div>

                        <button
                          type="button"
                          className="crm-mission-modal-close"
                          disabled={
                            commercialDocumentImportSaving
                          }
                          onClick={
                            resetCommercialDocumentImport
                          }
                          aria-label="Fermer"
                        >
                          ×
                        </button>
                      </header>

                      <div className="crm-mission-modal-body">
                        {commercialDocumentImportError && (
                          <div className="crm-mission-modal-error">
                            {commercialDocumentImportError}
                          </div>
                        )}

                        <div className="crm-commercial-import-fields">
                          <label>
                            <span>
                              Fichier
                            </span>

                            <input
                              type="file"
                              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
                              disabled={
                                commercialDocumentImportSaving
                              }
                              onChange={event => {
                                const file =
                                  event.target.files?.[0] ||
                                  null

                                setCommercialDocumentImportFile(
                                  file
                                )

                                if (
                                  file &&
                                  !commercialDocumentImportTitle.trim()
                                ) {
                                  setCommercialDocumentImportTitle(
                                    file.name.replace(
                                      /\.[^.]+$/,
                                      ''
                                    )
                                  )
                                }

                                setCommercialDocumentImportError(
                                  ''
                                )
                              }}
                            />
                          </label>

                          {commercialDocumentImportFile && (
                            <div className="crm-commercial-import-selected-file">
                              <strong>
                                {commercialDocumentImportFile.name}
                              </strong>

                              <span>
                                {Math.max(
                                  1,
                                  Math.ceil(
                                    commercialDocumentImportFile.size /
                                    1024
                                  )
                                )}{' '}
                                Ko
                              </span>
                            </div>
                          )}

                          <label>
                            <span>
                              Type de document
                            </span>

                            <select
                              value={
                                commercialDocumentImportType
                              }
                              disabled={
                                commercialDocumentImportSaving
                              }
                              onChange={event =>
                                setCommercialDocumentImportType(
                                  event.target.value
                                )
                              }
                            >
                              <option value="quote">
                                Devis
                              </option>

                              <option value="contract">
                                Contrat
                              </option>

                              <option value="mission_letter">
                                Lettre de mission
                              </option>

                              <option value="commercial_proposal">
                                Proposition commerciale
                              </option>

                              <option value="purchase_order">
                                Bon de commande
                              </option>

                              <option value="custom">
                                Autre document
                              </option>
                            </select>
                          </label>

                          <label>
                            <span>
                              Nom du document
                            </span>

                            <input
                              type="text"
                              value={
                                commercialDocumentImportTitle
                              }
                              disabled={
                                commercialDocumentImportSaving
                              }
                              onChange={event =>
                                setCommercialDocumentImportTitle(
                                  event.target.value
                                )
                              }
                              placeholder="Ex. Contrat de prestation"
                            />
                          </label>
                        </div>
                      </div>

                      <footer className="crm-mission-modal-footer">
                        <div className="crm-mission-modal-actions">
                          <button
                            type="button"
                            className="crm-commercial-action-btn is-secondary"
                            disabled={
                              commercialDocumentImportSaving
                            }
                            onClick={
                              resetCommercialDocumentImport
                            }
                          >
                            Annuler
                          </button>

                          <button
                            type="button"
                            className="crm-commercial-action-btn"
                            disabled={
                              !commercialDocumentImportFile ||
                              commercialDocumentImportSaving
                            }
                            onClick={
                              importCommercialDocument
                            }
                          >
                            {commercialDocumentImportSaving
                              ? 'Import…'
                              : 'Importer'}
                          </button>
                        </div>
                      </footer>
                    </div>
                  </div>
                )}
              </div>
            )}

            {commercialTab === 'followup' && (
              <div>
                <div className="crm-commercial-tab-title">
                  <div>
                    <h3>Relances</h3>
                    <p>
                      Les actions de suivi liées à
                      cette affaire.
                    </p>
                  </div>
                </div>

                <div className="crm-commercial-followup-summary">
                  <div>
                    <small>PROCHAINE RELANCE</small>

                    <strong>
                      {rec.nextAction ||
                        'Aucune relance programmée'}
                    </strong>

                    {rec.nextActionAt && (
                      <span>
                        {rec.nextActionHasTime === false
                          ? new Date(
                              rec.nextActionAt
                            ).toLocaleDateString(
                              'fr-FR'
                            )
                          : new Date(
                              rec.nextActionAt
                            ).toLocaleString(
                              'fr-FR',
                              {
                                hour12:
                                  false,
                              }
                            )}
                      </span>
                    )}
                  </div>

                  <div className="crm-v5-actions">
                    <button
                      type="button"
                      onClick={() =>
                        registerCall(
                          rec,
                          person
                        )
                      }
                    >
                      Ajouter un appel
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        prepareEmail(
                          rec,
                          person
                        )
                      }
                    >
                      Préparer un email
                    </button>
                  </div>
                </div>

                {(rec.nextActionType ===
                  'quote_followup' ||
                  latestQuote?.status === 'sent') && (
                  <div className="crm-commercial-followup-summary">
                    <div>
                      <small>
                        RÉSULTAT DU SUIVI
                      </small>

                      <strong>
                        Qu’est-ce qui s’est passé ?
                      </strong>
                    </div>

                    <div className="crm-v5-actions">
                      {rec.nextActionType ===
                        'quote_followup' && (
                        <button
                          type="button"
                          disabled={followupSaving}
                          onClick={
                            registerFollowupNoAnswer
                          }
                        >
                          Pas de réponse
                        </button>
                      )}

                      {latestQuote?.status ===
                        'sent' && (
                        <>
                          <button
                            type="button"
                            disabled={
                              followupSaving ||
                              quoteSaving
                            }
                            onClick={() =>
                              applyQuoteAction(
                                'accepted'
                              )
                            }
                          >
                            Devis accepté
                          </button>

                          <button
                            type="button"
                            disabled={
                              followupSaving ||
                              quoteSaving
                            }
                            onClick={() =>
                              applyQuoteAction(
                                'refused'
                              )
                            }
                          >
                            Devis refusé
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                <div className="crm-commercial-followup-summary">
                  <div>
                    <small>
                      REPROGRAMMER
                    </small>

                    <strong>
                      Prévoir la prochaine relance
                    </strong>
                  </div>

                  <div className="crm-v5-actions">
                    <input
                      type="datetime-local"
                      value={followupNextAt}
                      onChange={e =>
                        setFollowupNextAt(
                          e.target.value
                        )
                      }
                    />

                    <button
                      type="button"
                      disabled={
                        followupSaving ||
                        !followupNextAt
                      }
                      onClick={
                        rescheduleFollowup
                      }
                    >
                      Programmer
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="crm-commercial-history-card">
          <div className="crm-section-head">
            <div>
              <span className="crm-kicker">
                NOTES & HISTORIQUE
              </span>
              <h2>Ce qui s’est passé.</h2>
            </div>
          </div>

          <div className="crm-commercial-notes-history-grid">
            <div className="crm-commercial-notes-column">
              <div className="crm-commercial-column-head">
                <strong>Notes</strong>
                <span>
                  Ajoute une information utile à cette affaire.
                </span>
              </div>

              <div className="crm-commercial-note-composer">
                <label htmlFor="crm-commercial-note">
                  Ajouter une note
                </label>

                <textarea
                  id="crm-commercial-note"
                  value={commercialNote}
                  onChange={e =>
                    setCommercialNote(
                      e.target.value
                    )
                  }
                  placeholder="Écris une information utile sur cette affaire…"
                  rows={6}
                />

                <div className="crm-commercial-note-footer">
                  <span>
                    Cette note restera attachée à
                    cette affaire.
                  </span>

                  <button
                    type="button"
                    className="crm-commercial-action-btn"
                    disabled={
                      commercialNoteSaving ||
                      commercialNote.trim().length === 0
                    }
                    onClick={addCommercialNote}
                  >
                    {commercialNoteSaving
                      ? 'Enregistrement…'
                      : 'Enregistrer'}
                  </button>
                </div>
              </div>
            </div>

            <div className="crm-commercial-history-column">
              <div className="crm-commercial-column-head">
                <strong>Historique</strong>
                <span>
                  Activité récente de cette affaire.
                </span>
              </div>

              <div className="crm-commercial-history-scroll">
                <div className="crm-v5-history crm-commercial-history">
                  {opportunityHistory.map(item => {
                    const display =
                      humanizeCRMHistory(item)

                    return (
                      <div key={item.id}>
                        <small>
                          {item.date
                            ? new Date(
                                item.date
                              ).toLocaleString(
                                'fr-FR'
                              )
                            : '-'}
                          {' · '}
                          {display.title}
                        </small>

                        {display.detail && (
                          <p>{display.detail}</p>
                        )}

                        {String(
                          item.type || ''
                        ).toLowerCase() ===
                          'note' && (
                          <button
                            type="button"
                            className="crm-commercial-note-delete"
                            onClick={() =>
                              removeCommercialNote(
                                item
                              )
                            }
                            aria-label="Supprimer la note"
                            title="Supprimer la note"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    )
                  })}

                  {!opportunityHistory.length && (
                    <div className="crm-commercial-empty">
                      Aucune note ou interaction
                      enregistrée.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    )
  }

  function Automations() {
    return (
      <div className="crm-assistant-two">
        <section className="crm-assistant-section">
          <span className="crm-kicker">
            COMMENT HB+ TRAVAILLE AVEC MOI
          </span>
          <h2>Règles commerciales.</h2>

          <label className="crm-rule">
            Relancer les devis après
            <input
              type="number"
              value={s.rules.quoteDelay}
              onChange={e =>
                updateRuleLocal('quoteDelay', Number(e.target.value))
              }
              onBlur={() => persistRules()}
            />
            jours
          </label>

          <label className="crm-rule">
            Maximum RDV commerciaux
            <input
              type="number"
              value={s.rules.maxMeetings}
              onChange={e =>
                updateRuleLocal('maxMeetings', Number(e.target.value))
              }
              onBlur={() => persistRules()}
            />
          </label>

          <label className="crm-rule">
            Créneaux d’appel
            <input
              value={s.rules.callWindow}
              onChange={e =>
                updateRuleLocal('callWindow', e.target.value)
              }
              onBlur={() => persistRules()}
            />
          </label>
        </section>

        <section className="crm-assistant-section">
          <span className="crm-kicker">BRAIN · COMMERCIAL</span>
          <h2>Ce que je garde en mémoire.</h2>
          <p>
            Les règles enregistrées ici servent de cadre au suivi commercial :
            délais de relance, capacité de rendez-vous et créneaux d’appel.
          </p>
          <p>
            <strong>{summary.active}</strong> relations sont actuellement
            actives et <strong>{summary.aRelancer}</strong> sont à relancer.
          </p>
        </section>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="hb-crm-page crm-page crm-v5 crm-assistant">
        <header className="crm-assistant-hero">
          <div>
            <span className="crm-kicker">
              HB+ CRM · ASSISTANT COMMERCIAL
            </span>
            <h1>Ton business n’a pas besoin d’un CRM de plus.</h1>
            <p>Chargement de ta mémoire commerciale…</p>
          </div>
        </header>
      </div>
    )
  }

  return (
    <div className="hb-crm-page crm-page crm-v5 crm-assistant">
      {openId == null && (
        <header className="crm-assistant-hero">
          <div>
            <span className="crm-kicker">
              HB+ CRM · ASSISTANT COMMERCIAL
            </span>

            <h1>
              Ton business n’a pas besoin d’un CRM de plus.
            </h1>

            <p>
              Il a besoin que quelqu’un se souvienne,
              relance et te dise où mettre ton énergie.
            </p>
          </div>

          <div className="crm-hero-actions">
            <button
              type="button"
              className="crm-btn"
              onClick={() => {
                resetOpportunity()
                setOpportunityOpen(true)
              }}
            >
              + Créer une opportunité
            </button>

            <Nav />
          </div>
        </header>
      )}

      {loadError && (
        <div className="crm-v5-notice">
          {loadError}{' '}
          <button onClick={() => refreshCRM()}>Réessayer</button>
        </div>
      )}

      {notice && (
        <div
          className="crm-v5-notice"
          onClick={() => setNotice('')}
        >
          {notice} ×
        </div>
      )}

      {openId && rec && person ? (
        CommercialFile()
      ) : (
        <>
          {section === 'today' && <Today />}
      {section === 'table' && <Table />}
      {section === 'contacts' && <Contacts />}
      {section === 'automations' && <Automations />}

        </>
      )}

      {missionModalOpen && rec && (
        <div
          className="crm-mission-modal-overlay"
          onMouseDown={event => {
            if (event.target === event.currentTarget) {
              setMissionModalOpen(false)
              setMissionError('')
            }
          }}
        >
          <section
            className="crm-mission-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="crm-mission-modal-title"
          >
            <header className="crm-mission-modal-header">
              <div>
                <small>HB+ CRM</small>

                <h2 id="crm-mission-modal-title">
                  Mission(s)
                </h2>

                <p>
                  Sélectionne les produits ou prestations
                  qui composent ce dossier.
                </p>
              </div>

              <button
                type="button"
                className="crm-mission-modal-close"
                onClick={() => {
                  setMissionModalOpen(false)
                  setMissionError('')
                }}
                aria-label="Fermer"
              >
                ×
              </button>
            </header>

            <div className="crm-mission-modal-body">
              {missionError && (
                <div className="crm-mission-modal-error">
                  {missionError}
                </div>
              )}

              <div className="crm-mission-modal-section">
                <div className="crm-mission-modal-section-title">
                  <strong>Produits / Services</strong>

                  <span>
                    {
                      selectableCatalog.length
                    }{' '}
                    disponible(s)
                  </span>
                </div>

                <div className="crm-mission-catalog">
                  {selectableCatalog
                    .map(product => {
                      const selected =
                        missionDraftLine(product.id)

                      const hasReference =
                        Boolean(
                          String(
                            product.reference || ''
                          ).trim()
                        )

                      return (
                        <div
                          key={product.id}
                          className={
                            `crm-mission-catalog-item${
                              selected
                                ? ' is-selected'
                                : ''
                            }${
                              !hasReference
                                ? ' is-disabled'
                                : ''
                            }`
                          }
                        >
                          <div className="crm-mission-catalog-main">
                            <label className="crm-mission-checkbox">
                              <input
                                type="checkbox"
                                checked={Boolean(selected)}
                                disabled={!hasReference}
                                onChange={event => {
                                  if (event.target.checked) {
                                    addMissionProduct(product)
                                  } else {
                                    removeMissionProduct(
                                      product.id
                                    )
                                  }
                                }}
                                aria-label={
                                  selected
                                    ? `Retirer ${product.name}`
                                    : `Ajouter ${product.name}`
                                }
                              />

                              <span aria-hidden="true" />
                            </label>

                            <span className="crm-mission-reference">
                              {product.reference || 'Sans réf.'}
                            </span>

                            <div className="crm-mission-catalog-copy">
                              <strong>
                                {product.name}
                              </strong>

                              {product.description && (
                                <p>
                                  {product.description}
                                </p>
                              )}

                              {!hasReference && (
                                <small>
                                  Ajoute une référence /
                                  abréviation dans
                                  Produits / Services.
                                </small>
                              )}
                            </div>
                          </div>

                          <div className="crm-mission-catalog-price">
                            <strong>
                              {money(product.priceHt)} HT
                            </strong>

                            <small>
                              TVA{' '}
                              {Number(
                                product.vatRate || 0
                              ).toLocaleString('fr-FR')}
                              %
                            </small>
                          </div>

                        </div>
                      )
                    })}

                  {!selectableCatalog.length && (
                    <div className="crm-mission-catalog-empty">
                      Aucun produit ou service actif
                      dans le catalogue.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <footer className="crm-mission-modal-footer">
              <div className="crm-mission-modal-actions">
                <button
                  type="button"
                  onClick={() => {
                    setMissionModalOpen(false)
                    setMissionError('')
                  }}
                  disabled={missionSaving}
                >
                  Annuler
                </button>

                <button
                  type="button"
                  className="is-primary"
                  onClick={saveCommercialMissions}
                  disabled={
                    missionSaving ||
                    !missionDraft.length
                  }
                >
                  {missionSaving
                    ? 'Enregistrement...'
                    : 'Valider les missions'}
                </button>
              </div>
            </footer>
          </section>
        </div>
      )}

      {opportunityOpen && (
        <div
          className="crm-v4-doc-backdrop crm-opportunity-backdrop"
          onClick={() => setOpportunityOpen(false)}
        >
          <div
            className="crm-v4-doc-sheet crm-opportunity-modal"
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              className="crm-v5-close"
              onClick={() => setOpportunityOpen(false)}
            >
              ×
            </button>

            <header className="crm-opportunity-header">
              <div>
                <small>NOUVELLE OPPORTUNITÉ</small>

                <h2>Créer une opportunité</h2>

                <span className="crm-quote-editor-state">
                  Sélectionne un contact puis renseigne l’opportunité.
                </span>
              </div>
            </header>

            <section className="crm-opportunity-contact-section">
              <div className="crm-opportunity-contact-head">
                <div>
                  <small>CONTACT</small>
                  <strong>
                    {selectedOpportunityContact
                      ? 'Contact associé'
                      : 'Aucun contact associé'}
                  </strong>
                </div>

                <button
                  type="button"
                  className="crm-commercial-action-btn is-secondary"
                  onClick={() => {
                    setOpportunitySearch('')
                    setOpportunityContactPage(1)
                    setOpportunityContactPickerOpen(true)
                  }}
                >
                  {selectedOpportunityContact
                    ? 'Changer'
                    : '+ Ajouter un contact'}
                </button>
              </div>

              {selectedOpportunityContact && (
                <div className="crm-opportunity-selected-contact">
                  <div className="crm-opportunity-selected-contact-avatar">
                    {(
                      selectedOpportunityContact.firstName?.[0] ||
                      selectedOpportunityContact.lastName?.[0] ||
                      '?'
                    ).toUpperCase()}
                  </div>

                  <div>
                    <strong>
                      {selectedOpportunityContact.firstName}{' '}
                      {selectedOpportunityContact.lastName}
                    </strong>

                    <span>
                      {selectedOpportunityContact.company ||
                        selectedOpportunityContact.email ||
                        selectedOpportunityContact.phone ||
                        selectedOpportunityContact.category ||
                        'Contact Mon Réseau'}
                    </span>
                  </div>
                </div>
              )}

            </section>

            <section className="crm-opportunity-prestations">
                <div className="crm-opportunity-prestations-head">
                  <div>
                    <small>PRESTATION(S)</small>

                    <strong>
                      {opportunityMissionDraft.length
                        ? 'Prestations sélectionnées'
                        : 'Aucune prestation sélectionnée'}
                    </strong>
                  </div>

                  <button
                    type="button"
                    className="crm-commercial-action-btn is-secondary"
                    onClick={() => {
                      setOpportunityMissionError('')
                      setOpportunityMissionPickerOpen(true)
                    }}
                  >
                    {opportunityMissionDraft.length
                      ? 'Modifier'
                      : '+ Ajouter'}
                  </button>
                </div>

                {opportunityMissionDraft.length > 0 && (
                  <div className="crm-opportunity-prestation-lines">
                    {opportunityMissionDraft.map(
                      (line, index) => (
                        <div
                          key={
                            line.catalogId ||
                            `${line.reference}-${index}`
                          }
                          className="crm-opportunity-prestation-line"
                        >
                          <div>
                            <strong>
                              {line.reference || '-'}
                            </strong>

                            {line.name && (
                              <span>
                                {line.name}
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}

                {opportunityMissionError && (
                  <div className="crm-opportunity-prestation-error">
                    {opportunityMissionError}
                  </div>
                )}
              </section>

              <div className="crm-v5-detail-grid">
                <label>
                Qualification
                <select
                  value={opportunityQualification}
                  onChange={e =>
                    setOpportunityQualification(
                      e.target.value
                    )
                  }
                >
                  {QUALIFICATIONS.map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Date prochaine action
                <input
                  type="datetime-local"
                  value={opportunityNextActionAt}
                  onChange={e =>
                    setOpportunityNextActionAt(
                      e.target.value
                    )
                  }
                />
              </label>
            </div>

            <label>
              Prochaine action
              <input
                value={opportunityNextAction}
                onChange={e =>
                  setOpportunityNextAction(
                    e.target.value
                  )
                }
                placeholder="Ex. Envoyer le devis"
              />
            </label>

            <div className="crm-quote-editor-footer-actions crm-opportunity-footer">
              <button
                type="button"
                className="crm-commercial-action-btn is-secondary"
                onClick={() => {
                  setOpportunityOpen(false)
                  resetOpportunity()
                }}
              >
                Annuler
              </button>

              <button
                type="button"
                className="crm-commercial-action-btn"
                disabled={
                  !opportunityContactId ||
                  !opportunityMissionDraft.length ||
                  opportunitySaving
                }
                onClick={createOpportunity}
              >
                {opportunitySaving
                  ? 'Création...'
                  : 'Créer l’opportunité'}
              </button>
            </div>
          </div>
        </div>
      )}

      {opportunityMissionPickerOpen && (
          <div
            className="crm-v4-doc-backdrop crm-opportunity-prestation-backdrop"
            onClick={() => {
              setOpportunityMissionPickerOpen(false)
              setOpportunityMissionError('')
            }}
          >
            <div
              className="crm-v4-doc-sheet crm-opportunity-prestation-popup"
              onClick={e => e.stopPropagation()}
            >
              <button
                type="button"
                className="crm-v5-close"
                onClick={() => {
                  setOpportunityMissionPickerOpen(false)
                  setOpportunityMissionError('')
                }}
                aria-label="Fermer la sélection"
              >
                ×
              </button>

              <header className="crm-opportunity-prestation-popup-header">
                <small>PRODUITS / SERVICES</small>

                <h2>Sélectionner les prestations</h2>

                <span className="crm-quote-editor-state">
                  Une abréviation = une ligne. Ajuste la quantité si nécessaire.
                </span>
              </header>

              {opportunityMissionError && (
                <div className="crm-opportunity-prestation-error">
                  {opportunityMissionError}
                </div>
              )}

              <div className="crm-opportunity-prestation-catalogue">
                {selectableCatalog
                  .map(product => {
                    const selected =
                      opportunityMissionLine(product.id)

                    const reference =
                      String(product.reference || '')
                        .trim()
                        .toUpperCase()

                    return (
                      <article
                        key={product.id}
                        className={
                          selected
                            ? 'crm-opportunity-prestation-product is-selected'
                            : 'crm-opportunity-prestation-product'
                        }
                      >
                        <div className="crm-opportunity-prestation-product-info">
                          <div className="crm-opportunity-prestation-product-title">
                            <strong>
                              {reference || 'SANS RÉF.'}
                            </strong>

                            <span>
                              {product.name}
                            </span>
                          </div>

                          {product.description && (
                            <p>
                              {product.description}
                            </p>
                          )}

                          <div className="crm-opportunity-prestation-product-price">
                            <strong>
                              {money(
                                Number(
                                  product.priceHt || 0
                                )
                              )}{' '}
                              HT
                            </strong>

                            <span>
                              TVA{' '}
                              {Number(
                                product.vatRate || 0
                              ).toLocaleString(
                                'fr-FR'
                              )}
                              %
                            </span>
                          </div>
                        </div>

                        {selected ? (
                          <div className="crm-opportunity-prestation-quantity">
                            <button
                              type="button"
                              onClick={() =>
                                changeOpportunityMissionQuantity(
                                  product.id,
                                  -1
                                )
                              }
                              aria-label="Diminuer"
                            >
                              −
                            </button>

                            <strong>
                              {Number(
                                selected.quantity || 1
                              ).toLocaleString(
                                'fr-FR'
                              )}
                            </strong>

                            <button
                              type="button"
                              onClick={() =>
                                changeOpportunityMissionQuantity(
                                  product.id,
                                  1
                                )
                              }
                              aria-label="Augmenter"
                            >
                              +
                            </button>

                            <button
                              type="button"
                              className="is-remove"
                              onClick={() =>
                                removeOpportunityMissionProduct(
                                  product.id
                                )
                              }
                              aria-label="Retirer"
                            >
                              ×
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="crm-commercial-action-btn is-secondary"
                            disabled={!reference}
                            onClick={() =>
                              addOpportunityMissionProduct(
                                product
                              )
                            }
                          >
                            {reference
                              ? '+ Ajouter'
                              : 'Référence requise'}
                          </button>
                        )}
                      </article>
                    )
                  })}

                {!selectableCatalog.length && (
                  <div className="crm-v5-empty">
                    <strong>
                      Aucun produit ou service actif.
                    </strong>

                    <span>
                      Ajoute d’abord tes prestations dans les paramètres.
                    </span>
                  </div>
                )}
              </div>

              <div className="crm-opportunity-prestation-popup-summary">
                <div>
                  <span>TOTAL HT</span>

                  <strong>
                    {money(
                      opportunityMissionDraft.reduce(
                        (sum, line) =>
                          sum +
                          Number(line.quantity || 1) *
                            Number(line.priceHt || 0),
                        0
                      )
                    )}
                  </strong>
                </div>

                <div>
                  <span>TOTAL TTC</span>

                  <strong>
                    {money(
                      opportunityMissionDraft.reduce(
                        (sum, line) => {
                          const ht =
                            Number(
                              line.quantity || 1
                            ) *
                            Number(
                              line.priceHt || 0
                            )

                          return (
                            sum +
                            ht *
                              (1 +
                                Number(
                                  line.vatRate || 0
                                ) /
                                  100)
                          )
                        },
                        0
                      )
                    )}
                  </strong>
                </div>
              </div>

              <div className="crm-quote-editor-footer-actions">
                <button
                  type="button"
                  className="crm-commercial-action-btn is-secondary"
                  onClick={() =>
                    setOpportunityMissionPickerOpen(
                      false
                    )
                  }
                >
                  Fermer
                </button>

                <button
                  type="button"
                  className="crm-commercial-action-btn"
                  disabled={
                    !opportunityMissionDraft.length
                  }
                  onClick={() => {
                    setOpportunityMissionPickerOpen(
                      false
                    )
                    setOpportunityMissionError('')
                  }}
                >
                  Valider les prestations
                </button>
              </div>
            </div>
          </div>
        )}

        {opportunityContactPickerOpen && (
        <div
          className="crm-v4-doc-backdrop crm-opportunity-contact-backdrop"
          onClick={() => {
            setOpportunityContactPickerOpen(false)
            setOpportunitySearch('')
          }}
        >
          <div
            className="crm-v4-doc-sheet crm-opportunity-contact-popup"
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              className="crm-v5-close"
              onClick={() => {
                setOpportunityContactPickerOpen(false)
                setOpportunitySearch('')
              }}
              aria-label="Fermer la sélection"
            >
              ×
            </button>

            <header className="crm-opportunity-contact-popup-header">
              <small>MON RÉSEAU</small>

              <h2>Sélectionner un contact</h2>

              <span className="crm-quote-editor-state">
                Recherche puis sélectionne la personne à associer à cette opportunité.
              </span>
            </header>

            <label className="crm-opportunity-contact-search">
              <span>RECHERCHER</span>

              <input
                value={opportunitySearch}
                onChange={e => {
                  setOpportunitySearch(e.target.value)
                  setOpportunityContactPage(1)
                }}
                placeholder="Prénom, nom, email, téléphone..."
                autoFocus
              />
            </label>

            <div className="crm-opportunity-contact-list crm-opportunity-contact-popup-list">
              {paginatedOpportunityContacts.map(c => (
                <button
                  type="button"
                  key={c.id}
                  className={
                    String(opportunityContactId) ===
                    String(c.id)
                      ? 'active'
                      : ''
                  }
                  onClick={() => {
                    setOpportunityContactId(c.id)
                    setOpportunityContactPickerOpen(false)
                    setOpportunitySearch('')
                  }}
                >
                  <strong>
                    {c.firstName} {c.lastName}
                  </strong>

                  <span>
                    {c.company ||
                      c.email ||
                      c.phone ||
                      c.category ||
                      'Contact Mon Réseau'}
                  </span>
                </button>
              ))}

              {!opportunityContacts.length && (
                <div className="crm-v5-empty">
                  <strong>Aucun contact trouvé.</strong>

                  <span>
                    Tu peux créer un nouveau contact.
                  </span>
                </div>
              )}
            </div>

            {opportunityContacts.length > OPPORTUNITY_CONTACTS_PER_PAGE && (
              <nav
                className="crm-opportunity-contact-pagination"
                aria-label="Pages des contacts"
              >
                <button
                  type="button"
                  disabled={safeOpportunityContactPage <= 1}
                  onClick={() =>
                    setOpportunityContactPage(page =>
                      Math.max(1, page - 1)
                    )
                  }
                  aria-label="Page précédente"
                >
                  ‹
                </button>

                {Array.from(
                  { length: opportunityContactPageCount },
                  (_, index) => index + 1
                ).map(page => (
                  <button
                    type="button"
                    key={page}
                    className={
                      page === safeOpportunityContactPage
                        ? 'active'
                        : ''
                    }
                    onClick={() =>
                      setOpportunityContactPage(page)
                    }
                  >
                    {page}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={
                    safeOpportunityContactPage >=
                    opportunityContactPageCount
                  }
                  onClick={() =>
                    setOpportunityContactPage(page =>
                      Math.min(
                        opportunityContactPageCount,
                        page + 1
                      )
                    )
                  }
                  aria-label="Page suivante"
                >
                  ›
                </button>
              </nav>
            )}

            <div className="crm-quote-editor-footer-actions">
              <button
                type="button"
                className="crm-commercial-action-btn is-secondary"
                onClick={() => {
                  setNouveauContact({
                    prenom:
                      opportunitySearch
                        .trim()
                        .split(' ')[0] || '',
                    nom:
                      opportunitySearch
                        .trim()
                        .split(' ')
                        .slice(1)
                        .join(' '),
                    categorie: 'Professionnel',
                    email: '',
                    telephone: '',
                    notes: '',
                  })

                  setContactSheetOpen(true)
                }}
              >
                + Créer un nouveau contact
              </button>
            </div>
          </div>
        </div>
      )}

      {nextActionAddOpen && rec && (
        <div className="crm-modal-backdrop">
          <div className="crm-mission-modal">
            <header className="crm-mission-modal-header">
              <div>
                <span className="crm-kicker">
                  PROCHAINE ACTION
                </span>
                <h3>
                  Ajouter une prochaine action
                </h3>
              </div>
            </header>

            <div className="crm-mission-modal-body">
              {nextActionAddError && (
                <div className="crm-opportunity-prestation-error">
                  {nextActionAddError}
                </div>
              )}

              <label>
                Prochaine action
                <input
                  autoFocus
                  value={nextActionAddValue}
                  onChange={event =>
                    setNextActionAddValue(
                      event.target.value
                    )
                  }
                  placeholder="Ex. Appeler Sophie"
                />
              </label>

              <label>
                Date <small>(facultatif)</small>
                <input
                  type="datetime-local"
                  value={nextActionAddAt}
                  onChange={event =>
                    setNextActionAddAt(
                      event.target.value
                    )
                  }
                />
              </label>
            </div>

            <footer className="crm-mission-modal-footer">
              <div />

              <div className="crm-mission-modal-actions">
                <button
                  type="button"
                  className="crm-commercial-action-btn is-secondary"
                  onClick={closeNextActionAdd}
                  disabled={nextActionAddSaving}
                >
                  Annuler
                </button>

                <button
                  type="button"
                  className="crm-commercial-action-btn"
                  onClick={saveNextActionAdd}
                  disabled={nextActionAddSaving}
                >
                  {nextActionAddSaving
                    ? 'Enregistrement…'
                    : 'Ajouter'}
                </button>
              </div>
            </footer>
          </div>
        </div>
      )}

      {nextActionCloseOpen && rec && (
        <div
          className="crm-mission-modal-overlay"
          onMouseDown={event => {
            if (
              event.target === event.currentTarget
            ) {
              closeNextActionClose()
            }
          }}
        >
          <section
            className="crm-mission-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="crm-next-action-close-title"
          >
            <header className="crm-mission-modal-header">
              <div>
                <small>HB+ CRM · BRAIN</small>

                <h2 id="crm-next-action-close-title">
                  Qu’est-il arrivé à cette action ?
                </h2>

                <p>
                  {rec.nextAction}
                </p>
              </div>

              <button
                type="button"
                className="crm-mission-modal-close"
                onClick={closeNextActionClose}
                aria-label="Fermer"
              >
                ×
              </button>
            </header>

            <div className="crm-mission-modal-body">
              {nextActionCloseError && (
                <div className="crm-mission-modal-error">
                  {nextActionCloseError}
                </div>
              )}

              <div className="crm-mission-modal-section">
                <div className="crm-mission-modal-section-title">
                  <strong>
                    Dis à Brain ce qui s’est passé
                  </strong>
                </div>

                <label>
                  <input
                    type="radio"
                    name="next-action-close-mode"
                    value="done"
                    checked={
                      nextActionCloseMode === 'done'
                    }
                    onChange={() =>
                      setNextActionCloseMode('done')
                    }
                  />
                  {' '}
                  C’est fait
                </label>

                <label>
                  <input
                    type="radio"
                    name="next-action-close-mode"
                    value="cancelled"
                    checked={
                      nextActionCloseMode ===
                      'cancelled'
                    }
                    onChange={() =>
                      setNextActionCloseMode(
                        'cancelled'
                      )
                    }
                  />
                  {' '}
                  C’est annulé définitivement
                </label>

                <label>
                  <input
                    type="radio"
                    name="next-action-close-mode"
                    value="postponed"
                    checked={
                      nextActionCloseMode ===
                      'postponed'
                    }
                    onChange={() =>
                      setNextActionCloseMode(
                        'postponed'
                      )
                    }
                  />
                  {' '}
                  C’est à reporter
                </label>

                <label>
                  <input
                    type="radio"
                    name="next-action-close-mode"
                    value="replaced"
                    checked={
                      nextActionCloseMode ===
                      'replaced'
                    }
                    onChange={() =>
                      setNextActionCloseMode(
                        'replaced'
                      )
                    }
                  />
                  {' '}
                  Ce n’est plus la bonne action
                </label>
              </div>

              {nextActionCloseMode ===
                'postponed' && (
                <div className="crm-mission-modal-section">
                  <label>
                    Nouvelle date <small>(facultatif)</small>
                    <input
                      type="datetime-local"
                      value={nextActionPostponeAt}
                      onChange={event =>
                        setNextActionPostponeAt(
                          event.target.value
                        )
                      }
                    />
                  </label>
                </div>
              )}

              {nextActionCloseMode ===
                'replaced' && (
                <div className="crm-mission-modal-section">
                  <label>
                    Nouvelle prochaine action <small>(facultatif)</small>
                    <input
                      value={nextActionReplacement}
                      onChange={event =>
                        setNextActionReplacement(
                          event.target.value
                        )
                      }
                      placeholder="Ex. Faire le devis pour Camille"
                    />
                  </label>
                </div>
              )}

              <div className="crm-mission-modal-section">
                <label>
                  Pourquoi ? <small>(facultatif)</small>
                  <textarea
                    rows="3"
                    value={nextActionCloseReason}
                    onChange={event =>
                      setNextActionCloseReason(
                        event.target.value
                      )
                    }
                    placeholder="Ajoute du contexte pour Brain si nécessaire."
                  />
                </label>
              </div>

              <footer className="crm-mission-modal-footer">
                <div />

                <div className="crm-mission-modal-actions">
                  <button
                    type="button"
                    className="crm-commercial-action-btn is-secondary"
                    onClick={closeNextActionClose}
                    disabled={nextActionCloseSaving}
                  >
                    Retour
                  </button>

                  <button
                    type="button"
                    className="crm-commercial-action-btn"
                    onClick={saveNextActionClose}
                    disabled={nextActionCloseSaving}
                  >
                    {nextActionCloseSaving
                      ? 'Brain met à jour…'
                      : 'Valider'}
                  </button>
                </div>
              </footer>
            </div>
          </section>
        </div>
      )}

      <ContactFormSheet
        open={contactSheetOpen}
        onClose={() => setContactSheetOpen(false)}
        onCreate={createContactFromOpportunity}
        nouveauContact={nouveauContact}
        setNouveauContact={setNouveauContact}
        creation={contactCreation}
      />

      {composer && (
        <div className="crm-v5-overlay">
          <div className="crm-v5-compose">
            <h2>
              {composer.mode === 'quote-send'
                ? 'Envoyer le devis par email'
                : composer.mode === 'invoice-send'
                ? 'Envoyer la facture par email'
                : composer.mode === 'credit-note-send'
                ? 'Envoyer l’avoir par email'
                : composer.mode === 'document-send'
                ? 'Envoyer le document par email'
                : 'Email préparé par HB+'}
            </h2>

            <label>
              Destinataire
              <input value={composer.to} readOnly />
            </label>

            <label>
              Modèle
              <select
                value={
                  composer.selectedTemplateId ||
                  ''
                }
                onChange={e => {
                  const templateId =
                    e.target.value

                  if (!templateId) {
                    setComposer({
                      ...composer,
                      selectedTemplateId:
                        '',
                    })
                    return
                  }

                  const template =
                    emailTemplates.find(
                      item =>
                        String(item.id) ===
                        String(templateId)
                    )

                  if (!template) {
                    return
                  }

                  applyEmailTemplate(
                    template
                  )
                }}
                disabled={
                  emailTemplatesLoading ||
                  emailTemplates.length === 0
                }
              >
                <option value="">
                  {emailTemplatesLoading
                    ? 'Chargement des modèles…'
                    : emailTemplates.length === 0
                    ? 'Aucun modèle disponible'
                    : 'Choisir un modèle'}
                </option>

                {emailTemplates.map(
                  template => (
                    <option
                      key={template.id}
                      value={template.id}
                    >
                      {template.name}
                    </option>
                  )
                )}
              </select>
            </label>

            {emailTemplatesError ? (
              <p className="crm-v5-compose-help is-error">
                {emailTemplatesError}
              </p>
            ) : null}

            <label>
              Objet
              <input
                value={composer.subject}
                onChange={e =>
                  setComposer({
                    ...composer,
                    subject: e.target.value,
                  })
                }
              />
            </label>

            <label>
              Message
              <textarea
                rows="8"
                value={composer.body}
                onChange={e =>
                  setComposer({
                    ...composer,
                    body: e.target.value,
                  })
                }
              />
            </label>

            {emailSignatureEnabled === true &&
            emailSignatureImagePath &&
            emailSignatureImageUrl ? (
              <div
                className="crm-v5-email-signature-preview"
                aria-label="Aperçu de l’image de signature"
              >
                <img
                  src={emailSignatureImageUrl}
                  alt="Signature e-mail"
                  style={{
                    display: 'block',
                    width: `${emailSignatureImageWidth}px`,
                    maxWidth: '100%',
                    height: 'auto',
                  }}
                />
              </div>
            ) : null}

            <div>
              <button
                onClick={() => setComposer(null)}
                disabled={composerSending}
              >
                Annuler
              </button>
              <button
                className="crm-btn-primary"
                onClick={submitPreparedMail}
                disabled={composerSending}
              >
                {composerSending
                  ? composer.mode === 'quote-send' ||
                    composer.mode === 'invoice-send' ||
                    composer.mode === 'credit-note-send' ||
                    composer.mode === 'document-send'
                    ? 'Envoi…'
                    : 'Enregistrement…'
                  : composer.mode === 'quote-send' ||
                    composer.mode === 'invoice-send' ||
                    composer.mode === 'credit-note-send' ||
                    composer.mode === 'document-send'
                  ? 'Envoyer'
                  : 'Enregistrer le brouillon'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
