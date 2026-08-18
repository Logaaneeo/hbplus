import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Moon,
} from 'lucide-react'
import {
  cloturerJournee,
  getClotureJour,
  getHistoriqueTop3Jour,
  getIdees,
  sauvegarderIdee,
} from '../../db.js'
import { genererClotureBrain } from '../../services/brain/clotureService.js'
import { construireContexteBrain } from '../../services/brain/brainContextService.js'
import './cloture.css'

function labelItem(item) {
  return (
    item?.titre ||
    item?.texte ||
    item?.nom ||
    'Priorité'
  )
}

export default function CloturePage({
  user,
  onNavigate,
}) {
  const [chargement, setChargement] =
    useState(true)

  const [enregistrement, setEnregistrement] =
    useState(false)

  const [historique, setHistorique] =
    useState([])

  const [clotureExistante, setClotureExistante] =
    useState(null)

  const [decharge, setDecharge] =
    useState('')

  const [energie, setEnergie] =
    useState(null)

  const [charge, setCharge] =
    useState(null)

  const [terminee, setTerminee] =
    useState(false)

  const [idees, setIdees] =
    useState([])

  const [brainChargement, setBrainChargement] =
    useState(false)

  const [brainResultat, setBrainResultat] =
    useState(null)

  const [elementsSelectionnes, setElementsSelectionnes] =
    useState([])

  const [erreurBrain, setErreurBrain] =
    useState('')

  useEffect(() => {
    let actif = true

    async function charger() {
      if (!user?.id) return

      setChargement(true)

      try {
        const [hist, cloture, ideesExistantes] =
          await Promise.all([
            getHistoriqueTop3Jour(user.id),
            getClotureJour(user.id),
            getIdees(user.id),
          ])

        if (!actif) return

        setHistorique(hist || [])
        setClotureExistante(cloture || null)
        setIdees(ideesExistantes || [])

        if (cloture) {
          setDecharge(
            cloture.decharge_soir || ''
          )

          setEnergie(
            cloture.energie_fin ?? null
          )

          setCharge(
            cloture.charge_fin ?? null
          )

          setTerminee(
            cloture.statut === 'cloturee'
          )
        }
      } catch (error) {
        console.error(
          '[HB+] Chargement clôture :',
          error
        )
      } finally {
        if (actif) {
          setChargement(false)
        }
      }
    }

    charger()

    return () => {
      actif = false
    }
  }, [user?.id])

  const historiqueEnrichi = useMemo(
    () =>
      historique.map((entree) => {
        const idee =
          idees.find(
            (item) =>
              String(item.id) ===
              String(entree.idee_id)
          )

        return {
          ...entree,
          idee: idee || null,
          titre:
            idee?.texte ||
            idee?.titre ||
            entree?.titre ||
            'Priorité',
        }
      }),
    [historique, idees]
  )

  const terminees = useMemo(
    () =>
      historiqueEnrichi.filter(
        (item) =>
          item.statut === 'terminee'
      ),
    [historiqueEnrichi]
  )

  const ouvertes = useMemo(
    () =>
      historiqueEnrichi.filter(
        (item) =>
          item.sortie_at == null &&
          item.statut !== 'terminee'
      ),
    [historiqueEnrichi]
  )

  async function preparerCloture() {
    if (
      !user?.id ||
      brainChargement
    ) {
      return
    }

    setBrainChargement(true)
    setErreurBrain('')

    try {
      const contexte =
        await construireContexteBrain(user.id)

      const priorites =
        historiqueEnrichi.map((item) => ({
          id:
            item.idee_id,

          titre:
            item.titre,

          statut:
            item.statut,

          entree_at:
            item.entree_at || null,

          sortie_at:
            item.sortie_at || null,

          terminee_at:
            item.terminee_at || null,
        }))

      const termines =
        terminees.map((item) => ({
          id:
            item.idee_id,

          titre:
            item.titre,

          terminee_at:
            item.terminee_at || null,
        }))

      const ouverts =
        ouvertes.map((item) => ({
          id:
            item.idee_id,

          titre:
            item.titre,
        }))

      const resultat =
        await genererClotureBrain({
          contexte,

          journee: {
            energie_fin:
              energie,

            charge_fin:
              charge,

            echelle: {
              minimum: 1,
              maximum: 5,
            },
          },

          priorites,
          termines,
          ouverts,

          pensee:
            decharge.trim(),
        })

      if (!resultat) {
        setErreurBrain(
          "Brain n’a pas pu préparer la clôture. Rien n’a été enregistré."
        )
        return
      }

      setBrainResultat(resultat)

      /*
       * Toutes les suggestions sont visibles,
       * mais aucune n'est imposée.
       *
       * On les pré-sélectionne pour réduire
       * l'effort, l'utilisatrice peut tout décocher.
       */
      setElementsSelectionnes(
        (resultat.elements_a_conserver || [])
          .map((_, index) => index)
      )

    } catch (error) {
      console.error(
        '[HB+] Préparation clôture :',
        error
      )

      setErreurBrain(
        "La clôture n’a pas pu être préparée."
      )
    } finally {
      setBrainChargement(false)
    }
  }


  async function fermerJournee() {
    if (
      !user?.id ||
      enregistrement ||
      !brainResultat
    ) {
      return
    }

    setEnregistrement(true)

    try {
      /*
       * 1. Sauvegarder UNIQUEMENT
       *    les suggestions validées.
       */
      const propositions =
        Array.isArray(
          brainResultat.elements_a_conserver
        )
          ? brainResultat.elements_a_conserver
          : []

      const selection =
        propositions.filter(
          (_, index) =>
            elementsSelectionnes.includes(index)
        )

      for (const element of selection) {
        const texte =
          String(
            element?.texte_original ||
            element?.titre ||
            ''
          ).trim()

        if (!texte) continue

        /*
         * Éviter de créer un doublon évident
         * si l'élément existe déjà dans HB+.
         */
        const normalise = (value) =>
          String(value || '')
            .trim()
            .toLowerCase()

        const existeDeja =
          idees.some(
            (idee) =>
              normalise(
                idee.texte || idee.titre
              ) === normalise(texte) ||
              normalise(
                idee.texte || idee.titre
              ) === normalise(element?.titre)
          )

        if (existeDeja) {
          continue
        }

        /*
         * IMPORTANT :
         * on ne sauvegarde pas l'objet Brain brut.
         *
         * On construit explicitement les champs
         * autorisés de l'objet central HB+.
         */
        await sauvegarderIdee({
          utilisateur_id:
            user.id,

          texte,

          titre:
            element?.titre ||
            texte,

          type:
            element?.type ||
            'information',

          sphere:
            element?.sphere === 'perso'
              ? 'perso'
              : 'pro',

          statut:
            'Active',

          archive:
            false,

          est_top3:
            false,
        })
      }

      /*
       * 2. Clôturer seulement après
       *    traitement des choix humains.
       */
      const resultat =
        await cloturerJournee(
          user.id,
          {
            decharge_soir:
              decharge.trim() || null,

            synthese_brain:
              brainResultat.synthese || null,

            passage_relais:
              brainResultat.passage_relais || null,

            energie_fin:
              energie,

            charge_fin:
              charge,
          }
        )

      if (!resultat) {
        console.error(
          '[HB+] La clôture n’a pas pu être enregistrée.'
        )
        return
      }

      setClotureExistante(resultat)
      setTerminee(true)

    } catch (error) {
      console.error(
        '[HB+] Fermeture journée :',
        error
      )
    } finally {
      setEnregistrement(false)
    }
  }

  if (chargement) {
    return (
      <main className="hb-cloture">
        <div className="hb-cloture-loader">
          <div className="hb-brain-loader" />
        </div>
      </main>
    )
  }

  if (terminee) {
    return (
      <main className="hb-cloture">
        <div className="hb-cloture-shell">
          <section className="hb-cloture-done">
            <div className="hb-cloture-done-icon">
              <Moon size={25} />
            </div>

            <span>Journée clôturée</span>

            <h1>
              Ta journée est posée.
            </h1>

            <p>
              Ce qui devait rester dans HB+ y reste.
              Tu n’as pas besoin de continuer à le
              porter ce soir.
            </p>

            <button
              type="button"
              className="hb-cloture-primary"
              onClick={() =>
                onNavigate?.('dashboard')
              }
            >
              Revenir à mon espace
            </button>
          </section>
        </div>
      </main>
    )
  }

  return (
    <main className="hb-cloture">
      <div className="hb-cloture-shell">

        <header className="hb-cloture-header">
          <button
            type="button"
            className="hb-cloture-back"
            onClick={() =>
              onNavigate?.('dashboard')
            }
          >
            <ArrowLeft size={17} />
            Retour
          </button>

          <div className="hb-cloture-heading">
            <span>Fin de journée</span>

            <h1>
              On pose la journée ici.
            </h1>

            <p>
              Pas besoin de tout finir.
              On regarde ce qui a avancé,
              puis on laisse le reste à HB+.
            </p>
          </div>
        </header>

        <section className="hb-cloture-card">
          <div className="hb-cloture-section-title">
            <CheckCircle2 size={19} />

            <div>
              <span>Ce qui a avancé</span>
              <small>
                Les faits de ta journée
              </small>
            </div>
          </div>

          {terminees.length > 0 ? (
            <div className="hb-cloture-list">
              {terminees.map((item) => (
                <div
                  className="hb-cloture-row is-done"
                  key={item.id}
                >
                  <span className="hb-cloture-check">
                    <Check size={14} />
                  </span>

                  <div>
                    <strong>
                      {labelItem(item)}
                    </strong>

                    <small>
                      Priorité terminée
                    </small>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="hb-cloture-empty">
              Aucune priorité n’est marquée
              terminée aujourd’hui.
            </p>
          )}

          {ouvertes.length > 0 && (
            <div className="hb-cloture-open">
              <span>
                Encore ouvert
              </span>

              {ouvertes.map((item) => (
                <div
                  key={item.id}
                  className="hb-cloture-open-row"
                >
                  <span />
                  <strong>
                    {labelItem(item)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="hb-cloture-card">
          <div className="hb-cloture-question">
            <span>
              Avant de fermer
            </span>

            <h2>
              Qu’est-ce qui tourne encore
              dans ta tête ?
            </h2>

            <p>
              Facultatif. Pose ici ce que tu
              ne veux pas emmener avec toi
              jusqu’à demain.
            </p>
          </div>

          <textarea
            className="hb-cloture-textarea"
            value={decharge}
            onChange={(event) =>
              setDecharge(event.target.value)
            }
            placeholder="Je pense encore à…"
            rows={5}
          />
        </section>

        <section className="hb-cloture-card">
          <div className="hb-cloture-question">
            <span>
              Ton état maintenant
            </span>

            <h2>
              Comment tu termines
              cette journée ?
            </h2>
          </div>

          <Echelle
            label="Énergie"
            value={energie}
            onChange={setEnergie}
            gauche="À plat"
            droite="Encore de l’énergie"
          />

          <Echelle
            label="Charge mentale"
            value={charge}
            onChange={setCharge}
            gauche="Légère"
            droite="Très chargée"
          />
        </section>

        {!brainResultat ? (
          <footer className="hb-cloture-footer">
            <p>
              Brain va simplement préparer le passage
              de relais. Rien ne sera enregistré
              sans ta validation.
            </p>

            <button
              type="button"
              className="hb-cloture-primary"
              onClick={preparerCloture}
              disabled={brainChargement}
            >
              {brainChargement
                ? 'Brain prépare la clôture…'
                : 'Préparer ma clôture'}
            </button>
          </footer>
        ) : (
          <>
            <section className="hb-cloture-card hb-cloture-brain">
              <div className="hb-cloture-question">
                <span>
                  Passage de relais
                </span>

                <h2>
                  Voilà ce que Brain retient.
                </h2>
              </div>

              {brainResultat.synthese && (
                <p className="hb-cloture-brain-summary">
                  {brainResultat.synthese}
                </p>
              )}

              {brainResultat.avancee && (
                <div className="hb-cloture-brain-point">
                  <small>Avancée</small>
                  <strong>
                    {brainResultat.avancee}
                  </strong>
                </div>
              )}

              {brainResultat.reste_ouvert && (
                <div className="hb-cloture-brain-point">
                  <small>Reste ouvert</small>
                  <strong>
                    {brainResultat.reste_ouvert}
                  </strong>
                </div>
              )}

              {brainResultat.passage_relais && (
                <div className="hb-cloture-brain-relay">
                  <small>
                    Pour demain
                  </small>

                  <p>
                    {brainResultat.passage_relais}
                  </p>
                </div>
              )}

              {(brainResultat.elements_a_conserver || [])
                .length > 0 && (
                <div className="hb-cloture-proposals">
                  <span className="hb-cloture-proposals-title">
                    Ce que tu peux laisser à HB+
                  </span>

                  <p>
                    Coche uniquement ce que tu veux
                    réellement conserver.
                  </p>

                  {(brainResultat.elements_a_conserver || [])
                    .map((element, index) => {
                      const checked =
                        elementsSelectionnes.includes(index)

                      return (
                        <button
                          key={`${element.titre}-${index}`}
                          type="button"
                          className={
                            `hb-cloture-proposal ${
                              checked
                                ? 'is-selected'
                                : ''
                            }`
                          }
                          onClick={() => {
                            setElementsSelectionnes(
                              (current) =>
                                checked
                                  ? current.filter(
                                      (value) =>
                                        value !== index
                                    )
                                  : [
                                      ...current,
                                      index,
                                    ]
                            )
                          }}
                        >
                          <span className="hb-cloture-proposal-check">
                            {checked ? '✓' : ''}
                          </span>

                          <div>
                            <strong>
                              {element.titre}
                            </strong>

                            <small>
                              {element.type}
                              {' · '}
                              {element.sphere === 'perso'
                                ? 'Perso'
                                : 'Entreprise'}
                            </small>

                            {element.raison && (
                              <p>
                                {element.raison}
                              </p>
                            )}
                          </div>
                        </button>
                      )
                    })}
                </div>
              )}

              {brainResultat.message_cloture && (
                <p className="hb-cloture-final-message">
                  {brainResultat.message_cloture}
                </p>
              )}
            </section>

            <footer className="hb-cloture-footer">
              <button
                type="button"
                className="hb-cloture-back"
                onClick={() => {
                  setBrainResultat(null)
                  setElementsSelectionnes([])
                }}
                disabled={enregistrement}
              >
                Modifier
              </button>

              <button
                type="button"
                className="hb-cloture-primary"
                onClick={fermerJournee}
                disabled={enregistrement}
              >
                {enregistrement
                  ? 'Je pose la journée…'
                  : 'Fermer ma journée'}
              </button>
            </footer>
          </>
        )}

        {erreurBrain && (
          <p className="hb-cloture-error">
            {erreurBrain}
          </p>
        )}

      </div>
    </main>
  )
}

function Echelle({
  label,
  value,
  onChange,
  gauche,
  droite,
}) {
  return (
    <div className="hb-cloture-scale">
      <div className="hb-cloture-scale-head">
        <strong>{label}</strong>

        {value && (
          <span>{value}/5</span>
        )}
      </div>

      <div className="hb-cloture-scale-buttons">
        {[1, 2, 3, 4, 5].map((nombre) => (
          <button
            key={nombre}
            type="button"
            className={
              value === nombre
                ? 'is-selected'
                : ''
            }
            onClick={() =>
              onChange(nombre)
            }
          >
            {nombre}
          </button>
        ))}
      </div>

      <div className="hb-cloture-scale-labels">
        <small>{gauche}</small>
        <small>{droite}</small>
      </div>
    </div>
  )
}
