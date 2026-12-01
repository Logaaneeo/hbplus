import { useEffect, useRef, useState } from 'react'
import { Archive, ArchiveRestore, Check, Plus, X } from 'lucide-react'
import {
  Button,
  Card,
  PageHeader,
} from '../../components/ui'
import { supabase } from '../../services/supabase/client.js'
import LegalModal from '../../components/legal/LegalModal.jsx'
import {
  loadActivitySettings,
  saveActivitySettings,
} from '../../services/activitySettingsService.js'
import {
  loadActivityLogo,
  removeActivityLogo,
  uploadActivityLogo,
} from '../../services/documentTemplateAssetService.js'
import {
  createCatalogueItem,
  loadArchivedCatalogue,
  loadCatalogue,
  updateCatalogueItem,
} from '../../services/catalogueService.js'
import {
  disablePushNotifications,
  enablePushNotifications,
  getPushNotificationStatus,
} from '../../services/pushNotificationService.js'
import EmailTemplatesSettings from './EmailTemplatesSettings.jsx'
import DocumentTemplatesSettings from './DocumentTemplatesSettings.jsx'


const HB_SETTINGS_SECTIONS = [
  {
    id: 'activity',
    label: 'Mon activité',
    description: 'Identité, coordonnées et fiscalité',
  },
  {
    id: 'catalogue',
    label: 'Prestations & tarifs',
    description: 'Ton catalogue commercial',
  },
  {
    id: 'account',
    label: 'Compte & abonnement',
    description: 'Compte HB+ et abonnement',
  },
  {
    id: 'data',
    label: 'Données & juridique',
    description: 'Données personnelles et documents légaux',
  },
]

