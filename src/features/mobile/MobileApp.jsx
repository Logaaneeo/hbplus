import { useEffect, useMemo, useState } from 'react'
import {
  getTop3,
  getProjets,
  getElementsProjet,
  getEtapesProjet,
  getObjectifsEntreprise,
  getEvenements,
  creerEvenement,
  mettreAJourEvenement,
  supprimerEvenement,
  mettreAJourIdee,
  terminerIdeeAvecSynchronisationTop3,
} from '../../db.js'

import { getDecisionsOuvertes } from '../../services/hbplusIntelligence.js'
import DecisionFlow from '../decisions/DecisionFlow.jsx'

import DechargePage from '../decharge/DechargePage.jsx'
import MobileHelpPanel from './MobileHelpPanel.jsx'
import './mobile.css'

function IconBrain() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M9.5 4.5a3 3 0 0 0-5 2.2 3.2 3.2 0 0 0 .7 2A3.5 3.5 0 0 0 6 15.4V17a3 3 0 0 0 3 3h.5V4.5Zm5 0a3 3 0 0 1 5 2.2 3.2 3.2 0 0 1-.7 2 3.5 3.5 0 0 1-.8 6.7V17a3 3 0 0 1-3 3h-.5V4.5Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconTarget() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </svg>
  )
}

function IconCalendar() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="5.5" width="16" height="14" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 3.5v4M16 3.5v4M4 10h16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}


function IconHome() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4.5 10.5 12 4l7.5 6.5v8a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-4v6H6a1.5 1.5 0 0 1-1.5-1.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}


function IconUser() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle
        cx="12"
        cy="8"
        r="3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M5.5 20c.7-4 3-6 6.5-6s5.8 2 6.5 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}


function IconBuilding() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M5 20V6.5A1.5 1.5 0 0 1 6.5 5h7A1.5 1.5 0 0 1 15 6.5V20M15 10h2.5A1.5 1.5 0 0 1 19 11.5V20M8 9h4M8 12h4M8 15h4M3.5 20h17"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}


function IconProjects() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect
        x="4"
        y="5"
        width="16"
        height="14"
        rx="3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M8 9h8M8 13h5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

function dateKey(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatToday() {
  const text = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())

  return text.charAt(0).toUpperCase() + text.slice(1)
}


function titreItem(item) {
  return (
    item?.titre ||
    item?.texte ||
    item?.nom ||
    item?.description ||
    'Priorité'
  )
}


function formatProjectDeadline(value) {
  if (!value) return null

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return null
  }

  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
  }).format(date)
}

