import { useEffect, useRef, useState } from 'react'
import { ecouterAuth, deconnecter } from '../services/supabase/auth.js'
import { getOrUpdateStreak, getContextesDeVie } from '../db.js'
import { pageAutorisee, estPremium } from '../lib/access.js'
import { demarrerCheckout } from '../services/stripe.js'
import LoginPage from '../features/auth/LoginPage.jsx'
import DechargePage from '../features/decharge/DechargePage.jsx'
import IdeesPage from '../features/idees/IdeesPage.jsx'
import DashboardPage from '../features/dashboard/DashboardPage.jsx'
import ProjetsPage from '../features/projets/ProjetsPage.jsx'
import PlanningPage from '../features/planning/PlanningPage.jsx'
import ReseauPage from '../features/reseau/ReseauPage.jsx'
import MonParcoursPage from '../features/parcours/MonParcoursPage.jsx'
import SettingsPage from '../features/settings/SettingsPage.jsx'
import PremiumPage from '../features/premium/PremiumPage.jsx'
import Layout from '../components/layout/Layout.jsx'
import DechargePopup from '../components/business/DechargePopup.jsx'
import OnboardingExperience from '../features/onboarding/OnboardingExperience.jsx'
import BriefingPage from '../features/briefing/BriefingPage.jsx'

