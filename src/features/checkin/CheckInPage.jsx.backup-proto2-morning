import { useMemo, useState } from 'react'
import { sauvegarderEtatQuotidien } from '../../db.js'
import './checkin.css'

const NIVEAUX = {
  energie: [
    { value: 1, label: 'Très basse' },
    { value: 2, label: 'Basse' },
    { value: 3, label: 'Moyenne' },
    { value: 4, label: 'Bonne' },
    { value: 5, label: 'Haute' },
  ],
  humeur: [
    { value: 1, label: 'Difficile' },
    { value: 2, label: 'Bof' },
    { value: 3, label: 'Neutre' },
    { value: 4, label: 'Bien' },
    { value: 5, label: 'Très bien' },
  ],
  charge_mentale: [
    { value: 1, label: 'Très légère' },
    { value: 2, label: 'Légère' },
    { value: 3, label: 'Présente' },
    { value: 4, label: 'Chargée' },
    { value: 5, label: 'Saturée' },
  ],
}

export default function CheckInPage({
  user,
  prenom,
  onDone,
}) {
  const [energie, setEnergie] = useState(null)
  const [humeur, setHumeur] = useState(null)
  const [chargeMentale, setChargeMentale] = useState(null)
  const [saving, setSaving] = useState(false)
  const [erreur, setErreur] = useState('')

  const complet = useMemo(
    () =>
      energie !== null &&
      humeur !== null &&
      chargeMentale !== null,
    [energie, humeur, chargeMentale]
  )

  async function valider() {
    if (!user?.id || !complet || saving) return

    setSaving(true)
    setErreur('')

    const saved = await sauvegarderEtatQuotidien({
      utilisateur_id: user.id,
      energie,
      humeur,
      charge_mentale: chargeMentale,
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
    <main className="hb-checkin-page">
      <section className="hb-checkin-shell">
        <header className="hb-checkin-header">
          <p className="hb-checkin-kicker">
            Ton point de départ
          </p>

          <h1 className="hb-type-t1">
            Bonjour {prenom || 'toi'}.
          </h1>

          <p>
            Comment vas-tu aujourd’hui ?
          </p>
        </header>

        <div className="hb-checkin-grid">
          <CheckInBloc
            titre="Ton énergie"
            sousTitre="Tu as combien d’énergie aujourd’hui ?"
            options={NIVEAUX.energie}
            value={energie}
            onChange={setEnergie}
          />

          <CheckInBloc
            titre="Ton humeur"
            sousTitre="Comment tu te sens ?"
            options={NIVEAUX.humeur}
            value={humeur}
            onChange={setHumeur}
          />

          <CheckInBloc
            titre="Ta charge mentale"
            sousTitre="Et dans ta tête ?"
            options={NIVEAUX.charge_mentale}
            value={chargeMentale}
            onChange={setChargeMentale}
          />
        </div>

        {erreur && (
          <p className="hb-checkin-error">
            {erreur}
          </p>
        )}

        <div className="hb-checkin-actions">
          <button
            type="button"
            className="hb-checkin-submit"
            disabled={!complet || saving}
            onClick={valider}
          >
            {saving
              ? 'Enregistrement...'
              : 'Entrer dans HB+ →'}
          </button>
        </div>
      </section>
    </main>
  )
}

function CheckInBloc({
  titre,
  sousTitre,
  options,
  value,
  onChange,
}) {
  return (
    <section className="hb-checkin-card">
      <div>
        <h2 className="hb-type-t3">{titre}</h2>
        <p>{sousTitre}</p>
      </div>

      <div className="hb-checkin-options">
        {options.map((option) => {
          const active = value === option.value

          return (
            <button
              key={option.value}
              type="button"
              className={
                active
                  ? 'hb-checkin-option is-active'
                  : 'hb-checkin-option'
              }
              onClick={() =>
                onChange(option.value)
              }
            >
              <span>{option.value}</span>
              <small>{option.label}</small>
            </button>
          )
        })}
      </div>
    </section>
  )
}
