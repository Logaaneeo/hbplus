import { useEffect, useMemo, useState } from 'react'
import '../../styles/pages/mon-entreprise-v5.css'
import {
  scorePrioriteProjet,
} from '../../services/projectPriorityService.js'
import { getDecisionsOuvertes } from '../../services/hbplusIntelligence.js'
import DecisionFlow from '../decisions/DecisionFlow.jsx'
import HelpAssistantBubble from '../dashboard/HelpAssistantBubble.jsx'


const clamp = (n, min = 0, max = 100) => Math.max(min, Math.min(max, Number(n) || 0))
const labelProjet = (p) => p?.nom || p?.titre || p?.title || 'Projet'


function scoreProjet(project) {
  /*
   * Si ProjetsPage fournit déjà le score central,
   * on le consomme tel quel.
   *
   * Sinon on repasse par le même moteur central.
   */
  if (
    Number.isFinite(
      Number(project?.score)
    )
  ) {
    return Number(project.score)
  }

  return scorePrioriteProjet(
    project,
    Number(project?.nbIdees || 0)
  )
}



function GoalBand({
  projets = [],
  onOpenProject,
}) {
  const [projetsOpen, setProjetsOpen] = useState(false)

  const top3 = projets.slice(0, 3)

  function ouvrirProjet(projet) {
    setProjetsOpen(false)
    onOpenProject?.(projet)
  }

  return (
    <>
      <section
        className="me5-goal-band me5-top3-band"
        aria-label="Top 3 des projets"
      >
        <div className="me5-top3-band-head">

          <div>
            <span className="me5-kicker">
              PRIORITÉS
            </span>

            <h2 className="hb-type-t3">
              TOP 3 projets
            </h2>
          </div>

          <p>
            Les projets qui méritent ton attention maintenant.
          </p>

          <button
            type="button"
            className="me5-top3-see-all"
            onClick={() => setProjetsOpen(true)}
          >
            Voir les projets
            <span>→</span>
          </button>

        </div>

        <div className="me5-top3-band-list">

          {top3.length ? (
            top3.map((projet, index) => {

              const progression = clamp(
                projet?.progression ||
                projet?.progress
              )

              const score = scoreProjet(projet)

              return (
                <button
                  type="button"
                  className="me5-top3-band-project"
                  key={projet.id || index}
                  onClick={() => ouvrirProjet(projet)}
                >
                  <span className="me5-top3-band-rank">
                    0{index + 1}
                  </span>

                  <div className="me5-top3-band-project-main">

                    <strong>
                      {labelProjet(projet)}
                    </strong>

                    <div className="me5-top3-band-progress">
                      <i>
                        <b
                          style={{
                            width: `${progression}%`,
                          }}
                        />
                      </i>

                      <span>
                        {progression}%
                      </span>
                    </div>

                  </div>

                  <div className="me5-top3-band-score">
                    <strong>
                      {score.toFixed(1)}
                    </strong>

                    <small>
                      score
                    </small>
                  </div>

                  <span className="me5-top3-band-arrow">
                    →
                  </span>
                </button>
              )
            })
          ) : (
            <div className="me5-top3-band-empty">
              <strong>
                Aucun projet prioritaire.
              </strong>

              <span>
                Tes trois projets prioritaires apparaîtront ici.
              </span>
            </div>
          )}

        </div>
      </section>


      {projetsOpen && (
        <div
          className="me5-project-list-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setProjetsOpen(false)
            }
          }}
        >
          <section
            className="me5-project-list-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Mes projets"
          >

            <header className="me5-project-list-header">

              <div>
                <span className="me5-kicker">
                  MON ENTREPRISE
                </span>

                <h2 className="hb-type-t3">
                  Mes projets
                </h2>

                <p>
                  {projets.length} projet
                  {projets.length > 1 ? 's' : ''} actif
                  {projets.length > 1 ? 's' : ''}
                </p>
              </div>

              <button
                type="button"
                className="me5-project-list-close"
                onClick={() => setProjetsOpen(false)}
                aria-label="Fermer"
              >
                ×
              </button>

            </header>


            <div className="me5-project-list-content">

              {projets.length ? (
                projets.map((projet, index) => {

                  const progression = clamp(
                    projet?.progression ||
                    projet?.progress
                  )

                  const score = scoreProjet(projet)

                  return (
                    <button
                      type="button"
                      className="me5-project-list-row"
                      key={projet.id || index}
                      onClick={() => ouvrirProjet(projet)}
                    >

                      <span className="me5-project-list-number">
                        {String(index + 1).padStart(2, '0')}
                      </span>

                      <div className="me5-project-list-main">

                        <div className="me5-project-list-title">
                          <strong>
                            {labelProjet(projet)}
                          </strong>

                          <span>
                            {projet?.statut || 'Actif'}
                          </span>
                        </div>

                        <div className="me5-project-list-progress">
                          <i>
                            <b
                              style={{
                                width: `${progression}%`,
                              }}
                            />
                          </i>

                          <small>
                            {progression}%
                          </small>
                        </div>

                      </div>

                      <div className="me5-project-list-score">
                        <strong>
                          {score.toFixed(1)}
                        </strong>

                        <small>
                          score
                        </small>
                      </div>

                      <span className="me5-project-list-arrow">
                        →
                      </span>

                    </button>
                  )
                })
              ) : (
                <div className="me5-project-list-empty">
                  Aucun projet actif.
                </div>
              )}

            </div>

          </section>
        </div>
      )}
    </>
  )
}