function MobileHome({ user, onNavigate }) {
  const [top3, setTop3] = useState([])
  const [homeEvents, setHomeEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [completingId, setCompletingId] = useState(null)
  const [completedIds, setCompletedIds] = useState([])

  async function load() {
    try {
      const data = await getTop3(user.id)
      setTop3(data || [])
    } catch (error) {
      console.error('[HB+] Mobile TOP 3 :', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    async function initialLoad() {
      try {
        const [top3Data, eventsData] =
          await Promise.all([
            getTop3(user.id),
            getEvenements(user.id),
          ])

        if (active) {
          setTop3(top3Data || [])
          setHomeEvents(eventsData || [])
        }
      } catch (error) {
        console.error('[HB+] Mobile TOP 3 :', error)
      } finally {
        if (active) setLoading(false)
      }
    }

    initialLoad()

    const refresh = () => {
      if (active) initialLoad()
    }

    window.addEventListener('hb:top3-updated', refresh)
    window.addEventListener('focus', refresh)

    return () => {
      active = false
      window.removeEventListener('hb:top3-updated', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [user.id])

  async function terminerPriorite(item) {
    if (!item?.id || completingId) return

    const id = item.id

    setCompletingId(id)

    // On la raye immédiatement pour conserver le sentiment
    // d'accomplissement avant la synchronisation globale.
    setCompletedIds((current) =>
      current.includes(id)
        ? current
        : [...current, id]
    )

    try {
      await terminerIdeeAvecSynchronisationTop3(
        user.id,
        id
      )

      window.dispatchEvent(
        new CustomEvent('hb:top3-updated')
      )

      // On garde la priorité rayée quelques instants,
      // puis on recharge la source de vérité HB+.
      window.setTimeout(() => {
        load()
      }, 700)
    } catch (error) {
      console.error(
        '[HB+] Terminaison TOP 3 mobile :',
        error
      )

      setCompletedIds((current) =>
        current.filter(
          (completedId) =>
            completedId !== id
        )
      )
    } finally {
      setCompletingId(null)
    }
  }

  const todayKey = dateKey(new Date())

  const todayEvents = homeEvents
    .filter(
      (event) =>
        event?.date === todayKey
    )
    .sort((a, b) =>
      String(a?.heure || '').localeCompare(
        String(b?.heure || '')
      )
    )
    .slice(0, 3)

  return (
    <section className="hbm-screen">
      <header className="hbm-home-header">
        <div className="hbm-home-brand">
          <span className="hbm-home-logo">HB+</span>
          <span className="hbm-home-date">{formatToday()}</span>
        </div>

        <div className="hbm-home-greeting">
          <span className="hbm-eyebrow">AUJOURD’HUI</span>
          <h1>
            Bonjour{user?.user_metadata?.prenom
              ? ` ${user.user_metadata.prenom}`
              : ''}.
          </h1>
          <p>On garde le cap sur ce qui compte vraiment.</p>
        </div>
      </header>

      <section className="hbm-home-focus">
        <div className="hbm-home-focus-mark">
          <IconTarget />
        </div>

        <div className="hbm-home-focus-copy">
          <span>TON CAP DU JOUR</span>
          <strong>
            {top3.length
              ? `${top3.length} priorité${top3.length > 1 ? 's' : ''} à garder en vue`
              : 'Ton espace est prêt'}
          </strong>
          <small>
            {top3.length
              ? 'Avance une chose après l’autre.'
              : 'Décharge ce que tu as en tête pour faire émerger tes priorités.'}
          </small>
        </div>
      </section>

      <div className="hbm-top3-intro hbm-home-section-title">
        <span>TON TOP 3</span>
        <div className="hbm-line" />
      </div>

      {loading ? (
        <div className="hbm-empty">
          <span className="hbm-loader" />
          <p>Je récupère ton cap…</p>
        </div>
      ) : top3.length === 0 ? (
        <div className="hbm-empty">
          <div className="hbm-empty-mark">+</div>
          <h2>Ton TOP 3 est vide.</h2>
          <p>
            Fais une décharge depuis l’onglet Décharge pour
            faire émerger ce qui compte vraiment.
          </p>
        </div>
      ) : (
        <div className="hbm-priority-list">
          {top3.map((item, index) => {
            const completed =
              completedIds.includes(item.id)

            return (
              <article
                className={`hbm-priority ${
                  completed
                    ? 'is-completed'
                    : ''
                }`}
                key={item.id || index}
              >
                <button
                  type="button"
                  className="hbm-priority-check"
                  aria-label={
                    completed
                      ? 'Priorité terminée'
                      : 'Marquer comme terminée'
                  }
                  disabled={
                    completingId === item.id ||
                    completed
                  }
                  onClick={() =>
                    terminerPriorite(item)
                  }
                >
                  {completed ? '✓' : ''}
                </button>

                <span className="hbm-priority-number">
                  {String(index + 1).padStart(2, '0')}
                </span>

                <div className="hbm-priority-content">
                  <h2>{titreItem(item)}</h2>

                  {(item?.projet_titre || item?.categorie) && (
                    <p>
                      {item.projet_titre || item.categorie}
                    </p>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      <section className="hbm-home-agenda">
        <div className="hbm-home-section-title hbm-home-section-title-inline">
          <span>AUJOURD’HUI</span>
          <div className="hbm-line" />

          <button
            type="button"
            className="hbm-home-agenda-link"
            onClick={() => onNavigate('planning')}
          >
            Voir l’agenda →
          </button>
        </div>

        <div className="hbm-home-agenda-card">
          <div className="hbm-home-agenda-heading">
            <span className="hbm-home-agenda-icon">
              <IconCalendar />
            </span>

            <div>
              <strong>Mon agenda</strong>
              <small>
                {todayEvents.length
                  ? `${todayEvents.length} rendez-vous aujourd’hui`
                  : 'Ta journée est libre'}
              </small>
            </div>
          </div>

          {todayEvents.length ? (
            <div className="hbm-home-agenda-events">
              {todayEvents.map((event, index) => (
                <button
                  type="button"
                  className="hbm-home-agenda-event"
                  key={event.id || index}
                  onClick={() => onNavigate('planning')}
                >
                  <time>
                    {(event.heure || '--:--').slice(0, 5)}
                  </time>

                  <span className="hbm-home-agenda-dot" />

                  <span className="hbm-home-agenda-event-copy">
                    <strong>
                      {event.titre || 'Événement'}
                    </strong>

                    {event.tag && (
                      <small>{event.tag}</small>
                    )}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <button
              type="button"
              className="hbm-home-agenda-empty"
              onClick={() => onNavigate('planning')}
            >
              <span>Rien de prévu aujourd’hui.</span>
              <small>
                Profite de cet espace ou ajoute un événement.
              </small>
            </button>
          )}
        </div>
      </section>
    </section>
  )
}


function MobileMe({
  user,
  onOpenHelp,
  onOpenBusiness,
}) {
  const firstName =
    user?.user_metadata?.prenom?.trim() ||
    user?.email?.split('@')?.[0] ||
    'toi'

  const companyName =
    user?.user_metadata?.nom_entreprise?.trim() ||
    'Mon entreprise'

  return (
    <section className="hbm-screen hbm-me">
      <header className="hbm-me-header">
        <span className="hbm-eyebrow">
          MON ESPACE
        </span>

        <h1>Moi.</h1>

        <p>
          Ton entreprise, ton profil et les réglages
          utiles de ton cockpit.
        </p>
      </header>

      <section className="hbm-me-identity">
        <div className="hbm-me-avatar">
          {firstName
            .slice(0, 1)
            .toUpperCase()}
        </div>

        <div>
          <span>Bienvenue</span>
          <strong>{firstName}</strong>
          <small>{companyName}</small>
        </div>
      </section>

      <div className="hbm-me-menu">
        <button
          type="button"
          className="hbm-me-card is-business"
          onClick={onOpenBusiness}
        >
          <span className="hbm-me-card-icon">
            <IconBuilding />
          </span>

          <span className="hbm-me-card-copy">
            <strong>Mon entreprise</strong>
            <small>
              Vision, objectifs et pilotage.
            </small>
          </span>

          <span className="hbm-me-arrow">
            →
          </span>
        </button>

        <div className="hbm-me-card is-muted">
          <span className="hbm-me-card-icon">
            <IconUser />
          </span>

          <span className="hbm-me-card-copy">
            <strong>Mon profil</strong>
            <small>
              Tes informations HB+.
            </small>
          </span>

          <span className="hbm-me-soon">
            Bientôt
          </span>
        </div>

        <button
          type="button"
          className="hbm-me-card"
          onClick={onOpenHelp}
        >
          <span className="hbm-me-card-icon hbm-me-help-icon">
            ?
          </span>

          <span className="hbm-me-card-copy">
            <strong>Besoin d'aide</strong>
            <small>
              Demande à HB+ de t'aider ici.
            </small>
          </span>

          <span className="hbm-me-arrow">
            →
          </span>
        </button>
      </div>
    </section>
  )
}


function MobileBusiness({
  user,
  onBack,
  onOpenProject,
}) {
  const [projects, setProjects] = useState([])
  const [objectives, setObjectives] = useState([])
  const [decisions, setDecisions] = useState([])
  const [activeDecision, setActiveDecision] = useState(null)
  const [loading, setLoading] = useState(true)

  const companyName =
    user?.user_metadata?.nom_entreprise?.trim() ||
    'Mon entreprise'

  useEffect(() => {
    let active = true

    async function loadBusiness() {
      if (!user?.id) {
        if (active) setLoading(false)
        return
      }

      setLoading(true)

      try {
        const [
          projectData,
          objectiveData,
          decisionData,
        ] = await Promise.all([
          getProjets(user.id),
          getObjectifsEntreprise(user.id),
          getDecisionsOuvertes(user.id),
        ])

        if (!active) return

        setProjects(projectData || [])
        setObjectives(objectiveData || [])

        setDecisions(
          (decisionData || [])
            .filter(
              (decision) =>
                (decision.sphere || 'pro') === 'pro'
            )
            .sort(
              (a, b) =>
                String(
                  b.created_at || ''
                ).localeCompare(
                  String(
                    a.created_at || ''
                  )
                )
            )
        )
      } catch (error) {
        console.error(
          '[HB+] Chargement Mon entreprise mobile :',
          error
        )
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadBusiness()

    const refresh = () => {
      if (active) loadBusiness()
    }

    window.addEventListener(
      'hb:projets-updated',
      refresh
    )

    window.addEventListener(
      'focus',
      refresh
    )

    return () => {
      active = false

      window.removeEventListener(
        'hb:projets-updated',
        refresh
      )

      window.removeEventListener(
        'focus',
        refresh
      )
    }
  }, [user?.id])

  const activeProjects =
    projects.filter((project) => {
      if (project.archive) return false

      const status =
        String(project.statut || '')
          .trim()
          .toLowerCase()

      return ![
        'terminé',
        'terminée',
      ].includes(status)
    })

  const activeObjectives =
    objectives.filter(
      (objective) =>
        objective.statut !== 'archive'
    )

  const principalObjective =
    activeObjectives.find(
      (objective) =>
        objective.principal === true
    ) || null

  const secondaryObjectives =
    activeObjectives.filter(
      (objective) =>
        objective.principal !== true
    )

  const averageProgress =
    activeProjects.length
      ? Math.round(
          activeProjects.reduce(
            (sum, project) => {
              const progress = Math.max(
                0,
                Math.min(
                  100,
                  Number(
                    project.progression ||
                    project.progress ||
                    0
                  )
                )
              )

              return sum + progress
            },
            0
          ) / activeProjects.length
        )
      : 0

  return (
    <section className="hbm-screen hbm-mobile-business">
      <button
        type="button"
        className="hbm-project-detail-back"
        onClick={onBack}
      >
        <span aria-hidden="true">←</span>
        <span>Moi</span>
      </button>

      <header className="hbm-mobile-business-header">
        <span className="hbm-eyebrow">
          MON ENTREPRISE
        </span>

        <h1>{companyName}</h1>

        <p>
          Pilote ton entreprise, garde le cap
          et fais avancer ce qui compte vraiment.
        </p>
      </header>

      {loading ? (
        <div className="hbm-business-loading">
          <span className="hbm-loader" />
          <p>Je récupère ton cockpit…</p>
        </div>
      ) : (
        <>
          <section className="hbm-business-stats">
            <article>
              <span>PROJETS ACTIFS</span>
              <strong>
                {activeProjects.length}
              </strong>
            </article>

            <article>
              <span>AVANCEMENT MOYEN</span>
              <strong>
                {averageProgress}%
              </strong>
            </article>

            <article>
              <span>OBJECTIFS</span>
              <strong>
                {objectives.length}
              </strong>
            </article>
          </section>

          <section className="hbm-business-section">
            <div className="hbm-business-section-head">
              <div>
                <span className="hbm-eyebrow">
                  EN MOUVEMENT
                </span>

                <h2>
                  Tes projets actifs.
                </h2>
              </div>

              <strong>
                {activeProjects.length}
              </strong>
            </div>

            {activeProjects.length === 0 ? (
              <div className="hbm-project-mobile-empty">
                <p>
                  Aucun projet actif pour le moment.
                </p>
              </div>
            ) : (
              <div className="hbm-business-projects">
                {activeProjects.map((project) => {
                  const progress = Math.max(
                    0,
                    Math.min(
                      100,
                      Number(
                        project.progression ||
                        project.progress ||
                        0
                      )
                    )
                  )

                  const deadline =
                    formatProjectDeadline(
                      project.deadline
                    )

                  return (
                    <button
                      key={project.id}
                      type="button"
                      className="hbm-business-project"
                      onClick={() =>
                        onOpenProject?.(project)
                      }
                    >
                      <div className="hbm-business-project-top">
                        <span className="hbm-business-project-emoji">
                          {project.emoji || '✦'}
                        </span>

                        <div className="hbm-business-project-copy">
                          <strong>
                            {project.nom || 'Projet'}
                          </strong>

                          <small>
                            {project.statut || 'En cours'}
                          </small>
                        </div>

                        <span className="hbm-business-project-value">
                          {progress}%
                        </span>
                      </div>

                      <div className="hbm-project-progress">
                        <span
                          style={{
                            width: `${progress}%`,
                          }}
                        />
                      </div>

                      {deadline && (
                        <div className="hbm-business-project-deadline">
                          Échéance {deadline}
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          <section className="hbm-business-section">
            <div className="hbm-business-section-head">
              <div>
                <span className="hbm-eyebrow">
                  DIRECTION
                </span>

                <h2>
                  Tes objectifs.
                </h2>
              </div>

              <strong>
                {activeObjectives.length}
              </strong>
            </div>

            {activeObjectives.length === 0 ? (
              <div className="hbm-business-vision">
                <span className="hbm-business-vision-mark">
                  ↗
                </span>

                <div>
                  <strong>
                    Construis la vision de ton entreprise.
                  </strong>

                  <p>
                    Tes objectifs de pilotage apparaîtront
                    ici lorsqu’ils seront définis.
                  </p>
                </div>
              </div>
            ) : (
              <div className="hbm-business-objectives">
                {principalObjective && (
                  <article className="hbm-business-objective is-principal">
                    <div className="hbm-business-objective-head">
                      <span className="hbm-business-objective-badge">
                        CAP PRINCIPAL
                      </span>

                      <strong>
                        {principalObjective.progression || 0}%
                      </strong>
                    </div>

                    <h3>
                      {principalObjective.titre}
                    </h3>

                    {principalObjective.description && (
                      <p>
                        {principalObjective.description}
                      </p>
                    )}

                    <div className="hbm-business-objective-progress">
                      <span
                        style={{
                          width: `${Math.max(
                            0,
                            Math.min(
                              100,
                              Number(
                                principalObjective.progression || 0
                              )
                            )
                          )}%`,
                        }}
                      />
                    </div>

                    {principalObjective.deadline && (
                      <small>
                        Échéance{' '}
                        {formatProjectDeadline(
                          principalObjective.deadline
                        )}
                      </small>
                    )}
                  </article>
                )}

                {secondaryObjectives.map(
                  (objective) => {
                    const progress = Math.max(
                      0,
                      Math.min(
                        100,
                        Number(
                          objective.progression || 0
                        )
                      )
                    )

                    return (
                      <article
                        className="hbm-business-objective"
                        key={objective.id}
                      >
                        <div className="hbm-business-objective-head">
                          <span>
                            OBJECTIF
                          </span>

                          <strong>
                            {progress}%
                          </strong>
                        </div>

                        <h3>
                          {objective.titre}
                        </h3>

                        {objective.description && (
                          <p>
                            {objective.description}
                          </p>
                        )}

                        <div className="hbm-business-objective-progress">
                          <span
                            style={{
                              width: `${progress}%`,
                            }}
                          />
                        </div>

                        {objective.deadline && (
                          <small>
                            Échéance{' '}
                            {formatProjectDeadline(
                              objective.deadline
                            )}
                          </small>
                        )}
                      </article>
                    )
                  }
                )}
              </div>
            )}
          </section>

          <section className="hbm-business-section">
            <div className="hbm-business-section-head">
              <div>
                <span className="hbm-eyebrow">
                  DÉCISIONS
                </span>

                <h2>
                  À traiter.
                </h2>
              </div>

              <strong>
                {decisions.length}
              </strong>
            </div>

            {decisions.length === 0 ? (
              <div className="hbm-business-decision-empty">
                <strong>
                  Rien à trancher.
                </strong>

                <p>
                  Les décisions professionnelles qui demandent
                  ton attention apparaîtront ici.
                </p>
              </div>
            ) : (
              <div className="hbm-business-decisions">
                {decisions
                  .slice(0, 6)
                  .map((decision) => (
                    <button
                      key={decision.id}
                      type="button"
                      className="hbm-business-decision"
                      onClick={() =>
                        setActiveDecision(decision)
                      }
                    >
                      <span className="hbm-business-decision-dot" />

                      <div>
                        <strong>
                          {decision.question ||
                            'Décision à prendre'}
                        </strong>

                        <small>
                          {decision.projet_id
                            ? 'Décision · projet'
                            : decision.statut === 'reportee'
                              ? 'Décision reportée'
                              : 'Décision à trancher'}
                        </small>
                      </div>

                      <b>
                        Décider →
                      </b>
                    </button>
                  ))}
              </div>
            )}
          </section>

          {activeDecision && (
            <DecisionFlow
              user={user}
              decision={activeDecision}
              onClose={() =>
                setActiveDecision(null)
              }
              onDone={async () => {
                setActiveDecision(null)

                const refreshed =
                  await getDecisionsOuvertes(
                    user.id
                  )

                setDecisions(
                  (refreshed || [])
                    .filter(
                      (decision) =>
                        (decision.sphere || 'pro') === 'pro'
                    )
                    .sort(
                      (a, b) =>
                        String(
                          b.created_at || ''
                        ).localeCompare(
                          String(
                            a.created_at || ''
                          )
                        )
                    )
                )

                window.dispatchEvent(
                  new CustomEvent(
                    'hb:projets-updated'
                  )
                )
              }}
            />
          )}
        </>
      )}
    </section>
  )
}

function MobileProjects({ user, onOpenProject }) {
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('active')

  useEffect(() => {
    let active = true

    async function loadProjects() {
      try {
        const data = await getProjets(user.id)

        if (active) {
          setProjects(data || [])
        }
      } catch (error) {
        console.error('[HB+] Mobile projets :', error)
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadProjects()

    const refresh = () => {
      if (active) loadProjects()
    }

    window.addEventListener('focus', refresh)
    window.addEventListener('hb:projets-updated', refresh)

    return () => {
      active = false
      window.removeEventListener('focus', refresh)
      window.removeEventListener('hb:projets-updated', refresh)
    }
  }, [user.id])

  const activeProjects = useMemo(
    () =>
      projects.filter(
        (project) =>
          !project.archive &&
          !['terminé', 'terminée'].includes(
            String(project.statut || '').toLowerCase()
          )
      ),
    [projects]
  )

  const completedProjects = useMemo(
    () =>
      projects.filter(
        (project) =>
          !project.archive &&
          ['terminé', 'terminée'].includes(
            String(project.statut || '').toLowerCase()
          )
      ),
    [projects]
  )

  const displayedProjects =
    filter === 'completed'
      ? completedProjects
      : activeProjects

  return (
    <section className="hbm-screen">
      <header className="hbm-projects-header">
        <div>
          <span className="hbm-eyebrow">MES PROJETS</span>
          <h1>Ce qui avance.</h1>
          <p>
            Une vue simple de tes projets, sans bruit autour.
          </p>
        </div>
      </header>

      <div className="hbm-projects-summary">
        <div>
          <strong>{activeProjects.length}</strong>
          <span>actif{activeProjects.length > 1 ? 's' : ''}</span>
        </div>

        <div>
          <strong>{completedProjects.length}</strong>
          <span>terminé{completedProjects.length > 1 ? 's' : ''}</span>
        </div>
      </div>

      <div className="hbm-projects-tabs">
        <button
          type="button"
          className={filter === 'active' ? 'is-active' : ''}
          onClick={() => setFilter('active')}
        >
          Actifs
        </button>

        <button
          type="button"
          className={filter === 'completed' ? 'is-active' : ''}
          onClick={() => setFilter('completed')}
        >
          Terminés
        </button>
      </div>

      {loading ? (
        <div className="hbm-empty">
          <span className="hbm-loader" />
          <p>Je récupère tes projets…</p>
        </div>
      ) : displayedProjects.length === 0 ? (
        <div className="hbm-empty hbm-projects-empty">
          <div className="hbm-empty-mark">+</div>

          <h2>
            {filter === 'completed'
              ? 'Aucun projet terminé.'
              : 'Aucun projet actif.'}
          </h2>

          <p>
            {filter === 'completed'
              ? 'Ils apparaîtront ici une fois terminés.'
              : 'Tes prochains projets apparaîtront ici.'}
          </p>
        </div>
      ) : (
        <div className="hbm-projects-list">
          {displayedProjects.map((project) => {
            const progress = Math.max(
              0,
              Math.min(
                100,
                Number(project.progression || 0)
              )
            )

            const deadline =
              formatProjectDeadline(project.deadline)

            return (
              <button
                type="button"
                key={project.id}
                className="hbm-project-card"
                onClick={() => onOpenProject(project)}
              >
                <div className="hbm-project-card-top">
                  <div className="hbm-project-card-title">
                    <span className="hbm-project-emoji">
                      {project.emoji || '✦'}
                    </span>

                    <div>
                      <h2>{project.nom || 'Projet'}</h2>

                      <div className="hbm-project-meta">
                        <span>
                          {project.statut || 'En cours'}
                        </span>

                        {deadline && (
                          <>
                            <span className="hbm-project-meta-dot">
                              ·
                            </span>
                            <span>{deadline}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className="hbm-project-percent">
                    {progress}%
                  </span>
                </div>

                <div className="hbm-project-progress">
                  <span
                    style={{
                      width: `${progress}%`,
                    }}
                  />
                </div>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}


function MobileProjectDetail({
  user,
  project,
  onBack,
}) {
  const [actions, setActions] = useState([])
  const [steps, setSteps] = useState([])
  const [loadingProject, setLoadingProject] = useState(true)
  const [updatingActionId, setUpdatingActionId] = useState(null)

  useEffect(() => {
    let active = true

    async function loadProjectData() {
      if (!project?.id) {
        if (active) setLoadingProject(false)
        return
      }

      setLoadingProject(true)

      try {
        const [projectActions, projectSteps] =
          await Promise.all([
            getElementsProjet(project.id),
            getEtapesProjet(project.id),
          ])

        if (!active) return

        setActions(projectActions || [])
        setSteps(projectSteps || [])
      } catch (error) {
        console.error(
          '[HB+] Chargement détail projet mobile :',
          error
        )
      } finally {
        if (active) {
          setLoadingProject(false)
        }
      }
    }

    loadProjectData()

    const refresh = () => {
      if (active) loadProjectData()
    }

    window.addEventListener(
      'hb:projets-updated',
      refresh
    )

    window.addEventListener(
      'focus',
      refresh
    )

    return () => {
      active = false

      window.removeEventListener(
        'hb:projets-updated',
        refresh
      )

      window.removeEventListener(
        'focus',
        refresh
      )
    }
  }, [project?.id])

  function actionIsDone(action) {
    return (
      action?.traite === true ||
      action?.completee === true ||
      action?.statut === 'Terminée' ||
      action?.statut === 'Terminé'
    )
  }

  async function refreshProjectActions() {
    if (!project?.id) return

    const refreshed =
      await getElementsProjet(project.id)

    setActions(refreshed || [])
  }

  async function toggleProjectAction(action) {
    if (
      !action?.id ||
      !user?.id ||
      updatingActionId !== null
    ) {
      return
    }

    const done = actionIsDone(action)

    setUpdatingActionId(action.id)

    try {
      let result = null

      if (done) {
        /*
         * Même réactivation que sur le desktop :
         * - statut Active
         * - traite false
         * - sortie du TOP 3
         */
        result = await mettreAJourIdee(
          action.id,
          {
            statut: 'Active',
            traite: false,
            est_top3: false,
          }
        )
      } else {
        /*
         * Utilise la fonction centrale HB+ :
         * elle termine l'idée et synchronise
         * également sa présence éventuelle
         * dans le TOP 3.
         */
        result =
          await terminerIdeeAvecSynchronisationTop3(
            user.id,
            action.id,
            {
              raison_sortie:
                'Priorité terminée depuis le projet mobile - place libérée dans le TOP 3 actif.',
            }
          )
      }

      if (!result) {
        console.error(
          '[HB+] Toggle action projet mobile impossible.',
          action.id
        )
        return
      }

      await refreshProjectActions()

      window.dispatchEvent(
        new CustomEvent('hb:top3-updated')
      )

      window.dispatchEvent(
        new CustomEvent('hb:projets-updated')
      )
    } catch (error) {
      console.error(
        '[HB+] Erreur toggle action projet mobile :',
        error
      )
    } finally {
      setUpdatingActionId(null)
    }
  }

  if (!project) {
    return (
      <section className="hbm-screen">
        <button
          type="button"
          className="hbm-project-detail-back"
          onClick={onBack}
        >
          ← Projets
        </button>

        <div className="hbm-empty">
          <h2>Projet introuvable.</h2>
          <p>Retourne à la liste de tes projets.</p>
        </div>
      </section>
    )
  }

  const progress = Math.max(
    0,
    Math.min(
      100,
      Number(project.progression || 0)
    )
  )

  const deadline =
    formatProjectDeadline(project.deadline)

  const actionsWithoutStep =
    actions.filter((action) => !action.etape_id)

  const actionsByStep = new Map(
    steps.map((step) => [
      String(step.id),
      actions.filter(
        (action) =>
          String(action.etape_id || '') ===
          String(step.id)
      ),
    ])
  )

  return (
    <section className="hbm-screen hbm-project-detail">
      <header className="hbm-project-detail-header">
        <button
          type="button"
          className="hbm-project-detail-back"
          onClick={onBack}
        >
          <span aria-hidden="true">←</span>
          <span>Projets</span>
        </button>

        <div className="hbm-project-detail-kicker">
          <span className="hbm-project-emoji hbm-project-detail-emoji">
            {project.emoji || '✦'}
          </span>

          <span>
            {project.statut || 'En cours'}
          </span>
        </div>

        <h1>
          {project.nom || 'Projet'}
        </h1>

        {project.description && (
          <p className="hbm-project-detail-description">
            {project.description}
          </p>
        )}
      </header>

      <section className="hbm-project-detail-progress-card">
        <div className="hbm-project-detail-progress-head">
          <div>
            <span>PROGRESSION</span>
            <strong>{progress}%</strong>
          </div>

          {deadline && (
            <div className="hbm-project-detail-deadline">
              <span>ÉCHÉANCE</span>
              <strong>{deadline}</strong>
            </div>
          )}
        </div>

        <div className="hbm-project-progress hbm-project-detail-progress">
          <span
            style={{
              width: `${progress}%`,
            }}
          />
        </div>
      </section>

      {loadingProject ? (
        <div className="hbm-project-data-loading">
          <span className="hbm-loader" />
          <p>Je récupère ton projet…</p>
        </div>
      ) : (
        <>
          <section className="hbm-project-path">
            <div className="hbm-project-mobile-title">
              <div>
                <span className="hbm-eyebrow">
                  CHEMIN
                </span>
                <h2>Les étapes du projet.</h2>
              </div>

              <strong>
                {steps.length}
              </strong>
            </div>

            {steps.length === 0 ? (
              <div className="hbm-project-mobile-empty">
                <p>
                  Aucun chemin n’a encore été défini
                  pour ce projet.
                </p>
              </div>
            ) : (
              <div className="hbm-project-path-list">
                {steps.map((step, index) => {
                  const stepActions =
                    actionsByStep.get(
                      String(step.id)
                    ) || []

                  const normalizedStatus =
                    String(
                      step.statut || 'a_faire'
                    ).toLowerCase()

                  const done =
                    normalizedStatus === 'termine' ||
                    normalizedStatus === 'terminé' ||
                    normalizedStatus === 'terminee' ||
                    normalizedStatus === 'terminée'

                  return (
                    <article
                      key={step.id}
                      className={`hbm-project-step ${
                        done ? 'is-done' : ''
                      }`}
                    >
                      <div className="hbm-project-step-rail">
                        <span className="hbm-project-step-dot">
                          {done ? '✓' : index + 1}
                        </span>

                        {index < steps.length - 1 && (
                          <span className="hbm-project-step-line" />
                        )}
                      </div>

                      <div className="hbm-project-step-copy">
                        <div className="hbm-project-step-head">
                          <strong>
                            {step.titre || 'Étape'}
                          </strong>

                          {step.deadline && (
                            <time>
                              {formatProjectDeadline(
                                step.deadline
                              )}
                            </time>
                          )}
                        </div>

                        <small>
                          {stepActions.length
                            ? `${stepActions.length} action${
                                stepActions.length > 1
                                  ? 's'
                                  : ''
                              }`
                            : 'Aucune action'}
                        </small>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          <section className="hbm-project-actions">
            <div className="hbm-project-mobile-title">
              <div>
                <span className="hbm-eyebrow">
                  ACTIONS
                </span>
                <h2>Ce qui fait avancer.</h2>
              </div>

              <strong>
                {actions.length}
              </strong>
            </div>

            {actions.length === 0 ? (
              <div className="hbm-project-mobile-empty">
                <p>
                  Aucune action n’est encore liée
                  à ce projet.
                </p>
              </div>
            ) : (
              <div className="hbm-project-mobile-actions-list">
                {steps.map((step) => {
                  const stepActions =
                    actionsByStep.get(
                      String(step.id)
                    ) || []

                  if (!stepActions.length) {
                    return null
                  }

                  return (
                    <div
                      key={`actions-${step.id}`}
                      className="hbm-project-action-group"
                    >
                      <div className="hbm-project-action-group-label">
                        <span>
                          {step.titre || 'Étape'}
                        </span>

                        <small>
                          {stepActions.length}
                        </small>
                      </div>

                      {stepActions.map((action) => {
                        const done =
                          actionIsDone(action)

                        const updating =
                          updatingActionId === action.id

                        return (
                          <article
                            key={action.id}
                            className={`hbm-project-mobile-action ${
                              done ? 'is-done' : ''
                            }`}
                          >
                            <button
                              type="button"
                              className="hbm-project-mobile-action-check"
                              onClick={() =>
                                toggleProjectAction(action)
                              }
                              disabled={updating}
                              aria-label={
                                done
                                  ? 'Réactiver cette action'
                                  : 'Terminer cette action'
                              }
                            >
                              {updating
                                ? '…'
                                : done
                                  ? '✓'
                                  : ''}
                            </button>

                            <div className="hbm-project-mobile-action-copy">
                              <strong>
                                {action.texte ||
                                  action.titre ||
                                  'Action'}
                              </strong>

                              <small>
                                {done
                                  ? 'Terminée'
                                  : action.statut_projet ||
                                    action.statut ||
                                    'À faire'}
                              </small>
                            </div>

                            {action.deadline && (
                              <time>
                                {formatProjectDeadline(
                                  action.deadline
                                )}
                              </time>
                            )}
                          </article>
                        )
                      })}
                    </div>
                  )
                })}

                {actionsWithoutStep.length > 0 && (
                  <div className="hbm-project-action-group">
                    <div className="hbm-project-action-group-label">
                      <span>À ORGANISER</span>

                      <small>
                        {actionsWithoutStep.length}
                      </small>
                    </div>

                    {actionsWithoutStep.map((action) => {
                      const done =
                        actionIsDone(action)

                      const updating =
                        updatingActionId === action.id

                      return (
                        <article
                          key={action.id}
                          className={`hbm-project-mobile-action ${
                            done ? 'is-done' : ''
                          }`}
                        >
                          <button
                            type="button"
                            className="hbm-project-mobile-action-check"
                            onClick={() =>
                              toggleProjectAction(action)
                            }
                            disabled={updating}
                            aria-label={
                              done
                                ? 'Réactiver cette action'
                                : 'Terminer cette action'
                            }
                          >
                            {updating
                              ? '…'
                              : done
                                ? '✓'
                                : ''}
                          </button>

                          <div className="hbm-project-mobile-action-copy">
                            <strong>
                              {action.texte ||
                                action.titre ||
                                'Action'}
                            </strong>

                            <small>
                              {done
                                ? 'Terminée'
                                : 'À rattacher au chemin'}
                            </small>
                          </div>

                          {action.deadline && (
                            <time>
                              {formatProjectDeadline(
                                action.deadline
                              )}
                            </time>
                          )}
                        </article>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </section>
  )
}

function MobilePlanning({ user }) {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [weekOffset, setWeekOffset] = useState(0)
  const [selectedKey, setSelectedKey] =
    useState(() => dateKey(new Date()))

  const [editorOpen, setEditorOpen] =
    useState(false)

  const [editingEvent, setEditingEvent] =
    useState(null)

  const [saving, setSaving] =
    useState(false)

  const [form, setForm] =
    useState({
      titre: '',
      date: dateKey(new Date()),
      heure: '09:00',
      duree_minutes: 60,
      tag: 'HB+',
      notes: '',
    })

  const weekDays = useMemo(() => {
    const today = new Date()

    const mondayOffset =
      today.getDay() === 0
        ? -6
        : 1 - today.getDay()

    const monday = new Date(today)

    monday.setHours(0, 0, 0, 0)

    monday.setDate(
      monday.getDate() +
      mondayOffset +
      weekOffset * 7
    )

    return Array.from(
      { length: 7 },
      (_, index) => {
        const date = new Date(monday)
        date.setDate(
          monday.getDate() + index
        )
        return date
      }
    )
  }, [weekOffset])

  async function load() {
    try {
      const data =
        await getEvenements(user.id)

      setEvents(data || [])
    } catch (error) {
      console.error(
        '[HB+] Mobile planning :',
        error
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    async function initialLoad() {
      try {
        const data =
          await getEvenements(user.id)

        if (active) {
          setEvents(data || [])
        }
      } catch (error) {
        console.error(
          '[HB+] Mobile planning :',
          error
        )
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    initialLoad()

    const refresh = () => {
      if (active) {
        initialLoad()
      }
    }

    window.addEventListener(
      'focus',
      refresh
    )

    window.addEventListener(
      'hb:planning-updated',
      refresh
    )

    return () => {
      active = false

      window.removeEventListener(
        'focus',
        refresh
      )

      window.removeEventListener(
        'hb:planning-updated',
        refresh
      )
    }
  }, [user.id])
const selectedDate =
    weekDays.find(
      (date) =>
        dateKey(date) === selectedKey
    ) || weekDays[0]

  const dayEvents =
    events
      .filter(
        (event) =>
          event.date === selectedKey
      )
      .sort((a, b) =>
        String(
          a.heure || ''
        ).localeCompare(
          String(b.heure || '')
        )
      )

  const weekLabel = (() => {
    const first = weekDays[0]
    const last = weekDays[6]

    const firstMonth =
      first.toLocaleDateString(
        'fr-FR',
        { month: 'short' }
      )

    const lastMonth =
      last.toLocaleDateString(
        'fr-FR',
        { month: 'short' }
      )

    if (
      first.getMonth() ===
      last.getMonth()
    ) {
      return `${first.getDate()} – ${last.getDate()} ${lastMonth}`
    }

    return `${first.getDate()} ${firstMonth} – ${last.getDate()} ${lastMonth}`
  })()

  function ouvrirCreation() {
    setEditingEvent(null)

    setForm({
      titre: '',
      date:
        selectedKey ||
        dateKey(new Date()),
      heure: '09:00',
      duree_minutes: 60,
      tag: 'HB+',
      notes: '',
    })

    setEditorOpen(true)
  }

  function ouvrirModification(event) {
    setEditingEvent(event)

    setForm({
      titre:
        event.titre || '',
      date:
        event.date ||
        selectedKey ||
        dateKey(new Date()),
      heure:
        (event.heure || '09:00')
          .slice(0, 5),
      duree_minutes:
        Number(
          event.duree_minutes || 60
        ),
      tag:
        event.tag || 'HB+',
      notes:
        event.notes || '',
    })

    setEditorOpen(true)
  }

  function fermerEditor() {
    if (saving) return

    setEditorOpen(false)
    setEditingEvent(null)
  }

  function modifierChamp(
    champ,
    valeur
  ) {
    setForm((current) => ({
      ...current,
      [champ]: valeur,
    }))
  }

  async function enregistrerEvent() {
    if (
      !form.titre.trim() ||
      !form.date ||
      !form.heure ||
      saving
    ) {
      return
    }

    setSaving(true)

    const payload = {
      utilisateur_id:
        user.id,

      titre:
        form.titre.trim(),

      date:
        form.date,

      heure:
        form.heure,

      duree_minutes:
        Math.max(
          0,
          Number(
            form.duree_minutes || 0
          )
        ),

      tag:
        form.tag.trim() || 'HB+',

      notes:
        form.notes.trim(),
    }

    try {
      if (editingEvent?.id) {
        const modifications = {
          titre: payload.titre,
          date: payload.date,
          heure: payload.heure,
          duree_minutes: payload.duree_minutes,
          tag: payload.tag,
          notes: payload.notes,
        }

        await mettreAJourEvenement(
          editingEvent.id,
          modifications
        )
      } else {
        await creerEvenement(payload)
      }

      setSelectedKey(form.date)

      const eventDate =
        new Date(
          `${form.date}T12:00:00`
        )

      const today = new Date()

      const mondayOffset =
        today.getDay() === 0
          ? -6
          : 1 - today.getDay()

      const currentMonday =
        new Date(today)

      currentMonday.setHours(
        0, 0, 0, 0
      )

      currentMonday.setDate(
        currentMonday.getDate() +
        mondayOffset
      )

      const eventMonday =
        new Date(eventDate)

      const eventMondayOffset =
        eventMonday.getDay() === 0
          ? -6
          : 1 - eventMonday.getDay()

      eventMonday.setDate(
        eventMonday.getDate() +
        eventMondayOffset
      )

      eventMonday.setHours(
        0, 0, 0, 0
      )

      const diffWeeks =
        Math.round(
          (
            eventMonday -
            currentMonday
          ) /
          (
            7 *
            24 *
            60 *
            60 *
            1000
          )
        )

      setWeekOffset(diffWeeks)

      await load()

      window.dispatchEvent(
        new CustomEvent(
          'hb:planning-updated'
        )
      )

      setEditorOpen(false)
      setEditingEvent(null)
    } catch (error) {
      console.error(
        '[HB+] Enregistrement événement mobile :',
        error
      )
    } finally {
      setSaving(false)
    }
  }

  async function supprimerEvent() {
    if (
      !editingEvent?.id ||
      saving
    ) {
      return
    }

    const ok =
      window.confirm(
        'Supprimer cet événement ?'
      )

    if (!ok) return

    setSaving(true)

    try {
      await supprimerEvenement(
        editingEvent.id
      )

      await load()

      window.dispatchEvent(
        new CustomEvent(
          'hb:planning-updated'
        )
      )

      setEditorOpen(false)
      setEditingEvent(null)
    } catch (error) {
      console.error(
        '[HB+] Suppression événement mobile :',
        error
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="hbm-screen">
      <header className="hbm-header hbm-header-simple hbm-agenda-header">
        <div>
          <span className="hbm-eyebrow">
            Agenda
          </span>

          <h1>Ta semaine.</h1>
        </div>

        <button
          type="button"
          className="hbm-agenda-add"
          onClick={ouvrirCreation}
          aria-label="Ajouter un événement"
        >
          +
        </button>
      </header>

      <div className="hbm-week-nav">
        <button
          type="button"
          onClick={() =>
            setWeekOffset(
              (value) => value - 1
            )
          }
          aria-label="Semaine précédente"
        >
          ‹
        </button>

        <button
          type="button"
          className="hbm-week-label"
          onClick={() => {
            setWeekOffset(0)
            setSelectedKey(
              dateKey(new Date())
            )
          }}
        >
          {weekLabel}
        </button>

        <button
          type="button"
          onClick={() =>
            setWeekOffset(
              (value) => value + 1
            )
          }
          aria-label="Semaine suivante"
        >
          ›
        </button>
      </div>

      <div className="hbm-agenda-days">
        {weekDays.map((date) => {
          const key =
            dateKey(date)

          const active =
            key === selectedKey

          const today =
            key === dateKey(new Date())

          const count =
            events.filter(
              (event) =>
                event.date === key
            ).length

          return (
            <button
              type="button"
              key={key}
              className={[
                active
                  ? 'is-active'
                  : '',
                today
                  ? 'is-today'
                  : '',
              ].join(' ')}
              onClick={() =>
                setSelectedKey(key)
              }
            >
              <span>
                {date
                  .toLocaleDateString(
                    'fr-FR',
                    { weekday: 'short' }
                  )
                  .replace('.', '')}
              </span>

              <strong>
                {date.getDate()}
              </strong>

              {count > 0 && (
                <i>
                  {count}
                </i>
              )}
            </button>
          )
        })}
      </div>

      <div className="hbm-agenda-date-title">
        <div>
          <strong>
            {selectedDate
              .toLocaleDateString(
                'fr-FR',
                {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                }
              )}
          </strong>

          <span>
            {dayEvents.length === 0
              ? 'Aucun événement'
              : `${dayEvents.length} événement${
                  dayEvents.length > 1
                    ? 's'
                    : ''
                }`}
          </span>
        </div>

        <button
          type="button"
          onClick={ouvrirCreation}
        >
          Ajouter
        </button>
      </div>

      {loading ? (
        <div className="hbm-empty">
          <span className="hbm-loader" />
        </div>
      ) : dayEvents.length === 0 ? (
        <button
          type="button"
          className="hbm-agenda-empty"
          onClick={ouvrirCreation}
        >
          <span>+</span>
          <strong>
            Ajouter quelque chose
          </strong>
          <small>
            Rendez-vous, tâche planifiée,
            moment perso…
          </small>
        </button>
      ) : (
        <div className="hbm-timeline">
          {dayEvents.map(
            (event, index) => (
              <button
                type="button"
                className="hbm-event hbm-event-button"
                key={
                  event.id ||
                  `${event.titre}-${index}`
                }
                onClick={() =>
                  ouvrirModification(event)
                }
              >
                <time>
                  {(event.heure || '')
                    .slice(0, 5) ||
                    '-'}
                </time>

                <div className="hbm-event-axis">
                  <span />
                </div>

                <div className="hbm-event-card">
                  <span className="hbm-event-tag">
                    {event.tag || 'HB+'}
                  </span>

                  <h2>
                    {event.titre}
                  </h2>

                  {event.duree_minutes ? (
                    <p>
                      {event.duree_minutes} min
                    </p>
                  ) : null}

                  {event.notes ? (
                    <small>
                      {event.notes}
                    </small>
                  ) : null}
                </div>
              </button>
            )
          )}
        </div>
      )}

      {editorOpen && (
        <div
          className="hbm-event-editor-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              fermerEditor()
            }
          }}
        >
          <section
            className="hbm-event-editor"
            role="dialog"
            aria-modal="true"
            aria-label={
              editingEvent
                ? 'Modifier événement'
                : 'Ajouter événement'
            }
          >
            <div className="hbm-event-editor-handle" />

            <header>
              <div>
                <span className="hbm-eyebrow">
                  {editingEvent
                    ? 'Modifier'
                    : 'Nouvel événement'}
                </span>

                <h2>
                  {editingEvent
                    ? 'Ton événement.'
                    : 'Ajoute à ton agenda.'}
                </h2>
              </div>

              <button
                type="button"
                className="hbm-event-editor-close"
                onClick={fermerEditor}
                aria-label="Fermer"
              >
                ×
              </button>
            </header>

            <label className="hbm-event-field">
              <span>Titre</span>

              <input
                type="text"
                value={form.titre}
                placeholder="Ex. Rendez-vous client"
                autoFocus
                onChange={(event) =>
                  modifierChamp(
                    'titre',
                    event.target.value
                  )
                }
              />
            </label>

            <div className="hbm-event-field-row">
              <label className="hbm-event-field">
                <span>Date</span>

                <input
                  type="date"
                  value={form.date}
                  onChange={(event) =>
                    modifierChamp(
                      'date',
                      event.target.value
                    )
                  }
                />
              </label>

              <label className="hbm-event-field">
                <span>Heure</span>

                <input
                  type="time"
                  value={form.heure}
                  onChange={(event) =>
                    modifierChamp(
                      'heure',
                      event.target.value
                    )
                  }
                />
              </label>
            </div>

            <div className="hbm-event-field-row">
              <label className="hbm-event-field">
                <span>Durée</span>

                <select
                  value={
                    form.duree_minutes
                  }
                  onChange={(event) =>
                    modifierChamp(
                      'duree_minutes',
                      Number(
                        event.target.value
                      )
                    )
                  }
                >
                  <option value={15}>
                    15 min
                  </option>
                  <option value={30}>
                    30 min
                  </option>
                  <option value={45}>
                    45 min
                  </option>
                  <option value={60}>
                    1 h
                  </option>
                  <option value={90}>
                    1 h 30
                  </option>
                  <option value={120}>
                    2 h
                  </option>
                  <option value={180}>
                    3 h
                  </option>
                </select>
              </label>

              <label className="hbm-event-field">
                <span>Catégorie</span>

                <input
                  type="text"
                  value={form.tag}
                  placeholder="HB+"
                  onChange={(event) =>
                    modifierChamp(
                      'tag',
                      event.target.value
                    )
                  }
                />
              </label>
            </div>

            <label className="hbm-event-field">
              <span>Notes</span>

              <textarea
                rows={3}
                value={form.notes}
                placeholder="Un détail à retenir…"
                onChange={(event) =>
                  modifierChamp(
                    'notes',
                    event.target.value
                  )
                }
              />
            </label>

            <div className="hbm-event-editor-actions">
              {editingEvent && (
                <button
                  type="button"
                  className="is-delete"
                  disabled={saving}
                  onClick={supprimerEvent}
                >
                  Supprimer
                </button>
              )}

              <button
                type="button"
                className="is-save"
                disabled={
                  saving ||
                  !form.titre.trim()
                }
                onClick={enregistrerEvent}
              >
                {saving
                  ? 'Enregistrement…'
                  : editingEvent
                    ? 'Enregistrer'
                    : 'Ajouter'}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}


function MobileDecharge({ user, onNavigate }) {
  return (
    <DechargePage
      user={user}
      mobile
      onFinish={() =>
        onNavigate('home')
      }
      onNavigate={() => {}}
    />
  )
}

export default function MobileApp({
  user,
  onDeconnexion,
}) {
  const INACTIVITY_LIMIT = 24 * 60 * 60 * 1000
  const ACTIVITY_KEY = `hb:last-activity:${user?.id || 'anonymous'}`

  useEffect(() => {
    let lastWrite = 0

    const disconnect = async () => {
      localStorage.removeItem(ACTIVITY_KEY)
      await onDeconnexion?.()
    }

    const checkInactivity = () => {
      const stored = Number(localStorage.getItem(ACTIVITY_KEY))

      if (!stored) {
        localStorage.setItem(ACTIVITY_KEY, String(Date.now()))
        return
      }

      if (Date.now() - stored >= INACTIVITY_LIMIT) {
        disconnect()
      }
    }

    const markActivity = () => {
      const now = Date.now()

      // Evite d'écrire dans localStorage à chaque mouvement.
      if (now - lastWrite < 30000) return

      lastWrite = now
      localStorage.setItem(ACTIVITY_KEY, String(now))
    }

    checkInactivity()
    markActivity()

    const events = [
      'pointerdown',
      'keydown',
      'touchstart',
      'scroll',
    ]

    events.forEach((eventName) => {
      window.addEventListener(
        eventName,
        markActivity,
        { passive: true }
      )
    })

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity()
        markActivity()
      }
    }

    document.addEventListener(
      'visibilitychange',
      handleVisibility
    )

    window.addEventListener('focus', checkInactivity)

    const interval = window.setInterval(
      checkInactivity,
      60 * 1000
    )

    return () => {
      events.forEach((eventName) => {
        window.removeEventListener(
          eventName,
          markActivity
        )
      })

      document.removeEventListener(
        'visibilitychange',
        handleVisibility
      )

      window.removeEventListener(
        'focus',
        checkInactivity
      )

      window.clearInterval(interval)
    }
  }, [ACTIVITY_KEY, INACTIVITY_LIMIT, onDeconnexion])

  const [helpOpen, setHelpOpen] =
    useState(false)

  const [selectedProject, setSelectedProject] =
    useState(null)

  const [
    selectedProjectOrigin,
    setSelectedProjectOrigin,
  ] = useState('projects')

  function openProject(
    project,
    origin = 'projects'
  ) {
    setSelectedProject(project)
    setSelectedProjectOrigin(origin)
    setPage('project-detail')
    window.scrollTo(0, 0)
  }

  function closeProject() {
    setSelectedProject(null)

    setPage(
      selectedProjectOrigin === 'business'
        ? 'business'
        : 'projects'
    )

    setSelectedProjectOrigin('projects')
    window.scrollTo(0, 0)
  }

  const [page, setPage] = useState(() => {
    const params =
      new URLSearchParams(
        window.location.search
      )

    const requested =
      params.get('mobile')

    if (
      requested === 'decharge' ||
      requested === 'planning' ||
      requested === 'projects' ||
      requested === 'me' ||
      requested === 'home' ||
      requested === 'top3'
    ) {
      return requested === 'top3' ? 'home' : requested
    }

    return 'home'
  })

  return (
    <div className="hbm-app">
      <main className="hbm-main">
        {page === 'decharge' && (
          <MobileDecharge
            user={user}
            onNavigate={setPage}
          />
        )}

        {page === 'home' && (
          <MobileHome
            user={user}
            onNavigate={setPage}
          />
        )}

        {page === 'projects' && (
          <MobileProjects
            user={user}
            onOpenProject={openProject}
          />
        )}

        {page === 'project-detail' && (
          <MobileProjectDetail
            user={user}
            project={selectedProject}
            onBack={closeProject}
          />
        )}

        {page === 'planning' && (
          <MobilePlanning user={user} />
        )}

        {page === 'me' && (
          <MobileMe
            user={user}
            onOpenHelp={() =>
              setHelpOpen(true)
            }
            onOpenBusiness={() =>
              setPage('business')
            }
          />
        )}

        {page === 'business' && (
          <MobileBusiness
            user={user}
            onBack={() =>
              setPage('me')
            }
            onOpenProject={(project) =>
              openProject(
                project,
                'business'
              )
            }
          />
        )}
      </main>


      <MobileHelpPanel
        user={user}
        open={helpOpen}
        onClose={() =>
          setHelpOpen(false)
        }
        pageActuelle={
          page === 'decharge'
            ? 'Décharge mobile'
            : page === 'home'
              ? 'Accueil mobile'
              : page === 'projects'
                ? 'Projets mobile'
                : page === 'project-detail'
                  ? 'Projet mobile'
                  : page === 'me'
                    ? 'Mon espace mobile'
                    : page === 'business'
                      ? 'Mon entreprise mobile'
                      : 'Planning mobile'
        }
      />

      <nav className="hbm-nav" aria-label="Navigation mobile">
        <button
          type="button"
          className={page === 'home' ? 'is-active' : ''}
          onClick={() => setPage('home')}
        >
          <span className="hbm-nav-icon">
            <IconHome />
          </span>
          <span>Accueil</span>
        </button>

        <button
          type="button"
          className={page === 'decharge' ? 'is-active' : ''}
          onClick={() => setPage('decharge')}
        >
          <span className="hbm-nav-icon">
            <IconBrain />
          </span>
          <span>Décharge</span>
        </button>

        <button
          type="button"
          className={
            page === 'projects' ||
            page === 'project-detail'
              ? 'is-active'
              : ''
          }
          onClick={() => {
            setSelectedProject(null)
            setSelectedProjectOrigin('projects')
            setPage('projects')
          }}
        >
          <span className="hbm-nav-icon">
            <IconProjects />
          </span>
          <span>Projets</span>
        </button>

        <button
          type="button"
          className={page === 'planning' ? 'is-active' : ''}
          onClick={() => setPage('planning')}
        >
          <span className="hbm-nav-icon">
            <IconCalendar />
          </span>
          <span>Agenda</span>
        </button>

        <button
          type="button"
          className={
            page === 'me' ||
            page === 'business'
              ? 'is-active'
              : ''
          }
          onClick={() => setPage('me')}
        >
          <span className="hbm-nav-icon">
            <IconUser />
          </span>
          <span>Moi</span>
        </button>
      </nav>
    </div>
  )
}
