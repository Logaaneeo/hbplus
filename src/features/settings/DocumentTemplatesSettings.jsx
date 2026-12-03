import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import {
  EditorContent,
  useEditor,
} from '@tiptap/react'

import {
  Node,
} from '@tiptap/core'

import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import Image from '@tiptap/extension-image'

import {
  Color,
  FontFamily,
  FontSize,
  TextStyle,
} from '@tiptap/extension-text-style'

import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Building2,
  Eye,
  FileImage,
  FileText,
  Italic,
  List,
  ListOrdered,
  Plus,
  Redo2,
  Save,
  Scissors,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
  X,
} from 'lucide-react'

import {
  COMMERCIAL_DOCUMENT_TYPES,
  createDocumentTemplate,
  deleteDocumentTemplate,
  duplicateDocumentTemplate,
  loadDocumentTemplates,
  updateDocumentTemplate,
} from '../../services/commercialDocumentService.js'

import {
  COMMERCIAL_DOCUMENT_VARIABLES,
} from '../../services/commercialDocumentRenderer.js'

import {
  Button,
} from '../../components/ui'

import {
  createDocumentAssetSignedUrl,
  deleteDocumentTemplateAsset,
  loadActivityLogo,
  uploadDocumentTemplateImage,
} from '../../services/documentTemplateAssetService.js'


const HBPageBreak =
  Node.create({
    name: 'hbPageBreak',

    group: 'block',

    atom: true,

    selectable: true,

    parseHTML() {
      return [
        {
          tag:
            'div[data-hb-page-break="true"]',
        },
      ]
    },

    renderHTML() {
      return [
        'div',
        {
          'data-hb-page-break':
            'true',

          class:
            'hb-miniword-page-break',
        },
      ]
    },
  })


const HBPrivateImage =
  Image.extend({
    name: 'hbPrivateImage',

    addAttributes() {
      return {
        ...this.parent?.(),

        storagePath: {
          default: null,

          parseHTML:
            element =>
              element.getAttribute(
                'data-storage-path'
              ),

          renderHTML: () => ({}),
        },

        width: {
          default: null,

          parseHTML:
            element =>
              element.getAttribute(
                'width'
              ),

          renderHTML:
            attributes =>
              attributes.width
                ? {
                    width:
                      attributes.width,
                  }
                : {},
        },

        height: {
          default: null,

          parseHTML:
            element =>
              element.getAttribute(
                'height'
              ),

          renderHTML:
            attributes =>
              attributes.height
                ? {
                    height:
                      attributes.height,
                  }
                : {},
        },

        assetKind: {
          default: 'image',

          parseHTML:
            element =>
              element.getAttribute(
                'data-asset-kind'
              ) ||
              'image',

          renderHTML: () => ({}),
        },
      }
    },
  })


function sanitizeRichContentForStorage(
  value
) {
  if (
    value == null ||
    typeof value !== 'object'
  ) {
    return value
  }

  if (Array.isArray(value)) {
    return value.map(
      sanitizeRichContentForStorage
    )
  }

  const next = {
    ...value,
  }

  if (
    next.type ===
    'hbPrivateImage'
  ) {
    next.attrs = {
      ...(next.attrs || {}),
      src: null,
    }
  }

  if (Array.isArray(next.content)) {
    next.content =
      next.content.map(
        sanitizeRichContentForStorage
      )
  }

  return next
}


async function hydratePrivateImageSources(
  value
) {
  if (
    value == null ||
    typeof value !== 'object'
  ) {
    return value
  }

  if (Array.isArray(value)) {
    return Promise.all(
      value.map(
        hydratePrivateImageSources
      )
    )
  }

  const next = {
    ...value,
  }

  if (
    next.type ===
    'hbPrivateImage'
  ) {
    const storagePath =
      next.attrs?.storagePath ||
      null

    const assetKind =
      next.attrs?.assetKind ||
      'image'

    let signedUrl = null

    if (
      assetKind ===
      'activityLogo'
    ) {
      try {
        const logo =
          await loadActivityLogo()

        signedUrl =
          logo?.signedUrl ||
          null
      } catch (error) {
        console.error(
          '[HB+] Chargement logo document :',
          error
        )
      }
    } else if (storagePath) {
      try {
        signedUrl =
          await createDocumentAssetSignedUrl(
            storagePath
          )
      } catch (error) {
        console.error(
          '[HB+] Signed URL image document :',
          error
        )
      }
    }

    next.attrs = {
      ...(next.attrs || {}),
      src:
        signedUrl ||
        null,
    }
  }

  if (Array.isArray(next.content)) {
    next.content =
      await Promise.all(
        next.content.map(
          hydratePrivateImageSources
        )
      )
  }

  return next
}


const DEFAULT_PAGE_SETTINGS = {
  format: 'A4',

  orientation:
    'portrait',

  margins: {
    top: 20,
    right: 20,
    bottom: 20,
    left: 20,
  },

  headerHeight: 15,
  footerHeight: 15,

  showPageNumbers:
    false,
}


function normalizePageSettings(
  value
) {
  const source =
    value &&
    typeof value === 'object'
      ? value
      : {}

  const sourceMargins =
    source.margins &&
    typeof source.margins === 'object'
      ? source.margins
      : {}

  return {
    ...DEFAULT_PAGE_SETTINGS,
    ...source,

    margins: {
      ...DEFAULT_PAGE_SETTINGS.margins,
      ...sourceMargins,
    },
  }
}


const EMPTY_TEMPLATE = {
  name: '',
  documentType:
    COMMERCIAL_DOCUMENT_TYPES.CONTRACT,
  contentTemplate: '',
  contentRich: null,

  pageSettings:
    normalizePageSettings(
      null
    ),

  headerRich: null,
  footerRich: null,

  active: true,
}