function OverviewPanel({
  projets = [],
}) {
  const projetsActifs =
    projets.filter(
      (projet) =>
        !projet?.archive &&
        !['terminé', 'terminée'].includes(
          String(projet?.statut || '').toLowerCase()
        )
    )

  const top3 =
    projetsActifs.slice(0, 3)

  const projetsEnAttente =
    projetsActifs.filter((projet) => {
      const statut =
        String(projet?.statut || '')
          .toLowerCase()

      return (
        statut.includes('attente') ||
        statut.includes('bloqué') ||
        statut.includes('bloquee') ||
        statut.includes('bloquée')
      )
    })

  const maintenant = new Date()

  const projetsEcheanceProche =
    projetsActifs.filter((projet) => {
      const value =
        projet?.deadline ||
        projet?.echeance

      if (!value) return false

      const deadline = new Date(value)

      if (Number.isNaN(deadline.getTime())) {
        return false
      }

      const jours =
        Math.ceil(
          (
            deadline.getTime() -
            maintenant.getTime()
          ) /
          (1000 * 60 * 60 * 24)
        )

      return jours >= 0 && jours <= 7
    })


  /* ==========================================================
     ACTIVITÉ DES 5 DERNIERS JOURS

     On utilise updated_at lorsqu'il existe.
     Sinon created_at.
     ========================================================== */

  const joursActivite =
    Array.from(
      { length: 5 },
      (_, index) => {
        const date = new Date()

        date.setHours(0, 0, 0, 0)

        date.setDate(
          date.getDate() - (4 - index)
        )

        const lendemain =
          new Date(date)

        lendemain.setDate(
          lendemain.getDate() + 1
        )

        const activite =
          projetsActifs.some((projet) => {
            const raw =
              projet?.updated_at ||
              projet?.created_at

            if (!raw) return false

            const d = new Date(raw)

            return (
              !Number.isNaN(d.getTime()) &&
              d >= date &&
              d < lendemain
            )
          })

        return {
          date,
          activite,
        }
      }
    )

  const joursAvecActivite =
    joursActivite.filter(
      (jour) => jour.activite
    ).length

  const nomsJours = [
    'D',
    'L',
    'M',
    'M',
    'J',
    'V',
    'S',
  ]


  const message =
    projetsActifs.length === 0
      ? 'Ton entreprise est prête pour son premier projet.'
      : projetsEnAttente.length > 0
        ? `${projetsEnAttente.length} sujet${projetsEnAttente.length > 1 ? 's' : ''} mérite${projetsEnAttente.length > 1 ? 'nt' : ''} ton attention.`
        : joursAvecActivite >= 3
          ? 'Ton entreprise est en mouvement cette semaine.'
          : joursAvecActivite > 0
            ? 'Le mouvement est lancé. Continue à faire avancer l’essentiel.'
            : 'Peu de mouvement récent. Ton TOP 3 te donne le prochain cap.'


  return (
    <section className="me5-panel me5-overview-radar">

      {/* ==============================================
          HEADER
          ============================================== */}

      <div className="me5-panel-head">

        <div>
          <span className="me5-kicker">
            MON ENTREPRISE
          </span>

          <h2 className="hb-type-t3">
            En un coup d’œil
          </h2>
        </div>

        <span
          className="me5-radar-live"
          aria-hidden="true"
        >
          <i />
        </span>

      </div>


      {/* ==============================================
          PREMIÈRE LIGNE
          ============================================== */}

      <div className="me5-radar-primary">

        <div className="me5-radar-project-count">

          <span>
            PROJETS
          </span>

          <strong>
            {String(projetsActifs.length)
              .padStart(2, '0')}
          </strong>

          <small>
            actifs
          </small>

        </div>


        <div className="me5-radar-priority">

          <span>
            PRIORITÉS
          </span>

          <div className="me5-radar-priority-dots">

            {[0, 1, 2].map((index) => (
              <i
                key={index}
                className={
                  index < top3.length
                    ? 'is-active'
                    : ''
                }
              />
            ))}

          </div>

          <small>
            TOP 3
          </small>

        </div>

      </div>


      {/* ==============================================
          SIGNAUX
          ============================================== */}

      <div className="me5-radar-signals">

        <div
          className={`me5-radar-signal ${
            projetsEnAttente.length
              ? 'is-warning'
              : 'is-clear'
          }`}
        >

          <div className="me5-radar-signal-icon">
            <span>Ⅱ</span>
          </div>

          <div>
            <small>
              EN ATTENTE
            </small>

            <strong>
              {projetsEnAttente.length
                ? `${projetsEnAttente.length} sujet${projetsEnAttente.length > 1 ? 's' : ''}`
                : 'Rien à signaler'}
            </strong>
          </div>

        </div>


        <div
          className={`me5-radar-signal ${
            projetsEcheanceProche.length
              ? 'is-deadline'
              : 'is-clear'
          }`}
        >

          <div className="me5-radar-signal-icon">
            <span>◷</span>
          </div>

          <div>
            <small>
              ÉCHÉANCE PROCHE
            </small>

            <strong>
              {projetsEcheanceProche.length
                ? `${projetsEcheanceProche.length} cette semaine`
                : 'Aucune urgence'}
            </strong>
          </div>

        </div>

      </div>


      {/* ==============================================
          RYTHME
          ============================================== */}

      <div className="me5-radar-rhythm">

        <div className="me5-radar-rhythm-head">

          <span>
            RYTHME · 5 DERNIERS JOURS
          </span>

          <small>
            {joursAvecActivite}/5
          </small>

        </div>


        <div className="me5-radar-days">

          {joursActivite.map(
            (jour, index) => (

              <div
                className="me5-radar-day"
                key={index}
              >

                <span>
                  {nomsJours[
                    jour.date.getDay()
                  ]}
                </span>

                <div
                  className={
                    jour.activite
                      ? 'is-active'
                      : ''
                  }
                >
                  <i />
                </div>

              </div>
            )
          )}

          <span
            className="me5-radar-day-line"
            aria-hidden="true"
          />

        </div>

      </div>


      {/* ==============================================
          SYNTHÈSE
          ============================================== */}

      <div className="me5-radar-summary">

        <span className="me5-radar-summary-dot" />

        <div>

          <small>
            SITUATION
          </small>

          <strong>
            {message}
          </strong>

        </div>

      </div>

    </section>
  )
}


