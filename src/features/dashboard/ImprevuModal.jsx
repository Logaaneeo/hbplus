import { useEffect, useState } from 'react'
import { analyserImprevu } from '../../services/brain/imprevuService.js'
import '../../styles/components/imprevu-modal.css'

export default function ImprevuModal({
  open,
  top3 = [],
  onClose,
  onConserver,
  onPrioriser,
}) {
  const [step, setStep] = useState(1)
  const [quoi, setQuoi] = useState('')
  const [duree, setDuree] = useState(null)
  const [prioritaire, setPrioritaire] = useState(null)
  const [analyse, setAnalyse] = useState(false)
  const [reorganisation, setReorganisation] = useState(null)
  const [reporterChoisis, setReporterChoisis] = useState([])
  const [validation, setValidation] = useState(false)
  const [erreurValidation, setErreurValidation] = useState('')

  useEffect(() => {
    if (!open) return

    const timer = window.setTimeout(() => {
      setStep(1)
      setQuoi('')
      setDuree(null)
      setPrioritaire(null)
      setAnalyse(false)
      setReorganisation(null)
      setReporterChoisis([])
      setValidation(false)
      setErreurValidation('')
    }, 0)

    return () => {
      window.clearTimeout(timer)
    }
  }, [open])

  useEffect(() => {
    if (step !== 4 || prioritaire === null) return

    let actif = true

    const timer = window.setTimeout(() => {
      if (!actif) return

      setAnalyse(true)

      analyserImprevu({
        imprevu: quoi,
        dureeMin: duree || 30,
        prioritaire,
        priorites: top3.map((item) => ({
          titre: item.texte || item.titre || 'Priorité',
          minutes: item.minutes || null,
        })),
      }).then((resultat) => {
        if (!actif) return

        setReorganisation(resultat)

        const proposes = Array.isArray(resultat?.reporter)
          ? resultat.reporter.filter(Boolean)
          : []

        setReporterChoisis(proposes)
        setAnalyse(false)
      })
    }, 0)

    return () => {
      actif = false
      window.clearTimeout(timer)
    }
  }, [step, quoi, duree, prioritaire, top3])

  if (!open) return null

  return (
    <div
      className="hb-imprevu-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <section className="hb-imprevu-modal">
        <button
          type="button"
          className="hb-imprevu-close"
          onClick={onClose}
        >
          ×
        </button>

        {step === 1 && (
          <>
            <span className="hb-imprevu-kicker">Un imprévu</span>
            <h2 className="hb-type-t3">Que se passe-t-il ?</h2>

            <input
              autoFocus
              value={quoi}
              onChange={(e) => setQuoi(e.target.value)}
              placeholder="Ex. Le plombier passe finalement à 14h"
            />

            <div className="hb-imprevu-footer">
              <button type="button" className="secondary" onClick={onClose}>
                Annuler
              </button>

              <button
                type="button"
                className="primary"
                disabled={!quoi.trim()}
                onClick={() => setStep(2)}
              >
                Continuer
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <span className="hb-imprevu-kicker">Durée</span>
            <h2 className="hb-type-t3">Combien de temps ça va prendre ?</h2>

            <div className="hb-imprevu-chips">
              {[15, 30, 60, 120].map((value) => (
                <button
                  type="button"
                  key={value}
                  className={duree === value ? 'is-active' : ''}
                  onClick={() => setDuree(value)}
                >
                  {value < 60
                    ? `${value} min`
                    : value === 60
                      ? '1 h'
                      : '2 h'}
                </button>
              ))}
            </div>

            <div className="hb-imprevu-footer">
              <button type="button" className="secondary" onClick={() => setStep(1)}>
                Retour
              </button>

              <button
                type="button"
                className="primary"
                disabled={!duree}
                onClick={() => setStep(3)}
              >
                Continuer
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <span className="hb-imprevu-kicker">Priorité</span>
            <h2 className="hb-type-t3">Est-ce que ça passe avant ce que tu avais prévu ?</h2>

            <div className="hb-imprevu-chips vertical">
              <button
                type="button"
                className={prioritaire === true ? 'is-active' : ''}
                onClick={() => setPrioritaire(true)}
              >
                Oui, ça passe avant
              </button>

              <button
                type="button"
                className={prioritaire === false ? 'is-active' : ''}
                onClick={() => setPrioritaire(false)}
              >
                Non, ça peut attendre
              </button>
            </div>

            <div className="hb-imprevu-footer">
              <button type="button" className="secondary" onClick={() => setStep(2)}>
                Retour
              </button>

              <button
                type="button"
                className="primary"
                disabled={prioritaire === null}
                onClick={() => setStep(4)}
              >
                Voir la proposition
              </button>
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <span className="hb-imprevu-kicker">Brain propose</span>

            {analyse ? (
              <>
                <h2 className="hb-type-t3">Je regarde ta journée.</h2>
                <p className="hb-imprevu-copy">
                  HB+ vérifie ce qui peut bouger sans casser ton cap.
                </p>
              </>
            ) : prioritaire ? (
              <>
                <span className="hb-imprevu-decision-label">
                  Impact sur ta journée
                </span>

                <h2 className="hb-type-t3">
                  {reorganisation?.message ||
                    "Cet imprévu mérite une place aujourd’hui."}
                </h2>

                {reorganisation?.raison && (
                  <p className="hb-imprevu-copy">
                    {reorganisation.raison}
                  </p>
                )}

                {reorganisation?.recommandation && (
                  <div className="hb-imprevu-brain-reco">
                    <strong>Ce que Brain te propose</strong>
                    <p>
                      {reorganisation.recommandation}
                    </p>
                  </div>
                )}

                <div className="hb-imprevu-current-day">
                  <span className="hb-imprevu-section-title">
                    Pour lui faire une place
                  </span>

                  <p className="hb-imprevu-copy">
                    Choisis ce qui peut quitter ton TOP 3 aujourd’hui.
                    Rien ne sera supprimé.
                  </p>

                  <div className="hb-imprevu-priority-list">
                    {top3
                      .filter((item) => !item.traite)
                      .map((item, index) => {
                        const titre =
                          item.texte ||
                          item.titre ||
                          'Priorité'

                        const selectionnee =
                          reporterChoisis.some(
                            (value) =>
                              String(value)
                                .trim()
                                .toLowerCase() ===
                              String(titre)
                                .trim()
                                .toLowerCase()
                          )

                        return (
                          <button
                            key={item.id || index}
                            type="button"
                            className={
                              `hb-imprevu-priority-choice ${
                                selectionnee
                                  ? 'is-selected'
                                  : ''
                              }`
                            }
                            onClick={() => {
                              setReporterChoisis((current) => {
                                if (
                                  current.some(
                                    (value) =>
                                      String(value)
                                        .trim()
                                        .toLowerCase() ===
                                      String(titre)
                                        .trim()
                                        .toLowerCase()
                                  )
                                ) {
                                  return current.filter(
                                    (value) =>
                                      String(value)
                                        .trim()
                                        .toLowerCase() !==
                                      String(titre)
                                        .trim()
                                        .toLowerCase()
                                  )
                                }

                                return [titre]
                              })
                            }}
                          >
                            <span>
                              0{index + 1}
                            </span>

                            <strong>{titre}</strong>

                            <small>
                              {selectionnee
                                ? 'Sera remise dans le fil'
                                : 'Garder aujourd’hui'}
                            </small>
                          </button>
                        )
                      })}
                  </div>
                </div>

                <div className="hb-imprevu-new-priority">
                  <span>Nouvel imprévu</span>
                  <strong>{quoi}</strong>
                  <small>
                    {duree < 60
                      ? `${duree} min`
                      : duree === 60
                        ? '1 h'
                        : `${duree / 60} h`}
                  </small>
                </div>

                <small className="hb-imprevu-note">
                  Brain propose. Tu gardes toujours le dernier mot.
                </small>

                {erreurValidation && (
                  <p className="hb-imprevu-error">
                    {erreurValidation}
                  </p>
                )}

                <div className="hb-imprevu-footer">
                  <button
                    type="button"
                    className="secondary"
                    disabled={validation}
                    onClick={onClose}
                  >
                    Ne rien changer
                  </button>

                  <button
                    type="button"
                    className="primary"
                    disabled={
                      validation ||
                      (
                        top3.filter(
                          (item) => !item.traite
                        ).length >= 3 &&
                        reporterChoisis.length === 0
                      )
                    }
                    onClick={async () => {
                      setValidation(true)
                      setErreurValidation('')

                      try {
                        const resultat =
                          await onPrioriser?.({
                            texte: quoi,
                            dureeMin: duree || 30,
                            reporter: reporterChoisis,
                          })

                        if (resultat?.choix_requis) {
                          setErreurValidation(
                            resultat.raison ||
                            "Choisis une priorité à reporter."
                          )
                          return
                        }

                        if (resultat?.ok === false) {
                          setErreurValidation(
                            resultat.raison ||
                            "La modification n’a pas pu être appliquée."
                          )
                          return
                        }

                        onClose?.()
                      } finally {
                        setValidation(false)
                      }
                    }}
                  >
                    {validation
                      ? 'Application…'
                      : 'Appliquer cette organisation'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className="hb-type-t3">Alors on ne bouscule rien.</h2>

                <p className="hb-imprevu-copy">
                  {reorganisation?.message ||
                    `Je garde « ${quoi} » à l’abri. Tu continues ce qui était prévu.`}
                </p>

                <div className="hb-imprevu-footer">
                  <button
                    type="button"
                    className="secondary"
                    onClick={onClose}
                  >
                    Annuler
                  </button>

                  <button
                    type="button"
                    className="primary"
                    onClick={() => {
                      onConserver?.({
                        texte: quoi,
                        dureeMin: duree || 30,
                      })

                      onClose?.()
                    }}
                  >
                    Garder pour plus tard
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </section>
    </div>
  )
}
