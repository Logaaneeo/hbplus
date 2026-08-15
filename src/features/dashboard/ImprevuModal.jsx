import { useEffect, useMemo, useState } from 'react'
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

  const dernierTop = useMemo(
    () => top3.filter((item) => !item.traite).at(-1) || null,
    [top3]
  )

  useEffect(() => {
    if (!open) return

    setStep(1)
    setQuoi('')
    setDuree(null)
    setPrioritaire(null)
    setAnalyse(false)
    setReorganisation(null)
  }, [open])

  useEffect(() => {
    if (step !== 4 || prioritaire === null) return

    let actif = true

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
      setAnalyse(false)
    })

    return () => {
      actif = false
    }
  }, [step])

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
            <h2>Que se passe-t-il ?</h2>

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
            <h2>Combien de temps ça va prendre ?</h2>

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
            <h2>Est-ce que ça passe avant ce que tu avais prévu ?</h2>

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
                <h2>Je regarde ta journée.</h2>
                <p className="hb-imprevu-copy">
                  HB+ vérifie ce qui peut bouger sans casser ton cap.
                </p>
              </>
            ) : prioritaire ? (
              <>
                <h2>On fait de la place.</h2>

                <p className="hb-imprevu-copy">
                  {reorganisation?.message ||
                    (
                      dernierTop
                        ? `Je peux faire passer « ${quoi} » maintenant et remettre « ${dernierTop.texte || dernierTop.titre} » dans le fil pour plus tard.`
                        : `Je peux faire passer « ${quoi} » maintenant.`
                    )}
                </p>

                <small className="hb-imprevu-note">
                  Rien ne bouge tant que tu n’as pas validé.
                </small>

                <div className="hb-imprevu-footer">
                  <button
                    type="button"
                    className="secondary"
                    onClick={onClose}
                  >
                    Ne rien changer
                  </button>

                  <button
                    type="button"
                    className="primary"
                    onClick={() => {
                      onPrioriser?.({
                        texte: quoi,
                        dureeMin: duree || 30,
                        reporter:
                          reorganisation?.reporter ||
                          (
                            dernierTop
                              ? [dernierTop.texte || dernierTop.titre]
                              : []
                          ),
                      })

                      onClose?.()
                    }}
                  >
                    Valider cette organisation
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2>Alors on ne bouscule rien.</h2>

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