function EmailsPanel({
  user,
}) {
  const [decisions, setDecisions] =
    useState([])

  const [decisionActive, setDecisionActive] =
    useState(null)

  async function chargerDecisions() {
    if (!user?.id) {
      setDecisions([])
      return
    }

    const data =
      await getDecisionsOuvertes(user.id)

    // Mon Entreprise ne montre que les décisions professionnelles.
    setDecisions(
      (data || []).filter(
        (decision) =>
          (decision.sphere || 'pro') === 'pro'
      )
    )
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      chargerDecisions()
    }, 0)

    return () => clearTimeout(timer)
    // chargerDecisions dépend uniquement de user?.id ici.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  const items = [...decisions].sort(
    (a, b) =>
      String(b.created_at || '').localeCompare(
        String(a.created_at || '')
      )
  )

  return (
    <>
      <section className="me5-panel me5-list-panel">
        <div className="me5-panel-head">
          <div>
            <span className="me5-kicker">
              DÉCISIONS
            </span>

            <h2 className="hb-type-t3">À traiter</h2>
          </div>

          <span className="me5-count">
            {items.length}
          </span>
        </div>

        <div className="me5-list">
          {items.length ? (
            items
              .slice(0, 6)
              .map((item, index) => {
                return (
                  <button
                    type="button"
                    className="me5-list-row"
                    key={item.id || index}

                    onClick={() => {
                      setDecisionActive(item)
                    }}
                  >
                    <span
                      className="me5-status-dot is-live" 
                    />

                    <div>
                      <strong>
                        {item.question ||
                          'Décision à prendre'}
                      </strong>

                      <small>
                        {item.projet_id
                          ? 'Décision · projet'
                          : (
                              item.statut === 'reportee'
                                ? 'Décision reportée'
                                : 'Décision à trancher'
                            )}
                      </small>
                    </div>

                    <b>
                      Décider →
                    </b>
                  </button>
                )
              })
          ) : (
            <div className="me5-empty">
              <strong>
                Rien à traiter.
              </strong>

              <small>
                Les décisions professionnelles qui demandent ton attention apparaîtront ici.
              </small>
            </div>
          )}
        </div>

        <button
          type="button"
          className="me5-bottom-action"
        >
          {decisions.length
            ? `${decisions.length} décision${
                decisions.length > 1 ? 's' : ''
              } ouverte${
                decisions.length > 1 ? 's' : ''
              }`
            : 'Aucune décision en attente'}
        </button>
      </section>

      {decisionActive && (
        <DecisionFlow
          user={user}
          decision={decisionActive}

          onClose={() =>
            setDecisionActive(null)
          }

          onDone={async () => {
            setDecisionActive(null)
            await chargerDecisions()
          }}
        />
      )}
    </>
  )
}




