import { useEffect, useMemo, useState } from 'react'
import {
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

  const [etapeCloture, setEtapeCloture] = useState(1)

  /*
   * Dès que Brain a préparé le relais,
   * on affiche automatiquement l'étape finale.
   */
  const etapeClotureAffichee = brainResultat
    ? 4
    : etapeCloture


  if (chargement) {
    return (
      <main className="hb-cloture">
        <div className="hb-cloture-loader">
          <div className="hb-brain-loader" />
        </div>
      </main>
    )
  }


  /* ==========================================================
     JOURNEE DEJA CLOTUREE
     ========================================================== */

  if (terminee) {
    return (
      <main className="hb-cloture hb-cloture--done">
        <div className="hb-cloture-done-shell">

          <section className="hb-cloture-done">

            <div className="hb-cloture-done-icon">
              <Moon size={25} />
            </div>

            <span>Journée clôturée</span>

            <h1 className="hb-type-t1">
              Ta journée est posée.
            </h1>

            <p>
              Ce qui devait rester dans HB+ y reste.
              Tu n’as pas besoin de continuer à le porter ce soir.
            </p>

            <button
              type="button"
              className="hb-cloture-primary"
              onClick={() => onNavigate?.('dashboard')}
            >
              Revenir à mon espace
            </button>

          </section>

        </div>
      </main>
    )
  }


  /* ==========================================================
     TUNNEL DE CLOTURE
     ========================================================== */

  return (
    <main className="hb-cloture">

      <div
        className="hb-cloture-backdrop"
        aria-hidden="true"
      />

      <section
        className="hb-cloture-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Clôture de la journée"
      >

        {/* ====================================================
            TOP BAR
            ==================================================== */}

        <header className="hb-cloture-modal-top">

          <button
            type="button"
            className="hb-cloture-close"
            onClick={() => onNavigate?.('dashboard')}
            aria-label="Quitter la clôture"
          >
            ×
          </button>


          <div className="hb-cloture-progress">

            {[1, 2, 3, 4].map((numero) => (
              <span
                key={numero}
                className={
                  numero === etapeClotureAffichee
                    ? 'is-active'
                    : numero < etapeClotureAffichee
                      ? 'is-done'
                      : ''
                }
              />
            ))}

          </div>


          <span className="hb-cloture-step-count">
            {etapeClotureAffichee}/4
          </span>

        </header>


        {/* ====================================================
            ETAPE 1
            CE QUI A ETE REALISE
            ==================================================== */}

        {etapeClotureAffichee === 1 && (

          <div className="hb-cloture-screen">

            <div className="hb-cloture-screen-head">

              <span className="hb-cloture-kicker">
                Aujourd’hui
              </span>

              <h1 className="hb-type-t2">
                Regarde ce que tu as avancé.
              </h1>

              <p>
                Avant de penser à demain, on regarde simplement
                ce qui est déjà derrière toi.
              </p>

            </div>


            <div className="hb-cloture-screen-body">

              <div className="hb-cloture-block">

                <div className="hb-cloture-block-head">
                  <CheckCircle2 size={18} />

                  <div>
                    <strong>Réalisé aujourd’hui</strong>
                    <small>
                      {terminees.length} élément
                      {terminees.length > 1 ? 's' : ''}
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
                          <Check size={13} />
                        </span>

                        <div>
                          <strong>
                            {labelItem(item)}
                          </strong>

                          <small>
                            Terminé aujourd’hui
                          </small>
                        </div>

                      </div>

                    ))}

                  </div>

                ) : (

                  <div className="hb-cloture-soft-empty">
                    <strong>
                      Pas de priorité cochée aujourd’hui.
                    </strong>

                    <span>
                      Ça ne veut pas dire que ta journée n’a pas compté.
                    </span>
                  </div>

                )}

              </div>


              {ouvertes.length > 0 && (

                <div className="hb-cloture-open">

                  <div className="hb-cloture-open-head">
                    <span>Encore ouvert</span>

                    <small>
                      HB+ ne les perd pas.
                    </small>
                  </div>

                  <div className="hb-cloture-open-list">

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

                </div>

              )}

            </div>


            <footer className="hb-cloture-actions">

              <button
                type="button"
                className="hb-cloture-primary"
                onClick={() =>
                  setEtapeCloture(2)
                }
              >
                Continuer
              </button>

            </footer>

          </div>

        )}


        {/* ====================================================
            ETAPE 2
            DECHARGE DU SOIR
            ==================================================== */}

        {etapeClotureAffichee === 2 && (

          <div className="hb-cloture-screen">

            <div className="hb-cloture-screen-head">

              <span className="hb-cloture-kicker">
                Avant de décrocher
              </span>

              <h1 className="hb-type-t2">
                Qu’est-ce qui tourne encore dans ta tête ?
              </h1>

              <p>
                Pose ici ce que tu ne veux pas emmener
                avec toi ce soir.
              </p>

            </div>


            <div className="hb-cloture-screen-body hb-cloture-screen-body--center">

              <textarea
                className="hb-cloture-textarea"
                value={decharge}
                onChange={(event) =>
                  setDecharge(event.target.value)
                }
                placeholder="Je pense encore à…"
                rows={7}
                autoFocus
              />

              <small className="hb-cloture-optional">
                Facultatif. HB+ peut garder la suite pour toi.
              </small>

            </div>


            <footer className="hb-cloture-actions is-between">

              <button
                type="button"
                className="hb-cloture-secondary"
                onClick={() =>
                  setEtapeCloture(1)
                }
              >
                Retour
              </button>


              <div className="hb-cloture-actions-right">

                {!decharge.trim() && (
                  <button
                    type="button"
                    className="hb-cloture-ghost"
                    onClick={() =>
                      setEtapeCloture(3)
                    }
                  >
                    Rien d’autre
                  </button>
                )}

                <button
                  type="button"
                  className="hb-cloture-primary"
                  onClick={() =>
                    setEtapeCloture(3)
                  }
                >
                  Continuer
                </button>

              </div>

            </footer>

          </div>

        )}


        {/* ====================================================
            ETAPE 3
            ETAT DE FIN DE JOURNEE
            ==================================================== */}

        {etapeClotureAffichee === 3 && (

          <div className="hb-cloture-screen">

            <div className="hb-cloture-screen-head">

              <span className="hb-cloture-kicker">
                Ton état maintenant
              </span>

              <h1 className="hb-type-t2">
                Comment tu termines cette journée ?
              </h1>

              <p>
                Deux repères suffisent. Pas besoin d’analyser davantage.
              </p>

            </div>


            <div className="hb-cloture-screen-body">

              <div className="hb-cloture-scales">

                <Echelle
                  label="Énergie"
                  value={energie}
                  onChange={setEnergie}
                  gauche="À plat"
                  droite="Pleine d’énergie"
                />

                <Echelle
                  label="Charge mentale"
                  value={charge}
                  onChange={setCharge}
                  gauche="Légère"
                  droite="Très chargée"
                />

              </div>

              <p className="hb-cloture-state-note">
                Ces repères permettront à HB+ de mieux comprendre
                ton rythme au fil des jours.
              </p>

              {erreurBrain && (
                <p className="hb-cloture-error">
                  {erreurBrain}
                </p>
              )}

            </div>


            <footer className="hb-cloture-actions is-between">

              <button
                type="button"
                className="hb-cloture-secondary"
                onClick={() =>
                  setEtapeCloture(2)
                }
                disabled={brainChargement}
              >
                Retour
              </button>


              <button
                type="button"
                className="hb-cloture-primary"
                onClick={preparerCloture}
                disabled={
                  brainChargement ||
                  !energie ||
                  !charge
                }
              >
                {brainChargement
                  ? 'HB+ prépare demain…'
                  : 'Préparer demain'}
              </button>

            </footer>

          </div>

        )}


        {/* ====================================================
            ETAPE 4
            PASSAGE DE RELAIS
            ==================================================== */}

        {etapeClotureAffichee === 4 && brainResultat && (

          <div className="hb-cloture-screen">

            <div className="hb-cloture-screen-head">

              <span className="hb-cloture-kicker">
                Passage de relais
              </span>

              <h1 className="hb-type-t2">
                C’est bon. HB+ a la suite.
              </h1>

              <p>
                Vérifie simplement ce que tu veux vraiment
                laisser ici pour demain.
              </p>

            </div>


            <div className="hb-cloture-screen-body">

              {brainResultat.passage_relais && (

                <div className="hb-cloture-relay-main">

                  <small>Pour demain</small>

                  <strong>
                    {brainResultat.passage_relais}
                  </strong>

                </div>

              )}


              {(brainResultat.elements_a_conserver || [])
                .length > 0 && (

                <div className="hb-cloture-proposals">

                  <div className="hb-cloture-proposals-head">

                    <strong>
                      Je garde aussi de côté
                    </strong>

                    <small>
                      Coche uniquement ce que tu veux conserver.
                    </small>

                  </div>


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
                              {' '}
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

            </div>


            <footer className="hb-cloture-actions is-between">

              <button
                type="button"
                className="hb-cloture-secondary"
                onClick={() => {
                  setBrainResultat(null)
                  setElementsSelectionnes([])
                  setEtapeCloture(3)
                }}
                disabled={enregistrement}
              >
                Modifier
              </button>


              <button
                type="button"
                className="hb-cloture-primary hb-cloture-primary--final"
                onClick={fermerJournee}
                disabled={enregistrement}
              >
                {enregistrement
                  ? 'Je pose la journée…'
                  : 'Fermer ma journée'}
              </button>

            </footer>

          </div>

        )}

      </section>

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
      </div>

      <div className="hb-cloture-gauge">

        <div
          className="hb-cloture-gauge-ring"
          style={{
            '--value':
              value
                ? `${value * 20}%`
                : '0%',
          }}
        >

          <div className="hb-cloture-gauge-center">

            <strong>
              {value || '—'}
            </strong>

            <small>
              / 5
            </small>

          </div>

        </div>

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
