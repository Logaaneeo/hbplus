import { pageAutorisee } from '../../lib/access.js'
import GridSketch from '../sketches/Grid.jsx'
import FolderSketch from '../sketches/Folder.jsx'
import CalendarSketch from '../sketches/Calendar.jsx'
import NetworkSketch from '../sketches/Network.jsx'
import LogoutSketch from '../sketches/Logout.jsx'

const NAV_ITEMS = [

  {
    id: 'dashboard',
    label: "Aujourd'hui",
    icon: GridSketch,
    premium: true,
  },
  {
    id: 'projets',
    label: 'Mes projets clients',
    icon: FolderSketch,
    premium: true,
  },
  {
    id: 'crm',
    label: 'CRM',
    icon: NetworkSketch,
    premium: true,
  },
  {
    id: 'of',
    label: 'Organisme de formation',
    icon: FolderSketch,
    premium: true,
  },
  {
    id: 'planning',
    label: 'Planning',
    icon: CalendarSketch,
    premium: true,
  },
  {
    id: 'reseau',
    label: 'Réseau',
    icon: NetworkSketch,
    premium: true,
  },
]

export default function Sidebar({
  currentPage,
  onNavigate,
  onDeconnexion,
  abonnement = null,
  demoMode = false,
  onDemoSignup,
}) {
async function handleLogoutClick() {

    if (demoMode) {
      onDemoSignup?.()
      return
    }

    const ok =
      window.confirm(
        'Tu veux vraiment te déconnecter ?'
      )

    if (ok) {
      await onDeconnexion?.()
    }
  }

  function renderItem(item) {
    const Icon = item.icon
    const active = currentPage === item.id
    const locked =
      demoMode
        ? [
            'planning',
            'reseau',
            'settings',
          ].includes(item.id)
        : !pageAutorisee(
            item.id,
            abonnement
          )

    return (
      <button
        key={item.id}
        className={`hb-sidebar-item ${
          active ? 'is-active' : ''
        } ${
          locked ? 'is-locked' : ''
        }`}
        onClick={() =>
          locked
            ? (
                demoMode
                  ? onDemoSignup?.()
                  : onNavigate('premium')
              )
            : onNavigate(item.id)
        }
        type="button"
        title={
          locked
            ? `${item.label} · Premium`
            : item.label
        }
      >
        {Icon ? (
          <span className="hb-sidebar-icon">
            <Icon />
          </span>
        ) : null}

        <span>{item.label}</span>

        {locked && (
          <span
            aria-label="Premium"
            title="Premium"
            style={{
              marginLeft: 'auto',
              fontSize: 11,
              opacity: 0.55,
            }}
          >
            PRO
          </span>
        )}
      </button>
    )
  }

  return (
    <>
      <aside className="hb-sidebar">
        <div>
          <div className="hb-sidebar-brand">
            <div className="hb-logo-mark">HB</div>

            <div className="hb-sidebar-brand-text">
              <strong>HB+</strong>
            </div>
          </div>

          <nav className="hb-sidebar-nav">
            {NAV_ITEMS.map(renderItem)}
          </nav>
        </div>

        <div className="hb-sidebar-bottom">
          <button
            className={`hb-sidebar-item ${
              currentPage === 'settings' ? 'is-active' : ''
            }`}
            onClick={() => onNavigate('settings')}
            type="button"
            title="Réglages"
          >
            <span
              className="hb-sidebar-icon"
              aria-hidden="true"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.6 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15.4 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.14.37.36.7.66.96.3.26.68.4 1.08.4H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15Z" />
              </svg>
            </span>

            <span>Réglages</span>
          </button>

          <button
            className="hb-sidebar-item hb-sidebar-logout"
            onClick={handleLogoutClick}
            type="button"
            title="Déconnexion"
          >
            <span
              className="hb-sidebar-icon"
              aria-hidden="true"
            >
              <LogoutSketch />
            </span>

            <span>
            {demoMode
              ? 'Créer mon compte'
              : 'Déconnexion'}
          </span>
          </button>
        </div>
      </aside>
    </>
  )
}