export default function Router() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState('login')
  const [projetOuvert, setProjetOuvert] = useState(null)

  // ── Garde la trace de l'utilisateur déjà connu pour ignorer les ──
  // ── ré-émissions silencieuses de Supabase (refresh token, retour d'onglet) ──
  const knownUserId = useRef(null)
  const hasInitialized = useRef(false)

  // ── Pop-up décharge matinale : une seule fois par jour, à la première ──
  // ── connexion. On arrive toujours sur la Décharge, le pop-up vient dessus. ──
  const [showDechargePopup, setShowDechargePopup] = useState(false)

  // ── Onboarding : joué une seule fois à la première inscription. ──
  const [showOnboarding, setShowOnboarding] = useState(false)

  // ── Config des contextes de vie : requise une fois. Pas de blocs = pas fait. ──
  // null = pas encore vérifié.
  const [aDesBlocs, setADesBlocs] = useState(null)
  const [briefingVu, setBriefingVu] = useState(false)

  const isPremium = estPremium(user)

  function terminerOnboarding(updatedUser) {
    if (updatedUser) setUser(updatedUser)
    setShowOnboarding(false)
    setShowDechargePopup(false)
    setADesBlocs(true)
    setCurrentPage('decharge')
    window.scrollTo(0, 0)
  }

  function popupDejaVuAujourdhui(userId) {
    try {
      return localStorage.getItem(`hb-decharge-popup-vu-${userId}`) === new Date().toDateString()
    } catch { return false }
  }

  function marquerPopupVu(userId) {
    try { localStorage.setItem(`hb-decharge-popup-vu-${userId}`, new Date().toDateString()) } catch { /* mode privé */ }
  }

  function arriveeDuJour(userId) {
    if (!popupDejaVuAujourdhui(userId)) setShowDechargePopup(true)
    return 'decharge'
  }

  function fermerPopup() {
    if (knownUserId.current) marquerPopupVu(knownUserId.current)
    setShowDechargePopup(false)
  }

  function lancerRituel() {
    fermerPopup()
    navigate('decharge')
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
        // ⚠️ Jamais de `await` sur un appel Supabase DANS ce callback
        // (deadlock connu de supabase-js v2). On diffère hors du lock auth.
        setTimeout(() => { getOrUpdateStreak(u.id).catch(console.error) }, 0)

        // Onboarding à la première inscription : si le flag n'est pas posé,
        // on affiche le carrousel par-dessus tout le reste.
        if ((!hasInitialized.current || isNouvelleConnexion) && !u.user_metadata?.onboarding_vu) {
          setShowOnboarding(true)
        }

        // On n'affiche le pop-up de décharge que lors d'une vraie nouvelle
        // connexion (premier chargement ou login explicite).
        if (!hasInitialized.current || isNouvelleConnexion) {
          setCurrentPage(arriveeDuJour(u.id))
        }
      } else if (isDeconnexion) {
        setCurrentPage('decharge')
      }

      hasInitialized.current = true
      setLoading(false)
    })

    return () => {
      authListener?.subscription?.unsubscribe?.()
    }
  }, [])

  // Vérifie la présence de blocs dès qu'on connaît l'utilisateur (hors du lock auth).
  useEffect(() => {
    if (!user?.id) { setADesBlocs(null); return }
    let actif = true
    getContextesDeVie(user.id)
      .then((blocs) => { if (actif) setADesBlocs((blocs?.length ?? 0) > 0) })
      .catch(() => { if (actif) setADesBlocs(true) })
    return () => { actif = false }
  }, [user?.id])

  useEffect(() => {
    if (!user?.id) { setBriefingVu(false); return }
    const key = `hb-briefing-vu-${user.id}-${new Date().toDateString()}`
    try { setBriefingVu(localStorage.getItem(key) === '1') } catch { setBriefingVu(false) }
  }, [user?.id])

  // ── Verrou unique : une page premium n'est accessible qu'à un abonné. ──
  // ── Sinon on redirige vers le paywall. La décision vient de src/lib/access.js. ──
  function navigate(page, data = null) {
    if (!pageAutorisee(page, user)) {
      setProjetOuvert(null)
      setCurrentPage('premium')
      window.scrollTo(0, 0)
      return
    }

    if (page === 'projet' && data) setProjetOuvert(data)
    else setProjetOuvert(null)

    setCurrentPage(page)
    window.scrollTo(0, 0)
  }

  async function handleDeconnexion() {
    await deconnecter()
    setUser(null)
    knownUserId.current = null
    setCurrentPage('decharge')
  }

  // Briefing du jour : une fois par jour, après la config, avant l'app.
  function terminerBriefing(dest) {
    if (user?.id) {
      try { localStorage.setItem(`hb-briefing-vu-${user.id}-${new Date().toDateString()}`, '1') } catch { /* mode privé */ }
    }
    setBriefingVu(true)
    if (dest) navigate(dest)
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100svh', background: 'var(--hb-bg)' }}>
        <div className="hb-brain-loader" />
      </div>
    )
  }

  if (!user) {
    return <LoginPage onLogin={(u) => {
      setUser(u)
      knownUserId.current = u?.id || null
      if (!u?.user_metadata?.onboarding_vu) setShowOnboarding(true)
      setCurrentPage(arriveeDuJour(u.id))
    }} />
  }

  if (showOnboarding) {
    return <OnboardingExperience user={user} onDone={terminerOnboarding} />
  }

  // Tant qu'on ne sait pas encore s'il y a des blocs → petit loader.
  if (aDesBlocs === null) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100svh', background: 'var(--hb-bg)' }}>
        <div className="hb-brain-loader" />
      </div>
    )
  }

  // Pas de blocs → on configure la journée (ça nourrit le moteur de contextes).
  if (aDesBlocs === false) {
    return <OnboardingExperience user={user} onDone={terminerOnboarding} />
  }

  // Briefing du jour : première ouverture du jour → on l'affiche avant l'app.
  if (!briefingVu) {
    return (
      <BriefingPage
        user={user}
        onDecharge={() => terminerBriefing('decharge')}
        onEntrer={() => terminerBriefing()}
      />
    )
  }

  return (
    <Layout currentPage={currentPage} onNavigate={navigate} user={user} isPremium={isPremium} onDeconnexion={handleDeconnexion}>
      {showDechargePopup && (
        <DechargePopup user={user} onStart={lancerRituel} onClose={fermerPopup} />
      )}

      {/* ── Gratuit ── */}
      {currentPage === 'decharge' && (
        <DechargePage user={user} onFinish={() => navigate('idees')} onNavigate={navigate} onUpgradeRequired={() => navigate('premium')} />
      )}
      {currentPage === 'idees' && (
        <IdeesPage user={user} onNavigate={navigate} onUpgradeRequired={() => navigate('premium')} />
      )}

      {/* ── Premium (le rendu n'est atteint que si navigate() a autorisé l'accès) ── */}
      {currentPage === 'dashboard' && (
        <DashboardPage user={user} onNavigate={navigate} />
      )}
      {currentPage === 'projets' && (
        <ProjetsPage user={user} onNavigate={navigate} projetOuvert={projetOuvert} />
      )}
      {currentPage === 'planning' && (
        <PlanningPage user={user} onNavigate={navigate} />
      )}
      {currentPage === 'reseau' && (
        <ReseauPage user={user} onNavigate={navigate} />
      )}
      {currentPage === 'parcours' && (
        <MonParcoursPage user={user} onNavigate={navigate} />
      )}

      {/* ── Paywall + réglages ── */}
      {currentPage === 'premium' && (
        <PremiumPage user={user} onNavigate={navigate} onCheckout={() => demarrerCheckout(user)} />
      )}
      {currentPage === 'settings' && (
        <SettingsPage user={user} onNavigate={navigate} onDeconnexion={handleDeconnexion} />
      )}
    </Layout>
  )
}