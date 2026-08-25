import { useMemo, useState } from 'react'
import {
  sauvegarderEtatQuotidien,
} from '../../db.js'

import './checkin.css'


const HUMEUR = [
  {
    value: 1,
    icon: '◔',
    label: 'Difficile',
    short: 'Difficile',
  },
  {
    value: 2,
    icon: '◑',
    label: 'Pas terrible',
    short: 'Fragile',
  },
  {
    value: 3,
    icon: '●',
    label: 'Ça va',
    short: 'Neutre',
  },
  {
    value: 4,
    icon: '◕',
    label: 'Plutôt bien',
    short: 'Positive',
  },
  {
    value: 5,
    icon: '✦',
    label: 'Très bien',
    short: 'Très positive',
  },
]


const CHARGE = [
  {
    value: 1,
    label: 'Très légère',
  },
  {
    value: 2,
    label: 'Légère',
  },
  {
    value: 3,
    label: 'Modérée',
  },
  {
    value: 4,
    label: 'Élevée',
  },
  {
    value: 5,
    label: 'Très élevée',
  },
]


const ENERGIE = [
  {
    value: 1,
    label: 'Très faible',
  },
  {
    value: 2,
    label: 'Faible',
  },
  {
    value: 3,
    label: 'Moyenne',
  },
  {
    value: 4,
    label: 'Bonne',
  },
  {
    value: 5,
    label: 'Excellente',
  },
]


function valeurLabel(options, value) {
  return (
    options.find(
      (option) =>
        option.value === value
    )?.label || ''
  )
}


