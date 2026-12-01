import { useState } from 'react'
import './ProjectWorkspaceV2.css'

export default function ProjectWorkspaceV2({
  projet,

  progression = 0,

  objectifs = '',
  setObjectifs,
  objectifEdition,
  setObjectifEdition,
  mettreAJourObjectifs,

  etapesProjet = [],
  cheminBrain,
  setCheminBrain,
  brainCheminCharge,

  ajoutEtapeOuvert,
  setAjoutEtapeOuvert,

  nouvelleEtape,
  setNouvelleEtape,

  modifierTitreEtape,
  modifierDeadlineEtape,
  retirerEtape,
  ajouterEtapeManuelle,
  demanderCheminBrain,
  validerCheminBrain,

  taches = [],
  tacheEstTerminee,
  toggleTache,
  rangerTacheDansEtape,
  modifierTacheProjet,
  supprimerTacheProjet,
  onOpenIdee,

  nouvelleTacheProjet,
  setNouvelleTacheProjet,
  ajoutTacheProjetEnCours,
  ajouterTacheAuProjet,

  activiteRecente = [],

  nouvelleNote,
  setNouvelleNote,
  ajouterNote,
  retirerNote,

  dateNote,
  formatActivite,
}) {

  const [
    etapeActionsOuverteId,
    setEtapeActionsOuverteId,
  ] = useState(null)

  const [
    editionActionId,
    setEditionActionId,
  ] = useState(null)

  const [
    editionActionValeur,
    setEditionActionValeur,
  ] = useState('')


  function commencerEditionAction(tache) {
    setEditionActionId(tache.id)

    setEditionActionValeur(
      tache.texte ||
      tache.titre ||
      ''
    )
  }


  async function terminerEditionAction(tache) {
    const valeur =
      editionActionValeur.trim()

    setEditionActionId(null)
    setEditionActionValeur('')

    if (
      !valeur ||
      valeur ===
        (
          tache.texte ||
          tache.titre ||
          ''
        )
    ) {
      return
    }

    await modifierTacheProjet?.(
      tache,
      valeur
    )
  }


  const [
    editionDeadlineEtapeId,
    setEditionDeadlineEtapeId,
  ] = useState(null)

  const [
    editionDeadlineEtapeValeur,
    setEditionDeadlineEtapeValeur,
  ] = useState('')


  const commencerEditionDeadlineEtape = (
    etape
  ) => {
    setEditionDeadlineEtapeId(
      etape.id
    )

    setEditionDeadlineEtapeValeur(
      etape.deadline || ''
    )
  }


  const terminerEditionDeadlineEtape =
    async (etape) => {

      const valeur =
        editionDeadlineEtapeValeur || null

      setEditionDeadlineEtapeId(null)

      if (
        valeur ===
        (etape.deadline || null)
      ) {
        setEditionDeadlineEtapeValeur('')
        return
      }

      await modifierDeadlineEtape?.(
        etape,
        valeur
      )

      setEditionDeadlineEtapeValeur('')
    }


  const [
    editionTitreEtapeId,
    setEditionTitreEtapeId,
  ] = useState(null)

  const [
    editionTitreEtapeValeur,
    setEditionTitreEtapeValeur,
  ] = useState('')


  const commencerEditionTitreEtape = (
    etape
  ) => {
    setEditionTitreEtapeId(
      etape.id
    )

    setEditionTitreEtapeValeur(
      etape.titre || ''
    )
  }


  const terminerEditionTitreEtape =
    async (etape) => {

      const valeur =
        editionTitreEtapeValeur.trim()

      setEditionTitreEtapeId(null)

      if (
        !valeur ||
        valeur === etape.titre
      ) {
        setEditionTitreEtapeValeur('')
        return
      }

      await modifierTitreEtape?.(
        etape,
        valeur
      )

      setEditionTitreEtapeValeur('')
    }


  const modifierEtapeBrain = (index, modifications) => {
    setCheminBrain?.((actuel) => {
      if (!actuel?.etapes) return actuel

      return {
        ...actuel,
        etapes: actuel.etapes.map((etape, etapeIndex) =>
          etapeIndex === index
            ? { ...etape, ...modifications }
            : etape
        ),
      }
    })
  }


  const supprimerEtapeBrain = (index) => {
    setCheminBrain?.((actuel) => {
      if (!actuel?.etapes) return actuel

      return {
        ...actuel,
        etapes: actuel.etapes.filter(
          (_, etapeIndex) => etapeIndex !== index
        ),
      }
    })
  }


  const ajouterEtapeBrain = () => {
    setCheminBrain?.((actuel) => {
      const etapes = actuel?.etapes || []
      if (etapes.length >= 8) return actuel

      return {
        ...(actuel || {}),
        etapes: [
          ...etapes,
          { titre: 'Nouvelle étape', deadline: null },
        ],
      }
    })
  }


  const tachesParEtape =
    new Map(
      etapesProjet.map((etape) => [
        String(etape.id),

        taches.filter(
          (tache) =>
            String(
              tache.etape_id || ''
            ) ===
            String(etape.id)
        ),
      ])
    )


  const tachesAOrganiser =
    taches.filter(
      (tache) =>
        !tache.etape_id
    )


  const [
    ajoutActionOuvert,
    setAjoutActionOuvert,
  ] = useState(false)

  const [
    nouvelleActionEtapeId,
    setNouvelleActionEtapeId,
  ] = useState('')


  const fermerAjoutAction = () => {
    setAjoutActionOuvert(false)
    setNouvelleActionEtapeId('')
    setNouvelleTacheProjet?.('')
  }


  const confirmerAjoutAction =
    async () => {
      if (!nouvelleTacheProjet?.trim()) {
        return
      }

      await ajouterTacheAuProjet?.(
        nouvelleActionEtapeId || null
      )

      setAjoutActionOuvert(false)
      setNouvelleActionEtapeId('')
    }


  const historique = [

    ...activiteRecente.map(
      (item) => ({
        id:
          `activity-${item.id}`,

        kind:
          'activity',

        date:
          item.date,

        item,
      })
    ),


  ].sort((a, b) => {

    const aTime =
      new Date(
        a.date || 0
      ).getTime()

    const bTime =
      new Date(
        b.date || 0
      ).getTime()

    return (
      (Number.isFinite(bTime)
        ? bTime
        : 0) -
      (Number.isFinite(aTime)
        ? aTime
        : 0)
    )
  })


  return (
    <div className="hb-pwv2">

      {/* ==================================================
          CHEMIN
          ================================================== */}

      <section className="hb-pwv2-roadmap">

        <div className="hb-pwv2-roadmap-head">

          <div>

            <span>
              CHEMIN DU PROJET
            </span>

            <div className="hb-pwv2-roadmap-title">

              <strong>
                {projet?.titre ||
                  projet?.nom ||
                  'Projet'}
              </strong>


              {!objectifEdition ? (

                <button
                  type="button"
                  className="hb-pwv2-objective"
                  onClick={() =>
                    setObjectifEdition?.(
                      true
                    )
                  }
                >
                  {objectifs
                    ? `- ${objectifs}`
                    : '- Ajouter un objectif'}
                </button>

              ) : (

                <div className="hb-pwv2-objective-edit">

                  <input
                    autoFocus
                    value={objectifs}
                    onChange={(event) => {

                      setObjectifs?.(
                        event.target.value
                      )

                      mettreAJourObjectifs?.(
                        event.target.value
                      )
                    }}
                    onKeyDown={(event) => {

                      if (
                        event.key ===
                        'Enter'
                      ) {
                        setObjectifEdition?.(
                          false
                        )
                      }

                      if (
                        event.key ===
                        'Escape'
                      ) {
                        setObjectifEdition?.(
                          false
                        )
                      }

                    }}
                    placeholder="Objectif du projet..."
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setObjectifEdition?.(
                        false
                      )
                    }
                  >
                    Valider
                  </button>

                </div>

              )}

            </div>

          </div>


          <div className="hb-pwv2-progress">
            {progression}%
          </div>

        </div>


        {!cheminBrain ? (

          <>
            <div
              className="hb-pwv2-track"
              style={{
                '--hb-pwv2-count':
                  Math.max(
                    etapesProjet.length,
                    1
                  ),
              }}
            >

              <div className="hb-pwv2-line" />


              {etapesProjet.map(
                (
                  etape,
                  index
                ) => {

                  const done =
                    etape.statut ===
                    'terminee'

                  const current =
                    etape.statut ===
                    'en_cours'

                  const actions =
                    tachesParEtape.get(
                      String(etape.id)
                    ) || []

                  const terminees =
                    actions.filter(
                      tacheEstTerminee
                    ).length

                  return (

                    <article
                      key={etape.id}
                      className={`hb-pwv2-step ${
                        done
                          ? 'is-done'
                          : ''
                      } ${
                        current
                          ? 'is-current'
                          : ''
                      }`}
                    >

                      <button
                        type="button"
                        className="hb-pwv2-dot"
                        disabled
                        aria-label="Statut calculé automatiquement"
                      >
                        {done
                          ? '✓'
                          : index + 1}
                      </button>


                      {editionTitreEtapeId ===
                      etape.id ? (

                        <input
                          autoFocus
                          className="hb-pwv2-step-title-input"
                          value={
                            editionTitreEtapeValeur
                          }
                          onChange={(event) =>
                            setEditionTitreEtapeValeur(
                              event.target.value
                            )
                          }
                          onBlur={() =>
                            terminerEditionTitreEtape(
                              etape
                            )
                          }
                          onKeyDown={(event) => {

                            if (
                              event.key ===
                              'Enter'
                            ) {
                              event.currentTarget.blur()
                            }

                            if (
                              event.key ===
                              'Escape'
                            ) {
                              setEditionTitreEtapeId(
                                null
                              )

                              setEditionTitreEtapeValeur(
                                ''
                              )
                            }

                          }}
                        />

                      ) : (

                        <button
                          type="button"
                          className="hb-pwv2-step-title"
                          onClick={() =>
                            commencerEditionTitreEtape(
                              etape
                            )
                          }
                          title="Modifier le nom de l’étape"
                        >
                          {etape.titre}
                        </button>

                      )}


                      <small>
                        {current
                          ? 'TU ES ICI'
                          : done
                            ? 'TERMINÉE'
                            : 'À VENIR'}
                      </small>


                      {editionDeadlineEtapeId ===
                      etape.id ? (

                        <input
                          autoFocus
                          type="date"
                          className="hb-pwv2-step-deadline-input"
                          value={
                            editionDeadlineEtapeValeur
                          }
                          onChange={(event) =>
                            setEditionDeadlineEtapeValeur(
                              event.target.value
                            )
                          }
                          onBlur={() =>
                            terminerEditionDeadlineEtape(
                              etape
                            )
                          }
                          onKeyDown={(event) => {

                            if (
                              event.key === 'Enter'
                            ) {
                              event.currentTarget.blur()
                            }

                            if (
                              event.key === 'Escape'
                            ) {
                              setEditionDeadlineEtapeId(
                                null
                              )

                              setEditionDeadlineEtapeValeur(
                                ''
                              )
                            }

                          }}
                        />

                      ) : (

                        <button
                          type="button"
                          className={`hb-pwv2-step-deadline ${
                            etape.deadline
                              ? 'has-date'
                              : 'is-empty'
                          }`}
                          onClick={() =>
                            commencerEditionDeadlineEtape(
                              etape
                            )
                          }
                          title={
                            etape.deadline
                              ? 'Modifier la deadline'
                              : 'Ajouter une deadline'
                          }
                        >
                          {etape.deadline
                            ? new Intl.DateTimeFormat(
                                'fr-FR',
                                {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                }
                              ).format(
                                new Date(
                                  `${etape.deadline}T12:00:00`
                                )
                              )
                            : '+ Ajouter une date'}
                        </button>

                      )}


                      {actions.length > 0 && (

                        <button
                          type="button"
                          className={`hb-pwv2-step-actions-count ${
                            etapeActionsOuverteId === etape.id
                              ? 'is-open'
                              : ''
                          }}`}
                          onClick={() =>
                            setEtapeActionsOuverteId(
                              (actuel) =>
                                actuel === etape.id
                                  ? null
                                  : etape.id
                            )
                          }
                          title="Voir les actions de cette étape"
                        >

                          {terminees}
                          /
                          {actions.length}
                          {' '}
                          action
                          {actions.length > 1
                            ? 's'
                            : ''}

                          <b>
                            {etapeActionsOuverteId === etape.id
                              ? '⌃'
                              : '⌄'}
                          </b>

                        </button>

                      )}


                      <button
                        type="button"
                        className="hb-pwv2-delete"
                        onClick={() =>
                          retirerEtape?.(
                            etape
                          )
                        }
                        title="Supprimer cette étape"
                      >
                        ×
                      </button>

                    </article>

                  )
                }
              )}

            </div>


            <div className="hb-pwv2-roadmap-actions">

              {!ajoutEtapeOuvert ? (

                <button
                  type="button"
                  onClick={() =>
                    setAjoutEtapeOuvert?.(
                      true
                    )
                  }
                >
                  + Ajouter une étape
                </button>

              ) : (

                <div className="hb-pwv2-add-stage">

                  <input
                    autoFocus
                    value={nouvelleEtape}
                    onChange={(event) =>
                      setNouvelleEtape?.(
                        event.target.value
                      )
                    }
                    onKeyDown={(event) => {

                      if (
                        event.key ===
                        'Enter'
                      ) {
                        ajouterEtapeManuelle?.()
                      }

                      if (
                        event.key ===
                        'Escape'
                      ) {
                        setAjoutEtapeOuvert?.(
                          false
                        )

                        setNouvelleEtape?.(
                          ''
                        )
                      }

                    }}
                    placeholder="Nouvelle étape..."
                  />

                  <button
                    type="button"
                    disabled={
                      !nouvelleEtape?.trim()
                    }
                    onClick={() =>
                      ajouterEtapeManuelle?.()
                    }
                  >
                    Ajouter
                  </button>

                </div>

              )}


              <button
                type="button"
                className="is-brain"
                disabled={
                  brainCheminCharge
                }
                onClick={() =>
                  demanderCheminBrain?.()
                }
              >
                {brainCheminCharge
                  ? 'Brain réfléchit…'
                  : '✦ Brain me propose un chemin'}
              </button>

            </div>
          </>

        ) : (

          <div className="hb-pwv2-brain hb-pwv2-brain-editor">

            <div className="hb-pwv2-brain-head">
              <div>
                <span>✦ BRAIN · CHEMIN PROPOSÉ</span>
                <h3>Voici une proposition pour atteindre ton objectif</h3>
                <p>
                  Rien n’est encore appliqué. Modifie cette proposition puis valide-la quand elle te convient.
                </p>
              </div>

              <b>{cheminBrain.etapes?.length || 0}/8</b>
            </div>

            {cheminBrain.resume && (
              <div className="hb-pwv2-brain-resume">
                {cheminBrain.resume}
              </div>
            )}

            <div className="hb-pwv2-brain-editor-list">
              {cheminBrain.etapes?.map((etape, index) => (
                <article
                  key={`brain-step-${index}`}
                  className="hb-pwv2-brain-editor-step"
                >
                  <div className="hb-pwv2-brain-number">
                    {String(index + 1).padStart(2, '0')}
                  </div>

                  <div className="hb-pwv2-brain-fields">
                    <input
                      type="text"
                      value={etape.titre || ''}
                      onChange={(event) =>
                        modifierEtapeBrain(index, {
                          titre: event.target.value,
                        })
                      }
                      placeholder="Nom de l’étape"
                      aria-label={`Nom de l'étape ${index + 1}`}
                    />

                    <div className="hb-pwv2-brain-deadline">
                      <span>DEADLINE</span>
                      <input
                        type="date"
                        value={etape.deadline || ''}
                        onChange={(event) =>
                          modifierEtapeBrain(index, {
                            deadline: event.target.value || null,
                          })
                        }
                        aria-label={`Deadline étape ${index + 1}`}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    className="hb-pwv2-brain-delete"
                    onClick={() => supprimerEtapeBrain(index)}
                    title="Supprimer cette étape de la proposition"
                    aria-label={`Supprimer l'étape ${index + 1}`}
                  >
                    ×
                  </button>
                </article>
              ))}
            </div>

            {(cheminBrain.etapes?.length || 0) < 8 && (
              <button
                type="button"
                className="hb-pwv2-brain-add"
                onClick={ajouterEtapeBrain}
              >
                + Ajouter une étape à la proposition
              </button>
            )}

            <div className="hb-pwv2-brain-actions">
              <button
                type="button"
                className="is-ghost"
                onClick={() => setCheminBrain?.(null)}
              >
                Annuler
              </button>

              <button
                type="button"
                className="is-regenerate"
                disabled={brainCheminCharge}
                onClick={() => demanderCheminBrain?.()}
              >
                {brainCheminCharge
                  ? 'Brain réfléchit…'
                  : '✦ Régénérer'}
              </button>

              <button
                type="button"
                className="is-primary"
                disabled={
                  !cheminBrain.etapes?.length ||
                  cheminBrain.etapes.some(
                    (etape) => !etape.titre?.trim()
                  )
                }
                onClick={() => validerCheminBrain?.()}
              >
                ✓ Utiliser ce chemin
              </button>
            </div>

          </div>

        )}

      </section>



      {/* ==================================================
          ACTIONS + HISTORIQUE
          ================================================== */}

      <div className="hb-pwv2-grid">


        {/* ================================================
            ACTIONS
            ================================================ */}

        <section className="hb-pwv2-panel hb-pwv2-actions-v2">

          <header className="hb-pwv2-actions-v2-head">

            <div>
              <span>
                ACTIONS DU PROJET
              </span>

              <h2>
                Faire avancer le projet
              </h2>

              <p>
                Les actions concrètes qui font progresser ce projet, organisées selon son chemin.
              </p>
            </div>

            <div className="hb-pwv2-actions-v2-head-right">
              <b>
                {taches.length}
                {' '}
                action
                {taches.length > 1 ? 's' : ''}
              </b>

              <button
                type="button"
                className="hb-pwv2-actions-v2-add"
                onClick={() =>
                  setAjoutActionOuvert(true)
                }
              >
                + Ajouter une action
              </button>
            </div>

          </header>


          {ajoutActionOuvert && (

            <div className="hb-pwv2-action-composer">

              <div className="hb-pwv2-action-composer-head">
                <div>
                  <span>
                    NOUVELLE ACTION
                  </span>

                  <strong>
                    Que faut-il faire ?
                  </strong>
                </div>

                <button
                  type="button"
                  onClick={fermerAjoutAction}
                  aria-label="Fermer"
                >
                  ×
                </button>
              </div>

              <input
                autoFocus
                type="text"
                value={nouvelleTacheProjet}
                onChange={(event) =>
                  setNouvelleTacheProjet?.(
                    event.target.value
                  )
                }
                onKeyDown={(event) => {
                  if (
                    event.key === 'Enter' &&
                    nouvelleTacheProjet?.trim()
                  ) {
                    confirmerAjoutAction()
                  }

                  if (event.key === 'Escape') {
                    fermerAjoutAction()
                  }
                }}
                placeholder="Ex : préparer le questionnaire client..."
                disabled={ajoutTacheProjetEnCours}
              />

              <div className="hb-pwv2-action-composer-footer">

                <label>
                  <span>
                    Étape du chemin
                  </span>

                  <select
                    value={nouvelleActionEtapeId}
                    onChange={(event) =>
                      setNouvelleActionEtapeId(
                        event.target.value
                      )
                    }
                  >
                    <option value="">
                      À organiser
                    </option>

                    {etapesProjet.map(
                      (etape, index) => (
                        <option
                          key={etape.id}
                          value={etape.id}
                        >
                          {String(index + 1).padStart(2, '0')}
                          {' · '}
                          {etape.titre}
                        </option>
                      )
                    )}
                  </select>
                </label>

                <div>
                  <button
                    type="button"
                    className="is-ghost"
                    onClick={fermerAjoutAction}
                  >
                    Annuler
                  </button>

                  <button
                    type="button"
                    className="is-primary"
                    disabled={
                      !nouvelleTacheProjet?.trim() ||
                      ajoutTacheProjetEnCours
                    }
                    onClick={confirmerAjoutAction}
                  >
                    {ajoutTacheProjetEnCours
                      ? 'Ajout…'
                      : 'Ajouter'}
                  </button>
                </div>

              </div>

            </div>

          )}


          <div className="hb-pwv2-actions-v2-body">

            <section className="hb-pwv2-stage-section is-unassigned">

              <header className="hb-pwv2-stage-section-head">

                <div className="hb-pwv2-stage-section-label">
                  <span className="hb-pwv2-stage-section-icon">
                    •
                  </span>

                  <div>
                    <strong>
                      À ORGANISER
                    </strong>

                    <small>
                      Actions liées au projet mais pas encore à une étape
                    </small>
                  </div>
                </div>

                <b>
                  {tachesAOrganiser.length}
                </b>

              </header>

              {tachesAOrganiser.length ? (
                <div className="hb-pwv2-actions-v2-list">
                  {tachesAOrganiser.map((tache) => {
                    const terminee =
                      tacheEstTerminee(tache)

                    return (
                      <article
                        key={`unassigned-${tache.id}`}
                        className={`hb-pwv2-action-row-v2 ${
                          terminee ? 'is-done' : ''
                        }`}
                      >
                        <button
                          type="button"
                          className="hb-pwv2-action-check-v2"
                          onClick={() => toggleTache?.(tache)}
                          aria-label={
                            terminee
                              ? 'Réactiver cette action'
                              : 'Terminer cette action'
                          }
                        >
                          {terminee ? '✓' : ''}
                        </button>

                        <button
                          type="button"
                          className="hb-pwv2-action-copy-v2"
                          onClick={() => onOpenIdee?.(tache)}
                        >
                          <strong>
                            {tache.texte || tache.titre || 'Action'}
                          </strong>

                          <small>
                            {terminee
                              ? 'Terminée'
                              : 'À rattacher au chemin'}
                          </small>
                        </button>

                        {tache.deadline && (
                          <time className="hb-pwv2-action-date-v2">
                            {new Intl.DateTimeFormat(
                              'fr-FR',
                              {
                                day: 'numeric',
                                month: 'short',
                              }
                            ).format(
                              new Date(
                                `${tache.deadline}T12:00:00`
                              )
                            )}
                          </time>
                        )}

                        <div className="hb-pwv2-action-stage-v2 is-empty">
                          <span>
                            Choisir une étape
                          </span>

                          <select
                            value=""
                            onChange={(event) =>
                              rangerTacheDansEtape?.(
                                tache,
                                event.target.value || null
                              )
                            }
                            aria-label="Choisir une étape"
                          >
                            <option value="">
                              À organiser
                            </option>

                            {etapesProjet.map(
                              (etape, index) => (
                                <option
                                  key={etape.id}
                                  value={etape.id}
                                >
                                  {String(index + 1).padStart(2, '0')}
                                  {' · '}
                                  {etape.titre}
                                </option>
                              )
                            )}
                          </select>
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <div className="hb-pwv2-actions-v2-empty">
                  Toutes les actions sont déjà organisées dans le chemin.
                </div>
              )}

            </section>


              {/*
                Les étapes sont pilotées dans le Chemin du projet.
                Le bloc Actions ne duplique plus la roadmap.
              */}

          </div>

        </section>


        {/* ================================================
            HISTORIQUE
            ================================================ */}

        <section className="hb-pwv2-panel hb-pwv2-history">

          <header className="hb-pwv2-panel-head">

            <div>

              <span>
                MÉMOIRE DU PROJET
              </span>

              <h2>
                Historique
              </h2>

              <p>
                Notes, décisions et avancées réunies au même endroit.
              </p>

            </div>


            <b>
              {historique.length}
            </b>

          </header>


          <div className="hb-pwv2-note-input">

            <input
              value={
                nouvelleNote
              }
              onChange={(event) =>
                setNouvelleNote?.(
                  event.target.value
                )
              }
              onKeyDown={(event) => {

                if (
                  event.key ===
                  'Enter'
                ) {
                  ajouterNote?.()
                }

              }}
              placeholder="Ajouter une note, une décision..."
            />

            <button
              type="button"
              disabled={
                !nouvelleNote?.trim()
              }
              onClick={() =>
                ajouterNote?.()
              }
            >
              Ajouter
            </button>

          </div>


          <div className="hb-pwv2-history-list">

            {historique.length ? (

              historique.map(
                (entry) => {

                  if (
                    entry.kind ===
                    'note'
                  ) {

                    const note =
                      entry.note

                    return (

                      <article
                        key={entry.id}
                        className="hb-pwv2-history-item is-note"
                      >

                        <span className="hb-pwv2-history-dot">
                          N
                        </span>


                        <div>

                          <header>

                            <small>
                              {dateNote?.(
                                note.created_at
                              )}
                            </small>


                            <button
                              type="button"
                              onClick={() =>
                                retirerNote?.(
                                  note.id
                                )
                              }
                            >
                              ×
                            </button>

                          </header>


                          <p>
                            {note.contenu}
                          </p>

                        </div>

                      </article>

                    )
                  }


                  const item =
                    entry.item

                  return (

                    <article
                      key={entry.id}
                      className="hb-pwv2-history-item"
                    >

                      <span className="hb-pwv2-history-dot">
                        {item.type ===
                        'task'
                          ? '✓'
                          : '•'}
                      </span>


                      <div>

                        <strong>
                          {item.titre}
                        </strong>


                        {item.detail && (
                          <p>
                            {item.detail}
                          </p>
                        )}


                        <small>
                          {formatActivite?.(
                            item.date
                          )}
                        </small>

                      </div>

                    </article>

                  )
                }
              )

            ) : (

              <div className="hb-pwv2-empty">
                L’historique commencera avec la première action ou note.
              </div>

            )}

          </div>

        </section>

      </div>


      {etapeActionsOuverteId && (() => {

        const etapeOuverte =
          etapesProjet.find(
            (etape) =>
              String(etape.id) ===
              String(etapeActionsOuverteId)
          )

        if (!etapeOuverte) {
          return null
        }

        const actionsEtape =
          tachesParEtape.get(
            String(etapeOuverte.id)
          ) || []

        return (

          <div
            className="hb-pwv2-actions-modal-backdrop"
            onMouseDown={(event) => {

              if (
                event.target ===
                event.currentTarget
              ) {
                setEtapeActionsOuverteId(
                  null
                )
              }

            }}
          >

            <section
              className="hb-pwv2-actions-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`Actions de ${etapeOuverte.titre}`}
            >

              <header className="hb-pwv2-actions-modal-head">

                <div>

                  <span>
                    ACTIONS DE L'ÉTAPE
                  </span>

                  <h2>
                    {etapeOuverte.titre}
                  </h2>

                  <p>
                    {actionsEtape.length}
                    {' '}
                    action
                    {actionsEtape.length > 1
                      ? 's'
                      : ''}
                    {' '}
                    attribuée
                    {actionsEtape.length > 1
                      ? 's'
                      : ''}
                  </p>

                </div>


                <button
                  type="button"
                  className="hb-pwv2-actions-modal-close"
                  onClick={() =>
                    setEtapeActionsOuverteId(
                      null
                    )
                  }
                  aria-label="Fermer"
                >
                  ×
                </button>

              </header>


              <div className="hb-pwv2-actions-modal-list">

                {actionsEtape.map(
                  (tache) => {

                    const terminee =
                      tacheEstTerminee?.(
                        tache
                      )

                    return (

                      <article
                        key={`modal-action-${tache.id}`}
                        className={`hb-pwv2-modal-action ${
                          terminee
                            ? 'is-done'
                            : ''
                        }`}
                      >

                        <button
                          type="button"
                          className="hb-pwv2-modal-action-check"
                          onClick={() =>
                            toggleTache?.(
                              tache
                            )
                          }
                        >
                          {terminee
                            ? '✓'
                            : ''}
                        </button>


                        <div className="hb-pwv2-modal-action-main">

                          {editionActionId ===
                          tache.id ? (

                            <input
                              autoFocus
                              className="hb-pwv2-modal-action-input"
                              value={
                                editionActionValeur
                              }
                              onChange={(event) =>
                                setEditionActionValeur(
                                  event.target.value
                                )
                              }
                              onBlur={() =>
                                terminerEditionAction(
                                  tache
                                )
                              }
                              onKeyDown={(event) => {

                                if (
                                  event.key ===
                                  'Enter'
                                ) {
                                  event.currentTarget.blur()
                                }

                                if (
                                  event.key ===
                                  'Escape'
                                ) {
                                  setEditionActionId(
                                    null
                                  )

                                  setEditionActionValeur(
                                    ''
                                  )
                                }

                              }}
                            />

                          ) : (

                            <button
                              type="button"
                              className="hb-pwv2-modal-action-title"
                              onClick={() =>
                                commencerEditionAction(
                                  tache
                                )
                              }
                            >
                              {tache.texte ||
                                tache.titre ||
                                'Action'}
                            </button>

                          )}

                        </div>


                        <select
                          className="hb-pwv2-modal-action-move"
                          value={
                            tache.etape_id ||
                            ''
                          }
                          onChange={(event) =>
                            rangerTacheDansEtape?.(
                              tache,
                              event.target.value ||
                                null
                            )
                          }
                        >

                          <option value="">
                            À organiser
                          </option>

                          {etapesProjet.map(
                            (
                              option,
                              optionIndex
                            ) => (

                              <option
                                key={option.id}
                                value={option.id}
                              >
                                {String(
                                  optionIndex + 1
                                ).padStart(
                                  2,
                                  '0'
                                )}
                                {' · '}
                                {option.titre}
                              </option>

                            )
                          )}

                        </select>


                        <button
                          type="button"
                          className="hb-pwv2-modal-action-unassign"
                          onClick={() =>
                            rangerTacheDansEtape?.(
                              tache,
                              null
                            )
                          }
                          title="Remettre dans À organiser"
                        >
                          ↩
                        </button>


                        <button
                          type="button"
                          className="hb-pwv2-modal-action-delete"
                          onClick={() =>
                            supprimerTacheProjet?.(
                              tache
                            )
                          }
                          title="Supprimer"
                        >
                          ×
                        </button>

                      </article>

                    )
                  }
                )}

              </div>

            </section>

          </div>

        )
      })()}

    </div>
  )
}
