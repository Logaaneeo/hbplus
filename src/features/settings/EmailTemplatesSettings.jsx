import {
  useEffect,
  useRef,
  useState,
} from 'react'

import {
  EMAIL_TEMPLATE_USAGES,
  createEmailTemplate,
  deleteEmailTemplate,
  loadEmailTemplates,
  setEmailTemplateDefault,
  updateEmailTemplate,
} from '../../services/emailTemplateService.js'

import {
  loadActivitySettings,
  saveActivitySettings,
} from '../../services/activitySettingsService.js'

import {
  createEmailSignatureSignedUrl,
  deleteEmailSignatureImage,
  uploadEmailSignatureImage,
} from '../../services/documentTemplateAssetService.js'

import {
  Button,
  Card,
} from '../../components/ui'


const EMPTY_TEMPLATE = {
  name: '',
  usage:
    EMAIL_TEMPLATE_USAGES.GENERIC,
  subjectTemplate: '',
  bodyTemplate: '',
  active: true,
}


const USAGE_LABELS = {
  [EMAIL_TEMPLATE_USAGES.GENERIC]:
    'Email générique',

  [EMAIL_TEMPLATE_USAGES.QUOTE_SEND]:
    'Envoi d’un devis',

  [EMAIL_TEMPLATE_USAGES.QUOTE_FOLLOWUP]:
    'Relance de devis',

  [EMAIL_TEMPLATE_USAGES.INVOICE_SEND]:
    'Envoi d’une facture',

  [EMAIL_TEMPLATE_USAGES.CREDIT_NOTE_SEND]:
    'Envoi d’un avoir',
}


const AVAILABLE_VARIABLES = [
  '{{prenom}}',
  '{{nom}}',
  '{{entreprise}}',
  '{{email}}',
  '{{numero_devis}}',
  '{{numero_facture}}',
  '{{numero_avoir}}',
]