export default function CheckInPage({
  user,
  prenom,
  onDone,
}) {

  const [energie, setEnergie] =
    useState(null)

  const [humeur, setHumeur] =
    useState(null)

  const [
    chargeMentale,
    setChargeMentale,
  ] = useState(null)

  const [saving, setSaving] =
    useState(false)

  const [erreur, setErreur] =
    useState('')


  const complet = useMemo(
    () =>
      energie !== null &&
      humeur !== null &&
      chargeMentale !== null,
    [
      energie,
      humeur,
      chargeMentale,
    ]
  )


  async function valider() {

    if (
      !user?.id ||
      !complet ||
      saving
    ) {
      return
    }

    setSaving(true)
    setErreur('')

    const saved =
      await sauvegarderEtatQuotidien({
        utilisateur_id: user.id,
        energie,
        humeur,
        charge_mentale:
          chargeMentale,
      })

    if (!saved) {

      setErreur(
        "Je n'ai pas réussi à enregistrer ton état du jour."
      )

      setSaving(false)

      return
    }

    onDone?.(saved)
  }


  return (
    <main className="hb-morning">

      <div className="hb-morning-sky">

        <div className="hb-morning-sun" />

        <div className="hb-morning-mountain hb-morning-mountain-back" />

        <div className="hb-morning-mountain hb-morning-mountain-front" />

      </div>


      <section className="hb-morning-card">

        <header className="hb-morning-header">

          <span className="hb-morning-kicker">
            TON POINT DE DÉPART
          </span>


          <h1>
            Bonjour {prenom || 'toi'}, prête pour une belle journée ?
          </h1>


          <p>
            Fais le point sur ton état. HB+ s’en servira
            pour adapter ton briefing et ton rythme aujourd’hui.
          </p>

        </header>


        <div className="hb-morning-grid">


          {/* HUMEUR */}

          <article className="hb-morning-metric">

            <div className="hb-morning-metric-heading">

              <span>
                HUMEUR DU JOUR
              </span>

              <small>
                Comment tu te sens ?
              </small>

            </div>


            <div className="hb-morning-gauge">

              <div
                className="hb-morning-gauge-ring"
                style={{
                  '--value':
                    humeur
                      ? `${humeur * 20}%`
                      : '0%',
                }}
              >

                <div className="hb-morning-gauge-center">

                  <strong>
                    {humeur || '—'}
                  </strong>

                  <small>
                    / 5
                  </small>

                </div>

              </div>

            </div>


            <strong className="hb-morning-result">
              {humeur
                ? valeurLabel(
                    HUMEUR,
                    humeur
                  )
                : 'À définir'}
            </strong>


            <div className="hb-morning-choice-row">

              {HUMEUR.map(
                (option) => (

                  <button
                    key={option.value}
                    type="button"
                    className={
                      humeur ===
                      option.value
                        ? 'is-active'
                        : ''
                    }
                    onClick={() =>
                      setHumeur(
                        option.value
                      )
                    }
                    title={option.label}
                    aria-label={
                      option.label
                    }
                  >
                    {option.value}
                  </button>

                )
              )}

            </div>

          </article>


          {/* CHARGE MENTALE */}

          <article className="hb-morning-metric">

            <div className="hb-morning-metric-heading">

              <span>
                CHARGE MENTALE
              </span>

              <small>
                À quel niveau ?
              </small>

            </div>


            <div className="hb-morning-gauge">

              <div
                className="hb-morning-gauge-ring"
                style={{
                  '--value':
                    chargeMentale
                      ? `${chargeMentale * 20}%`
                      : '0%',
                }}
              >

                <div className="hb-morning-gauge-center">

                  <strong>
                    {chargeMentale || '—'}
                  </strong>

                  <small>
                    / 5
                  </small>

                </div>

              </div>

            </div>


            <strong className="hb-morning-result">
              {chargeMentale
                ? valeurLabel(
                    CHARGE,
                    chargeMentale
                  )
                : 'À définir'}
            </strong>


            <div className="hb-morning-choice-row">

              {CHARGE.map(
                (option) => (

                  <button
                    key={option.value}
                    type="button"
                    className={
                      chargeMentale ===
                      option.value
                        ? 'is-active'
                        : ''
                    }
                    onClick={() =>
                      setChargeMentale(
                        option.value
                      )
                    }
                    title={option.label}
                  >
                    {option.value}
                  </button>

                )
              )}

            </div>

          </article>


          {/* ÉNERGIE */}

          <article className="hb-morning-metric">

            <div className="hb-morning-metric-heading">

              <span>
                ÉNERGIE PHYSIQUE
              </span>

              <small>
                Ton niveau d’énergie ?
              </small>

            </div>


            <div className="hb-morning-gauge">

              <div
                className="hb-morning-gauge-ring"
                style={{
                  '--value':
                    energie
                      ? `${energie * 20}%`
                      : '0%',
                }}
              >

                <div className="hb-morning-gauge-center">

                  <strong>
                    {energie || '—'}
                  </strong>

                  <small>
                    / 5
                  </small>

                </div>

              </div>

            </div>


            <strong className="hb-morning-result">
              {energie
                ? valeurLabel(
                    ENERGIE,
                    energie
                  )
                : 'À définir'}
            </strong>


            <div className="hb-morning-choice-row">

              {ENERGIE.map(
                (option) => (

                  <button
                    key={option.value}
                    type="button"
                    className={
                      energie ===
                      option.value
                        ? 'is-active'
                        : ''
                    }
                    onClick={() =>
                      setEnergie(
                        option.value
                      )
                    }
                    title={option.label}
                  >
                    {option.value}
                  </button>

                )
              )}

            </div>

          </article>

        </div>


        <div className="hb-morning-summary">

          <div>

            <span>
              TON ÉTAT CE MATIN
            </span>

            <p>
              {complet
                ? `Humeur ${humeur}/5 · charge mentale ${chargeMentale}/5 · énergie ${energie}/5`
                : 'Réponds aux trois repères pour que Brain puisse adapter ton briefing.'}
            </p>

          </div>


          <button
            type="button"
            className="hb-morning-submit"
            disabled={
              !complet ||
              saving
            }
            onClick={valider}
          >
            {saving
              ? 'J’enregistre…'
              : 'Commencer ma journée →'}
          </button>

        </div>


        {erreur && (
          <p className="hb-morning-error">
            {erreur}
          </p>
        )}


        <footer className="hb-morning-private">
          <span>⌾</span>
          Ces informations restent privées et servent uniquement
          à adapter ton expérience HB+.
        </footer>

      </section>

    </main>
  )
}
