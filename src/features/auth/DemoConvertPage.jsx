import { useState } from 'react'

import BrainSketch from '../../components/sketches/Brain.jsx'

import {
  commencerConversionDemo,
  finaliserConversionDemo,
} from '../../services/supabase/auth.js'


export default function DemoConvertPage({
  user,
  onCancel,
  onDone,
}) {
  const permanent =
    Boolean(
      user &&
      !user.is_anonymous
    )

  const [prenom, setPrenom] =
    useState(
      user?.user_metadata?.prenom ||
      ''
    )

  const [nom, setNom] =
    useState(
      user?.user_metadata?.nom ||
      ''
    )

  const [email, setEmail] =
    useState(
      user?.email || ''
    )

  const [password, setPassword] =
    useState('')

  const [confirmation, setConfirmation] =
    useState('')

  const [erreur, setErreur] =
    useState('')

  const [loading, setLoading] =
    useState(false)


  async function envoyerEmail(
    event
  ) {
    event.preventDefault()

    if (
      !prenom.trim() ||
      !email.trim()
    ) {
      setErreur(
        'Ajoute ton prénom et ton email.'
      )

      return
    }

    setErreur('')
    setLoading(true)

    try {
      await commencerConversionDemo({
        email:
          email.trim(),

        prenom:
          prenom.trim(),

        nom:
          nom.trim(),
      })

      setConfirmation(
        "Vérifie maintenant ton email. Clique sur le lien envoyé par HB+ pour conserver ton espace et démarrer tes 7 jours complets."
      )
    } catch (error) {
      console.error(
        '[HB+] Conversion démo :',
        error
      )

      if (
        String(
          error?.message || ''
        )
          .toLowerCase()
          .includes('already')
      ) {
        setErreur(
          'Un compte existe déjà avec cet email.'
        )
      } else {
        setErreur(
          error?.message ||
          "Impossible d'enregistrer cet email."
        )
      }
    } finally {
      setLoading(false)
    }
  }


  async function definirPassword(
    event
  ) {
    event.preventDefault()

    if (password.length < 6) {
      setErreur(
        'Le mot de passe doit contenir au moins 6 caractères.'
      )

      return
    }

    setErreur('')
    setLoading(true)

    try {
      const updatedUser =
        await finaliserConversionDemo(
          password
        )

      onDone?.(
        updatedUser
      )
    } catch (error) {
      console.error(
        '[HB+] Finalisation compte :',
        error
      )

      setErreur(
        error?.message ||
        'Impossible de finaliser ton compte.'
      )
    } finally {
      setLoading(false)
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
          <BrainSketch
            className="hb-auth-brain"
          />

          <p className="hb-kicker">
            HB+
          </p>

          <h1 className="hb-type-t1">
            Garde tout ce que tu viens
            de construire.
          </h1>

          <p>
            Ton Dashboard, tes idées et ton
            projet restent exactement là où
            tu les as laissés.
          </p>
        </div>


        {!permanent ? (

          <form
            className="hb-auth-card"
            onSubmit={envoyerEmail}
          >

            <div>
              <p className="hb-kicker">
                Continuer avec HB+
              </p>

              <h2 className="hb-type-t3">
                Créer mon compte
              </h2>

              <p>
                7 jours avec tout HB+.
                Sans carte bancaire.
              </p>
            </div>

            <div className="hb-auth-name-grid">

              <label>
                Prénom

                <input
                  value={prenom}
                  onChange={(event) =>
                    setPrenom(
                      event.target.value
                    )
                  }
                />
              </label>

              <label>
                Nom

                <input
                  value={nom}
                  onChange={(event) =>
                    setNom(
                      event.target.value
                    )
                  }
                />
              </label>

            </div>

            <label>
              Email

              <input
                type="email"
                value={email}
                onChange={(event) =>
                  setEmail(
                    event.target.value
                  )
                }
                placeholder="ton@email.com"
              />
            </label>

            {erreur && (
              <p className="hb-auth-error">
                {erreur}
              </p>
            )}

            {confirmation && (
              <p className="hb-auth-success">
                {confirmation}
              </p>
            )}

            {!confirmation && (
              <button
                className="hb-button hb-button-primary hb-glass"
                disabled={loading}
              >
                {loading
                  ? 'Envoi...'
                  : 'Conserver mon espace'}
              </button>
            )}

            <button
              type="button"
              className="hb-button hb-glass"
              onClick={onCancel}
            >
              Retourner dans la démo
            </button>

          </form>

        ) : (

          <form
            className="hb-auth-card"
            onSubmit={definirPassword}
          >

            <div>
              <p className="hb-kicker">
                Dernière étape
              </p>

              <h2 className="hb-type-t3">
                Sécurise ton compte
              </h2>

              <p>
                Ton email est confirmé.
                Choisis maintenant ton mot de passe.
              </p>
            </div>

            <label>
              Mot de passe

              <input
                type="password"
                value={password}
                onChange={(event) =>
                  setPassword(
                    event.target.value
                  )
                }
                placeholder="6 caractères minimum"
              />
            </label>

            {erreur && (
              <p className="hb-auth-error">
                {erreur}
              </p>
            )}

            <button
              className="hb-button hb-button-primary hb-glass"
              disabled={loading}
            >
              {loading
                ? 'Finalisation...'
                : 'Entrer dans HB+'}
            </button>

          </form>

        )}

      </section>

    </main>
  )
}