const TYPE_LABELS = {
  [COMMERCIAL_DOCUMENT_TYPES.CONTRACT]:
    'Contrat',

  [COMMERCIAL_DOCUMENT_TYPES.MISSION_LETTER]:
    'Lettre de mission',

  [COMMERCIAL_DOCUMENT_TYPES.COMMERCIAL_PROPOSAL]:
    'Proposition commerciale',

  [COMMERCIAL_DOCUMENT_TYPES.CUSTOM]:
    'Document personnalisé',

  [COMMERCIAL_DOCUMENT_TYPES.TRAINING_CONVENTION]:
    'Convention de formation',

  [COMMERCIAL_DOCUMENT_TYPES.TRAINING_CONTRACT]:
    'Contrat de formation',

  [COMMERCIAL_DOCUMENT_TYPES.TRAINING_PROGRAM]:
    'Programme de formation',
}


/*
 * On classe les variables existantes sans modifier
 * le contrat du renderer.
 *
 * Toute nouvelle variable ajoutée plus tard au renderer
 * apparaîtra automatiquement dans l'une des catégories.
 */
function getVariableCategory(
  variable
) {
  const key =
    String(
      variable || ''
    ).toLowerCase()

  if (
    key.startsWith('ma_') ||
    key.includes('entreprise') ||
    key.includes('societe') ||
    key.includes('société') ||
    key.includes('siret') ||
    key.includes('siren') ||
    key.includes('adresse_entreprise') ||
    key.includes('raison_sociale')
  ) {
    return 'Mon entreprise'
  }

  if (
    key.includes('client') ||
    key.includes('cliente') ||
    key.includes('contact')
  ) {
    return 'Client'
  }

  if (
    key.includes('prestation') ||
    key.includes('mission') ||
    key.includes('projet') ||
    key.includes('service')
  ) {
    return 'Prestation & mission'
  }

  if (
    key.includes('devis') ||
    key.includes('facture') ||
    key.includes('montant') ||
    key.includes('prix') ||
    key.includes('total') ||
    key.includes('tva') ||
    key.includes('paiement') ||
    key.includes('acompte')
  ) {
    return 'Commercial & paiement'
  }

  if (
    key.includes('date') ||
    key.includes('delai') ||
    key.includes('délai') ||
    key.includes('echeance') ||
    key.includes('échéance') ||
    key.includes('duree') ||
    key.includes('durée')
  ) {
    return 'Dates & délais'
  }

  return 'Autres'
}


const VARIABLE_CATEGORY_ORDER = [
  'Mon entreprise',
  'Client',
  'Prestation & mission',
  'Commercial & paiement',
  'Dates & délais',
  'Autres',
]


function formatVariableLabel(
  variable
) {
  return String(
    variable || ''
  )
    .replaceAll('_', ' ')
    .replace(/\b\w/g, char =>
      char.toUpperCase()
    )
}


function previewValueForVariable(
  variable
) {
  const key =
    String(
      variable || ''
    ).toLowerCase()

  if (
    key.includes('raison_sociale') ||
    key.includes('entreprise') ||
    key.includes('societe')
  ) {
    return 'Studio Horizon'
  }

  if (
    key.includes('cliente_nom') ||
    key.includes('client_nom') ||
    key.includes('nom_complet')
  ) {
    return 'Sophie Martin'
  }

  if (
    key.includes('prenom')
  ) {
    return 'Sophie'
  }

  if (
    key.includes('email')
  ) {
    return 'sophie@exemple.fr'
  }

  if (
    key.includes('telephone')
  ) {
    return '06 12 34 56 78'
  }

  if (
    key.includes('siret')
  ) {
    return '123 456 789 00012'
  }

  if (
    key.includes('adresse')
  ) {
    return '12 rue des Entrepreneurs, 31000 Toulouse'
  }

  if (
    key.includes('prestation') ||
    key.includes('mission')
  ) {
    return 'Accompagnement stratégique'
  }

  if (
    key.includes('montant') ||
    key.includes('prix') ||
    key.includes('total')
  ) {
    return '1 200,00 €'
  }

  if (
    key.includes('tva')
  ) {
    return '20 %'
  }

  if (
    key.includes('date')
  ) {
    return '12 septembre 2026'
  }

  if (
    key.includes('delai') ||
    key.includes('délai')
  ) {
    return '30 jours'
  }

  if (
    key.includes('numero') ||
    key.includes('numéro')
  ) {
    return 'DOC-2026-001'
  }

  return `Exemple ${formatVariableLabel(
    variable
  ).toLowerCase()}`
}


function renderPreview(
  content
) {
  let output =
    String(
      content || ''
    )

  COMMERCIAL_DOCUMENT_VARIABLES.forEach(
    variable => {
      const token =
        `{{${variable}}}`

      output =
        output.split(
          token
        ).join(
          previewValueForVariable(
            variable
          )
        )
    }
  )

  return output
}


