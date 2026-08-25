import Sidebar from './Sidebar.jsx'
import GlobalDechargeBubble from '../../features/dashboard/GlobalDechargeBubble.jsx'
import HelpAssistantBubble from '../../features/dashboard/HelpAssistantBubble.jsx'

export default function Layout({ currentPage, onNavigate, user, onDeconnexion, children }) {
return (
<div className="hb-app-layout">
<Sidebar currentPage={currentPage} onNavigate={onNavigate} user={user} onDeconnexion={onDeconnexion} />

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