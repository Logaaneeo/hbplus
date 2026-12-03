import {
  Component,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  pageAutorisee,
  estPremium,
  } from '../lib/access.js'
import {
  getAbonnementUtilisateur,
  } from '../services/subscriptionService.js'
import {
  demarrerCheckout,
  } from '../services/stripe.js'
import { ecouterAuth,
  deconnecter,
  connecterAnonymement
} from '../services/supabase/auth.js'
import { getOrUpdateStreak } from '../db.js'
import LoginPage from '../features/auth/LoginPage.jsx'
import DemoConvertPage from '../features/auth/DemoConvertPage.jsx'
import DechargePage from '../features/decharge/DechargePage.jsx'
import IdeesPage from '../features/idees/IdeesPage.jsx'
import DashboardPage from '../features/dashboard/DashboardPage.jsx'
import ProjetsPage from '../features/projets/ProjetsPage.jsx'
import PlanningPage from '../features/planning/PlanningPage.jsx'
import ReseauPage from '../features/reseau/ReseauPage.jsx'
import CrmPage from '../features/crm/CrmPage.jsx'
import OFPage from '../features/of/OFPage.jsx'
import QuoteResponsePage from '../features/public/QuoteResponsePage.jsx'
import MonParcoursPage from '../features/parcours/MonParcoursPage.jsx'
import SettingsPage from '../features/settings/SettingsPage.jsx'
import Layout from '../components/layout/Layout.jsx'
import PremiumPage from '../features/premium/PremiumPage.jsx'
import MobileApp from '../features/mobile/MobileApp.jsx'
import {
  importerDemoVersCompte,
} from '../services/demoTrial.js'


const NAVIGATION_STORAGE_PREFIX = 'hbplus_navigation_'

function navigationStorageKey(userId) {
  return `${NAVIGATION_STORAGE_PREFIX}${userId}`
}

function lireNavigationSauvee(userId) {
  if (!userId) return null

  try {
    const raw = localStorage.getItem(navigationStorageKey(userId))
    if (!raw) return null

    const navigation = JSON.parse(raw)

    if (!navigation || typeof navigation.page !== 'string') {
      return null
    }

    return navigation
  } catch (error) {
    console.error('[HB+] Lecture navigation sauvegardée :', error)
    return null
  }
}

function sauvegarderNavigation(userId, page, data = null) {
  if (!userId || !page || page === 'login') return

  try {
    const navigation = {
      page,
      projet:
        ['projets', 'projet'].includes(page) && data
          ? data
          : null,
      idee:
        page === 'idees' && data
          ? data
          : null,
      opportunityId:
        page === 'crm' && data?.opportunityId != null
          ? data.opportunityId
          : null,
      updatedAt: new Date().toISOString(),
    }

    localStorage.setItem(
      navigationStorageKey(userId),
      JSON.stringify(navigation)
    )
  } catch (error) {
    console.error('[HB+] Sauvegarde navigation :', error)
  }
}

function TrialWelcomePopup({ onClose }) {
  return (
    <div
      className="hb-trial-welcome-overlay"
      role="presentation"
    >
      <section
        className="hb-trial-welcome"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hb-trial-welcome-title"
      >
        <div className="hb-trial-welcome-mark">
          HB+
        </div>

        <span className="hb-trial-welcome-kicker">
          Bienvenue dans HB+
        </span>

        <h2 id="hb-trial-welcome-title">
          7 jours pour découvrir
          <br />
          tout HB+.
        </h2>

        <p>
          Explore ton espace, décharge ce que tu as
          en tête et organise ce qui compte vraiment.
        </p>

        <div className="hb-trial-welcome-highlight">
          <strong>7 jours gratuits</strong>
          <span>
            pour essayer HB+ Premium
          </span>
        </div>

        <button
          type="button"
          className="hb-trial-welcome-button"
          onClick={onClose}
        >
          Découvrir HB+
        </button>

        <small>
          Aucune carte bancaire requise pour commencer.
        </small>
      </section>
    </div>
  )
}


function detectMobileMode() {
  const narrowScreen =
    window.matchMedia('(max-width: 900px)').matches

  const mobileUserAgent =
    /Android|iPhone|iPod|Mobile/i.test(
      navigator.userAgent || ''
    )

  const touchAppleDevice =
    /Macintosh/i.test(navigator.userAgent || '') &&
    navigator.maxTouchPoints > 1

  const standalonePwa =
    window.matchMedia(
      '(display-mode: standalone)'
    ).matches ||
    window.navigator.standalone === true

  return (
    narrowScreen ||
    mobileUserAgent ||
    touchAppleDevice ||
    standalonePwa
  )
}


