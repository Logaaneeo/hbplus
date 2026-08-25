import { useState } from 'react'
import BulbSketch from '../sketches/Bulb.jsx'
import GridSketch from '../sketches/Grid.jsx'
import FolderSketch from '../sketches/Folder.jsx'
import CalendarSketch from '../sketches/Calendar.jsx'
import NetworkSketch from '../sketches/Network.jsx'
import LogoutSketch from '../sketches/Logout.jsx'
import { pageAutorisee, lancementOuvert } from '../../lib/access.js'
import LegalModal from '../legal/LegalModal.jsx'


// Ordre d'affichage de la navigation. `premium: true` -> verrouillé tant
// que le lancement n'a pas eu lieu (ou que l'utilisateur n'est pas abonné) ;
// un clic verrouillé renvoie vers le paywall.
const NAV_ITEMS = [
  { id: 'dashboard', label: "Aujourd'hui", icon: GridSketch, premium: true },

  { id: 'idees', label: "Banque d'idées", icon: BulbSketch, premium: false },
  { id: 'projets', label: 'Mon entreprise', icon: FolderSketch, premium: true },
  { id: 'planning', label: 'Planning', icon: CalendarSketch, premium: true },
  { id: 'reseau', label: 'Réseau', icon: NetworkSketch, premium: true },
  // Mon Parcours : masqué pour la V1.
  // { id: 'parcours', label: 'Mon Parcours', icon: null, premium: true },
]

function LockGlyph() {
  return (
    <svg className="hb-sidebar-lock" width="14" height="14" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      style={{ marginLeft: 'auto', opacity: 0.55 }} aria-hidden="true">
      <rect x="4" y="11" width="16" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  )
}

export default function Sidebar({ currentPage, onNavigate, user, onDeconnexion }) {
  const [legalOpen, setLegalOpen] = useState(null)
  const acces = pageAutorisee('projets', user) // vrai seulement si lancement + abonné
  const messageVerrou = lancementOuvert()
    ? 'Réservé aux abonnés · clique pour débloquer'
    : 'Ouverture le 7 septembre'


  async function handleLogoutClick() {
    const ok = window.confirm('Tu veux vraiment te déconnecter ?')
    if (ok) await onDeconnexion?.()
  }

  function renderItem(item, { locked = false } = {}) {
    const Icon = item.icon
    const active = currentPage === item.id
    const titre = locked ? messageVerrou : item.label

    return (
      <button
        key={item.id}
        className={`hb-sidebar-item ${active ? 'is-active' : ''} ${locked ? 'is-locked' : ''}`}
        onClick={() => onNavigate(item.id)}
        type="button"
        style={locked ? { opacity: 0.6 } : undefined}
        title={titre}
      >
        {Icon ? (
          <span className="hb-sidebar-icon"><Icon /></span>
        ) : (
          <span className="hb-sidebar-emoji">MP</span>
        )}

        <span>{item.label}</span>
        {locked && <LockGlyph />}
      </button>
    )
  }

  return (
    <aside className="hb-sidebar">
      <div>
        <div className="hb-sidebar-brand">
          <div className="hb-logo-mark">HB</div>

          <div className="hb-sidebar-brand-text">
            <strong>HB+</strong>
          </div>
        </div>

        <nav className="hb-sidebar-nav">
          {NAV_ITEMS.map((item) => renderItem(item, { locked: item.premium && !acces }))}
        </nav>
      </div>

      <div className="hb-sidebar-bottom">
        {!acces && (
          <button
            className="hb-sidebar-item hb-sidebar-cta"
            onClick={() => onNavigate('premium')}
            type="button"
            title="Découvrir HB+"
            style={{
              justifyContent: 'center',
              background: 'var(--hb-accent, #aa3bff)',
              color: '#fff',
              fontWeight: 500,
            }}
          >
            <span>Découvrir HB+</span>
          </button>
        )}

        <button
          className="hb-sidebar-item hb-sidebar-logout"
          onClick={handleLogoutClick}
          type="button"
          title="Déconnexion"
        >
          <span className="hb-sidebar-icon"><LogoutSketch /></span>
          <span>Déconnexion</span>
        </button>

        <div className="hb-sidebar-legal">
          <div className="hb-legal-links">
            <button className="hb-legal-link" type="button" onClick={() => setLegalOpen('mentions')}>
              Mentions légales
            </button>
            <span className="hb-legal-separator">·</span>
            <button className="hb-legal-link" type="button" onClick={() => setLegalOpen('confidentialite')}>
              Confidentialité
            </button>
            <span className="hb-legal-separator">·</span>
            <button className="hb-legal-link" type="button" onClick={() => setLegalOpen('cgu')}>
              CGU
            </button>
          </div>
        </div>
      </div>

      <LegalModal type={legalOpen} onClose={() => setLegalOpen(null)} />
    </aside>
  )
}