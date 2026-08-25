import { useEffect, useState } from 'react'
import DechargePage from '../decharge/DechargePage.jsx'
import '../../styles/components/global-decharge.css'

export default function GlobalDechargeBubble({
  user,
  onNavigate,
}) {
  const [ouverte, setOuverte] = useState(false)

  useEffect(() => {
    function ouvrirDecharge() {
      setOuverte(true)
    }

    window.addEventListener(
      'hb:ouvrir-decharge',
      ouvrirDecharge
    )

    return () => {
      window.removeEventListener(
        'hb:ouvrir-decharge',
        ouvrirDecharge
      )
    }
  }, [])

  useEffect(() => {
    if (!ouverte) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOuverte(false)
      }
    }

    document.addEventListener(
      'keydown',
      handleKeyDown
    )

    const previousOverflow =
      document.body.style.overflow

    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener(
        'keydown',
        handleKeyDown
      )

      document.body.style.overflow =
        previousOverflow
    }
  }, [ouverte])

  function terminer() {
    setOuverte(false)

    window.dispatchEvent(
      new CustomEvent('hb:decharge-terminee')
    )
  }

  return (
    <>
      <button
        type="button"
        className="hb-global-decharge-trigger"
        onClick={() => setOuverte(true)}
        aria-label="Faire une décharge mentale"
        title="Décharger mon esprit"
      >
        <span
          className="hb-global-decharge-icon"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
          >
            <path
              d="M12 4v11"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="m8 11 4 4 4-4"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M5 19h14"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </span>

        <span className="hb-global-decharge-label">
          Décharge
        </span>
      </button>

      {ouverte && (
        <div
          className="hb-global-decharge-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Décharge mentale"
        >
          <div className="hb-global-decharge-shell">
            <button
              type="button"
              className="hb-global-decharge-close"
              onClick={() => setOuverte(false)}
              aria-label="Fermer la décharge"
            >
              ×
            </button>

            <DechargePage
              user={user}
              onFinish={terminer}
              onNavigate={onNavigate}
            />
          </div>
        </div>
      )}
    </>
  )
}