class MobileErrorBoundary extends Component {
  constructor(props) {
    super(props)

    this.state = {
      error: null,
      info: null,
    }
  }

  static getDerivedStateFromError(error) {
    return {
      error,
    }
  }

  componentDidCatch(error, info) {
    console.error(
      '[HB+] Erreur React mobile :',
      error,
      info
    )

    this.setState({
      info,
    })
  }

  render() {
    const { error, info } = this.state

    if (error) {
      return (
        <div
          style={{
            minHeight: '100vh',
            background: '#ffffff',
            color: '#111827',
            padding: '24px',
            fontFamily:
              'ui-monospace, SFMono-Regular, Menlo, monospace',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            fontSize: '13px',
            lineHeight: 1.5,
          }}
        >
          <h1
            style={{
              fontSize: '20px',
              marginBottom: '20px',
            }}
          >
            HB+ - ERREUR REACT MOBILE
          </h1>

          <p>
            <strong>Message :</strong>
          </p>

          <pre>
            {String(
              error?.message ||
              error
            )}
          </pre>

          <p>
            <strong>Stack :</strong>
          </p>

          <pre>
            {String(
              error?.stack ||
              'Aucune stack disponible'
            )}
          </pre>

          <p>
            <strong>Component stack :</strong>
          </p>

          <pre>
            {String(
              info?.componentStack ||
              'Aucune component stack disponible'
            )}
          </pre>

          <hr />

          <p>
            URL : {window.location.href}
          </p>

          <p>
            Largeur : {window.innerWidth}px
          </p>

          <p>
            User agent :
            {' '}
            {navigator.userAgent}
          </p>
        </div>
      )
    }

    return this.props.children
  }
}