export default function SettingsPage({

  user,
  onNavigate,
  onDeconnexion,
  abonnement,
}) {
  const [
    activeSettingsSection,
    setActiveSettingsSection,
  ] = useState('activity')

  const [
    exportEnCours,
    setExportEnCours,
  ] = useState(false)

  const [
    erreurExport,
    setErreurExport,
  ] = useState('')

  const [
    suppressionEnCours,
    setSuppressionEnCours,
  ] = useState(false)

  const [
    erreurSuppression,
    setErreurSuppression,
  ] = useState('')

  const [
    resiliationEnCours,
    setResiliationEnCours,
  ] = useState(false)

  const [
    erreurResiliation,
    setErreurResiliation,
  ] = useState('')

  const [
    legalOpen,
    setLegalOpen,
  ] = useState(null)

  const activityLogoInputRef =
    useRef(null)

  const [
    activityLogo,
    setActivityLogo,
  ] = useState({
    path: null,
    signedUrl: null,
  })

  const [
    activityLogoLoading,
    setActivityLogoLoading,
  ] = useState(true)

  const [
    activityLogoSaving,
    setActivityLogoSaving,
  ] = useState(false)

  const [
    activityLogoError,
    setActivityLogoError,
  ] = useState('')


  const [
    activitySettings,
    setActivitySettings,
  ] = useState(null)

  const [
    activityLoading,
    setActivityLoading,
  ] = useState(true)

  const [
    activitySaving,
    setActivitySaving,
  ] = useState(false)

  const [
    activityNotice,
    setActivityNotice,
  ] = useState('')

  const [
    activityError,
    setActivityError,
  ] = useState('')

  const [
    pushStatus,
    setPushStatus,
  ] = useState(null)

  const [
    pushLoading,
    setPushLoading,
  ] = useState(true)

  const [
    pushSaving,
    setPushSaving,
  ] = useState(false)

  const [
    pushNotice,
    setPushNotice,
  ] = useState('')

  const [
    pushError,
    setPushError,
  ] = useState('')

  const [
    catalogue,
    setCatalogue,
  ] = useState([])

  const [
    catalogueLoading,
    setCatalogueLoading,
  ] = useState(true)

  const [
    catalogueSaving,
    setCatalogueSaving,
  ] = useState(false)

  const [
    catalogueError,
    setCatalogueError,
  ] = useState('')

  const [
    catalogueNotice,
    setCatalogueNotice,
  ] = useState('')

  const [
    nouveauProduit,
    setNouveauProduit,
  ] = useState({
    reference: '',
    nom: '',
    description: '',
    prix_ht: '',
    taux_tva: '20',
  })


  const [
    catalogueArchives,
    setCatalogueArchives,
  ] = useState([])

  const [
    catalogueView,
    setCatalogueView,
  ] = useState('current')

  const [
    catalogueModalOpen,
    setCatalogueModalOpen,
  ] = useState(false)


  useEffect(() => {
    let cancelled = false

    async function loadLogo() {
      setActivityLogoLoading(true)
      setActivityLogoError('')

      try {
        const logo =
          await loadActivityLogo()

        if (!cancelled) {
          setActivityLogo(
            logo || {
              path: null,
              signedUrl: null,
            }
          )
        }
      } catch (error) {
        console.error(
          '[HB+] Chargement logo activité :',
          error
        )

        if (!cancelled) {
          setActivityLogoError(
            'Impossible de charger le logo.'
          )
        }
      } finally {
        if (!cancelled) {
          setActivityLogoLoading(false)
        }
      }
    }

    loadLogo()

    return () => {
      cancelled = true
    }
  }, [])


  useEffect(() => {
    let cancelled = false

    async function load() {
      setActivityLoading(true)
      setActivityError('')

      try {
        const settings =
          await loadActivitySettings()

        if (!cancelled) {
          setActivitySettings(
            settings
          )
        }
      } catch (error) {
        console.error(
          '[HB+] Chargement paramètres activité :',
          error
        )

        if (!cancelled) {
          setActivityError(
            'Impossible de charger les informations de ton activité.'
          )
        }
      } finally {
        if (!cancelled) {
          setActivityLoading(false)
        }
      }
    }

    load()

    return () => {
      cancelled = true
    }
  }, [])


  useEffect(() => {
    let cancelled = false

    async function loadPushStatus() {
      setPushLoading(true)
      setPushError('')

      try {
        const status =
          await getPushNotificationStatus()

        if (!cancelled) {
          setPushStatus(status)
        }
      } catch (error) {
        console.error(
          '[HB+] Chargement notifications Push :',
          error
        )

        if (!cancelled) {
          setPushError(
            'Impossible de vérifier les notifications sur cet appareil.'
          )
        }
      } finally {
        if (!cancelled) {
          setPushLoading(false)
        }
      }
    }

    loadPushStatus()

    return () => {
      cancelled = true
    }
  }, [user?.id])


  useEffect(() => {
    let cancelled = false

    async function load() {
      setCatalogueLoading(true)
      setCatalogueError('')

      try {
        const [
          items,
          archivedItems,
        ] = await Promise.all([
          loadCatalogue(),
          loadArchivedCatalogue(),
        ])

        if (!cancelled) {
          setCatalogue(
            items
          )

          setCatalogueArchives(
            archivedItems
          )
        }
      } catch (error) {
        console.error(
          '[HB+] Chargement catalogue :',
          error
        )

        if (!cancelled) {
          setCatalogueError(
            'Impossible de charger tes prestations.'
          )
        }
      } finally {
        if (!cancelled) {
          setCatalogueLoading(false)
        }
      }
    }

    load()

    return () => {
      cancelled = true
    }
  }, [])


  async function activerNotificationsPush() {
    if (pushSaving) return

    setPushSaving(true)
    setPushError('')
    setPushNotice('')

    try {
      await enablePushNotifications()

      const status =
        await getPushNotificationStatus()

      setPushStatus(status)

      setPushNotice(
        'Notifications activées sur cet appareil.'
      )
    } catch (error) {
      console.error(
        '[HB+] Activation notifications Push :',
        error
      )

      setPushError(
        error?.message ||
        'Impossible d’activer les notifications.'
      )
    } finally {
      setPushSaving(false)
    }
  }


  async function desactiverNotificationsPush() {
    if (pushSaving) return

    setPushSaving(true)
    setPushError('')
    setPushNotice('')

    try {
      await disablePushNotifications()

      const status =
        await getPushNotificationStatus()

      setPushStatus(status)

      setPushNotice(
        'Notifications désactivées sur cet appareil.'
      )
    } catch (error) {
      console.error(
        '[HB+] Désactivation notifications Push :',
        error
      )

      setPushError(
        error?.message ||
        'Impossible de désactiver les notifications.'
      )
    } finally {
      setPushSaving(false)
    }
  }


  async function changerLogoActivite(
    event
  ) {
    const file =
      event.target.files?.[0]

    event.target.value = ''

    if (
      !file ||
      activityLogoSaving
    ) {
      return
    }

    setActivityLogoSaving(true)
    setActivityLogoError('')

    try {
      const logo =
        await uploadActivityLogo(
          file
        )

      setActivityLogo(
        logo
      )
    } catch (error) {
      console.error(
        '[HB+] Upload logo activité :',
        error
      )

      setActivityLogoError(
        error instanceof Error
          ? error.message
          : 'Impossible d’ajouter le logo.'
      )
    } finally {
      setActivityLogoSaving(false)
    }
  }


  async function supprimerLogoActivite() {
    if (
      activityLogoSaving ||
      !activityLogo?.path
    ) {
      return
    }

    setActivityLogoSaving(true)
    setActivityLogoError('')

    try {
      await removeActivityLogo()

      setActivityLogo({
        path: null,
        signedUrl: null,
      })
    } catch (error) {
      console.error(
        '[HB+] Suppression logo activité :',
        error
      )

      setActivityLogoError(
        error instanceof Error
          ? error.message
          : 'Impossible de supprimer le logo.'
      )
    } finally {
      setActivityLogoSaving(false)
    }
  }


  function patchActivity(
    key,
    value
  ) {
    setActivitySettings(
      current => ({
        ...(current || {}),
        [key]: value,
      })
    )

    setActivityNotice('')
    setActivityError('')
  }


  async function saveActivity() {
    if (
      activitySaving ||
      !activitySettings
    ) {
      return
    }

    setActivitySaving(true)
    setActivityNotice('')
    setActivityError('')

    try {
      const saved =
        await saveActivitySettings(
          activitySettings
        )

      setActivitySettings(
        saved
      )

      setActivityNotice(
        'Informations de l’activité enregistrées.'
      )
    } catch (error) {
      console.error(
        '[HB+] Enregistrement paramètres activité :',
        error
      )

      setActivityError(
        'Impossible d’enregistrer les informations de ton activité.'
      )
    } finally {
      setActivitySaving(false)
    }
  }


  function patchCatalogueItem(
    id,
    key,
    value
  ) {
    setCatalogue(
      current =>
        current.map(
          item =>
            item.id === id
              ? {
                  ...item,
                  [key]: value,
                }
              : item
        )
    )

    setCatalogueNotice('')
    setCatalogueError('')
  }


  async function ajouterCatalogueItem() {
    if (catalogueSaving) return

    setCatalogueSaving(true)
    setCatalogueNotice('')
    setCatalogueError('')

    try {
      const created =
        await createCatalogueItem(
          nouveauProduit
        )

      setCatalogue(
        current => [
          ...current,
          created,
        ]
      )

      setNouveauProduit({
        reference: '',
        nom: '',
        description: '',
        prix_ht: '',
        taux_tva: '20',
      })

      setCatalogueModalOpen(false)

      setCatalogueNotice(
        'Prestation ajoutée au catalogue.'
      )
    } catch (error) {
      console.error(
        '[HB+] Ajout catalogue :',
        error
      )

      setCatalogueError(
        error instanceof Error
          ? error.message
          : 'Impossible d’ajouter cette prestation.'
      )
    } finally {
      setCatalogueSaving(false)
    }
  }


  async function enregistrerCatalogueItem(
    item
  ) {
    if (!item?.id) {
      return
    }

    setCatalogueNotice('')
    setCatalogueError('')

    try {
      const saved =
        await updateCatalogueItem(
          item.id,
          {
            reference:
              item.reference,

            nom:
              item.nom,

            description:
              item.description,

            prix_ht:
              item.prix_ht,

            taux_tva:
              item.taux_tva,

            actif:
              item.actif,
          }
        )

      setCatalogue(
        current =>
          current.map(
            currentItem =>
              currentItem.id ===
              saved.id
                ? saved
                : currentItem
          )
      )

      setCatalogueNotice(
        'Prestation enregistrée.'
      )
    } catch (error) {
      console.error(
        '[HB+] Enregistrement catalogue :',
        error
      )

      setCatalogueError(
        error instanceof Error
          ? error.message
          : 'Impossible d’enregistrer cette prestation.'
      )
    }
  }


  async function basculerCatalogueActif(
    item
  ) {
    if (
      catalogueSaving ||
      !item?.id
    ) {
      return
    }

    setCatalogueSaving(true)
    setCatalogueNotice('')
    setCatalogueError('')

    try {
      const saved =
        await updateCatalogueItem(
          item.id,
          {
            actif:
              item.actif === false,
          }
        )

      setCatalogue(
        current =>
          current.map(
            currentItem =>
              currentItem.id === saved.id
                ? saved
                : currentItem
          )
      )

      setCatalogueNotice(
        saved.actif === false
          ? 'Prestation désactivée.'
          : 'Prestation activée.'
      )
    } catch (error) {
      console.error(
        '[HB+] Statut catalogue :',
        error
      )

      setCatalogueError(
        error instanceof Error
          ? error.message
          : 'Impossible de modifier le statut.'
      )
    } finally {
      setCatalogueSaving(false)
    }
  }


  async function archiverCatalogueItem(
    item
  ) {
    if (
      catalogueSaving ||
      !item?.id
    ) {
      return
    }

    setCatalogueSaving(true)
    setCatalogueNotice('')
    setCatalogueError('')

    try {
      const saved =
        await updateCatalogueItem(
          item.id,
          {
            archive: true,
          }
        )

      setCatalogue(
        current =>
          current.filter(
            currentItem =>
              currentItem.id !== saved.id
          )
      )

      setCatalogueArchives(
        current => [
          saved,
          ...current.filter(
            currentItem =>
              currentItem.id !== saved.id
          ),
        ]
      )

      setCatalogueNotice(
        'Prestation archivée.'
      )
    } catch (error) {
      console.error(
        '[HB+] Archivage catalogue :',
        error
      )

      setCatalogueError(
        error instanceof Error
          ? error.message
          : 'Impossible d’archiver cette prestation.'
      )
    } finally {
      setCatalogueSaving(false)
    }
  }


  async function restaurerCatalogueItem(
    item
  ) {
    if (
      catalogueSaving ||
      !item?.id
    ) {
      return
    }

    setCatalogueSaving(true)
    setCatalogueNotice('')
    setCatalogueError('')

    try {
      const saved =
        await updateCatalogueItem(
          item.id,
          {
            archive: false,
          }
        )

      setCatalogueArchives(
        current =>
          current.filter(
            currentItem =>
              currentItem.id !== saved.id
          )
      )

      setCatalogue(
        current => [
          ...current,
          saved,
        ]
      )

      setCatalogueNotice(
        'Prestation restaurée.'
      )
    } catch (error) {
      console.error(
        '[HB+] Restauration catalogue :',
        error
      )

      setCatalogueError(
        error instanceof Error
          ? error.message
          : 'Impossible de restaurer cette prestation.'
      )
    } finally {
      setCatalogueSaving(false)
    }
  }


  const premiumActif =
    abonnement?.plan === 'pro' &&
    ['active', 'trialing'].includes(
      String(
        abonnement?.statut || ''
      ).toLowerCase()
    )


  async function telechargerMesDonnees() {
    if (exportEnCours) return

    setErreurExport('')
    setExportEnCours(true)

    try {
      const {
        data,
        error,
      } =
        await supabase.functions.invoke(
          'export-account-data',
          {
            body: {},
          }
        )

      if (error) {
        throw error
      }

      const resultat =
        data?.data || data

      if (
        !resultat ||
        resultat?.ok === false
      ) {
        throw new Error(
          resultat?.erreur ||
          'Impossible de préparer tes données.'
        )
      }

      const contenu =
        JSON.stringify(
          resultat,
          null,
          2
        )

      const blob =
        new Blob(
          [contenu],
          {
            type:
              'application/json;charset=utf-8',
          }
        )

      const url =
        URL.createObjectURL(
          blob
        )

      const lien =
        document.createElement('a')

      const date =
        new Date()
          .toISOString()
          .slice(0, 10)

      lien.href =
        url

      lien.download =
        `hbplus-mes-donnees-${date}.json`

      document.body
        .appendChild(lien)

      lien.click()
      lien.remove()

      URL.revokeObjectURL(
        url
      )
    } catch (error) {
      console.error(
        '[HB+] Export des données :',
        error instanceof Error
          ? error.message
          : 'Erreur export'
      )

      setErreurExport(
        'Impossible de télécharger tes données pour le moment.'
      )
    } finally {
      setExportEnCours(false)
    }
  }


  async function resilierAbonnement() {
    if (resiliationEnCours) return

    setErreurResiliation('')

    const confirmation =
      window.confirm(
        'Arrêter le renouvellement de ton abonnement HB+ ?\n\n' +
        'Ton accès Premium restera disponible jusqu’à la fin de la période en cours.'
      )

    if (!confirmation) return

    setResiliationEnCours(true)

    try {
      const {
        data,
        error,
      } =
        await supabase.functions.invoke(
          'cancel-subscription',
          {
            body: {},
          }
        )

      if (error) {
        throw error
      }

      if (!data?.ok) {
        throw new Error(
          data?.error ||
          'Impossible de résilier cet abonnement.'
        )
      }

      const dateFin =
        data?.current_period_end
          ? new Date(
              data.current_period_end
            ).toLocaleDateString(
              'fr-FR'
            )
          : null

      window.alert(
        dateFin
          ? `Le renouvellement est arrêté. Ton accès Premium reste actif jusqu’au ${dateFin}.`
          : 'Le renouvellement automatique est arrêté.'
      )

      /*
       * Le webhook Stripe synchronise ensuite
       * l'abonnement. On recharge afin que
       * Router relise l'état Supabase.
       */
      window.location.reload()
    } catch (error) {
      console.error(
        '[HB+] Résiliation abonnement :',
        error
      )

      setErreurResiliation(
        'Impossible de résilier ton abonnement pour le moment.'
      )
    } finally {
      setResiliationEnCours(false)
    }
  }


  async function supprimerCompte() {
    if (suppressionEnCours) return

    setErreurSuppression('')

    const confirmation =
      window.confirm(
        'Supprimer définitivement ton compte HB+ ?\n\n' +
        'Cette action est irréversible. Ton compte et les données associées seront supprimés.'
      )

    if (!confirmation) return

    const confirmationFinale =
      window.confirm(
        'Dernière confirmation : veux-tu vraiment supprimer définitivement ton compte ?'
      )

    if (!confirmationFinale) return

    setSuppressionEnCours(true)

    try {
      const {
        data,
        error,
      } =
        await supabase.functions.invoke(
          'delete-account',
          {
            body: {},
          }
        )

      if (error) {
        throw error
      }

      const resultat =
        data?.data || data

      if (!resultat?.ok) {
        throw new Error(
          resultat?.erreur ||
          'La suppression du compte a échoué.'
        )
      }

      try {
        await onDeconnexion?.()
      } catch (logoutError) {
        console.warn(
          '[HB+] Compte supprimé, nettoyage local de session incomplet :',
          logoutError
        )

        await supabase.auth.signOut({
          scope: 'local',
        })
      }
    } catch (error) {
      console.error(
        '[HB+] Suppression du compte :',
        error
      )

      setErreurSuppression(
        error?.message ||
        'Impossible de supprimer le compte pour le moment.'
      )

      setSuppressionEnCours(false)
    }
  }


  const documentsJuridiques = [
    [
      'mentions',
      'Mentions légales',
    ],
    [
      'cgu',
      'Conditions générales d’utilisation',
    ],
    [
      'cgv',
      'Conditions générales de vente',
    ],
    [
      'confidentialite',
      'Politique de confidentialité',
    ],
    [
      'cookies',
      'Cookies et stockage local',
    ],
    [
      'dpa',
      'Annexe RGPD B2B',
    ],
  ]


  return (
    <>
      <main className="hb-feature-page hb-settings-page">
        <PageHeader
          kicker="Réglages"
          title="Réglages"
          description="Configure HB+ selon ton activité et tes préférences."
          action={
            <Button
              variant="secondary"
              onClick={() =>
                onNavigate(
                  'dashboard'
                )
              }
            >
              Retour aujourd’hui
            </Button>
          }
        />


        <div className="hb-settings-shell">
          <nav
            className="hb-settings-nav"
            aria-label="Rubriques des réglages"
          >
            {HB_SETTINGS_SECTIONS.map(section => (
              <button
                key={section.id}
                type="button"
                className={
                  activeSettingsSection === section.id
                    ? 'hb-settings-nav-item is-active'
                    : 'hb-settings-nav-item'
                }
                onClick={() =>
                  setActiveSettingsSection(section.id)
                }
              >
                <strong>{section.label}</strong>
                <span>{section.description}</span>
              </button>
            ))}
          </nav>

          <div className="hb-settings-content">
            <section className="hb-settings-layout">
          {activeSettingsSection === 'notifications' && (
            <Card variant="soft">
              <p className="hb-panel-label">
                Notifications
              </p>

            <h2 className="hb-type-t3">
              Notifications sur cet appareil
            </h2>

            <p className="hb-settings-activity-intro">
              HB+ peut t’alerter pour tes priorités,
              échéances et prochaines actions,
              même quand l’application n’est pas ouverte.
            </p>

            {pushLoading ? (
              <p>
                Vérification…
              </p>
            ) : !pushStatus?.supported ? (
              <p>
                Les notifications Push ne sont pas
                prises en charge sur ce navigateur.
              </p>
            ) : pushStatus.permission === 'denied' ? (
              <div className="hb-settings-notification-state">
                <p>
                  Les notifications sont bloquées
                  dans les réglages du navigateur.
                </p>

                <p className="hb-muted">
                  Autorise les notifications pour HB+
                  dans les réglages du navigateur,
                  puis recharge cette page.
                </p>
              </div>
            ) : pushStatus.subscribed &&
              pushStatus.serverRegistered ? (
              <div className="hb-settings-notification-state">
                <p>
                  Notifications activées sur cet appareil.
                </p>

                <Button
                  variant="secondary"
                  disabled={pushSaving}
                  onClick={
                    desactiverNotificationsPush
                  }
                >
                  {pushSaving
                    ? 'Désactivation…'
                    : 'Désactiver'}
                </Button>
              </div>
            ) : (
              <div className="hb-settings-notification-state">
                <p>
                  Notifications désactivées
                  sur cet appareil.
                </p>

                <Button
                  disabled={pushSaving}
                  onClick={
                    activerNotificationsPush
                  }
                >
                  {pushSaving
                    ? 'Activation…'
                    : 'Activer les notifications'}
                </Button>
              </div>
            )}

            {pushNotice ? (
              <p className="hb-settings-notice">
                {pushNotice}
              </p>
            ) : null}

            {pushError ? (
              <p className="hb-settings-error">
                {pushError}
              </p>
            ) : null}
          </Card>
          )}


          {activeSettingsSection === 'activity' && (
            <Card variant="soft">
              <p className="hb-panel-label">
                Activité
              </p>

            <h2 className="hb-type-t3">
              Mon activité
            </h2>

            <p className="hb-settings-activity-intro">
              Ces informations alimenteront tes devis,
              factures et documents commerciaux.
            </p>

            {activityLoading ? (
              <p>Chargement…</p>
            ) : activitySettings ? (
              <div className="hb-activity-settings">
                <div className="hb-activity-section">
                  <h3>Identité</h3>

                  <div className="hb-activity-logo-field">
                    <div className="hb-activity-logo-preview">
                      {activityLogoLoading ? (
                        <span className="hb-activity-logo-placeholder">
                          Chargement…
                        </span>
                      ) : activityLogo?.signedUrl ? (
                        <img
                          src={activityLogo.signedUrl}
                          alt="Logo de l’entreprise"
                        />
                      ) : (
                        <span className="hb-activity-logo-placeholder">
                          Logo
                        </span>
                      )}
                    </div>

                    <div className="hb-activity-logo-content">
                      <div>
                        <strong>
                          Logo de l’entreprise
                        </strong>

                        <p>
                          PNG, JPEG ou WebP · 5 Mo maximum.
                          Il pourra être inséré dans tes documents.
                        </p>
                      </div>

                      <div className="hb-activity-logo-actions">
                        <input
                          ref={activityLogoInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          hidden
                          onChange={changerLogoActivite}
                        />

                        <Button
                          type="button"
                          variant="secondary"
                          disabled={
                            activityLogoSaving ||
                            activityLogoLoading
                          }
                          onClick={() =>
                            activityLogoInputRef
                              .current
                              ?.click()
                          }
                        >
                          {activityLogoSaving
                            ? 'Traitement…'
                            : activityLogo?.path
                              ? 'Remplacer'
                              : 'Ajouter un logo'}
                        </Button>

                        {activityLogo?.path ? (
                          <button
                            type="button"
                            className="hb-activity-logo-remove"
                            disabled={
                              activityLogoSaving
                            }
                            onClick={
                              supprimerLogoActivite
                            }
                          >
                            Supprimer
                          </button>
                        ) : null}
                      </div>

                      {activityLogoError ? (
                        <p
                          className="hb-activity-logo-error"
                          role="alert"
                        >
                          {activityLogoError}
                        </p>
                      ) : null}
                    </div>
                  </div>


                  <div className="hb-activity-grid">
                    <label>
                      <span>Nom commercial</span>
                      <input
                        value={
                          activitySettings
                            .nom_commercial ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'nom_commercial',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>Raison sociale / nom légal</span>
                      <input
                        value={
                          activitySettings
                            .raison_sociale ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'raison_sociale',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>Forme juridique</span>
                      <input
                        placeholder="EI, SASU, SARL…"
                        value={
                          activitySettings
                            .forme_juridique ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'forme_juridique',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>SIREN</span>
                      <input
                        inputMode="numeric"
                        value={
                          activitySettings
                            .siren ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'siren',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>SIRET</span>
                      <input
                        inputMode="numeric"
                        value={
                          activitySettings
                            .siret ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'siret',
                            e.target.value
                          )
                        }
                      />
                    </label>
                  </div>
                </div>

                <div className="hb-activity-section">
                  <h3>Coordonnées</h3>

                  <div className="hb-activity-grid">
                    <label className="is-wide">
                      <span>Adresse</span>
                      <input
                        value={
                          activitySettings
                            .adresse_ligne1 ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'adresse_ligne1',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label className="is-wide">
                      <span>Complément d’adresse</span>
                      <input
                        value={
                          activitySettings
                            .adresse_ligne2 ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'adresse_ligne2',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>Code postal</span>
                      <input
                        value={
                          activitySettings
                            .code_postal ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'code_postal',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>Ville</span>
                      <input
                        value={
                          activitySettings
                            .ville ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'ville',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>Pays</span>
                      <input
                        value={
                          activitySettings
                            .pays ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'pays',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>Email professionnel</span>
                      <input
                        type="email"
                        value={
                          activitySettings
                            .email ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'email',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>Téléphone</span>
                      <input
                        value={
                          activitySettings
                            .telephone ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'telephone',
                            e.target.value
                          )
                        }
                      />
                    </label>
                  </div>
                </div>

                <div className="hb-activity-section">
                  <h3>TVA & fiscalité</h3>

                  <div className="hb-activity-grid">
                    <label>
                      <span>Régime TVA</span>
                      <select
                        value={
                          activitySettings
                            .regime_tva ||
                          'franchise_base'
                        }
                        onChange={e =>
                          patchActivity(
                            'regime_tva',
                            e.target.value
                          )
                        }
                      >
                        <option value="franchise_base">
                          Franchise en base de TVA
                        </option>
                        <option value="assujetti">
                          Assujetti à la TVA
                        </option>
                        <option value="exonere">
                          Exonéré
                        </option>
                        <option value="autre">
                          Autre régime
                        </option>
                      </select>
                    </label>

                    <label>
                      <span>N° TVA intracommunautaire</span>
                      <input
                        value={
                          activitySettings
                            .numero_tva_intracommunautaire ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'numero_tva_intracommunautaire',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>Type d’opération par défaut</span>
                      <select
                        value={
                          activitySettings
                            .categorie_operation_defaut ||
                          'services'
                        }
                        onChange={e =>
                          patchActivity(
                            'categorie_operation_defaut',
                            e.target.value
                          )
                        }
                      >
                        <option value="services">
                          Prestations de services
                        </option>
                        <option value="biens">
                          Livraisons de biens
                        </option>
                        <option value="mixte">
                          Biens et services
                        </option>
                      </select>
                    </label>

                    <label className="hb-activity-check">
                      <input
                        type="checkbox"
                        checked={
                          Boolean(
                            activitySettings
                              .tva_sur_debits
                          )
                        }
                        onChange={e =>
                          patchActivity(
                            'tva_sur_debits',
                            e.target.checked
                          )
                        }
                      />
                      <span>
                        TVA acquittée sur les débits
                      </span>
                    </label>
                  </div>
                </div>

                <div className="hb-activity-section">
                  <h3>Documents</h3>

                  <div className="hb-activity-grid">
                    <label>
                      <span>Préfixe devis</span>
                      <input
                        value={
                          activitySettings
                            .prefixe_devis ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'prefixe_devis',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>Préfixe factures</span>
                      <input
                        value={
                          activitySettings
                            .prefixe_facture ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'prefixe_facture',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>Validité devis (jours)</span>
                      <input
                        type="number"
                        min="0"
                        value={
                          activitySettings
                            .validite_devis_jours ??
                          30
                        }
                        onChange={e =>
                          patchActivity(
                            'validite_devis_jours',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>Délai de paiement (jours)</span>
                      <input
                        type="number"
                        min="0"
                        value={
                          activitySettings
                            .delai_paiement_jours ??
                          30
                        }
                        onChange={e =>
                          patchActivity(
                            'delai_paiement_jours',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label className="is-wide">
                      <span>Conditions de paiement</span>
                      <textarea
                        value={
                          activitySettings
                            .conditions_paiement ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'conditions_paiement',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label className="is-wide">
                      <span>Conditions d’escompte</span>
                      <textarea
                        value={
                          activitySettings
                            .mention_escompte ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'mention_escompte',
                            e.target.value
                          )
                        }
                      />
                    </label>
                  </div>
                </div>

                <div className="hb-activity-section">
                  <h3>Paiement</h3>

                  <div className="hb-activity-grid">
                    <label>
                      <span>Titulaire du compte</span>
                      <input
                        value={
                          activitySettings
                            .titulaire_compte ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'titulaire_compte',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label className="is-wide">
                      <span>IBAN</span>
                      <input
                        autoComplete="off"
                        value={
                          activitySettings
                            .iban ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'iban',
                            e.target.value
                          )
                        }
                      />
                    </label>

                    <label>
                      <span>BIC</span>
                      <input
                        autoComplete="off"
                        value={
                          activitySettings
                            .bic ||
                          ''
                        }
                        onChange={e =>
                          patchActivity(
                            'bic',
                            e.target.value
                          )
                        }
                      />
                    </label>
                  </div>
                </div>

                {activityError && (
                  <p
                    className="hb-activity-message is-error"
                    role="alert"
                  >
                    {activityError}
                  </p>
                )}

                {activityNotice && (
                  <p className="hb-activity-message is-success">
                    {activityNotice}
                  </p>
                )}

                <Button
                  type="button"
                  onClick={saveActivity}
                  disabled={
                    activitySaving
                  }
                >
                  {activitySaving
                    ? 'Enregistrement…'
                    : 'Enregistrer mon activité'}
                </Button>
              </div>
            ) : (
              <p>
                Les informations de ton activité
                sont indisponibles.
              </p>
            )}
          </Card>
          )}


          {activeSettingsSection === 'catalogue' && (
            <div className="hb-settings-page-section hb-catalogue-page">
              <div className="hb-settings-section-header hb-catalogue-page-header">
                <div>
                  <p className="hb-panel-label">
                    Catalogue
                  </p>

                  <h2 className="hb-type-t3">
                    Mes prestations & produits
                  </h2>

                  <p className="hb-settings-activity-intro">
                    HB+ utilise ce catalogue dans ton CRM,
                    tes devis et tes factures.
                  </p>
                </div>

                <Button
                  type="button"
                  onClick={() => {
                    setCatalogueError('')
                    setCatalogueNotice('')
                    setCatalogueModalOpen(true)
                  }}
                >
                  <Plus size={16} />
                  Produit
                </Button>
              </div>

              <div className="hb-catalogue-toolbar">
                <div
                  className="hb-catalogue-tabs"
                  role="tablist"
                  aria-label="Affichage du catalogue"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={
                      catalogueView === 'current'
                    }
                    className={
                      catalogueView === 'current'
                        ? 'is-active'
                        : ''
                    }
                    onClick={() =>
                      setCatalogueView('current')
                    }
                  >
                    Catalogue
                    <span>
                      {catalogue.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={
                      catalogueView === 'archived'
                    }
                    className={
                      catalogueView === 'archived'
                        ? 'is-active'
                        : ''
                    }
                    onClick={() =>
                      setCatalogueView('archived')
                    }
                  >
                    Produits archivés
                    <span>
                      {catalogueArchives.length}
                    </span>
                  </button>
                </div>
              </div>

              {catalogueLoading ? (
                <p>Chargement…</p>
              ) : (
                <div className="hb-catalogue-settings">
                  <div className="hb-catalogue-table-shell">
                    <div className="hb-catalogue-table-scroll">
                      <table className="hb-catalogue-table">
                        <thead>
                          <tr>
                            <th className="hb-catalogue-col-reference">
                              Réf.
                            </th>
                            <th className="hb-catalogue-col-name">
                              Prestation / produit
                            </th>
                            <th className="hb-catalogue-col-description">
                              Description
                            </th>
                            <th className="hb-catalogue-col-price">
                              Prix HT
                            </th>
                            <th className="hb-catalogue-col-vat">
                              TVA
                            </th>
                            <th className="hb-catalogue-col-status">
                              Statut
                            </th>
                            <th
                              className="hb-catalogue-col-action"
                              aria-label="Archive"
                            />
                          </tr>
                        </thead>

                        <tbody>
                          {(
                            catalogueView === 'archived'
                              ? catalogueArchives
                              : catalogue
                          ).length === 0 ? (
                            <tr>
                              <td
                                colSpan="7"
                                className="hb-catalogue-table-empty"
                              >
                                {catalogueView === 'archived'
                                  ? 'Aucun produit archivé.'
                                  : 'Ton catalogue est vide pour le moment.'}
                              </td>
                            </tr>
                          ) : (
                            (
                              catalogueView === 'archived'
                                ? catalogueArchives
                                : catalogue
                            ).map(item => (
                              <tr
                                key={item.id}
                                className={
                                  item.actif === false
                                    ? 'is-inactive'
                                    : ''
                                }
                              >
                                <td className="hb-catalogue-col-reference">
                                  {catalogueView === 'archived' ? (
                                    <span className="hb-catalogue-readonly">
                                      {item.reference || '-'}
                                    </span>
                                  ) : (
                                    <input
                                      aria-label="Référence"
                                      placeholder="AUD"
                                      maxLength={30}
                                      value={item.reference || ''}
                                      onChange={e =>
                                        patchCatalogueItem(
                                          item.id,
                                          'reference',
                                          e.target.value.toUpperCase()
                                        )
                                      }
                                      onBlur={() =>
                                        enregistrerCatalogueItem(item)
                                      }
                                    />
                                  )}
                                </td>

                                <td className="hb-catalogue-col-name">
                                  {catalogueView === 'archived' ? (
                                    <span className="hb-catalogue-readonly">
                                      {item.nom || '-'}
                                    </span>
                                  ) : (
                                    <input
                                      aria-label="Nom"
                                      value={item.nom || ''}
                                      onChange={e =>
                                        patchCatalogueItem(
                                          item.id,
                                          'nom',
                                          e.target.value
                                        )
                                      }
                                      onBlur={() =>
                                        enregistrerCatalogueItem(item)
                                      }
                                    />
                                  )}
                                </td>

                                <td className="hb-catalogue-col-description">
                                  {catalogueView === 'archived' ? (
                                    <span className="hb-catalogue-readonly">
                                      {item.description || '-'}
                                    </span>
                                  ) : (
                                    <input
                                      aria-label="Description"
                                      value={item.description || ''}
                                      onChange={e =>
                                        patchCatalogueItem(
                                          item.id,
                                          'description',
                                          e.target.value
                                        )
                                      }
                                      onBlur={() =>
                                        enregistrerCatalogueItem(item)
                                      }
                                    />
                                  )}
                                </td>

                                <td className="hb-catalogue-col-price">
                                  {catalogueView === 'archived' ? (
                                    <span className="hb-catalogue-readonly">
                                      {Number(
                                        item.prix_ht || 0
                                      ).toLocaleString(
                                        'fr-FR',
                                        {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        }
                                      )}{' '}
                                      €
                                    </span>
                                  ) : (
                                    <div className="hb-catalogue-number-field">
                                      <input
                                        aria-label="Prix HT"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={item.prix_ht ?? ''}
                                        onChange={e =>
                                          patchCatalogueItem(
                                            item.id,
                                            'prix_ht',
                                            e.target.value
                                          )
                                        }
                                        onBlur={() =>
                                          enregistrerCatalogueItem(item)
                                        }
                                      />
                                      <span>€</span>
                                    </div>
                                  )}
                                </td>

                                <td className="hb-catalogue-col-vat">
                                  {catalogueView === 'archived' ? (
                                    <span className="hb-catalogue-readonly">
                                      {Number(
                                        item.taux_tva || 0
                                      ).toLocaleString('fr-FR')}
                                      %
                                    </span>
                                  ) : (
                                    <select
                                      className="hb-catalogue-vat-select"
                                      aria-label="TVA"
                                      value={String(item.taux_tva ?? '20')}
                                      onChange={e =>
                                        patchCatalogueItem(
                                          item.id,
                                          'taux_tva',
                                          e.target.value
                                        )
                                      }
                                      onBlur={() =>
                                        enregistrerCatalogueItem(item)
                                      }
                                    >
                                      <option value="0">0 %</option>
                                      <option value="2.1">2,1 %</option>
                                      <option value="5.5">5,5 %</option>
                                      <option value="10">10 %</option>
                                      <option value="20">20 %</option>
                                    </select>
                                  )}
                                </td>

                                <td className="hb-catalogue-col-status">
                                  {catalogueView === 'archived' ? (
                                    <span className="hb-catalogue-archived-label">
                                      Archivé
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      className={
                                        item.actif === false
                                          ? 'hb-catalogue-icon-btn is-disabled'
                                          : 'hb-catalogue-icon-btn is-active'
                                      }
                                      aria-label={
                                        item.actif === false
                                          ? 'Réactiver cette prestation'
                                          : 'Désactiver cette prestation'
                                      }
                                      title={
                                        item.actif === false
                                          ? 'Désactivé - cliquer pour réactiver'
                                          : 'Actif - cliquer pour désactiver'
                                      }
                                      disabled={catalogueSaving}
                                      onClick={() =>
                                        basculerCatalogueActif(item)
                                      }
                                    >
                                      {item.actif === false ? (
                                        <X size={16} />
                                      ) : (
                                        <Check size={16} />
                                      )}
                                    </button>
                                  )}
                                </td>

                                <td className="hb-catalogue-col-action">
                                  {catalogueView === 'archived' ? (
                                    <button
                                      type="button"
                                      className="hb-catalogue-icon-btn is-restore"
                                      aria-label="Restaurer cette prestation"
                                      title="Restaurer"
                                      disabled={catalogueSaving}
                                      onClick={() =>
                                        restaurerCatalogueItem(item)
                                      }
                                    >
                                      <ArchiveRestore size={16} />
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="hb-catalogue-icon-btn is-archive"
                                      aria-label="Archiver cette prestation"
                                      title="Archiver"
                                      disabled={catalogueSaving}
                                      onClick={() =>
                                        archiverCatalogueItem(item)
                                      }
                                    >
                                      <Archive size={16} />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {catalogueError && (
                    <p
                      className="hb-activity-message is-error"
                      role="alert"
                    >
                      {catalogueError}
                    </p>
                  )}

                  {catalogueNotice && (
                    <p className="hb-activity-message is-success">
                      {catalogueNotice}
                    </p>
                  )}
                </div>
              )}

              {catalogueModalOpen && (
                <div
                  className="hb-catalogue-modal-backdrop"
                  onMouseDown={event => {
                    if (
                      event.target ===
                      event.currentTarget
                    ) {
                      setCatalogueModalOpen(false)
                    }
                  }}
                >
                  <div
                    className="hb-catalogue-modal"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="hb-catalogue-modal-title"
                  >
                    <div className="hb-catalogue-modal-header">
                      <div>
                        <p className="hb-panel-label">
                          Catalogue
                        </p>

                        <h3 id="hb-catalogue-modal-title">
                          Ajouter un produit
                        </h3>
                      </div>

                      <button
                        type="button"
                        className="hb-catalogue-modal-close"
                        aria-label="Fermer"
                        onClick={() =>
                          setCatalogueModalOpen(false)
                        }
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <div className="hb-catalogue-modal-form">
                      <label>
                        <span>Référence</span>
                        <input
                          placeholder="AUD"
                          maxLength={30}
                          value={nouveauProduit.reference}
                          onChange={e =>
                            setNouveauProduit(current => ({
                              ...current,
                              reference:
                                e.target.value.toUpperCase(),
                            }))
                          }
                        />
                      </label>

                      <label>
                        <span>Nom</span>
                        <input
                          autoFocus
                          placeholder="Accompagnement stratégique"
                          value={nouveauProduit.nom}
                          onChange={e =>
                            setNouveauProduit(current => ({
                              ...current,
                              nom: e.target.value,
                            }))
                          }
                        />
                      </label>

                      <label className="is-wide">
                        <span>Description</span>
                        <textarea
                          rows="3"
                          value={nouveauProduit.description}
                          onChange={e =>
                            setNouveauProduit(current => ({
                              ...current,
                              description: e.target.value,
                            }))
                          }
                        />
                      </label>

                      <label>
                        <span>Prix HT</span>
                        <div className="hb-catalogue-number-field">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={nouveauProduit.prix_ht}
                            onChange={e =>
                              setNouveauProduit(current => ({
                                ...current,
                                prix_ht: e.target.value,
                              }))
                            }
                          />
                          <span>€</span>
                        </div>
                      </label>

                      <label>
                        <span>TVA</span>
                        <select
                          className="hb-catalogue-vat-select"
                          value={nouveauProduit.taux_tva}
                          onChange={e =>
                            setNouveauProduit(current => ({
                              ...current,
                              taux_tva: e.target.value,
                            }))
                          }
                        >
                          <option value="0">0 %</option>
                          <option value="2.1">2,1 %</option>
                          <option value="5.5">5,5 %</option>
                          <option value="10">10 %</option>
                          <option value="20">20 %</option>
                        </select>
                      </label>
                    </div>

                    {catalogueError && (
                      <p
                        className="hb-activity-message is-error"
                        role="alert"
                      >
                        {catalogueError}
                      </p>
                    )}

                    <div className="hb-catalogue-modal-footer">
                      <Button
                        variant="secondary"
                        type="button"
                        onClick={() =>
                          setCatalogueModalOpen(false)
                        }
                      >
                        Annuler
                      </Button>

                      <Button
                        type="button"
                        onClick={ajouterCatalogueItem}
                        disabled={
                          catalogueSaving ||
                          !nouveauProduit.nom.trim()
                        }
                      >
                        {catalogueSaving
                          ? 'Ajout…'
                          : 'Ajouter le produit'}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}


          {activeSettingsSection === 'emails' && (
            <EmailTemplatesSettings
              user={user}
            />
          )}

          {activeSettingsSection === 'documents' && (
            <DocumentTemplatesSettings
              user={user}
            />
          )}

          {activeSettingsSection === 'account' && (
            <Card variant="soft">
              <p className="hb-panel-label">
                Compte
              </p>

            <h2 className="hb-type-t3">
              Mon compte HB+
            </h2>

            <p>
              {user?.email
                ? `Compte connecté : ${user.email}`
                : 'Gère ici ton compte HB+.'}
            </p>


            {premiumActif && (
              <div
                style={{
                  marginTop: '22px',
                  paddingTop: '18px',
                  borderTop:
                    '1px solid var(--hb-border)',
                }}
              >
                <strong
                  style={{
                    display: 'block',
                    color:
                      'var(--hb-text-strong)',
                    marginBottom:
                      '6px',
                  }}
                >
                  Mon abonnement Premium
                </strong>

                <p
                  style={{
                    marginBottom: '14px',
                    lineHeight: 1.5,
                  }}
                >
                  {abonnement
                    ?.cancel_at_period_end
                    ? 'Le renouvellement est déjà arrêté. Ton accès Premium reste disponible jusqu’à la fin de la période en cours.'
                    : abonnement?.statut ===
                        'trialing'
                      ? 'Ton essai Premium est actif. Tu peux arrêter le renouvellement avant le premier prélèvement.'
                      : 'Ton abonnement Premium est actif. Tu peux arrêter son renouvellement à tout moment.'}
                </p>

                {abonnement
                  ?.current_period_end && (
                  <p
                    style={{
                      marginBottom:
                        '14px',
                      fontSize: 13,
                      opacity: 0.7,
                    }}
                  >
                    Fin de la période :{' '}
                    {new Date(
                      abonnement
                        .current_period_end
                    ).toLocaleDateString(
                      'fr-FR'
                    )}
                  </p>
                )}

                {erreurResiliation && (
                  <p
                    role="alert"
                    style={{
                      marginBottom:
                        '12px',
                      color:
                        '#b42318',
                      fontWeight: 600,
                    }}
                  >
                    {erreurResiliation}
                  </p>
                )}

                {!abonnement
                  ?.cancel_at_period_end && (
                  <Button
                    variant="secondary"
                    type="button"
                    onClick={
                      resilierAbonnement
                    }
                    disabled={
                      resiliationEnCours
                    }
                  >
                    {resiliationEnCours
                      ? 'Résiliation en cours…'
                      : 'Arrêter le renouvellement'}
                  </Button>
                )}
              </div>
            )}


            </Card>
          )}



          {activeSettingsSection === 'data' && (
            <Card variant="soft">
              <p className="hb-panel-label">
                Données & juridique
              </p>

              <h2 className="hb-type-t3">
                Mes données
              </h2>

              <p
                style={{
                  marginBottom: '18px',
                  lineHeight: 1.5,
                }}
              >
                Gère les données associées à ton compte HB+.
              </p>

<div
              style={{
                marginTop: '22px',
                paddingTop: '18px',
                borderTop:
                  '1px solid var(--hb-border)',
              }}
            >
              <strong
                style={{
                  display: 'block',
                  color:
                    'var(--hb-text-strong)',
                  marginBottom: '6px',
                }}
              >
                Télécharger mes données
              </strong>

              <p
                style={{
                  marginBottom:
                    '14px',
                  lineHeight: 1.5,
                }}
              >
                Récupère une copie des données associées à ton compte HB+.
              </p>

              {erreurExport && (
                <p
                  role="alert"
                  style={{
                    marginBottom:
                      '12px',
                    color:
                      '#b42318',
                    fontWeight: 600,
                  }}
                >
                  {erreurExport}
                </p>
              )}

              <Button
                variant="secondary"
                type="button"
                onClick={
                  telechargerMesDonnees
                }
                disabled={
                  exportEnCours
                }
              >
                {exportEnCours
                  ? 'Préparation…'
                  : 'Télécharger mes données'}
              </Button>
            </div>


            <div
              style={{
                marginTop: '22px',
                paddingTop: '18px',
                borderTop:
                  '1px solid var(--hb-border)',
              }}
            >
              <strong
                style={{
                  display: 'block',
                  color:
                    'var(--hb-text-strong)',
                  marginBottom: '6px',
                }}
              >
                Supprimer mon compte
              </strong>

              <p
                style={{
                  marginBottom:
                    '14px',
                  lineHeight: 1.5,
                }}
              >
                Cette action est définitive.
                Ton compte et les données associées seront supprimés.
              </p>

              {erreurSuppression && (
                <p
                  role="alert"
                  style={{
                    marginBottom:
                      '12px',
                    color:
                      '#b42318',
                    fontWeight: 600,
                  }}
                >
                  {erreurSuppression}
                </p>
              )}

              <Button
                variant="secondary"
                type="button"
                onClick={
                  supprimerCompte
                }
                disabled={
                  suppressionEnCours
                }
              >
                {suppressionEnCours
                  ? 'Suppression en cours…'
                  : 'Supprimer mon compte'}
              </Button>
            </div>


              <div
                style={{
                  marginTop: '28px',
                  paddingTop: '22px',
                  borderTop:
                    '1px solid var(--hb-border)',
                }}
              >
                <h2 className="hb-type-t3">
                  Documents HB+
                </h2>

                <p
                  style={{
                    marginBottom: '18px',
                    lineHeight: 1.5,
                  }}
                >
                  Consulte les documents qui encadrent ton utilisation de HB+ et le traitement de tes données.
                </p>
            <div
              style={{
                display: 'grid',
                gap: 10,
              }}
            >
              {documentsJuridiques.map(
                ([
                  type,
                  label,
                ]) => (
                  <Button
                    key={type}
                    variant="secondary"
                    type="button"
                    onClick={() =>
                      setLegalOpen(
                        type
                      )
                    }
                  >
                    {label}
                  </Button>
                )
              )}
            </div>

              </div>

            <p
              style={{
                marginTop: 18,
                marginBottom: 0,
                fontSize: 12,
                lineHeight: 1.5,
                opacity: 0.6,
              }}
            >
              Version juridique :
              26 août 2026.
            </p>
          </Card>
          )}

        </section>
          </div>
        </div>
      </main>


      {legalOpen && (
        <LegalModal
          type={legalOpen}
          onClose={() =>
            setLegalOpen(null)
          }
        />
      )}
    </>
  )
}
