import { useEffect } from 'react'

const LEGAL_CONTENT = {
  mentions: {
    title: 'Mentions légales',
    content: (
      <>
        <h3>Éditeur de HB+</h3>
        <p>
          Les informations légales relatives à l’éditeur de HB+ seront
          complétées avec les informations officielles de l’entreprise.
        </p>

        <h3>Hébergement</h3>
        <p>
          Les informations relatives à l’hébergement du service seront
          précisées dans la version définitive des mentions légales.
        </p>

        <h3>Propriété intellectuelle</h3>
        <p>
          HB+, son identité visuelle, ses contenus, son interface et les
          éléments qui composent le service sont protégés par les règles
          applicables en matière de propriété intellectuelle.
        </p>
      </>
    ),
  },

  confidentialite: {
    title: 'Politique de confidentialité',
    content: (
      <>
        <h3>Protection de tes données</h3>
        <p>
          HB+ traite uniquement les données nécessaires au fonctionnement
          du service et à ton expérience utilisateur.
        </p>

        <h3>Tes droits</h3>
        <p>
          Conformément à la réglementation applicable, tu peux demander
          l’accès, la rectification ou la suppression de tes données
          personnelles.
        </p>

        <h3>Données et sécurité</h3>
        <p>
          Les modalités précises de collecte, de conservation, de traitement
          et d’exercice de tes droits seront détaillées dans la version
          définitive de cette politique.
        </p>
      </>
    ),
  },

  cgu: {
    title: 'Conditions générales d’utilisation',
    content: (
      <>
        <h3>Utilisation de HB+</h3>
        <p>
          L’utilisation de HB+ implique le respect des présentes conditions
          générales d’utilisation.
        </p>

        <h3>Compte utilisateur</h3>
        <p>
          L’utilisateur est responsable de la confidentialité de ses
          identifiants et de l’utilisation de son compte.
        </p>

        <h3>Disponibilité du service</h3>
        <p>
          HB+ peut évoluer afin d’améliorer ses fonctionnalités, sa sécurité
          et son expérience utilisateur.
        </p>
      </>
    ),
  },
}

export default function LegalModal({ type, onClose }) {
  const legal = type ? LEGAL_CONTENT[type] : null

  useEffect(() => {
    if (!legal) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose?.()
    }

    document.addEventListener('keydown', handleKeyDown)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [legal, onClose])

  if (!legal) return null

  return (
    <div
      className="hb-legal-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <section
        className="hb-legal-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hb-legal-title"
      >
        <header className="hb-legal-header">
          <div>
            <span className="hb-legal-kicker">HB+</span>
            <h2 id="hb-legal-title">{legal.title}</h2>
          </div>

          <button
            className="hb-legal-close"
            type="button"
            onClick={onClose}
            aria-label="Fermer"
          >
            ×
          </button>
        </header>

        <div className="hb-legal-content">
          {legal.content}
        </div>
      </section>
    </div>
  )
}
