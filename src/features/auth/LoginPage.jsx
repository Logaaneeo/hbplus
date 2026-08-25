import { useState } from 'react'
import BrainSketch from '../../components/sketches/Brain.jsx'
import { supabase } from '../../services/supabase/client.js'
import LegalModal from '../../components/legal/LegalModal.jsx'

export default function LoginPage({ onLogin }) {
  const [mode, setMode] = useState('connexion')
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [prenom, setPrenom] = useState('')
  const [nom, setNom] = useState('')
  const [showMdp, setShowMdp] = useState(false)
  const [chargement, setChargement] = useState(false)
  const [erreur, setErreur] = useState('')
  const [messageConfirmation, setMessageConfirmation] = useState('')
  const [legalOpen, setLegalOpen] = useState(null)

  const isInscription = mode === 'inscription'

  function resetForm(nextMode) {
    setMode(nextMode)
    setEmail('')
    setMotDePasse('')
    setPrenom('')
    setNom('')
    setErreur('')
    setMessageConfirmation('')
    setShowMdp(false)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setErreur('')
    setMessageConfirmation('')

    if (!email.trim() || !motDePasse.trim()) {
      setErreur('Email et mot de passe obligatoires.')
      return
    }

    if (isInscription && !prenom.trim()) {
      setErreur('Le prénom est obligatoire.')
      return
    }

    if (isInscription && motDePasse.length < 6) {
      setErreur('Le mot de passe doit contenir au moins 6 caractères.')
      return
    }

    setChargement(true)

    try {
      if (isInscription) {
        const { error } = await supabase.auth.signUp({
          email,
          password: motDePasse,
          options: {
            data: { prenom, nom },
          },
        })

        if (error) {
          if (error.message?.includes('User already registered')) {
            setErreur('Un compte existe déjà avec cet email.')
          } else {
            setErreur(error.message)
          }
          return
        }

        setMessageConfirmation('Vérifie tes emails pour confirmer ton compte !')
        return
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password: motDePasse,
      })

      if (error) {
        setErreur('Email ou mot de passe incorrect.')
        return
      }

      onLogin?.(data.user)
    } finally {
      setChargement(false)
    }
  }

  return (
    <main className="hb-auth-page">
      <div className="hb-auth-bg">
        <span />
        <span />
        <span />
      </div>

      <section className="hb-auth-shell">
        <div className="hb-auth-visual">
          <BrainSketch className="hb-auth-brain" />
          <p className="hb-kicker">HB+</p>
          <h1 className="hb-type-t1">Vide ton esprit. Retrouve ta clarté.</h1>
          <p>
            Un cockpit mental pour capturer tes pensées, conserver tes idées
            et faire avancer tes projets.
          </p>
        </div>

        <form className="hb-auth-card" onSubmit={handleSubmit}>
          <div className="hb-auth-tabs hb-glass">
            <button
              type="button"
              className={!isInscription ? 'is-active' : ''}
              onClick={() => resetForm('connexion')}
            >
              Connexion
            </button>

            <button
              type="button"
              className={isInscription ? 'is-active' : ''}
              onClick={() => resetForm('inscription')}
            >
              Inscription
            </button>
          </div>

          <div>
            <p className="hb-kicker">{isInscription ? 'Créer un accès' : 'Bon retour'}</p>
            <h2 className="hb-type-t3">{isInscription ? 'Rejoindre HB+' : 'Se connecter'}</h2>
          </div>

          {isInscription && (
            <div className="hb-auth-name-grid">
              <label>
                Prénom
                <input value={prenom} onChange={(e) => setPrenom(e.target.value)} />
              </label>

              <label>
                Nom
                <input value={nom} onChange={(e) => setNom(e.target.value)} />
              </label>
            </div>
          )}

          <label>
            Email
            <input
              type="email"
              value={email}
              placeholder="ton@email.com"
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label>
            Mot de passe
            <div className="hb-password-field">
              <input
                type={showMdp ? 'text' : 'password'}
                value={motDePasse}
                placeholder="Ton mot de passe"
                onChange={(e) => setMotDePasse(e.target.value)}
              />
              <button
                type="button"
                className={`hb-eye ${showMdp ? 'is-open' : ''}`}
                onClick={() => setShowMdp((value) => !value)}
                aria-label={showMdp ? 'Masquer le mot de passe' : 'Voir le mot de passe'}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <g className="eye-open" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 12 C7 6 17 6 21 12 C17 18 7 18 3 12 Z" />
                    <circle cx="12" cy="12" r="3.1" fill="currentColor" stroke="none" />
                  </g>
                  <path className="eye-shut" d="M4 13 C8 17 16 17 20 13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </label>

          {erreur && <p className="hb-auth-error">{erreur}</p>}
          {messageConfirmation && <p className="hb-auth-success">{messageConfirmation}</p>}

          <button className="hb-button hb-button-primary hb-glass" disabled={chargement}>
            {chargement ? 'Chargement...' : isInscription ? 'Créer mon compte' : 'Entrer dans HB+'}
          </button>

          {/* Bouton « Continuer avec Google » retiré : aucun flow OAuth pour l'instant. */}
        </form>
      </section>

      <footer className="hb-auth-legal">
        <div className="hb-legal-links">

          <button
            className="hb-legal-link"
            type="button"
            onClick={() =>
              setLegalOpen('mentions')
            }
          >
            Mentions légales
          </button>

          <span className="hb-legal-separator">
            ·
          </span>

          <button
            className="hb-legal-link"
            type="button"
            onClick={() =>
              setLegalOpen('confidentialite')
            }
          >
            Politique de confidentialité
          </button>

          <span className="hb-legal-separator">
            ·
          </span>

          <button
            className="hb-legal-link"
            type="button"
            onClick={() =>
              setLegalOpen('cgu')
            }
          >
            CGU
          </button>

        </div>
      </footer>

      <LegalModal
        type={legalOpen}
        onClose={() =>
          setLegalOpen(null)
        }
      />
    </main>
  )
}