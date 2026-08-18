import { useEffect, useMemo, useState } from 'react'
import '../../styles/pages/mon-entreprise-v5.css'
import {
  scorePrioriteProjet,
} from '../../services/projectPriorityService.js'
import { getDecisionsOuvertes } from '../../services/hbplusIntelligence.js'
import DecisionFlow from '../decisions/DecisionFlow.jsx'
import {
  creerObjectifEntreprise,
  mettreAJourObjectifEntreprise,
  supprimerObjectifEntreprise,
} from '../../db.js'

const clamp = (n, min = 0, max = 100) => Math.max(min, Math.min(max, Number(n) || 0))
const labelProjet = (p) => p?.nom || p?.titre || p?.title || 'Projet'

function formatDate(value) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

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

function LegalModal({ entreprise, onClose }) {
  const infos = [
    ['Raison sociale', entreprise?.raison_sociale || entreprise?.nom || 'À renseigner'],
    ['SIREN', entreprise?.siren || 'À connecter'],
    ['SIRET', entreprise?.siret || 'À connecter'],
    ['Forme juridique', entreprise?.forme_juridique || 'À connecter'],
    ['Adresse du siège', entreprise?.adresse || 'À connecter'],
    ['Code APE / NAF', entreprise?.ape || entreprise?.naf || 'À connecter'],
    ['TVA intracommunautaire', entreprise?.tva || 'À connecter'],
    ['Capital social', entreprise?.capital || 'À connecter'],
  ]

  return (
    <div className="me5-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="me5-modal" role="dialog" aria-modal="true">
        <button type="button" className="me5-modal-close" onClick={onClose}>×</button>
        <span className="me5-kicker">MES INFOS</span>
        <h2>{entreprise?.nom || 'Mon entreprise'}</h2>
        <p>Informations légales et administratives de l’entreprise.</p>

        <div className="me5-legal-grid">
          {infos.map(([label, value]) => (
            <div key={label}>
              <small>{label}</small>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function GoalBand({ objectifs = [], onOpenGoals }) {
  const principal =
    objectifs.find((o) => o.principal || o.type === 'principal') ||
    objectifs[0] ||
    null

  const sousObjectifs = principal
    ? objectifs.filter((o) => o.id !== principal.id).slice(0, 3)
    : objectifs.slice(1, 4)

  const progression = clamp(principal?.progression)

  const fallbacks = [
    { titre: 'Sous-objectif 1', progression: 0 },
    { titre: 'Sous-objectif 2', progression: 0 },
    { titre: 'Sous-objectif 3', progression: 0 },
  ]

  const rows = sousObjectifs.length ? sousObjectifs : fallbacks

  return (
    <section className="me5-goal-band">
      <div className="me5-goal-main">
        <div>
          <span className="me5-kicker">OBJECTIF PRINCIPAL</span>
          <h2>
            {principal?.titre ||
              principal?.nom ||
              principal?.texte ||
              'Définir l’objectif principal de l’entreprise'}
          </h2>
          {principal?.deadline && (
            <small>Échéance · {formatDate(principal.deadline)}</small>
          )}
        </div>

        <button type="button" className="me5-goal-main-progress" onClick={onOpenGoals}>
          <strong>{progression}%</strong>
          <span>atteint</span>
        </button>
      </div>

      <div className="me5-subgoals">
        {rows.slice(0, 3).map((goal, index) => {
          const p = clamp(goal?.progression)

          return (
            <button type="button" className="me5-subgoal" key={goal.id || index} onClick={onOpenGoals}>
              <span className="me5-subgoal-index">0{index + 1}</span>

              <strong>
                {goal?.titre ||
                  goal?.nom ||
                  goal?.texte ||
                  `Sous-objectif ${index + 1}`}
              </strong>

              <div className="me5-subgoal-progress">
                <i><b style={{ width: `${p}%` }} /></i>
                <span>{p}%</span>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function ProjectCarousel({ projets = [], onOpenProject, onCreateProject }) {
  const [index, setIndex] = useState(0)

  if (!projets.length) {
    return (
      <section className="me5-panel me5-project-panel">
        <div className="me5-panel-head">
          <div>
            <span className="me5-kicker">PILOTAGE</span>
            <h2>Sur quoi avancer maintenant ?</h2>
          </div>
        </div>

        <button type="button" className="me5-project-empty" onClick={onCreateProject}>
          <span>+</span>
          <strong>Créer ton premier projet</strong>
          <small>Pose le prochain sujet à faire avancer.</small>
        </button>
      </section>
    )
  }

  const projet = projets[Math.min(index, projets.length - 1)]
  const score = scoreProjet(projet)
  const progression = clamp(projet?.progression || projet?.progress)

  const prev = (e) => {
    e.stopPropagation()
    setIndex((i) => (i - 1 + projets.length) % projets.length)
  }

  const next = (e) => {
    e.stopPropagation()
    setIndex((i) => (i + 1) % projets.length)
  }

  return (
    <section className="me5-panel me5-project-panel">
      <div className="me5-panel-head">
        <div>
          <span className="me5-kicker">PILOTAGE</span>
          <h2>Sur quoi avancer maintenant ?</h2>
        </div>

        <small>Un projet à la fois.</small>
      </div>

      <div className="me5-project-carousel">
        {projets.length > 1 && (
          <button type="button" className="me5-arrow me5-arrow-left" onClick={prev}>‹</button>
        )}

        <button
          type="button"
          className="me5-project-card"
          onClick={() => onOpenProject?.(projet)}
        >
          <div className="me5-project-top">
            <span className="me5-project-number">0{index + 1}</span>
            <span className="me5-score">
              <strong>{score.toFixed(1)}</strong>
              <small>Score</small>
            </span>
          </div>

          <div className="me5-project-copy">
            <span>PROJET PRIORITAIRE</span>
            <h3>{labelProjet(projet)}</h3>
            <p>
              {score >= 8
                ? 'À pousser maintenant'
                : score >= 6
                  ? 'À faire avancer'
                  : score >= 4
                    ? 'À surveiller'
                    : 'Peut attendre'}
            </p>
          </div>

          <div className="me5-project-meta">
            <span>{projet?.statut || 'Actif'}</span>
            <span>{formatDate(projet?.deadline || projet?.echeance) || 'Sans échéance'}</span>
          </div>

          <div className="me5-project-progress">
            <i><b style={{ width: `${progression}%` }} /></i>
            <strong>{progression}%</strong>
          </div>

          <div className="me5-project-action">Faire avancer →</div>
        </button>

        {projets.length > 1 && (
          <button type="button" className="me5-arrow me5-arrow-right" onClick={next}>›</button>
        )}
      </div>

      <div className="me5-pagination">
        <span>{index + 1}</span><i>/</i><span>{projets.length}</span>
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
    chargerDecisions()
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

            <h2>À traiter</h2>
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

function ContactActions({ contact }) {
  const email = contact?.email || contact?.mail || ''
  const telephone = contact?.telephone || contact?.phone || ''

  function stop(event) {
    event.stopPropagation()
  }

  return (
    <div className="me5-contact-actions" onClick={stop}>
      {email && (
        <a href={`mailto:${email}`} aria-label={`Envoyer un email à ${contact?.nom || contact?.prenom || 'ce contact'}`}>
          ✉
        </a>
      )}

      {telephone && (
        <a href={`tel:${telephone}`} aria-label={`Appeler ${contact?.nom || contact?.prenom || 'ce contact'}`}>
          ☎
        </a>
      )}
    </div>
  )
}

function ContactsPanel({ contacts = [], onOpenContact }) {
  return (
    <section className="me5-panel me5-list-panel">
      <div className="me5-panel-head">
        <div>
          <span className="me5-kicker">CONTACTS</span>
          <h2>Mon réseau</h2>
        </div>

        <span className="me5-count">{contacts.length}</span>
      </div>

      <div className="me5-list me5-contact-list">
        {contacts.length ? (
          contacts.slice(0, 6).map((contact, index) => (
            <button
              type="button"
              className="me5-list-row me5-contact-row"
              key={contact.id || index}
              onClick={() => onOpenContact?.(contact)}
            >
              <span className="me5-avatar">
                {(contact?.prenom?.[0] || contact?.nom?.[0] || 'C').toUpperCase()}
              </span>

              <div>
                <strong>
                  {[contact?.prenom, contact?.nom].filter(Boolean).join(' ') ||
                    contact?.entreprise ||
                    'Contact'}
                </strong>

                <small>
                  {contact?.role ||
                    contact?.fonction ||
                    contact?.entreprise ||
                    contact?.email ||
                    'Contact professionnel'}
                </small>
              </div>

              <ContactActions contact={contact} />
            </button>
          ))
        ) : (
          <div className="me5-empty">
            <strong>Aucun contact chargé.</strong>
            <small>Les contacts enregistrés dans HB+ apparaîtront ici.</small>
          </div>
        )}
      </div>

      <button type="button" className="me5-bottom-action">
        Voir tous les contacts →
      </button>
    </section>
  )
}


function GoalsModal({
  user,
  objectifs = [],
  saving = false,
  onSaving,
  onClose,
  onSaved,
}) {
  const principal =
    objectifs.find((o) => o.principal) ||
    objectifs[0] ||
    null

  const sousObjectifs =
    principal
      ? objectifs
          .filter((o) => o.id !== principal.id)
          .slice(0, 3)
      : []

  const [principalForm, setPrincipalForm] = useState({
    id: principal?.id || null,
    titre: principal?.titre || '',
    deadline: principal?.deadline || '',
    progression: Number(principal?.progression || 0),
  })

  const [sousForms, setSousForms] = useState(
    [0, 1, 2].map((index) => {
      const item = sousObjectifs[index]

      return {
        id: item?.id || null,
        titre: item?.titre || '',
        progression: Number(item?.progression || 0),
        ordre: index + 1,
      }
    })
  )

  async function sauvegarder() {
    if (!user?.id || saving) return

    onSaving?.(true)

    try {
      let principalId = principalForm.id

      const principalPayload = {
        utilisateur_id: user.id,
        titre: principalForm.titre.trim(),
        principal: true,
        parent_id: null,
        progression: Math.max(
          0,
          Math.min(100, Number(principalForm.progression) || 0)
        ),
        deadline: principalForm.deadline || null,
        statut: 'actif',
        ordre: 0,
      }

      if (principalId) {
        await mettreAJourObjectifEntreprise(
          principalId,
          principalPayload
        )
      } else if (principalPayload.titre) {
        const cree =
          await creerObjectifEntreprise(
            principalPayload
          )

        principalId = cree?.id || null
      }

      for (const item of sousForms) {
        const titre = item.titre.trim()

        if (!titre) {
          if (item.id) {
            await supprimerObjectifEntreprise(item.id)
          }
          continue
        }

        const payload = {
          utilisateur_id: user.id,
          titre,
          principal: false,
          parent_id: principalId,
          progression: Math.max(
            0,
            Math.min(100, Number(item.progression) || 0)
          ),
          deadline: null,
          statut: 'actif',
          ordre: item.ordre,
        }

        if (item.id) {
          await mettreAJourObjectifEntreprise(
            item.id,
            payload
          )
        } else {
          await creerObjectifEntreprise(payload)
        }
      }

      await onSaved?.()
      onClose?.()
    } catch (error) {
      console.error(
        '[HB+] Sauvegarde objectifs entreprise :',
        error
      )
    } finally {
      onSaving?.(false)
    }
  }

  return (
    <div
      className="me5-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose?.()
        }
      }}
    >
      <section
        className="me5-modal"
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          className="me5-modal-close"
          onClick={onClose}
        >
          ×
        </button>

        <span className="me5-kicker">
          OBJECTIFS
        </span>

        <h2>
          Le cap de ton entreprise
        </h2>

        <p>
          Définis un objectif principal et jusqu’à
          trois étapes pour y arriver.
        </p>

        <div className="me5-goals-editor">
          <div className="me5-goal-editor-block">
            <strong>
              Objectif principal
            </strong>

            <input
              className="me5-goal-input"
              value={principalForm.titre}
              onChange={(event) =>
                setPrincipalForm((current) => ({
                  ...current,
                  titre: event.target.value,
                }))
              }
              placeholder="Ex : Atteindre 100 clientes"
            />

            <div className="me5-goal-editor-row">
              <input
                className="me5-goal-input"
                type="date"
                value={principalForm.deadline}
                onChange={(event) =>
                  setPrincipalForm((current) => ({
                    ...current,
                    deadline: event.target.value,
                  }))
                }
              />

              <input
                className="me5-goal-input"
                type="number"
                min="0"
                max="100"
                value={principalForm.progression}
                onChange={(event) =>
                  setPrincipalForm((current) => ({
                    ...current,
                    progression: event.target.value,
                  }))
                }
                placeholder="%"
              />
            </div>
          </div>

          {[0, 1, 2].map((index) => {
            const item = sousForms[index]

            return (
              <div
                key={index}
                className="me5-goal-editor-block"
              >
                <strong>
                  Sous-objectif {index + 1}
                </strong>

                <input
                  className="me5-goal-input"
                  value={item.titre}
                  onChange={(event) =>
                    setSousForms((current) =>
                      current.map((goal, i) =>
                        i === index
                          ? {
                              ...goal,
                              titre:
                                event.target.value,
                            }
                          : goal
                      )
                    )
                  }
                  placeholder={`Sous-objectif ${index + 1}`}
                />

                <input
                  className="me5-goal-input"
                  type="number"
                  min="0"
                  max="100"
                  value={item.progression}
                  onChange={(event) =>
                    setSousForms((current) =>
                      current.map((goal, i) =>
                        i === index
                          ? {
                              ...goal,
                              progression:
                                event.target.value,
                            }
                          : goal
                      )
                    )
                  }
                  placeholder="Progression %"
                />
              </div>
            )
          })}
        </div>

        <div className="me5-modal-actions">
          <button
            type="button"
            className="me5-bottom-action"
            onClick={onClose}
            disabled={saving}
          >
            Annuler
          </button>

          <button
            type="button"
            className="me5-new-project"
            onClick={sauvegarder}
            disabled={
              saving ||
              !principalForm.titre.trim()
            }
          >
            {saving
              ? 'Enregistrement…'
              : 'Enregistrer'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default function MonEntreprisePage({
  user,
  entreprise = {},
  projets = [],
  objectifs = [],
  contacts = [],
  onOpenProject,
  onCreateProject,
  onOpenGoals,
  onOpenContact,
  onGoalsChanged,
}) {
  const [infosOpen, setInfosOpen] = useState(false)
  const [goalsOpen, setGoalsOpen] = useState(false)
  const [goalsSaving, setGoalsSaving] = useState(false)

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

            <h1>
              {entreprise?.nom ||
                entreprise?.raison_sociale ||
                'Mon entreprise'}
            </h1>

            <button
              type="button"
              className="me5-info-btn"
              onClick={() => setInfosOpen(true)}
            >
              ⓘ &nbsp; Mes infos →
            </button>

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
          objectifs={objectifs}
          onOpenGoals={() => {
            setGoalsOpen(true)
            onOpenGoals?.()
          }}
        />

        <section className="me5-main-grid">
          <ProjectCarousel
            projets={actifs}
            onOpenProject={onOpenProject}
            onCreateProject={onCreateProject}
          />

          <EmailsPanel
            user={user}
          />

          <ContactsPanel
            contacts={contacts}
            onOpenContact={onOpenContact}
          />
        </section>

        {goalsOpen && (
          <GoalsModal
            user={user}
            objectifs={objectifs}
            saving={goalsSaving}
            onClose={() => setGoalsOpen(false)}
            onSaving={setGoalsSaving}
            onSaved={onGoalsChanged}
          />
        )}

        {infosOpen && (
          <LegalModal
            entreprise={entreprise}
            onClose={() => setInfosOpen(false)}
          />
        )}
      </div>
    </main>
  )
}