export default function DocumentTemplatesSettings({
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
    previewOpen,
    setPreviewOpen,
  ] = useState(false)

  const [
    documentView,
    setDocumentView,
  ] = useState('list')

  const [
    variableSearch,
    setVariableSearch,
  ] = useState('')

  const imageInputRef =
    useRef(null)

  const [
    activeEditorZone,
    setActiveEditorZone,
  ] = useState('body')

  const [
    assetUploading,
    setAssetUploading,
  ] = useState(false)

  const headerEditor =
    useEditor({
      extensions: [
        StarterKit,

        Underline,

        TextStyle,
        FontFamily,
        FontSize,
        Color,

        HBPrivateImage.configure({
          inline: false,
          allowBase64: false,
          resize: {
            enabled: true,
            minWidth: 40,
            minHeight: 40,
            alwaysPreserveAspectRatio: true,
          },
        }),

        TextAlign.configure({
          types: [
            'heading',
            'paragraph',
          ],

          alignments: [
            'left',
            'center',
            'right',
            'justify',
          ],
        }),
      ],

      content: '',

      editorProps: {
        attributes: {
          class:
            'hb-miniword-content hb-miniword-header-content',
        },
      },

      onFocus() {
        setActiveEditorZone(
          'header'
        )
      },

      onUpdate({
        editor:
          currentEditor,
      }) {
        const richContent =
          sanitizeRichContentForStorage(
            currentEditor.getJSON()
          )

        setDraft(
          current => ({
            ...current,

            headerRich:
              richContent,
          })
        )

        setError('')
        setNotice('')
      },
    })


  const editor =
    useEditor({
      extensions: [
        StarterKit,

        Underline,

        TextStyle,
        FontFamily,
        FontSize,
        Color,

        HBPageBreak,

        HBPrivateImage.configure({
          inline: false,
          allowBase64: false,
          resize: {
            enabled: true,
            minWidth: 40,
            minHeight: 40,
            alwaysPreserveAspectRatio: true,
          },
        }),

        TextAlign.configure({
          types: [
            'heading',
            'paragraph',
          ],

          alignments: [
            'left',
            'center',
            'right',
            'justify',
          ],
        }),
      ],

      content: '',

      editorProps: {
        attributes: {
          class:
            'hb-miniword-content',
        },
      },

      onFocus() {
        setActiveEditorZone(
          'body'
        )
      },

      onUpdate({
        editor:
          currentEditor,
      }) {
        const plainText =
          currentEditor.getText({
            blockSeparator:
              '\n',
          })

        const richContent =
          sanitizeRichContentForStorage(
            currentEditor.getJSON()
          )

        setDraft(
          current => ({
            ...current,

            contentTemplate:
              plainText,

            contentRich:
              richContent,
          })
        )

        setError('')
        setNotice('')
      },
    })


  const footerEditor =
    useEditor({
      extensions: [
        StarterKit,

        Underline,

        TextStyle,
        FontFamily,
        FontSize,
        Color,

        HBPrivateImage.configure({
          inline: false,
          allowBase64: false,
          resize: {
            enabled: true,
            minWidth: 40,
            minHeight: 40,
            alwaysPreserveAspectRatio: true,
          },
        }),

        TextAlign.configure({
          types: [
            'heading',
            'paragraph',
          ],

          alignments: [
            'left',
            'center',
            'right',
            'justify',
          ],
        }),
      ],

      content: '',

      editorProps: {
        attributes: {
          class:
            'hb-miniword-content hb-miniword-footer-content',
        },
      },

      onFocus() {
        setActiveEditorZone(
          'footer'
        )
      },

      onUpdate({
        editor:
          currentEditor,
      }) {
        const richContent =
          sanitizeRichContentForStorage(
            currentEditor.getJSON()
          )

        setDraft(
          current => ({
            ...current,

            footerRich:
              richContent,
          })
        )

        setError('')
        setNotice('')
      },
    })


  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError('')

      try {
        const rows =
          await loadDocumentTemplates({
            activeOnly: false,
          })

        if (!cancelled) {
          setTemplates(
            [...rows].sort(
              (a, b) =>
                String(
                  a.nom || ''
                ).localeCompare(
                  String(
                    b.nom || ''
                  ),
                  'fr'
                )
            )
          )
        }
      } catch (loadError) {
        console.error(
          '[HB+] Chargement modèles documents :',
          loadError
        )

        if (!cancelled) {
          setError(
            'Impossible de charger tes modèles de documents.'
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


  const activeEditor =
    activeEditorZone ===
    'header'
      ? headerEditor
      : activeEditorZone ===
          'footer'
        ? footerEditor
        : editor


  const groupedVariables =
    useMemo(
      () => {
        const search =
          variableSearch
            .trim()
            .toLowerCase()

        const groups = {}

        VARIABLE_CATEGORY_ORDER.forEach(
          category => {
            groups[category] = []
          }
        )

        COMMERCIAL_DOCUMENT_VARIABLES
          .filter(
            variable =>
              !search ||
              String(
                variable
              )
                .toLowerCase()
                .includes(
                  search
                ) ||
              formatVariableLabel(
                variable
              )
                .toLowerCase()
                .includes(
                  search
                )
          )
          .forEach(
            variable => {
              const category =
                getVariableCategory(
                  variable
                )

              groups[
                category
              ].push(
                variable
              )
            }
          )

        return groups
      },
      [
        variableSearch,
      ]
    )


  const rootTemplates =
    templates.filter(
      template =>
        !template.parent_template_id
    )

  function copiesForTemplate(
    templateId
  ) {
    return templates.filter(
      template =>
        Number(
          template.parent_template_id
        ) ===
        Number(templateId)
    )
  }


  const currentTemplate =
    templates.find(
      template =>
        template.id ===
        editingId
    ) || null


  const previewContent =
    useMemo(
      () =>
        renderPreview(
          draft.contentTemplate
        ),
      [
        draft.contentTemplate,
      ]
    )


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
    setDocumentView('editor')
    setEditingId(null)

    setDraft({
      ...EMPTY_TEMPLATE,

      pageSettings:
        normalizePageSettings(
          null
        ),
    })

    setVariableSearch('')
    setPreviewOpen(false)
    setError('')
    setNotice('')

    requestAnimationFrame(
      () => {
        headerEditor?.commands.setContent(
          ''
        )

        editor?.commands.setContent(
          ''
        )

        footerEditor?.commands.setContent(
          ''
        )

        setActiveEditorZone(
          'body'
        )

        editor?.commands.focus()
      }
    )
  }


  async function ouvrirEdition(
    template
  ) {
    setDocumentView('editor')

    setEditingId(
      template.id
    )

    setDraft({
      name:
        template.nom ||
        '',

      documentType:
        template.document_type ||
        COMMERCIAL_DOCUMENT_TYPES.CUSTOM,

      contentTemplate:
        template.content_template ||
        '',

      contentRich:
        template.content_rich ??
        null,

      pageSettings:
        normalizePageSettings(
          template.page_settings
        ),

      headerRich:
        template.header_rich ??
        null,

      footerRich:
        template.footer_rich ??
        null,

      active:
        template.actif !== false,
    })

    if (headerEditor) {
      const hydratedHeader =
        template.header_rich
          ? await hydratePrivateImageSources(
              template.header_rich
            )
          : ''

      headerEditor.commands.setContent(
        hydratedHeader
      )
    }

    if (editor) {
      if (
        template.content_rich
      ) {
        const hydratedContent =
          await hydratePrivateImageSources(
            template.content_rich
          )

        editor.commands.setContent(
          hydratedContent
        )
      } else {
        /*
         * Compatibilité des modèles historiques :
         * Tiptap reçoit directement le texte brut.
         */
        editor.commands.setContent(
          String(
            template.content_template ||
            ''
          )
        )
      }
    }

    if (footerEditor) {
      const hydratedFooter =
        template.footer_rich
          ? await hydratePrivateImageSources(
              template.footer_rich
            )
          : ''

      footerEditor.commands.setContent(
        hydratedFooter
      )
    }

    setActiveEditorZone(
      'body'
    )

    setVariableSearch('')
    setPreviewOpen(false)
    setError('')
    setNotice('')
  }


  async function insererImageDocument(
    event
  ) {
    const file =
      event.target.files?.[0] ||
      null

    event.target.value = ''

    if (
      !file ||
      !activeEditor ||
      assetUploading
    ) {
      return
    }

    setAssetUploading(true)
    setError('')
    setNotice('')

    let uploadedPath = null

    try {
      const uploaded =
        await uploadDocumentTemplateImage({
          file,
          templateId:
            editingId ||
            null,
        })

      uploadedPath =
        uploaded.path

      const signedUrl =
        await createDocumentAssetSignedUrl(
          uploaded.path
        )

      if (!signedUrl) {
        throw new Error(
          'Impossible de préparer l’image.'
        )
      }

      activeEditor
        .chain()
        .focus()
        .insertContent({
          type:
            'hbPrivateImage',

          attrs: {
            src:
              signedUrl,

            storagePath:
              uploaded.path,

            assetKind:
              'image',

            alt:
              file.name ||
              'Image',

            title:
              file.name ||
              null,
          },
        })
        .run()

      setNotice(
        'Image insérée dans le document.'
      )
    } catch (uploadError) {
      console.error(
        '[HB+] Insertion image document :',
        uploadError
      )

      if (uploadedPath) {
        try {
          await deleteDocumentTemplateAsset(
            uploadedPath
          )
        } catch (cleanupError) {
          console.error(
            '[HB+] Nettoyage image document :',
            cleanupError
          )
        }
      }

      setError(
        uploadError?.message ||
        'Impossible d’insérer cette image.'
      )
    } finally {
      setAssetUploading(false)
    }
  }


  async function insererLogoEntreprise() {
    if (
      !activeEditor ||
      assetUploading
    ) {
      return
    }

    setAssetUploading(true)
    setError('')
    setNotice('')

    try {
      const logo =
        await loadActivityLogo()

      if (
        !logo?.path ||
        !logo?.signedUrl
      ) {
        setError(
          'Ajoute d’abord le logo de ton entreprise dans Réglages → Mon activité.'
        )

        return
      }

      activeEditor
        .chain()
        .focus()
        .insertContent({
          type:
            'hbPrivateImage',

          attrs: {
            src:
              logo.signedUrl,

            /*
             * Logo dynamique :
             * on ne persiste pas son chemin.
             * Le modèle recharge toujours
             * le logo courant de l'activité.
             */
            storagePath:
              null,

            assetKind:
              'activityLogo',

            alt:
              'Logo de l’entreprise',

            title:
              'Logo de l’entreprise',
          },
        })
        .run()

      setNotice(
        'Logo inséré dans le document.'
      )
    } catch (logoError) {
      console.error(
        '[HB+] Insertion logo document :',
        logoError
      )

      setError(
        logoError?.message ||
        'Impossible d’insérer le logo.'
      )
    } finally {
      setAssetUploading(false)
    }
  }


  function insererSautDePage() {
    if (!editor) {
      return
    }

    editor
      .chain()
      .focus()
      .insertContent({
        type:
          'hbPageBreak',
      })
      .run()
  }


  function insererVariable(
    variable
  ) {
    if (!activeEditor) {
      return
    }

    const token =
      `{{${variable}}}`

    activeEditor
      .chain()
      .focus()
      .insertContent(
        token
      )
      .run()
  }

  async function enregistrer() {
    if (saving) return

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
          await updateDocumentTemplate(
            editingId,
            {
              name:
                cleanName,

              documentType:
                draft.documentType,

              contentTemplate:
                draft.contentTemplate,

              contentRich:
                draft.contentRich,

              pageSettings:
                normalizePageSettings(
                  draft.pageSettings
                ),

              headerRich:
                draft.headerRich ??
                null,

              footerRich:
                draft.footerRich ??
                null,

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
                  String(
                    a.nom || ''
                  ).localeCompare(
                    String(
                      b.nom || ''
                    ),
                    'fr'
                  )
              )
        )

        setNotice(
          'Modèle de document enregistré.'
        )
      } else {
        const created =
          await createDocumentTemplate({
            name:
              cleanName,

            documentType:
              draft.documentType,

            contentTemplate:
              draft.contentTemplate,

            contentRich:
              draft.contentRich,

            pageSettings:
              normalizePageSettings(
                draft.pageSettings
              ),

            headerRich:
              draft.headerRich ??
              null,

            footerRich:
              draft.footerRich ??
              null,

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
                String(
                  a.nom || ''
                ).localeCompare(
                  String(
                    b.nom || ''
                  ),
                  'fr'
                )
            )
        )

        setEditingId(
          created.id
        )

        setNotice(
          'Modèle de document créé.'
        )
      }
    } catch (saveError) {
      console.error(
        '[HB+] Enregistrement modèle document :',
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


  async function dupliquer(
    template
  ) {
    if (
      saving ||
      !template?.id
    ) {
      return
    }

    setSaving(true)
    setError('')
    setNotice('')

    try {
      const duplicated =
        await duplicateDocumentTemplate(
          template
        )

      setTemplates(
        current =>
          [
            ...current,
            duplicated,
          ].sort(
            (a, b) =>
              String(
                a.nom || ''
              ).localeCompare(
                String(
                  b.nom || ''
                ),
                'fr'
              )
          )
      )

      setNotice(
        `Copie de « ${template.nom} » créée.`
      )
    } catch (duplicateError) {
      console.error(
        '[HB+] Duplication modèle document :',
        duplicateError
      )

      setError(
        duplicateError?.message ||
        'Impossible de dupliquer ce modèle.'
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

    const confirmed =
      window.confirm(
        `Supprimer le modèle « ${template.nom} » ?`
      )

    if (!confirmed) {
      return
    }

    setSaving(true)
    setError('')
    setNotice('')

    try {
      await deleteDocumentTemplate(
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
        setEditingId(null)

        setDraft({
          ...EMPTY_TEMPLATE,

          pageSettings:
            normalizePageSettings(
              null
            ),
        })

        headerEditor?.commands.setContent(
          ''
        )

        editor?.commands.setContent(
          ''
        )

        footerEditor?.commands.setContent(
          ''
        )

        setActiveEditorZone(
          'body'
        )
      }

      setNotice(
        'Modèle de document supprimé.'
      )
    } catch (deleteError) {
      console.error(
        '[HB+] Suppression modèle document :',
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
    <div className="hb-document-manager">

      {documentView === 'list' ? (
        <>
          <div className="hb-document-manager-header">
            <div>
              <p className="hb-panel-label">
                Documents
              </p>

              <h2 className="hb-type-t3">
                Mes modèles
              </h2>

              <p>
                Retrouve ici les documents que HB+
                pourra utiliser dans tes dossiers
                clients.
              </p>
            </div>

            <Button
              type="button"
              onClick={
                ouvrirCreation
              }
              disabled={saving}
            >
              <Plus size={16} />
              Nouveau modèle
            </Button>
          </div>


          {loading ? (
            <div className="hb-document-list-empty">
              Chargement des modèles…
            </div>
          ) : rootTemplates.length === 0 ? (
            <div className="hb-document-list-empty">
              <FileText size={24} />

              <strong>
                Aucun modèle pour le moment
              </strong>

              <span>
                Crée ton premier modèle de document.
              </span>
            </div>
          ) : (
            <div className="hb-document-list">

              <div className="hb-document-list-head">
                <span>
                  Document
                </span>

                <span>
                  Type
                </span>

                <span>
                  Statut
                </span>

                <span>
                  Actions
                </span>
              </div>

              {rootTemplates.map(
                template => {
                  const copies =
                    copiesForTemplate(
                      template.id
                    )

                  return (
                    <div
                      key={
                        template.id
                      }
                      className="hb-document-family"
                    >
                      <div className="hb-document-row">
                        <div className="hb-document-row-name">
                          <span className="hb-document-row-icon">
                            <FileText size={16} />
                          </span>

                          <div>
                            <strong>
                              {template.nom}
                            </strong>

                            <small>
                              Modèle principal
                            </small>
                          </div>
                        </div>

                        <div className="hb-document-row-type">
                          {TYPE_LABELS[
                            template.document_type
                          ] ||
                            'Document personnalisé'}
                        </div>

                        <div className="hb-document-row-status">
                          <span
                            className={
                              template.actif === false
                                ? 'is-off'
                                : 'is-on'
                            }
                          >
                            {template.actif === false
                              ? 'Désactivé'
                              : 'Actif'}
                          </span>
                        </div>

                        <div className="hb-document-row-actions">
                          <button
                            type="button"
                            onClick={() =>
                              ouvrirEdition(
                                template
                              )
                            }
                          >
                            Modifier
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              dupliquer(
                                template
                              )
                            }
                            disabled={saving}
                          >
                            Dupliquer
                          </button>

                          <button
                            type="button"
                            className="is-danger"
                            onClick={() =>
                              supprimer(
                                template
                              )
                            }
                            disabled={saving}
                          >
                            Supprimer
                          </button>
                        </div>
                      </div>


                      {copies.length > 0 && (
                        <div className="hb-document-copies">
                          {copies.map(
                            copy => (
                              <div
                                key={
                                  copy.id
                                }
                                className="hb-document-copy-row"
                              >
                                <div className="hb-document-copy-name">
                                  <span className="hb-document-copy-branch">
                                    ↳
                                  </span>

                                  <FileText size={13} />

                                  <div>
                                    <strong>
                                      {copy.nom}
                                    </strong>

                                    <small>
                                      Copie du modèle
                                    </small>
                                  </div>
                                </div>

                                <div className="hb-document-copy-type">
                                  {TYPE_LABELS[
                                    copy.document_type
                                  ] ||
                                    'Document personnalisé'}
                                </div>

                                <div className="hb-document-copy-status">
                                  <span
                                    className={
                                      copy.actif === false
                                        ? 'is-off'
                                        : 'is-on'
                                    }
                                  >
                                    {copy.actif === false
                                      ? 'Désactivé'
                                      : 'Actif'}
                                  </span>
                                </div>

                                <div className="hb-document-copy-actions">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      ouvrirEdition(
                                        copy
                                      )
                                    }
                                  >
                                    Modifier
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      dupliquer(
                                        copy
                                      )
                                    }
                                    disabled={saving}
                                  >
                                    Dupliquer
                                  </button>

                                  <button
                                    type="button"
                                    className="is-danger"
                                    onClick={() =>
                                      supprimer(
                                        copy
                                      )
                                    }
                                    disabled={saving}
                                  >
                                    Supprimer
                                  </button>
                                </div>
                              </div>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  )
                }
              )}
            </div>
          )}


          {error && (
            <p
              className="hb-activity-message is-error"
              role="alert"
            >
              {error}
            </p>
          )}

          {notice && (
            <p className="hb-activity-message is-success">
              {notice}
            </p>
          )}
        </>
      ) : (
        <>
          <div className="hb-document-editor-page-header">
            <button
              type="button"
              className="hb-document-back-button"
              onClick={() => {
                setDocumentView('list')
                setPreviewOpen(false)
              }}
            >
              ← Retour aux documents
            </button>

            <div className="hb-document-editor-page-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setPreviewOpen(true)
                }
              >
                <Eye size={16} />
                Aperçu
              </Button>

              <Button
                type="button"
                onClick={
                  enregistrer
                }
                disabled={saving}
              >
                <Save size={16} />

                {saving
                  ? 'Enregistrement…'
                  : 'Enregistrer'}
              </Button>
            </div>
          </div>


          <div className="hb-document-editor-meta">
            <input
              type="text"
              value={
                draft.name
              }
              onChange={
                event =>
                  patchDraft(
                    'name',
                    event.target.value
                  )
              }
              placeholder="Nom du modèle"
            />

            <select
              value={
                draft.documentType
              }
              onChange={
                event =>
                  patchDraft(
                    'documentType',
                    event.target.value
                  )
              }
            >
              {Object.entries(
                TYPE_LABELS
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

            <label className="hb-document-active-toggle">
              <input
                type="checkbox"
                checked={
                  draft.active
                }
                onChange={
                  event =>
                    patchDraft(
                      'active',
                      event.target.checked
                    )
                }
              />

              <span>
                <span className="hb-document-toggle-control" />
                Modèle actif
              </span>
            </label>
          </div>


          <div className="hb-document-editor-workspace">
            <section className="hb-document-editor-main">
              <div className="hb-miniword">
                <div className="hb-miniword-toolbar">

                  <div className="hb-miniword-toolbar-group">
                    <button
                      type="button"
                      title="Annuler"
                      disabled={
                        !editor?.can()
                          .chain()
                          .focus()
                          .undo()
                          .run()
                      }
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .undo()
                          .run()
                      }
                    >
                      <Undo2 size={15} />
                    </button>

                    <button
                      type="button"
                      title="Rétablir"
                      disabled={
                        !editor?.can()
                          .chain()
                          .focus()
                          .redo()
                          .run()
                      }
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .redo()
                          .run()
                      }
                    >
                      <Redo2 size={15} />
                    </button>
                  </div>


                  <div className="hb-miniword-toolbar-group">
                    <select
                      aria-label="Style du paragraphe"
                      value={
                        editor?.isActive(
                          'heading',
                          {
                            level: 1,
                          }
                        )
                          ? 'h1'
                          : editor?.isActive(
                              'heading',
                              {
                                level: 2,
                              }
                            )
                            ? 'h2'
                            : editor?.isActive(
                                'heading',
                                {
                                  level: 3,
                                }
                              )
                              ? 'h3'
                              : 'paragraph'
                      }
                      onChange={
                        event => {
                          const value =
                            event.target.value

                          if (
                            value ===
                            'paragraph'
                          ) {
                            editor
                              ?.chain()
                              .focus()
                              .setParagraph()
                              .run()

                            return
                          }

                          const level =
                            Number(
                              value.replace(
                                'h',
                                ''
                              )
                            )

                          editor
                            ?.chain()
                            .focus()
                            .toggleHeading({
                              level,
                            })
                            .run()
                        }
                      }
                    >
                      <option value="paragraph">
                        Texte normal
                      </option>

                      <option value="h1">
                        Titre 1
                      </option>

                      <option value="h2">
                        Titre 2
                      </option>

                      <option value="h3">
                        Titre 3
                      </option>
                    </select>
                  </div>


                  <div className="hb-miniword-toolbar-group hb-miniword-toolbar-typography">
                    <select
                      className="hb-miniword-toolbar-select hb-miniword-font-select"
                      aria-label="Police"
                      value={
                        editor?.getAttributes(
                          'textStyle'
                        )?.fontFamily || ''
                      }
                      onChange={event => {
                        const value =
                          event.target.value

                        const chain =
                          editor
                            ?.chain()
                            .focus()

                        if (!chain) return

                        if (value) {
                          chain
                            .setFontFamily(
                              value
                            )
                            .run()
                        } else {
                          chain
                            .unsetFontFamily()
                            .run()
                        }
                      }}
                    >
                      <option value="">
                        Police
                      </option>

                      <option value="Arial">
                        Arial
                      </option>

                      <option value="Helvetica">
                        Helvetica
                      </option>

                      <option value="Georgia">
                        Georgia
                      </option>

                      <option value="'Times New Roman'">
                        Times New Roman
                      </option>

                      <option value="Verdana">
                        Verdana
                      </option>

                      <option value="'Courier New'">
                        Courier New
                      </option>
                    </select>

                    <select
                      className="hb-miniword-toolbar-select hb-miniword-size-select"
                      aria-label="Taille du texte"
                      value={
                        editor?.getAttributes(
                          'textStyle'
                        )?.fontSize || ''
                      }
                      onChange={event => {
                        const value =
                          event.target.value

                        const chain =
                          editor
                            ?.chain()
                            .focus()

                        if (!chain) return

                        if (value) {
                          chain
                            .setFontSize(
                              value
                            )
                            .run()
                        } else {
                          chain
                            .unsetFontSize()
                            .run()
                        }
                      }}
                    >
                      <option value="">
                        Taille
                      </option>

                      {[
                        8,
                        9,
                        10,
                        11,
                        12,
                        14,
                        16,
                        18,
                        20,
                        24,
                        28,
                        32,
                        36,
                        48,
                        60,
                        72,
                      ].map(
                        size => (
                          <option
                            key={size}
                            value={`${size}px`}
                          >
                            {size}
                          </option>
                        )
                      )}
                    </select>

                    <label
                      className="hb-miniword-color-control"
                      title="Couleur du texte"
                    >
                      <span>A</span>

                      <input
                        type="color"
                        aria-label="Couleur du texte"
                        value={
                          editor?.getAttributes(
                            'textStyle'
                          )?.color ||
                          '#111827'
                        }
                        onChange={event =>
                          editor
                            ?.chain()
                            .focus()
                            .setColor(
                              event.target.value
                            )
                            .run()
                        }
                      />
                    </label>
                  </div>


                  <div className="hb-miniword-toolbar-group">
                    <button
                      type="button"
                      title="Gras"
                      className={
                        editor?.isActive(
                          'bold'
                        )
                          ? 'is-active'
                          : ''
                      }
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .toggleBold()
                          .run()
                      }
                    >
                      <Bold size={15} />
                    </button>

                    <button
                      type="button"
                      title="Italique"
                      className={
                        editor?.isActive(
                          'italic'
                        )
                          ? 'is-active'
                          : ''
                      }
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .toggleItalic()
                          .run()
                      }
                    >
                      <Italic size={15} />
                    </button>

                    <button
                      type="button"
                      title="Souligné"
                      className={
                        editor?.isActive(
                          'underline'
                        )
                          ? 'is-active'
                          : ''
                      }
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .toggleUnderline()
                          .run()
                      }
                    >
                      <UnderlineIcon size={15} />
                    </button>
                  </div>


                  <div className="hb-miniword-toolbar-group">
                    <button
                      type="button"
                      title="Aligner à gauche"
                      className={
                        editor?.isActive({
                          textAlign:
                            'left',
                        })
                          ? 'is-active'
                          : ''
                      }
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .setTextAlign(
                            'left'
                          )
                          .run()
                      }
                    >
                      <AlignLeft size={15} />
                    </button>

                    <button
                      type="button"
                      title="Centrer"
                      className={
                        editor?.isActive({
                          textAlign:
                            'center',
                        })
                          ? 'is-active'
                          : ''
                      }
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .setTextAlign(
                            'center'
                          )
                          .run()
                      }
                    >
                      <AlignCenter size={15} />
                    </button>

                    <button
                      type="button"
                      title="Aligner à droite"
                      className={
                        editor?.isActive({
                          textAlign:
                            'right',
                        })
                          ? 'is-active'
                          : ''
                      }
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .setTextAlign(
                            'right'
                          )
                          .run()
                      }
                    >
                      <AlignRight size={15} />
                    </button>

                    <button
                      type="button"
                      title="Justifier"
                      className={
                        editor?.isActive({
                          textAlign:
                            'justify',
                        })
                          ? 'is-active'
                          : ''
                      }
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .setTextAlign(
                            'justify'
                          )
                          .run()
                      }
                    >
                      <AlignJustify size={15} />
                    </button>
                  </div>


                  <div className="hb-miniword-toolbar-group">
                    <button
                      type="button"
                      title="Liste à puces"
                      className={
                        editor?.isActive(
                          'bulletList'
                        )
                          ? 'is-active'
                          : ''
                      }
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .toggleBulletList()
                          .run()
                      }
                    >
                      <List size={15} />
                    </button>

                    <button
                      type="button"
                      title="Liste numérotée"
                      className={
                        editor?.isActive(
                          'orderedList'
                        )
                          ? 'is-active'
                          : ''
                      }
                      onClick={() =>
                        editor
                          ?.chain()
                          .focus()
                          .toggleOrderedList()
                          .run()
                      }
                    >
                      <ListOrdered size={15} />
                    </button>
                  </div>
                </div>


                <div className="hb-miniword-insertbar">
                  <span className="hb-miniword-insertbar-label">
                    Insertion
                  </span>

                  <button
                    type="button"
                    className="hb-miniword-insert-action"
                    disabled={
                      assetUploading
                    }
                    onClick={() =>
                      imageInputRef.current?.click()
                    }
                  >
                    <FileImage size={15} />

                    <span>
                      Image
                    </span>
                  </button>

                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={
                      insererImageDocument
                    }
                  />

                  <button
                    type="button"
                    className="hb-miniword-insert-action"
                    disabled={
                      assetUploading
                    }
                    onClick={
                      insererLogoEntreprise
                    }
                  >
                    <Building2 size={15} />

                    <span>
                      Logo
                    </span>
                  </button>

                  <button
                    type="button"
                    className="hb-miniword-insert-action"
                    onClick={
                      insererSautDePage
                    }
                  >
                    <Scissors size={15} />

                    <span>
                      Saut de page
                    </span>
                  </button>

                  {assetUploading && (
                    <span className="hb-miniword-insert-status">
                      Import…
                    </span>
                  )}
                </div>


                <div className="hb-miniword-stage">
                  <div
                    className="hb-miniword-paper"
                    data-orientation={
                      draft.pageSettings
                        ?.orientation ||
                      'portrait'
                    }
                  >
                    <div
                      className={
                        `hb-miniword-page-zone hb-miniword-header-zone ${
                          activeEditorZone ===
                          'header'
                            ? 'is-active'
                            : ''
                        }`
                      }
                      onMouseDown={() =>
                        setActiveEditorZone(
                          'header'
                        )
                      }
                    >
                      <span className="hb-miniword-zone-label">
                        En-tête
                      </span>

                      <EditorContent
                        editor={
                          headerEditor
                        }
                      />
                    </div>

                    <div
                      className={
                        `hb-miniword-page-zone hb-miniword-body-zone ${
                          activeEditorZone ===
                          'body'
                            ? 'is-active'
                            : ''
                        }`
                      }
                      onMouseDown={() =>
                        setActiveEditorZone(
                          'body'
                        )
                      }
                    >
                      <EditorContent
                        editor={editor}
                      />
                    </div>

                    <div
                      className={
                        `hb-miniword-page-zone hb-miniword-footer-zone ${
                          activeEditorZone ===
                          'footer'
                            ? 'is-active'
                            : ''
                        }`
                      }
                      onMouseDown={() =>
                        setActiveEditorZone(
                          'footer'
                        )
                      }
                    >
                      <span className="hb-miniword-zone-label">
                        Pied de page
                      </span>

                      <EditorContent
                        editor={
                          footerEditor
                        }
                      />

                      {draft.pageSettings
                        ?.showPageNumbers && (
                        <span className="hb-miniword-page-number">
                          Page 1
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>            </section>


            <aside className="hb-document-editor-variables">
              <div className="hb-document-variable-panel-head">
                <strong>
                  Variables
                </strong>

                <span>
                  Clique pour insérer
                </span>
              </div>

              <input
                className="hb-document-variable-search"
                type="search"
                value={
                  variableSearch
                }
                onChange={
                  event =>
                    setVariableSearch(
                      event.target.value
                    )
                }
                placeholder="Rechercher une variable…"
              />

              <div className="hb-document-variable-groups">
                {VARIABLE_CATEGORY_ORDER.map(
                  category => {
                    const variables =
                      groupedVariables[
                        category
                      ] || []

                    if (
                      variables.length === 0
                    ) {
                      return null
                    }

                    return (
                      <details
                        key={category}
                        className="hb-document-variable-group"
                        open={
                          category ===
                            'Mon entreprise' ||
                          category ===
                            'Client'
                        }
                      >
                        <summary>
                          <span>
                            {category}
                          </span>

                          <small>
                            {variables.length}
                          </small>
                        </summary>

                        <div>
                          {variables.map(
                            variable => (
                              <button
                                type="button"
                                key={variable}
                                className="hb-document-variable-button"
                                onClick={() =>
                                  insererVariable(
                                    variable
                                  )
                                }
                              >
                                <span>
                                  {formatVariableLabel(
                                    variable
                                  )}
                                </span>

                                <code>
                                  {`{{${variable}}}`}
                                </code>
                              </button>
                            )
                          )}
                        </div>
                      </details>
                    )
                  }
                )}
              </div>
            </aside>
          </div>


          {error && (
            <p
              className="hb-activity-message is-error"
              role="alert"
            >
              {error}
            </p>
          )}

          {notice && (
            <p className="hb-activity-message is-success">
              {notice}
            </p>
          )}
        </>
      )}


      {previewOpen && (
        <div
          className="hb-document-preview-backdrop"
          onMouseDown={
            event => {
              if (
                event.target ===
                event.currentTarget
              ) {
                setPreviewOpen(false)
              }
            }
          }
        >
          <div
            className="hb-document-preview-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Aperçu du document"
          >
            <div className="hb-document-preview-header">
              <div>
                <span>
                  Aperçu
                </span>

                <strong>
                  {draft.name ||
                    'Document sans titre'}
                </strong>
              </div>

              <button
                type="button"
                aria-label="Fermer l’aperçu"
                onClick={() =>
                  setPreviewOpen(false)
                }
              >
                <X size={18} />
              </button>
            </div>

            <div className="hb-document-preview-stage">
              <article className="hb-document-preview-a4">
                <div className="hb-document-preview-brand">
                  <strong>
                    Studio Horizon
                  </strong>

                  <span>
                    Document professionnel
                  </span>
                </div>

                <h1>
                  {draft.name ||
                    TYPE_LABELS[
                      draft.documentType
                    ] ||
                    'Document'}
                </h1>

                <div className="hb-document-preview-meta">
                  <span>
                    Sophie Martin
                  </span>

                  <span>
                    12 septembre 2026
                  </span>
                </div>

                <div className="hb-document-preview-content">
                  {previewContent ? (
                    previewContent
                      .split('\n')
                      .map(
                        (
                          line,
                          index
                        ) => (
                          <p
                            key={
                              `${index}-${line}`
                            }
                          >
                            {line || '\u00A0'}
                          </p>
                        )
                      )
                  ) : (
                    <p className="hb-document-preview-placeholder">
                      Commence à rédiger ton modèle
                      pour afficher son aperçu.
                    </p>
                  )}
                </div>
              </article>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