export default function EmailTemplatesSettings({
  user,
}) {
  const [
    templates,
    setTemplates,
  ] = useState([])

  const [
    loading,
    setLoading,
  ] = useState(true)

  const [
    saving,
    setSaving,
  ] = useState(false)

  const [
    error,
    setError,
  ] = useState('')

  const [
    notice,
    setNotice,
  ] = useState('')

  const [
    editorOpen,
    setEditorOpen,
  ] = useState(false)

  const [
    editingId,
    setEditingId,
  ] = useState(null)

  const [
    draft,
    setDraft,
  ] = useState({
    ...EMPTY_TEMPLATE,
  })

  const [
    activitySettings,
    setActivitySettings,
  ] = useState(null)

  const [
    signatureEnabled,
    setSignatureEnabled,
  ] = useState(false)

  const [
    signature,
    setSignature,
  ] = useState('')

  const [
    signatureLoading,
    setSignatureLoading,
  ] = useState(true)

  const [
    signatureSaving,
    setSignatureSaving,
  ] = useState(false)

  const [
    signatureImagePath,
    setSignatureImagePath,
  ] = useState(null)

  const [
    signatureImageUrl,
    setSignatureImageUrl,
  ] = useState('')

  const [
    signatureImageWidth,
    setSignatureImageWidth,
  ] = useState(320)

  const [
    signatureImageBusy,
    setSignatureImageBusy,
  ] = useState(false)

  const signatureFileInputRef =
    useRef(null)

  const signatureResizeRef =
    useRef(null)


  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError('')

      try {
        const rows =
          await loadEmailTemplates({
            activeOnly: false,
          })

        if (!cancelled) {
          setTemplates(rows)
        }
      } catch (loadError) {
        console.error(
          '[HB+] Chargement modèles email :',
          loadError
        )

        if (!cancelled) {
          setError(
            'Impossible de charger tes modèles d’emails.'
          )
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    load()

    return () => {
      cancelled = true
    }
  }, [user?.id])


  useEffect(() => {
    let cancelled = false

    async function loadSignature() {
      setSignatureLoading(true)

      try {
        const settings =
          await loadActivitySettings()

        if (cancelled) return

        setActivitySettings(settings)

        setSignatureEnabled(
          settings
            ?.email_signature_enabled ===
            true
        )

        setSignature(
          settings?.email_signature ||
            ''
        )

        const imagePath =
          settings
            ?.email_signature_image_path ||
          null

        setSignatureImagePath(
          imagePath
        )

        setSignatureImageWidth(
          Math.min(
            700,
            Math.max(
              80,
              Number(
                settings
                  ?.email_signature_image_width ||
                  320
              )
            )
          )
        )

        if (imagePath) {
          try {
            const signedUrl =
              await createEmailSignatureSignedUrl(
                imagePath
              )

            if (!cancelled) {
              setSignatureImageUrl(
                signedUrl || ''
              )
            }
          } catch (
            imageLoadError
          ) {
            console.error(
              '[HB+] Aperçu signature image :',
              imageLoadError
            )

            if (!cancelled) {
              setSignatureImageUrl('')
            }
          }
        } else {
          setSignatureImageUrl('')
        }
      } catch (loadError) {
        console.error(
          '[HB+] Chargement signature email :',
          loadError
        )

        if (!cancelled) {
          setError(
            'Impossible de charger ta signature e-mail.'
          )
        }
      } finally {
        if (!cancelled) {
          setSignatureLoading(false)
        }
      }
    }

    loadSignature()

    return () => {
      cancelled = true
    }
  }, [user?.id])


  async function enregistrerSignature() {
    if (
      signatureSaving ||
      signatureLoading
    ) {
      return
    }

    if (!activitySettings) {
      setError(
        'Impossible de charger les paramètres de ton activité.'
      )
      return
    }

    setSignatureSaving(true)
    setError('')
    setNotice('')

    try {
      const saved =
        await saveActivitySettings({
          ...activitySettings,

          email_signature_enabled:
            signatureEnabled,

          email_signature:
            signature,

          email_signature_image_path:
            signatureImagePath,

          email_signature_image_width:
            signatureImageWidth,
        })

      setActivitySettings(saved)

      setSignatureEnabled(
        saved
          ?.email_signature_enabled ===
          true
      )

      setSignature(
        saved?.email_signature ||
          ''
      )

      setSignatureImagePath(
        saved
          ?.email_signature_image_path ||
          null
      )

      setSignatureImageWidth(
        Math.min(
          700,
          Math.max(
            80,
            Number(
              saved
                ?.email_signature_image_width ||
                320
            )
          )
        )
      )

      setNotice(
        'Signature e-mail enregistrée.'
      )
    } catch (saveError) {
      console.error(
        '[HB+] Enregistrement signature email :',
        saveError
      )

      setError(
        saveError?.message ||
          'Impossible d’enregistrer ta signature e-mail.'
      )
    } finally {
      setSignatureSaving(false)
    }
  }


  async function importerSignatureImage(
    file
  ) {
    if (
      !file ||
      signatureImageBusy ||
      signatureSaving
    ) {
      return
    }

    setSignatureImageBusy(true)
    setError('')
    setNotice('')

    let uploadedPath = null

    try {
      const uploaded =
        await uploadEmailSignatureImage(
          file
        )

      uploadedPath =
        uploaded.path

      const signedUrl =
        await createEmailSignatureSignedUrl(
          uploaded.path
        )

      const previousPath =
        signatureImagePath

      setSignatureImagePath(
        uploaded.path
      )

      setSignatureImageUrl(
        signedUrl || ''
      )

      /*
       * Une nouvelle image repart sur une
       * largeur confortable. L'utilisatrice
       * peut ensuite la redimensionner.
       */
      setSignatureImageWidth(320)

      /*
       * L'ancien fichier n'est supprimé
       * qu'après réussite du nouvel upload.
       */
      if (
        previousPath &&
        previousPath !==
          uploaded.path
      ) {
        try {
          await deleteEmailSignatureImage(
            previousPath
          )
        } catch (
          deleteOldError
        ) {
          console.warn(
            '[HB+] Ancienne signature image non supprimée :',
            deleteOldError
          )
        }
      }

      setNotice(
        'Image importée. Ajuste sa taille puis enregistre la signature.'
      )
    } catch (uploadError) {
      console.error(
        '[HB+] Import signature image :',
        uploadError
      )

      if (uploadedPath) {
        try {
          await deleteEmailSignatureImage(
            uploadedPath
          )
        } catch {
          // nettoyage best effort
        }
      }

      setError(
        uploadError?.message ||
          'Impossible d’importer cette image.'
      )
    } finally {
      setSignatureImageBusy(false)

      if (
        signatureFileInputRef.current
      ) {
        signatureFileInputRef.current.value =
          ''
      }
    }
  }


  async function supprimerSignatureImage() {
    if (
      !signatureImagePath ||
      signatureImageBusy ||
      signatureSaving
    ) {
      return
    }

    setSignatureImageBusy(true)
    setError('')
    setNotice('')

    try {
      await deleteEmailSignatureImage(
        signatureImagePath
      )

      setSignatureImagePath(null)
      setSignatureImageUrl('')
      setSignatureImageWidth(320)

      setNotice(
        'Image supprimée. Enregistre la signature pour confirmer la modification.'
      )
    } catch (deleteError) {
      console.error(
        '[HB+] Suppression signature image :',
        deleteError
      )

      setError(
        deleteError?.message ||
          'Impossible de supprimer cette image.'
      )
    } finally {
      setSignatureImageBusy(false)
    }
  }


  function commencerResizeSignature(
    event,
    corner
  ) {
    if (
      signatureImageBusy ||
      signatureSaving
    ) {
      return
    }

    event.preventDefault()

    const startX =
      event.clientX

    const startWidth =
      signatureImageWidth

    signatureResizeRef.current = {
      corner,
      startX,
      startWidth,
    }

    const onMove = moveEvent => {
      const state =
        signatureResizeRef.current

      if (!state) return

      const direction =
        state.corner.includes(
          'left'
        )
          ? -1
          : 1

      const delta =
        (
          moveEvent.clientX -
          state.startX
        ) * direction

      const nextWidth =
        Math.min(
          700,
          Math.max(
            80,
            Math.round(
              state.startWidth +
                delta
            )
          )
        )

      setSignatureImageWidth(
        nextWidth
      )
    }

    const onUp = () => {
      signatureResizeRef.current =
        null

      window.removeEventListener(
        'pointermove',
        onMove
      )

      window.removeEventListener(
        'pointerup',
        onUp
      )
    }

    window.addEventListener(
      'pointermove',
      onMove
    )

    window.addEventListener(
      'pointerup',
      onUp
    )
  }


  function patchDraft(
    key,
    value
  ) {
    setDraft(
      current => ({
        ...current,
        [key]: value,
      })
    )

    setError('')
    setNotice('')
  }


  function ouvrirCreation() {
    setEditingId(null)

    setDraft({
      ...EMPTY_TEMPLATE,
    })

    setEditorOpen(true)
    setError('')
    setNotice('')
  }


  function ouvrirEdition(
    template
  ) {
    setEditingId(
      template.id
    )

    setDraft({
      name:
        template.name || '',

      usage:
        template.usage ||
        EMAIL_TEMPLATE_USAGES.GENERIC,

      subjectTemplate:
        template.subjectTemplate ||
        '',

      bodyTemplate:
        template.bodyTemplate ||
        '',

      active:
        template.active !== false,
    })

    setEditorOpen(true)
    setError('')
    setNotice('')
  }


  function fermerEditeur() {
    if (saving) return

    setEditorOpen(false)
    setEditingId(null)

    setDraft({
      ...EMPTY_TEMPLATE,
    })

    setError('')
  }


  async function enregistrer() {
    if (saving) return

    const editingTemplate =
      editingId
        ? templates.find(
            template =>
              template.id === editingId
          )
        : null

    if (
      editingTemplate?.isDefault &&
      draft.active === false
    ) {
      setError(
        'Ce modèle est actuellement utilisé par défaut. Définis d’abord un autre modèle par défaut pour cette utilisation avant de le désactiver.'
      )
      return
    }

    const cleanName =
      String(
        draft.name || ''
      ).trim()

    if (!cleanName) {
      setError(
        'Donne un nom à ton modèle.'
      )
      return
    }

    if (!user?.id) {
      setError(
        'Impossible d’identifier ton compte.'
      )
      return
    }

    setSaving(true)
    setError('')
    setNotice('')

    try {
      if (editingId) {
        const saved =
          await updateEmailTemplate(
            editingId,
            {
              name: cleanName,
              usage: draft.usage,
              subjectTemplate:
                draft.subjectTemplate,
              bodyTemplate:
                draft.bodyTemplate,
              active:
                draft.active,
            }
          )

        setTemplates(
          current =>
            current
              .map(
                template =>
                  template.id ===
                  saved.id
                    ? saved
                    : template
              )
              .sort(
                (a, b) =>
                  a.name.localeCompare(
                    b.name,
                    'fr'
                  )
              )
        )

        setNotice(
          'Modèle d’email enregistré.'
        )
      } else {
        const created =
          await createEmailTemplate({
            userId: user.id,
            name: cleanName,
            usage: draft.usage,
            subjectTemplate:
              draft.subjectTemplate,
            bodyTemplate:
              draft.bodyTemplate,
            active:
              draft.active,
          })

        setTemplates(
          current =>
            [
              ...current,
              created,
            ].sort(
              (a, b) =>
                a.name.localeCompare(
                  b.name,
                  'fr'
                )
            )
        )

        setNotice(
          'Modèle d’email créé.'
        )
      }

      setEditorOpen(false)
      setEditingId(null)

      setDraft({
        ...EMPTY_TEMPLATE,
      })
    } catch (saveError) {
      console.error(
        '[HB+] Enregistrement modèle email :',
        saveError
      )

      setError(
        saveError?.message ||
        'Impossible d’enregistrer ce modèle.'
      )
    } finally {
      setSaving(false)
    }
  }


  async function definirParDefaut(
    template
  ) {
    if (
      saving ||
      !template?.id ||
      template.active === false ||
      template.isDefault
    ) {
      return
    }

    setSaving(true)
    setError('')
    setNotice('')

    try {
      const saved =
        await setEmailTemplateDefault(
          template.id
        )

      setTemplates(
        current =>
          current.map(
            item => {
              if (
                item.usage !==
                saved.usage
              ) {
                return item
              }

              return {
                ...item,
                isDefault:
                  item.id ===
                  saved.id,
              }
            }
          )
      )

      setNotice(
        `« ${saved.name} » est maintenant le modèle utilisé par défaut pour ${USAGE_LABELS[saved.usage] || saved.usage}.`
      )
    } catch (defaultError) {
      console.error(
        '[HB+] Modèle email par défaut :',
        defaultError
      )

      setError(
        defaultError?.message ||
        'Impossible de définir ce modèle par défaut.'
      )
    } finally {
      setSaving(false)
    }
  }


  async function supprimer(
    template
  ) {
    if (
      saving ||
      !template?.id
    ) {
      return
    }

    if (template.isDefault) {
      setError(
        'Ce modèle est actuellement utilisé par défaut. Définis d’abord un autre modèle par défaut pour cette utilisation avant de le supprimer.'
      )
      setNotice('')
      return
    }

    const confirmed =
      window.confirm(
        `Supprimer le modèle « ${template.name} » ?`
      )

    if (!confirmed) {
      return
    }

    setSaving(true)
    setError('')
    setNotice('')

    try {
      await deleteEmailTemplate(
        template.id
      )

      setTemplates(
        current =>
          current.filter(
            item =>
              item.id !==
              template.id
          )
      )

      if (
        editingId ===
        template.id
      ) {
        setEditorOpen(false)
        setEditingId(null)

        setDraft({
          ...EMPTY_TEMPLATE,
        })
      }

      setNotice(
        'Modèle d’email supprimé.'
      )
    } catch (deleteError) {
      console.error(
        '[HB+] Suppression modèle email :',
        deleteError
      )

      setError(
        deleteError?.message ||
        'Impossible de supprimer ce modèle.'
      )
    } finally {
      setSaving(false)
    }
  }


  return (
    <Card variant="soft">
      <div className="hb-email-templates-header">
        <div>
          <p className="hb-panel-label">
            Communication
          </p>

          <h2 className="hb-type-t3">
            Mes modèles d’emails
          </h2>

          <p className="hb-settings-activity-intro">
            Prépare tes emails plus rapidement
            dans le CRM tout en gardant la
            validation avant envoi.
          </p>
        </div>

        {!editorOpen && (
          <Button
            type="button"
            onClick={
              ouvrirCreation
            }
          >
            + Nouveau modèle
          </Button>
        )}
      </div>


      {loading ? (
        <p>Chargement…</p>
      ) : (
        <div className="hb-email-templates-settings">

          {templates.length === 0 ? (
            <p className="hb-email-templates-empty">
              Aucun modèle d’email pour le moment.
            </p>
          ) : (
            <div className="hb-email-templates-list">
              {templates.map(
                template => (
                  <div
                    key={template.id}
                    className={
                      `hb-email-template-item${
                        template.active === false
                          ? ' is-inactive'
                          : ''
                      }`
                    }
                  >
                    <div className="hb-email-template-summary">
                      <strong>
                        {template.name}
                      </strong>

                      <span>
                        {USAGE_LABELS[
                          template.usage
                        ] ||
                          template.usage}
                      </span>

                      {template.subjectTemplate ? (
                        <small>
                          Objet :{' '}
                          {
                            template
                              .subjectTemplate
                          }
                        </small>
                      ) : (
                        <small>
                          Aucun objet prédéfini
                        </small>
                      )}

                      {template.isDefault && (
                        <small className="hb-email-template-default-label">
                          Par défaut
                        </small>
                      )}

                      {template.active === false && (
                        <small>
                          Modèle désactivé
                        </small>
                      )}
                    </div>

                    <div className="hb-email-template-actions">
                      {!template.isDefault && (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() =>
                            definirParDefaut(
                              template
                            )
                          }
                          disabled={
                            saving ||
                            template.active === false
                          }
                          title={
                            template.active === false
                              ? 'Active ce modèle avant de le définir par défaut.'
                              : 'Utiliser automatiquement ce modèle dans le CRM.'
                          }
                        >
                          Définir par défaut
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          ouvrirEdition(
                            template
                          )
                        }
                      >
                        Modifier
                      </Button>

                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          supprimer(
                            template
                          )
                        }
                        disabled={
                          saving
                        }
                      >
                        Supprimer
                      </Button>
                    </div>
                  </div>
                )
              )}
            </div>
          )}


          {editorOpen && (
            <div className="hb-email-template-editor">
              <h3>
                {editingId
                  ? 'Modifier le modèle'
                  : 'Nouveau modèle'}
              </h3>

              <div className="hb-activity-grid">
                <label>
                  <span>
                    Nom du modèle
                  </span>

                  <input
                    value={
                      draft.name
                    }
                    placeholder="Ex. Relance devis"
                    onChange={e =>
                      patchDraft(
                        'name',
                        e.target.value
                      )
                    }
                  />
                </label>

                <label>
                  <span>
                    Utilisation
                  </span>

                  <select
                    value={
                      draft.usage
                    }
                    onChange={e =>
                      patchDraft(
                        'usage',
                        e.target.value
                      )
                    }
                  >
                    {Object.entries(
                      USAGE_LABELS
                    ).map(
                      ([
                        value,
                        label,
                      ]) => (
                        <option
                          key={value}
                          value={value}
                        >
                          {label}
                        </option>
                      )
                    )}
                  </select>
                </label>

                <label className="is-wide">
                  <span>
                    Objet
                  </span>

                  <input
                    value={
                      draft.subjectTemplate
                    }
                    placeholder="Ex. Votre devis {{numero_devis}}"
                    onChange={e =>
                      patchDraft(
                        'subjectTemplate',
                        e.target.value
                      )
                    }
                  />
                </label>

                <label className="is-wide">
                  <span>
                    Message
                  </span>

                  <textarea
                    rows="9"
                    value={
                      draft.bodyTemplate
                    }
                    placeholder={
                      'Bonjour {{prenom}},\n\n...'
                    }
                    onChange={e =>
                      patchDraft(
                        'bodyTemplate',
                        e.target.value
                      )
                    }
                  />
                </label>

                <label className="hb-activity-check">
                  <input
                    type="checkbox"
                    checked={
                      draft.active
                    }
                    onChange={e =>
                      patchDraft(
                        'active',
                        e.target.checked
                      )
                    }
                  />

                  <span>
                    Modèle actif
                  </span>
                </label>
              </div>

              <div className="hb-email-template-variables">
                <strong>
                  Variables disponibles
                </strong>

                <div>
                  {AVAILABLE_VARIABLES.map(
                    variable => (
                      <code
                        key={
                          variable
                        }
                      >
                        {variable}
                      </code>
                    )
                  )}
                </div>
              </div>

              <div className="hb-email-template-editor-actions">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={
                    fermerEditeur
                  }
                  disabled={
                    saving
                  }
                >
                  Annuler
                </Button>

                <Button
                  type="button"
                  onClick={
                    enregistrer
                  }
                  disabled={
                    saving
                  }
                >
                  {saving
                    ? 'Enregistrement…'
                    : editingId
                    ? 'Enregistrer'
                    : 'Créer le modèle'}
                </Button>
              </div>
            </div>
          )}


          <section className="hb-email-signature-settings">
            <div className="hb-email-signature-heading">
              <div>
                <h3>
                  Signature e-mail
                </h3>

                <p>
                  Ajoute automatiquement ta signature à la fin des e-mails préparés dans le CRM.
                </p>
              </div>

              <label className="hb-email-signature-toggle">
                <input
                  type="checkbox"
                  checked={
                    signatureEnabled
                  }
                  disabled={
                    signatureLoading ||
                    signatureSaving
                  }
                  onChange={e => {
                    setSignatureEnabled(
                      e.target.checked
                    )
                    setError('')
                    setNotice('')
                  }}
                />

                <span>
                  Ajouter automatiquement
                </span>
              </label>
            </div>

            {signatureLoading ? (
              <p className="hb-email-signature-loading">
                Chargement de la signature…
              </p>
            ) : (
              <>
                <label className="hb-email-signature-field">
                  <span>
                    Ma signature
                  </span>

                  <textarea
                    rows="7"
                    value={signature}
                    disabled={
                      signatureSaving
                    }
                    placeholder={
                      'Ex.\nLogane\nHB+\n06 00 00 00 00\nwww.monsite.fr'
                    }
                    onChange={e => {
                      setSignature(
                        e.target.value
                      )
                      setError('')
                      setNotice('')
                    }}
                  />
                </label>

                <div className="hb-email-signature-image-section">
                  <div className="hb-email-signature-image-header">
                    <div>
                      <strong>
                        Signature en image
                      </strong>

                      <small>
                        PNG, JPG ou WebP - 5 Mo maximum.
                      </small>
                    </div>

                    <input
                      ref={
                        signatureFileInputRef
                      }
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hb-email-signature-file-input"
                      onChange={event => {
                        const file =
                          event.target
                            .files?.[0]

                        if (file) {
                          importerSignatureImage(
                            file
                          )
                        }
                      }}
                    />

                    <Button
                      type="button"
                      variant="secondary"
                      disabled={
                        signatureImageBusy ||
                        signatureSaving
                      }
                      onClick={() => {
                        signatureFileInputRef
                          .current
                          ?.click()
                      }}
                    >
                      {signatureImagePath
                        ? 'Remplacer'
                        : 'Importer une image'}
                    </Button>
                  </div>

                  {signatureImageUrl ? (
                    <div className="hb-email-signature-preview">
                      <div className="hb-email-signature-preview-toolbar">
                        <span>
                          Aperçu
                        </span>

                        <span>
                          {signatureImageWidth} px
                        </span>
                      </div>

                      <div className="hb-email-signature-preview-canvas">
                        <div
                          className="hb-email-signature-resizable"
                          style={{
                            width:
                              `${signatureImageWidth}px`,
                          }}
                        >
                          <img
                            src={
                              signatureImageUrl
                            }
                            alt="Aperçu de la signature e-mail"
                            draggable="false"
                          />

                          {[
                            'top-left',
                            'top-right',
                            'bottom-left',
                            'bottom-right',
                          ].map(
                            corner => (
                              <button
                                key={
                                  corner
                                }
                                type="button"
                                aria-label={
                                  `Redimensionner depuis ${corner}`
                                }
                                className={
                                  `hb-email-signature-resize-handle is-${corner}`
                                }
                                onPointerDown={
                                  event =>
                                    commencerResizeSignature(
                                      event,
                                      corner
                                    )
                                }
                              />
                            )
                          )}
                        </div>
                      </div>

                      <div className="hb-email-signature-image-footer">
                        <span>
                          Fais glisser un coin pour ajuster la taille.
                        </span>

                        <button
                          type="button"
                          className="hb-email-signature-remove"
                          disabled={
                            signatureImageBusy ||
                            signatureSaving
                          }
                          onClick={
                            supprimerSignatureImage
                          }
                        >
                          Supprimer l’image
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="hb-email-signature-empty-image">
                      <span>
                        Aucune image importée
                      </span>
                    </div>
                  )}
                </div>

                <div className="hb-email-signature-actions">
                  <Button
                    type="button"
                    onClick={
                      enregistrerSignature
                    }
                    disabled={
                      signatureSaving
                    }
                  >
                    {signatureSaving
                      ? 'Enregistrement…'
                      : 'Enregistrer la signature'}
                  </Button>
                </div>
              </>
            )}
          </section>


          {notice ? (
            <p className="hb-activity-message is-success">
              {notice}
            </p>
          ) : null}

          {error ? (
            <p
              className="hb-activity-message is-error"
              role="alert"
            >
              {error}
            </p>
          ) : null}
        </div>
      )}
    </Card>
  )
}