function VisionPlaceholder() {
  return (
    <section
      className="me5-panel me5-vision-placeholder"
      aria-label="Ma vision"
    >
      <div className="me5-panel-head">

        <div>
          <span className="me5-kicker">
            DIRECTION
          </span>

          <h2 className="hb-type-t3">
            Ma vision
          </h2>
        </div>

        <span
          className="me5-vision-placeholder-icon"
          aria-hidden="true"
        >
          ✦
        </span>

      </div>

      <div className="me5-vision-placeholder-body">

        <span className="me5-vision-placeholder-status">
          Bientôt
        </span>

        <strong>
          Construis la vision de ton entreprise.
        </strong>

        <p>
          Objectifs, direction et vision long terme
          seront réunis ici.
        </p>

      </div>

      <div className="me5-vision-placeholder-footer">
        En cours de développement
      </div>

    </section>
  )
}


export default function MonEntreprisePage({
  user,
  entreprise = {},
  projets = [],
  onOpenProject,
  onCreateProject,
}) {

  const actifs = useMemo(
    () =>
      projets
        .filter(
          (p) =>
            !p.archive &&
            !['terminé', 'terminée'].includes(
              String(p.statut || '').toLowerCase()
            )
        )
        .sort((a, b) => scoreProjet(b) - scoreProjet(a)),
    [projets]
  )

  const avgProgress = actifs.length
    ? Math.round(
        actifs.reduce(
          (sum, p) => sum + clamp(p.progression || p.progress),
          0
        ) / actifs.length
      )
    : 0

  return (
    <main className="me5-page">
      <div className="me5-shell">

        <header className="me5-hero">
          <div className="me5-hero-left">
            <span className="me5-kicker">MON ENTREPRISE</span>

            <h1 className="hb-type-t2">
              {entreprise?.nom ||
                entreprise?.raison_sociale ||
                'Mon entreprise'}
            </h1>


            <p>
              Pilote ton entreprise,
              <br />
              garde le cap et fais avancer
              <br />
              ce qui compte vraiment.
            </p>
          </div>

          <div className="me5-hero-right">
            <button
              type="button"
              className="me5-new-project"
              onClick={onCreateProject}
            >
              ＋ Nouveau projet
            </button>

            <div className="me5-stat-grid">
              <div>
                <strong>{actifs.length}</strong>
                <small>Projets actifs</small>
              </div>

              <div>
                <strong>{actifs.filter((p) => scoreProjet(p) >= 8).length}</strong>
                <small>À pousser</small>
              </div>

              <div>
                <strong>{avgProgress}%</strong>
                <small>Avancement moyen</small>
              </div>
            </div>
          </div>
        </header>

        <GoalBand
          projets={actifs}
          onOpenProject={onOpenProject}
        />

        <section className="me5-main-grid">
          <OverviewPanel
            projets={actifs}
          />

          <EmailsPanel
            user={user}
          />

          <VisionPlaceholder />
        </section>

      </div>
          <HelpAssistantBubble
        user={user}
        pageActuelle="Mon Entreprise"
      />

</main>
  )
}