export default function Router() {
  const [mobileMode, setMobileMode] =
    useState(() => detectMobileMode())

  useEffect(() => {
    const media =
      window.matchMedia('(max-width: 900px)')

    const update = () =>
      setMobileMode(detectMobileMode())

    update()

    media.addEventListener?.(
      'change',
      update
    )

    window.addEventListener(
      'resize',
      update
    )

    return () => {
      media.removeEventListener?.(
        'change',
        update
      )

      window.removeEventListener(
        'resize',
        update
      )
    }
  }, [])


  const [user, setUser] = useState(null)

  const [
    showDemoSignup,
    setShowDemoSignup,
  ] = useState(false)

  /*
   * Visiteur non connecté :
   * auth = connexion classique
   * demo = Décharge d'essai
   * signup = création du compte après la démo
   */
  const [visitorMode, setVisitorMode] =
    useState('auth')

  const [loading, setLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState('login')
  const [projetOuvert, setProjetOuvert] = useState(null)
  const [ideeOuverte, setIdeeOuverte] = useState(null)
  const [
    crmOpportunityOuverte,
    setCrmOpportunityOuverte,
  ] = useState(null)

  /*
   * Abonnement Supabase.
   *
   * null = aucune ligne / compte gratuit.
   */
  const [abonnement, setAbonnement] =
    useState(null)

  const isPremium =
    estPremium(abonnement)

  const isAnonymousDemo =
    Boolean(
      user?.is_anonymous
    )

  // ── Garde la trace de l'utilisateur déjà connu pour ignorer les ──
  // ── ré-émissions silencieuses de Supabase (refresh token, retour d'onglet) ──
  const knownUserId = useRef(null)
  const hasInitialized = useRef(false)

  // Popup commercial affiché une seule fois par compte.
  // Il informe de l'essai HB+ applicatif de 7 jours.
  // Aucun moyen de paiement n'est demandé pour le démarrer.
  const [showTrialWelcome, setShowTrialWelcome] = useState(false)
  // false = check-in à faire
  // true = check-in déjà fait aujourd'hui

  function trialWelcomeStorageKey(userId) {
    return `hbplus_trial_welcome_v1_${userId}`
  }

  function trialWelcomeDejaVu(userId) {
    if (!userId) return true

    try {
      return localStorage.getItem(
        trialWelcomeStorageKey(userId)
      ) === '1'
    } catch {
      return false
    }
  }

  function afficherTrialWelcomeSiNecessaire(utilisateur) {
    if (
      !utilisateur?.id ||
      utilisateur?.is_anonymous ||
      trialWelcomeDejaVu(utilisateur.id)
    ) {
      return
    }

    setShowTrialWelcome(true)
  }

  function fermerTrialWelcome() {
    if (user?.id) {
      try {
        localStorage.setItem(
          trialWelcomeStorageKey(user.id),
          '1'
        )
      } catch (error) {
        console.error(
          '[HB+] Sauvegarde popup essai :',
          error
        )
      }
    }

    setShowTrialWelcome(false)
  }

  useEffect(() => {
    const authListener = ecouterAuth((u, event) => {
      // Événements "silencieux" : la session est juste rafraîchie ou mise à
      // jour (retour d'onglet, refresh token, etc.). On met l'utilisateur à
      // jour SANS toucher à la navigation.
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        if (u) {
          setUser(u)
          knownUserId.current = u.id
        }
        return
      }

      const isNouvelleConnexion = !!u && u.id !== knownUserId.current
      const isDeconnexion = event === 'SIGNED_OUT'

      setUser(u)
      knownUserId.current = u ? u.id : null

      if (u) {

        if (u.is_anonymous) {
          setShowTrialWelcome(false)
          setCurrentPage(
            'dashboard'
          )
        }

        // ⚠️ Jamais de `await` sur un appel Supabase DANS ce callback
        // (deadlock connu de supabase-js v2). On diffère hors du lock auth.
        if (!u.is_anonymous) {
          setTimeout(
            () => {
              getOrUpdateStreak(
                u.id
              ).catch(
                console.error
              )
            },
            0
          )
        }

        // Au premier chargement, restaure exactement l'endroit où
        // l'utilisateur travaillait avant le refresh.
        if (!hasInitialized.current) {
          const navigationSauvee = lireNavigationSauvee(u.id)

          if (
            navigationSauvee?.page
          ) {
            setCurrentPage(navigationSauvee.page)

            if (
              ['projets', 'projet'].includes(
                navigationSauvee.page
              ) &&
              navigationSauvee.projet
            ) {
              setProjetOuvert(
                navigationSauvee.projet
              )
            }

            if (
              navigationSauvee.page === 'idees' &&
              navigationSauvee.idee
            ) {
              setIdeeOuverte(
                navigationSauvee.idee
              )
            }

            if (
              navigationSauvee.page === 'crm' &&
              navigationSauvee.opportunityId != null
            ) {
              setCrmOpportunityOuverte(
                navigationSauvee.opportunityId
              )
            }
          } else {
            setCurrentPage('dashboard')
          }
        } else if (isNouvelleConnexion) {
          // Une vraie connexion explicite démarre sur le Dashboard.
          setCurrentPage('dashboard')
        }
      } else if (isDeconnexion) {
        setCurrentPage('decharge')
      }

      if (u && !u.is_anonymous) {
        afficherTrialWelcomeSiNecessaire(u)

        setTimeout(() => {
          importerDemoVersCompte(
            u.id
          ).catch((error) => {
            console.error(
              '[HB+] Import démo après connexion :',
              error
            )
          })
        }, 0)
      }

      hasInitialized.current = true
      setLoading(false)
    })

    return () => {
      authListener?.subscription?.unsubscribe?.()
    }
  }, [])

  /*
   * ==========================================================
   * ABONNEMENT
   * ==========================================================
   *
   * `subscriptions` est l'unique source de vérité Premium.
   */
  useEffect(() => {
    let actif = true

    if (!user?.id) {
      return () => {
        actif = false
      }
    }

    getAbonnementUtilisateur(
      user.id
    )
      .then((data) => {
        if (!actif) return

        setAbonnement(
          data || null
        )
      })
      .catch((error) => {
        console.error(
          '[HB+] Chargement abonnement :',
          error
        )

        if (!actif) return

        /*
         * En cas d'erreur :
         * aucun accès Premium n'est accordé.
         */
        setAbonnement(null)
      })

    return () => {
      actif = false
    }
  }, [user?.id])
  useEffect(() => {

    const ouvrirInscriptionDemo =
      () => {
        setShowDemoSignup(
          true
        )
      }

    window.addEventListener(
      'hb:demo-signup-request',
      ouvrirInscriptionDemo
    )

    return () => {
      window.removeEventListener(
        'hb:demo-signup-request',
        ouvrirInscriptionDemo
      )
    }

  }, [])


  function navigate(page, data = null) {

    if (
      isAnonymousDemo &&
      [
        'planning',
        'reseau',
        'settings',
      ].includes(page)
    ) {
      setShowDemoSignup(
        true
      )

      return
    }

    /*
     * Verrou unique de navigation Premium.
     *
     * Même si une page est demandée depuis un composant
     * interne, elle passe ici.
     */
    if (
      page !== 'premium' &&
      !pageAutorisee(
        page,
        abonnement
      )
    ) {
      setProjetOuvert(null)
      setIdeeOuverte(null)
      setCurrentPage('premium')
      sauvegarderNavigation(
        user?.id,
        'premium'
      )
      window.scrollTo(0, 0)
      return
    }

    /*
     * Deep link Projet.
     *
     * Contrat canonique :
     *   navigate('projets', projet)
     *
     * 'projet' reste accepté temporairement pour compatibilité
     * avec d'anciennes navigations HB+.
     */
    if (
      ['projets', 'projet'].includes(page) &&
      data
    ) {
      setProjetOuvert(data)
    } else {
      setProjetOuvert(null)
    }

    if (page === 'idees' && data) {
      setIdeeOuverte(data)
    } else {
      setIdeeOuverte(null)
    }

    /*
     * Deep link CRM.
     *
     * Le Router transporte uniquement l'identifiant
     * de l'opportunité à ouvrir. Toute la logique
     * d'affichage reste dans CrmPage.
     */
    if (
      page === 'crm' &&
      data?.opportunityId != null
    ) {
      setCrmOpportunityOuverte(
        data.opportunityId
      )
    } else {
      setCrmOpportunityOuverte(null)
    }

    setCurrentPage(page)
    sauvegarderNavigation(user?.id, page, data)
    window.scrollTo(0, 0)
  }

  async function demarrerDemoAnonyme() {

    try {

      const demoUser =
        await connecterAnonymement()

      if (!demoUser?.id) {
        throw new Error(
          'Utilisateur anonyme introuvable.'
        )
      }

      setUser(
        demoUser
      )

      knownUserId.current =
        demoUser.id

      setVisitorMode(
        'auth'
      )

      setShowTrialWelcome(
        false
      )

      setCurrentPage(
        'dashboard'
      )

      window.scrollTo(
        0,
        0
      )

    } catch (error) {

      console.error(
        '[HB+] Connexion anonyme :',
        error
      )

      window.alert(
        "Impossible d'ouvrir la démo. Vérifie que Anonymous Sign-Ins est activé dans Supabase."
      )
    }
  }


  async function handleDeconnexion() {
    const userId = user?.id

    await deconnecter()

    if (userId) {
      try {
        localStorage.removeItem(navigationStorageKey(userId))
      } catch (error) {
        console.error('[HB+] Nettoyage navigation :', error)
      }
    }

    setUser(null)
    knownUserId.current = null
    setProjetOuvert(null)
    setIdeeOuverte(null)
    setCurrentPage('decharge')
  }

  /*
   * ==========================================================
   * PAGE PUBLIQUE - RÉPONSE DEVIS
   * ==========================================================
   *
   * Cette page est volontairement accessible
   * sans compte HB+.
   *
   * IMPORTANT :
   * tous les hooks du Router ont déjà été appelés
   * avant ce return, afin de respecter les règles React.
   */
  if (
    window.location.pathname ===
      '/devis/reponse'
  ) {
    return (
      <QuoteResponsePage />
    )
  }


  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100svh', background: 'var(--hb-bg)' }}>
        <div className="hb-brain-loader" />
      </div>
    )
  }

  if (!user) {

    /*
     * Démo anonyme du cœur de HB+.
     */


    return (
      <LoginPage
        key={visitorMode}
        initialMode={
          visitorMode === 'signup'
            ? 'inscription'
            : 'connexion'
        }
        demoPret={
          visitorMode === 'signup'
        }
        onTryDemo={() => {
          demarrerDemoAnonyme()
        }}
        onLogin={(u) => {
          setUser(u)
          knownUserId.current =
            u?.id || null

          setCurrentPage('dashboard')
        }}
      />
    )
  }

  if (
    (
      isAnonymousDemo &&
      showDemoSignup
    ) ||
    (
      !isAnonymousDemo &&
      user?.user_metadata
        ?.demo_conversion_pending
    )
  ) {
    return (
      <DemoConvertPage
        user={user}
        onCancel={() => {
          setShowDemoSignup(
            false
          )
        }}
        onDone={(updatedUser) => {

          if (updatedUser) {
            setUser(
              updatedUser
            )

            knownUserId.current =
              updatedUser.id
          }

          setShowDemoSignup(
            false
          )

          setCurrentPage(
            'dashboard'
          )

          window.scrollTo(
            0,
            0
          )
        }}
      />
    )
  }


  if (showTrialWelcome) {
    return (
      <TrialWelcomePopup
        onClose={fermerTrialWelcome}
      />
    )
  }

  /*
   * Protection de rendu.
   *
   * Une ancienne navigation sauvegardée ne doit jamais
   * permettre de contourner le verrou de navigate().
   */
  /*
   * PWA / téléphone :
   * interface volontairement distincte du bureau HB+.
   * Les données restent les mêmes.
   */
  if (
    mobileMode &&
    !isAnonymousDemo &&
    !pageAutorisee(
      'dashboard',
      abonnement
    )
  ) {
    return (
      <PremiumPage
        user={user}
        abonnement={abonnement}
        onNavigate={navigate}
        onCheckout={async () => {
          await demarrerCheckout()
        }}
      />
    )
  }

  if (
    mobileMode &&
    !isAnonymousDemo
  ) {
    return (
      <MobileErrorBoundary>
        <MobileApp
          user={user}
          onDeconnexion={handleDeconnexion}
        />
      </MobileErrorBoundary>
    )
  }

  const pageAffichee =
    (
      isAnonymousDemo &&
      [
        'planning',
        'reseau',
        'settings',
      ].includes(
        currentPage
      )
    )
      ? 'dashboard'
      : (
          isAnonymousDemo ||
          pageAutorisee(
            currentPage,
            abonnement
          )
        )
        ? currentPage
        : 'premium'

  return (
    <Layout
      currentPage={pageAffichee}
      onNavigate={navigate}
      user={user}
      isPremium={isPremium}
      abonnement={abonnement}
      demoMode={isAnonymousDemo}
      onDemoSignup={() => {
        setShowDemoSignup(
          true
        )
      }}
      onDeconnexion={handleDeconnexion}
    >
      {/* ── Gratuit ── */}
      {pageAffichee === 'decharge' && (
        <DechargePage user={user} onFinish={() => navigate('dashboard')} onNavigate={navigate} />
      )}
      {pageAffichee === 'idees' && (
        <IdeesPage
          user={user}
          onNavigate={navigate}
          ideeOuverte={ideeOuverte}
        />
      )}

      {/* ── Modules principaux ── */}
      {pageAffichee === 'dashboard' && (
        <DashboardPage user={user} onNavigate={navigate} />
      )}

      {pageAffichee === 'projets' && (
        <ProjetsPage user={user} onNavigate={navigate} projetOuvert={projetOuvert} />
      )}
      {pageAffichee === 'of' && (
        <OFPage user={user} />
      )}
      {pageAffichee === 'crm' && (
        <CrmPage
          user={user}
          onNavigate={navigate}
          openNewOpportunity={
            sessionStorage.getItem('hbplus:crm:new-opportunity') === '1'
          }
          initialOpportunityId={
            crmOpportunityOuverte
          }
        />
      )}
      {pageAffichee === 'planning' && (
        <PlanningPage user={user} onNavigate={navigate} />
      )}
      {pageAffichee === 'reseau' && (
        <ReseauPage user={user} onNavigate={navigate} />
      )}
      {pageAffichee === 'parcours' && (
        <MonParcoursPage user={user} onNavigate={navigate} />
      )}
      {/* Premium / Paywall */}
      {pageAffichee === 'premium' && (
        <div
          style={{
            position: 'relative',
            minHeight: '100vh',
            overflow: 'hidden',
          }}
        >
          <div
            aria-hidden="true"
            inert=""
            style={{
              pointerEvents: 'none',
              userSelect: 'none',
              filter: 'blur(5px)',
              transform: 'scale(1.012)',
              opacity: 0.72,
            }}
          >
            <DashboardPage
              user={user}
              onNavigate={() => {}}
            />
          </div>

          <PremiumPage
            user={user}
            abonnement={abonnement}
            onNavigate={navigate}
            onCheckout={async () => {
              const ok =
                await demarrerCheckout()

              return ok
            }}
          />
        </div>
      )}

      {/* Réglages */}
      {pageAffichee === 'settings' && (
        <SettingsPage
          abonnement={abonnement} user={user} onNavigate={navigate} onDeconnexion={handleDeconnexion} />
      )}
    </Layout>
  )
}