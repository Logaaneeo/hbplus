import { useMemo, useState } from 'react'
import '../../styles/pages/mon-entreprise-v5.css'

const clamp = (n, min = 0, max = 100) => Math.max(min, Math.min(max, Number(n) || 0))
const labelProjet = (p) => p?.nom || p?.titre || p?.title || 'Projet'

function formatDate(value) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

function scoreProjet(project) {
  if (Number.isFinite(Number(project?.score))) {
    return Math.max(0, Math.min(10, Number(project.score)))
  }

  let score = 4
  if (project?.deadline || project?.echeance) score += 1.5
  if (String(project?.statut || '').toLowerCase().includes('cours')) score += 1
  if (Number(project?.progression || project?.progress || 0) > 0) score += 1
  if (String(project?.priorite || '').toLowerCase() === 'haute') score += 1.5
  return Math.max(0, Math.min(10, score))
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

function EmailsPanel({ emails = [], onOpenMail }) {
  return (
    <section className="me5-panel me5-list-panel">
      <div className="me5-panel-head">
        <div>
          <span className="me5-kicker">EMAILS & DÉCISIONS</span>
          <h2>À traiter</h2>
        </div>

        <span className="me5-count">{emails.length}</span>
      </div>

      <div className="me5-list">
        {emails.length ? (
          emails.slice(0, 6).map((mail, index) => (
            <button
              type="button"
              className="me5-list-row"
              key={mail.id || index}
              onClick={() => onOpenMail?.(mail)}
            >
              <span className={`me5-status-dot ${!mail.read && !mail.lu ? 'is-live' : ''}`} />

              <div>
                <strong>{mail.objet || mail.subject || 'Email à traiter'}</strong>
                <small>{mail.expediteur || mail.from || 'Expéditeur'}</small>
              </div>

              <b>→</b>
            </button>
          ))
        ) : (
          <div className="me5-empty">
            <strong>Aucun email à traiter.</strong>
            <small>Quand Gmail sera connecté, les réponses utiles apparaîtront ici.</small>
          </div>
        )}
      </div>

      <button type="button" className="me5-bottom-action">
        Ouvrir la messagerie →
      </button>
    </section>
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

export default function MonEntreprisePage({
  entreprise = {},
  projets = [],
  emails = [],
  objectifs = [],
  contacts = [],
  onOpenProject,
  onCreateProject,
  onOpenMail,
  onOpenGoals,
  onOpenContact,
}) {
  const [infosOpen, setInfosOpen] = useState(false)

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

        <GoalBand objectifs={objectifs} onOpenGoals={onOpenGoals} />

        <section className="me5-main-grid">
          <ProjectCarousel
            projets={actifs}
            onOpenProject={onOpenProject}
            onCreateProject={onCreateProject}
          />

          <EmailsPanel
            emails={emails}
            onOpenMail={onOpenMail}
          />

          <ContactsPanel
            contacts={contacts}
            onOpenContact={onOpenContact}
          />
        </section>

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
