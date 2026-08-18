import { useState } from 'react'
import { creerEvenementDepuisCapture } from '../../services/hbplusIntelligence.js'
import '../../styles/components/event-suggestion.css'

export default function EventSuggestionModal({
  user,
  suggestion,
  sphere = 'pro',
  onClose,
  onCreated,
  onKeepNote,
}) {
  const [titre, setTitre] = useState(suggestion?.titre || '')
  const [date, setDate] = useState(suggestion?.date || '')
  const [heure, setHeure] = useState(suggestion?.heure || '')
  const [saving, setSaving] = useState(false)

  if (!suggestion) return null

  async function save() {
    if (!user?.id || !titre.trim() || !date) return

    setSaving(true)

    const created = await creerEvenementDepuisCapture({
      utilisateurId: user.id,
      titre: titre.trim(),
      date,
      heure: heure || null,
      sphere,
    })

    setSaving(false)

    if (created) {
      onCreated?.(created)
      onClose?.()
    }
  }

  return (
    <div className="hb-event-suggestion-backdrop">
      <section className="hb-event-suggestion">
        <button
          type="button"
          className="hb-event-suggestion-close"
          onClick={() => {
            if (onKeepNote) {
              onKeepNote()
            } else {
              onClose?.()
            }
          }}
        >
          ×
        </button>

        <span>Événement détecté</span>

        <h2>Je crois que tu viens de noter un rendez-vous.</h2>

        <label>
          Titre
          <input
            value={titre}
            onChange={(e) => setTitre(e.target.value)}
          />
        </label>

        <div className="hb-event-suggestion-grid">
          <label>
            Date
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>

          <label>
            Heure
            <input
              type="time"
              value={heure}
              onChange={(e) => setHeure(e.target.value)}
            />
          </label>
        </div>

        <div className="hb-event-suggestion-footer">
          <button
            type="button"
            className="secondary"
            onClick={() => {
              if (onKeepNote) {
                onKeepNote()
              } else {
                onClose?.()
              }
            }}
          >
            Garder comme note
          </button>

          <button
            type="button"
            className="primary"
            onClick={save}
            disabled={!titre.trim() || !date || saving}
          >
            {saving ? 'Ajout…' : 'Ajouter à mon agenda'}
          </button>
        </div>
      </section>
    </div>
  )
}
