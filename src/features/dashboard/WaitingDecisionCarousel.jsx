import { joursRestantsLocal } from '../../utils/dateLocal.js'
import { useEffect, useMemo, useState } from 'react'
import '../../styles/components/waiting-decision.css'
import { getDecisionsOuvertes } from '../../services/hbplusIntelligence.js'
import {
  mettreAJourIdeeEtSynchroniserProjet,
} from '../../services/projectProgressService.js'
import DecisionFlow from '../decisions/DecisionFlow.jsx'

const label = (x) =>
  x?.question ||
  x?.texte ||
  x?.titre ||
  x?.title ||
  'Élément en attente'

function joursDepuis(item) {
  const raw =
    item?.updated_at ||
    item?.date_modification ||
    item?.created_at ||
    item?.date_creation

  if (!raw) return null

  const d = new Date(raw)

  if (Number.isNaN(d.getTime())) return null

  return Math.max(
    0,
    Math.floor((Date.now() - d.getTime()) / 86400000)
  )
}

function joursAvant(deadline) {
  return joursRestantsLocal(deadline)
}

function analyseLocale({
  attente,
  projet,
  top3,
  idees,
  evenements,
}) {
  const deadline =
    attente?.deadline ||
    projet?.deadline ||
    projet?.echeance

  const jours = joursAvant(deadline)

  const dansTop3 = top3.some(
    (x) => x.id === attente?.id
  )

  const elementsProjet = projet?.id
    ? idees.filter(
        (x) =>
          x.projet_id === projet.id &&
          !x.archive
      )
    : []

  const ouverts = elementsProjet.filter(
    (x) =>
      x.id !== attente?.id &&
      !x.traite &&
      !x.completee &&
      !['terminé', 'terminée'].includes(
        String(x.statut || '').toLowerCase()
      )
  )

  const rdv = projet?.id
    ? evenements.filter(
        (e) => e.projet_id === projet.id
      )
    : []

  let niveau = 'peut-attendre'
  let niveauLabel = 'Peut attendre'

  let resume =
    "Cette attente ne semble pas bloquer une échéance immédiate."

  let recommandation =
    "Garde-la sous surveillance et reviens-y au prochain point de contrôle."

  if (
    dansTop3 ||
    (jours !== null && jours <= 1)
  ) {
    niveau = 'maintenant'
    niveauLabel = 'À débloquer maintenant'

    resume =
      "Cette attente touche directement une priorité ou une échéance très proche."

    recommandation =
      "Agis maintenant ou définis une relance précise avant de reprendre autre chose."
  } else if (
    (jours !== null && jours <= 4) ||
    ouverts.length >= 2 ||
    rdv.length > 0
  ) {
    niveau = 'bientot'
    niveauLabel = 'À traiter bientôt'

    resume =
      "Cette attente commence à créer une dépendance sur la suite."

    recommandation =
      "Planifie une relance courte et datée pour éviter que le projet ne glisse."
  } else if (ouverts.length > 0) {
    niveau = 'surveiller'
    niveauLabel = 'À surveiller'

    resume =
      "Elle n’est pas urgente aujourd’hui, mais elle est reliée à d’autres actions encore ouvertes."

    recommandation =
      "Tu peux attendre, mais fixe un moment de vérification pour ne pas perdre le fil."
  }

  const bloque = []

  if (projet) {
    bloque.push(
      `Progression du projet « ${
        projet.nom ||
        projet.titre ||
        projet.title ||
        'Projet'
      } »`
    )
  }

  ouverts
    .slice(0, 3)
    .forEach((x) =>
      bloque.push(label(x))
    )

  if (rdv.length) {
    bloque.push(
      `${rdv.length} rendez-vous lié${
        rdv.length > 1 ? 's' : ''
      } au projet`
    )
  }

  if (!bloque.length) {
    bloque.push(
      'Aucune dépendance directe clairement identifiée dans les données actuelles.'
    )
  }

  const consequences = []

  if (jours !== null) {
    consequences.push(
      jours < 0
        ? `Échéance dépassée de ${Math.abs(jours)} jour${
            Math.abs(jours) > 1 ? 's' : ''
          }.`
        : jours === 0
          ? "Une échéance associée tombe aujourd’hui."
          : `Une échéance associée arrive dans ${jours} jour${
              jours > 1 ? 's' : ''
            }.`
    )
  }

  if (ouverts.length) {
    consequences.push(
      `${ouverts.length} autre${
        ouverts.length > 1 ? 's' : ''
      } élément${
        ouverts.length > 1 ? 's' : ''
      } du projet reste${
        ouverts.length > 1 ? 'nt' : ''
      } ouvert${
        ouverts.length > 1 ? 's' : ''
      }.`
    )
  }

  if (dansTop3) {
    consequences.push(
      'Cette attente fait partie du TOP 3 actuel.'
    )
  }

  if (!consequences.length) {
    consequences.push(
      "Aucun effet domino important n’est visible pour le moment."
    )
  }

  return {
    niveau,
    niveauLabel,
    resume,
    recommandation,
    bloque,
    consequences,
  }
}

