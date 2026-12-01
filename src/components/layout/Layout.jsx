import Sidebar from './Sidebar.jsx'
import GlobalDechargeBubble from '../../features/dashboard/GlobalDechargeBubble.jsx'
import HelpAssistantBubble from '../../features/dashboard/HelpAssistantBubble.jsx'

export default function Layout({
  currentPage,
  onNavigate,
  user,
  isPremium = false,
  onDeconnexion,
  children,
  abonnement = null,
  demoMode = false,
  onDemoSignup,
}) {
return (
<div className="hb-app-layout">
<Sidebar
  currentPage={currentPage}
  onNavigate={onNavigate}
  user={user}
  isPremium={isPremium}
  onDeconnexion={onDeconnexion}
      abonnement={abonnement}
      demoMode={demoMode}
      onDemoSignup={onDemoSignup}
    />

<main className="hb-app-main">
<div className="hb-app-content">{children}</div>
</main>

<GlobalDechargeBubble
  user={user}
  onNavigate={onNavigate}
/>

<HelpAssistantBubble
  user={user}
  pageActuelle={currentPage}
/>
</div>
)
}