import BrainSketch from '../sketches/Brain.jsx'

// ── Pop-up de décharge matinale ──
// Apparaît une seule fois par jour, à la première connexion,
// par-dessus le Dashboard. C'est le point d'entrée du rituel :
// CTA → écran "Qu'est-ce qui mérite ton attention ?" → tunnel de décharge.
export default function DechargePopup({ user, onStart, onClose }) {
  const prenom =
    user?.user_metadata?.prenom ||
    user?.email?.split('@')[0] ||
    ''

  const date = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  return (
    <div className="hb-decharge-popup-overlay" role="dialog" aria-modal="true" aria-label="Décharge mentale du matin">
      <div className="hb-decharge-popup">
        <button
          type="button"
          className="hb-decharge-popup-close"
          onClick={onClose}
          aria-label="Fermer"
        >
          ✕
        </button>

        <div className="hb-decharge-popup-brain">
          <BrainSketch />
        </div>

        <p className="hb-decharge-popup-kicker">Bonjour {prenom}</p>
        <p className="hb-decharge-popup-date">{date}</p>

        <h2>
          Ton esprit est plein
          <br />
          de la nuit et du matin.
        </h2>

        <p className="hb-decharge-popup-text">
          Avant de piloter ta journée, prends 2 minutes pour tout déposer.
          HB+ s&rsquo;occupe du reste.
        </p>

        <button
          type="button"
          className="hb-button hb-button-primary hb-decharge-popup-cta"
          onClick={onStart}
        >
          Je vide mon cerveau
        </button>

        <button
          type="button"
          className="hb-decharge-popup-later"
          onClick={onClose}
        >
          Plus tard, je sais où te trouver
        </button>
      </div>
    </div>
  )
}