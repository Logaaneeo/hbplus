import { useEffect, useMemo, useState } from 'react'
import { getProjets, creerProjet } from '../../db.js'
import { lireDate } from '../../utils/detecterEvenement.js'
import { suggererActionsDecision } from '../../services/brain/decisionService.js'
import {
  cloreDecision,
  creerEvenementDepuisCapture,
} from '../../services/hbplusIntelligence.js'
import '../../styles/components/decision-flow.css'

export default function DecisionFlow({
  user,
  decision,
  onClose,
  onDone,
}) {
  const [suggestions, setSuggestions] = useState([])
  const [loading, setLoading] = useState(true)
  const [projets, setProjets] = useState([])
  const [projetId, setProjetId] = useState(decision?.projet_id || '')
  const [nouveauProjet, setNouveauProjet] = useState('')
  const [creerNouveau, setCreerNouveau] = useState(false)
  const [creerEvenement, setCreerEvenement] = useState(Boolean(lireDate(decision?.question || '')))
  const [saving, setSaving] = useState(false)

  const dateDetectee = useMemo(
    () => lireDate(decision?.question || ''),
    [decision?.question]
  )

  useEffect(() => {
    let actif = true

    async function charger() {
      if (!user?.id || !decision) return

      const [liste, actions] = await Promise.all([
        getProjets(user.id),
        suggererActionsDecision({
          question: decision.question,
          sphere: decision.sphere || 'pro',
        }),
      ])

      if (!actif) return

      setProjets(
        (liste || []).filter(
          (p) =>
            !p.archive &&
            !['terminé', 'terminée'].includes(
              String(p.statut || '').toLowerCase()
            )
        )
      )

      setSuggestions(actions)
      setLoading(false)
    }

    charger()

    return () => {
      actif = false
    }
  }, [user?.id, decision?.id])

  function toggle(index) {
    setSuggestions((items) =>
      items.map((item, i) =>
        i === index
          ? { ...item, valide: !item.valide }
          : item
      )
    )
  }

  function edit(index, texte) {
    setSuggestions((items) =>
      items.map((item, i) =>
        i === index
          ? { ...item, texte }
          : item
      )
    )
  }

  function remove(index) {
    setSuggestions((items) =>
      items.filter((_, i) => i !== index)
    )
  }

  function add() {
    setSuggestions((items) => [
      ...items,
      { texte: '', valide: true },
    ])
  }

  async function finaliser() {
    if (!user?.id || !decision) return

    setSaving(true)

    let finalProjetId = projetId || null

    if (creerNouveau && nouveauProjet.trim()) {
      const cree = await creerProjet({
        utilisateur_id: user.id,
        nom: nouveauProjet.trim(),
        description: '',
        statut: 'En cours',
        progression: 0,
        archive: false,
      })

      finalProjetId = Array.isArray(cree)
        ? cree?.[0]?.id || null
        : cree?.id || null
    }

    const actions = suggestions
      .filter((item) => item.valide && item.texte.trim())
      .map((item) => item.texte.trim())

    const ok = await cloreDecision({
      utilisateurId: user.id,
      decision,
      actions,
      projetId: finalProjetId,
    })

    if (ok && creerEvenement && dateDetectee) {
      await creerEvenementDepuisCapture({
        utilisateurId: user.id,
        titre: decision.question,
        date: dateDetectee,
        sphere: decision.sphere || 'pro',
      })
    }

    setSaving(false)

    if (ok) {
      onDone?.()
      onClose?.()
    }
  }

  if (!decision) return null

  return (
    <div
      className="hb-decision-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <section className="hb-decision-modal">
        <button
          type="button"
          className="hb-decision-close"
          onClick={onClose}
        >
          ×
        </button>

        <span className="hb-decision-kicker">Décision</span>

        <h2>{decision.question}</h2>

        <p className="hb-decision-intro">
          Maintenant que cette décision est posée, qu’est-ce qu’elle implique concrètement ?
        </p>

        {dateDetectee && (
          <label className="hb-decision-event">
            <input
              type="checkbox"
              checked={creerEvenement}
              onChange={(e) => setCreerEvenement(e.target.checked)}
            />

            <span>
              <strong>Créer aussi un événement</strong>
              <small>Date détectée · {dateDetectee}</small>
            </span>
          </label>
        )}

        <div className="hb-decision-section">
          <div className="hb-decision-section-head">
            <span>Actions proposées</span>
            <button type="button" onClick={add}>+ Ajouter</button>
          </div>

          {loading ? (
            <p className="hb-decision-loading">Brain prépare la suite…</p>
          ) : (
            <div className="hb-decision-actions">
              {suggestions.map((item, index) => (
                <div
                  className={`hb-decision-action ${item.valide ? 'is-active' : ''}`}
                  key={index}
                >
                  <button
                    type="button"
                    className="hb-decision-check"
                    onClick={() => toggle(index)}
                  >
                    {item.valide ? '✓' : ''}
                  </button>

                  <input
                    value={item.texte}
                    onChange={(e) => edit(index, e.target.value)}
                    placeholder="Action concrète"
                  />

                  <button
                    type="button"
                    className="hb-decision-remove"
                    onClick={() => remove(index)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="hb-decision-section">
          <span className="hb-decision-label">Rattacher à un projet</span>

          {!creerNouveau ? (
            <select
              value={projetId}
              onChange={(e) => setProjetId(e.target.value)}
            >
              <option value="">Aucun projet</option>

              {projets.map((projet) => (
                <option value={projet.id} key={projet.id}>
                  {projet.nom}
                </option>
              ))}
            </select>
          ) : (
            <input
              value={nouveauProjet}
              onChange={(e) => setNouveauProjet(e.target.value)}
              placeholder="Nom du nouveau projet"
            />
          )}

          <button
            type="button"
            className="hb-decision-switch"
            onClick={() => setCreerNouveau((v) => !v)}
          >
            {creerNouveau
              ? 'Choisir un projet existant'
              : '+ Créer un nouveau projet'}
          </button>
        </div>

        <div className="hb-decision-footer">
          <button
            type="button"
            className="hb-decision-secondary"
            onClick={onClose}
          >
            Plus tard
          </button>

          <button
            type="button"
            className="hb-decision-primary"
            onClick={finaliser}
            disabled={saving}
          >
            {saving ? 'Enregistrement…' : 'Valider cette décision'}
          </button>
        </div>
      </section>
    </div>
  )
}