export default function WaitingDecisionCarousel({
  user,
  enAttente = [],
  projets = [],
  top3 = [],
  idees = [],
  evenements = [],
  onNavigate,
  onRefresh,
}) {
  const [index, setIndex] = useState(0)
  const [ouverte, setOuverte] = useState(false)

  // Décision métier ouverte dans DecisionFlow
  const [decisionActive, setDecisionActive] =
    useState(null)

  const [decisions, setDecisions] =
    useState([])

  async function chargerDecisions() {
    if (!user?.id) {
      setDecisions([])
      return
    }

    const data =
      await getDecisionsOuvertes(user.id)

    setDecisions(data || [])
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      chargerDecisions()
    }, 0)

    return () => {
      window.clearTimeout(timer)
    }

    // Chargement volontaire uniquement au changement d'utilisateur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  // Les décisions deviennent des éléments du même carrousel,
  // sans être transformées en idées.
  const elements = useMemo(() => {
    const decisionsFormatees =
      decisions.map((decision) => ({
        ...decision,

        _hb_kind: 'decision',

        texte: decision.question,

        type: 'Décision',

        statut:
          decision.statut === 'reportee'
            ? 'Décision reportée'
            : 'À décider',

        score:
          Number(decision.importance || 2) * 3,
      }))

    return [
      ...decisionsFormatees,
      ...enAttente.map((item) => ({
        ...item,
        _hb_kind: 'attente',
      })),
    ]
  }, [decisions, enAttente])

  const total = elements.length

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!total) {
        setIndex(0)
        return
      }

      if (index >= total) {
        setIndex(total - 1)
      }
    }, 0)

    return () => {
      window.clearTimeout(timer)
    }
  }, [total, index])

  const attente = total
    ? elements[Math.min(index, total - 1)]
    : null

  const estDecision =
    attente?._hb_kind === 'decision'

  const projet = useMemo(
    () =>
      attente?.projet_id
        ? projets.find(
            (p) =>
              String(p.id) ===
              String(attente.projet_id)
          ) || null
        : null,
    [attente, projets]
  )

  const analyse = useMemo(
    () =>
      attente && !estDecision
        ? analyseLocale({
            attente,
            projet,
            top3,
            idees,
            evenements,
          })
        : null,
    [
      attente,
      estDecision,
      projet,
      top3,
      idees,
      evenements,
    ]
  )

  const age =
    attente
      ? joursDepuis(attente)
      : null

  const prev = (e) => {
    e.stopPropagation()

    if (total) {
      setIndex(
        (i) =>
          (i - 1 + total) % total
      )
    }
  }

  const next = (e) => {
    e.stopPropagation()

    if (total) {
      setIndex(
        (i) =>
          (i + 1) % total
      )
    }
  }

  function ouvrirElement() {
    if (!attente) return

    if (estDecision) {
      setDecisionActive(attente)
      return
    }

    setOuverte(true)
  }

  async function debloquerAttente() {
    if (!attente || estDecision) return

    const updated =
      await mettreAJourIdeeEtSynchroniserProjet(
      attente.id,
      {
        statut: 'Active',
        traite: false,
        est_top3: false,
      }
    )

    if (!updated) {
      console.error(
        '[HB+] Impossible de débloquer cet élément'
      )
      return
    }

    setOuverte(false)

    await onRefresh?.()
  }

  if (!total) {
    return (
      <section className="hb-wait-decision">
        <div className="hb-wait-decision-head">
          <div>
            <p>En attente</p>
            <h3 className="hb-type-t4">
              Ce qui dépend encore de quelqu’un,
              de quelque chose ou d’une décision.
            </h3>
          </div>

          <span>0</span>
        </div>

        <div className="hb-wait-decision-empty">
          <strong>
            Rien ne pend au-dessus de ta tête.
          </strong>

          <small>
            Aucune attente ou décision ouverte.
          </small>
        </div>
      </section>
    )
  }

  return (
    <>
      <section className="hb-wait-decision">
        <div className="hb-wait-decision-head">
          <div>
            <p>En attente</p>
            <h3 className="hb-type-t4">Une chose à la fois.</h3>
          </div>

          <span>{total}</span>
        </div>

        <div className="hb-wait-carousel">
          {total > 1 && (
            <button
              className="hb-wait-arrow hb-wait-arrow--left"
              type="button"
              onClick={prev}
            >
              ‹
            </button>
          )}

          <button
            className="hb-wait-card"
            type="button"
            onClick={ouvrirElement}
          >
            <div className="hb-wait-card-top">
              <span className="hb-wait-state-dot" />

              <small>
                {estDecision
                  ? 'Décision'
                  : String(
                      attente.statut || ''
                    )
                      .toLowerCase()
                      .includes('bloqu')
                    ? 'Bloqué'
                    : 'En attente'}
              </small>
            </div>

            <strong>
              {label(attente)}
            </strong>

            <p>
              {estDecision
                ? (
                    projet
                      ? `Décision · ${
                          projet.nom ||
                          projet.titre ||
                          'Projet'
                        }`
                      : 'Décision à trancher'
                  )
                : (
                    projet
                      ? (
                          projet.nom ||
                          projet.titre ||
                          projet.title
                        )
                      : (
                          attente.type ||
                          'Sans projet associé'
                        )
                  )}
            </p>

            <div className="hb-wait-card-bottom">
              <span>
                {estDecision
                  ? (
                      attente.statut ===
                      'reportee'
                        ? 'Reportée'
                        : 'À décider'
                    )
                  : age === null
                    ? 'À analyser'
                    : age === 0
                      ? "Depuis aujourd’hui"
                      : `Depuis ${age} jour${
                          age > 1 ? 's' : ''
                        }`}
              </span>

              <b>
                {estDecision
                  ? 'Décider →'
                  : 'Analyser →'}
              </b>
            </div>
          </button>

          {total > 1 && (
            <button
              className="hb-wait-arrow hb-wait-arrow--right"
              type="button"
              onClick={next}
            >
              ›
            </button>
          )}
        </div>

        <div className="hb-wait-pagination">
          <span>{index + 1}</span>
          <i>/</i>
          <span>{total}</span>
        </div>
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

      {ouverte && analyse && (
        <div
          className="hb-brain-modal-backdrop"
          onMouseDown={(e) => {
            if (
              e.target ===
              e.currentTarget
            ) {
              setOuverte(false)
            }
          }}
        >
          <section
            className="hb-brain-modal"
            role="dialog"
            aria-modal="true"
          >
            <button
              className="hb-brain-modal-close"
              type="button"
              onClick={() =>
                setOuverte(false)
              }
            >
              ×
            </button>

            <div className="hb-brain-modal-scroll">
              <div className="hb-brain-modal-header">
                <p>Décision assistée</p>

                <h2 className="hb-type-t3">{label(attente)}</h2>

                <div className="hb-brain-impact-line">
                  <span>
                    Impact actuel
                  </span>

                  <b
                    className={`is-${analyse.niveau}`}
                  >
                    {analyse.niveauLabel}
                  </b>
                </div>
              </div>

              <div className="hb-brain-analysis-grid">
                <article>
                  <span>
                    Ce que Brain voit
                  </span>

                  <p>{analyse.resume}</p>
                </article>

                <article>
                  <span>
                    Ce que ça bloque
                  </span>

                  <ul>
                    {analyse.bloque.map(
                      (x) => (
                        <li key={x}>
                          {x}
                        </li>
                      )
                    )}
                  </ul>
                </article>

                <article>
                  <span>
                    Effet domino possible
                  </span>

                  <ul>
                    {analyse.consequences.map(
                      (x) => (
                        <li key={x}>
                          {x}
                        </li>
                      )
                    )}
                  </ul>
                </article>

                <article className="hb-brain-recommendation">
                  <span>
                    Recommandation
                  </span>

                  <p>
                    {analyse.recommandation}
                  </p>
                </article>
              </div>

              <div className="hb-brain-decision-zone">
                <div className="hb-brain-decision-copy">
                  <strong>
                    {analyse.niveauLabel}.
                  </strong>

                  <p>{analyse.resume}</p>
                </div>

                <div className="hb-brain-actions">
                  <button
                    className="hb-brain-action hb-brain-action--ghost"
                    type="button"
                    onClick={() =>
                      setOuverte(false)
                    }
                  >
                    Ça peut attendre
                  </button>

                  <button
                    className="hb-brain-action hb-brain-action--ghost"
                    type="button"
                    onClick={debloquerAttente}
                  >
                    C’est débloqué
                  </button>

                  <button
                    className="hb-brain-action hb-brain-action--primary"
                    type="button"
                    onClick={() => {
                      setOuverte(false)
                      onNavigate?.('idees')
                    }}
                  >
                    Agir maintenant
                  </button>
                </div>
              </div>
            </div>

            <img
              className="hb-brain-character"
              src="/assets/brain-decision.png"
              alt=""
              aria-hidden="true"
            />
          </section>
        </div>
      )}
    </>
  )
}
