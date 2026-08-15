import { useMemo, useState } from 'react'
import '../../styles/components/help-assistant.css'

const CHOIX = [
  {
    id: 'brain',
    titre: 'Parler avec Brain',
    sousTitre: 'Question, décision, stratégie ou fonctionnement HB+.',
    badge: 'IA',
  },
  {
    id: 'support',
    titre: 'Support / SAV',
    sousTitre: 'Besoin d’aide sur ton compte ou l’utilisation du logiciel.',
    badge: 'Aide',
  },
  {
    id: 'idee',
    titre: 'Soumettre une idée',
    sousTitre: 'Proposer une amélioration ou une nouvelle fonctionnalité.',
    badge: 'Idée',
  },
  {
    id: 'bug',
    titre: 'Signaler un bug',
    sousTitre: 'Un comportement inattendu ou quelque chose qui ne fonctionne pas.',
    badge: 'Bug',
  },
]

function Champ({ label, children }) {
  return (
    <label className="hb-help-field">
      <span>{label}</span>
      {children}
    </label>
  )
}

export default function HelpAssistantBubble({ user, pageActuelle = 'Dashboard' }) {
  const [ouverte, setOuverte] = useState(false)
  const [vue, setVue] = useState('menu')
  const [message, setMessage] = useState('')
  const [conversation, setConversation] = useState([
    {
      role: 'brain',
      texte: 'Je suis là. Pose-moi ta question et on regarde ça ensemble.',
    },
  ])

  const [support, setSupport] = useState({
    sujet: '',
    message: '',
  })

  const [idee, setIdee] = useState({
    titre: '',
    description: '',
  })

  const [bug, setBug] = useState({
    ecran: pageActuelle,
    description: '',
    attendu: '',
  })

  const prenom = useMemo(
    () => user?.user_metadata?.prenom || user?.email?.split('@')?.[0] || 'toi',
    [user]
  )

  function fermer() {
    setOuverte(false)
    setVue('menu')
  }

  function retour() {
    setVue('menu')
  }

  function envoyerQuestion(event) {
    event.preventDefault()
    const texte = message.trim()
    if (!texte) return

    setConversation((prev) => [
      ...prev,
      { role: 'user', texte },
      {
        role: 'brain',
        texte:
          "Je garde ta question. La connexion IA sera branchée ici ensuite. Pour l’instant, cette interface est prête.",
      },
    ])

    setMessage('')
  }

  function soumettreFormulaire(type) {
    console.log(`[HB+ ${type}]`, {
      userId: user?.id,
      email: user?.email,
      support,
      idee,
      bug,
      pageActuelle,
    })

    setVue('merci')
  }

  return (
    <>
      <button
        type="button"
        className="hb-help-trigger"
        onClick={() => setOuverte(true)}
        aria-expanded={ouverte}
      >
        <span className="hb-help-trigger-dot" />
        Besoin d’aide ?
      </button>

      {ouverte && (
        <div
          className="hb-help-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) fermer()
          }}
        >
          <section
            className="hb-help-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Assistance HB+"
          >
            <div className="hb-help-panel-top">
              {vue !== 'menu' ? (
                <button
                  type="button"
                  className="hb-help-back"
                  onClick={retour}
                >
                  ←
                </button>
              ) : (
                <span className="hb-help-orb" />
              )}

              <div>
                <small>Assistance HB+</small>
                <strong>
                  {vue === 'menu'
                    ? `Comment puis-je t’aider, ${prenom} ?`
                    : vue === 'brain'
                    ? 'Parler avec Brain'
                    : vue === 'support'
                    ? 'Support / SAV'
                    : vue === 'idee'
                    ? 'Soumettre une idée'
                    : vue === 'bug'
                    ? 'Signaler un bug'
                    : 'Merci'}
                </strong>
              </div>

              <button
                type="button"
                className="hb-help-close"
                onClick={fermer}
                aria-label="Fermer"
              >
                ×
              </button>
            </div>

            {vue === 'menu' && (
              <div className="hb-help-menu">
                {CHOIX.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="hb-help-choice"
                    onClick={() => setVue(item.id)}
                  >
                    <span className={`hb-help-choice-icon is-${item.id}`}>
                      {item.badge}
                    </span>

                    <span className="hb-help-choice-copy">
                      <strong>{item.titre}</strong>
                      <small>{item.sousTitre}</small>
                    </span>

                    <span className="hb-help-choice-arrow">→</span>
                  </button>
                ))}
              </div>
            )}

            {vue === 'brain' && (
              <div className="hb-help-brain">
                <div className="hb-help-chat">
                  {conversation.map((item, index) => (
                    <div
                      key={`${item.role}-${index}`}
                      className={`hb-help-message is-${item.role}`}
                    >
                      {item.texte}
                    </div>
                  ))}
                </div>

                <form
                  className="hb-help-chat-form"
                  onSubmit={envoyerQuestion}
                >
                  <textarea
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    placeholder="Pose ta question…"
                    rows={3}
                  />

                  <button type="submit">
                    Envoyer
                  </button>
                </form>
              </div>
            )}

            {vue === 'support' && (
              <div className="hb-help-form">
                <Champ label="Sujet">
                  <input
                    value={support.sujet}
                    onChange={(event) =>
                      setSupport((prev) => ({
                        ...prev,
                        sujet: event.target.value,
                      }))
                    }
                    placeholder="Ex. Je n’arrive plus à accéder à…"
                  />
                </Champ>

                <Champ label="Explique-moi ce qu’il se passe">
                  <textarea
                    value={support.message}
                    onChange={(event) =>
                      setSupport((prev) => ({
                        ...prev,
                        message: event.target.value,
                      }))
                    }
                    placeholder="Décris ton besoin…"
                    rows={5}
                  />
                </Champ>

                <button
                  type="button"
                  className="hb-help-submit"
                  onClick={() => soumettreFormulaire('support')}
                >
                  Envoyer au support
                </button>
              </div>
            )}

            {vue === 'idee' && (
              <div className="hb-help-form">
                <Champ label="Ton idée">
                  <input
                    value={idee.titre}
                    onChange={(event) =>
                      setIdee((prev) => ({
                        ...prev,
                        titre: event.target.value,
                      }))
                    }
                    placeholder="Ex. Ajouter une vue semaine…"
                  />
                </Champ>

                <Champ label="Pourquoi ce serait utile ?">
                  <textarea
                    value={idee.description}
                    onChange={(event) =>
                      setIdee((prev) => ({
                        ...prev,
                        description: event.target.value,
                      }))
                    }
                    placeholder="Explique ton besoin et ce que ça changerait…"
                    rows={5}
                  />
                </Champ>

                <button
                  type="button"
                  className="hb-help-submit"
                  onClick={() => soumettreFormulaire('idee')}
                >
                  Soumettre l’idée
                </button>
              </div>
            )}

            {vue === 'bug' && (
              <div className="hb-help-form">
                <Champ label="Écran concerné">
                  <input
                    value={bug.ecran}
                    onChange={(event) =>
                      setBug((prev) => ({
                        ...prev,
                        ecran: event.target.value,
                      }))
                    }
                  />
                </Champ>

                <Champ label="Que se passe-t-il ?">
                  <textarea
                    value={bug.description}
                    onChange={(event) =>
                      setBug((prev) => ({
                        ...prev,
                        description: event.target.value,
                      }))
                    }
                    placeholder="Décris le bug…"
                    rows={4}
                  />
                </Champ>

                <Champ label="Qu’aurait-il dû se passer ?">
                  <textarea
                    value={bug.attendu}
                    onChange={(event) =>
                      setBug((prev) => ({
                        ...prev,
                        attendu: event.target.value,
                      }))
                    }
                    placeholder="Décris le comportement attendu…"
                    rows={3}
                  />
                </Champ>

                <button
                  type="button"
                  className="hb-help-submit"
                  onClick={() => soumettreFormulaire('bug')}
                >
                  Signaler le bug
                </button>
              </div>
            )}

            {vue === 'merci' && (
              <div className="hb-help-thanks">
                <span>✓</span>
                <strong>C’est enregistré.</strong>
                <p>
                  La connexion au backend sera branchée ensuite. L’interface
                  est prête.
                </p>

                <button
                  type="button"
                  onClick={fermer}
                >
                  Fermer
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  )
}
