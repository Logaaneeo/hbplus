import { useState, useEffect, useRef } from 'react'
import { mettreAJourIdee, supprimerIdee, creerProjet, getProjets } from '../../db.js'
import { supabase } from '../../services/supabase/client.js'
import { scoreSur10 } from '../../utils/scoring5S.js'
import { Button, Badge } from '../../components/ui/index.js'

const COULEUR_TYPE = {
  'Tâche': 'var(--hb-accent)',
  'Idée': '#d4a017',
  'Préoccupation': '#e05a8a',
}
const BG_TYPE = {
  'Tâche': 'var(--hb-accent-soft)',
  'Idée': 'rgba(212,160,23,0.10)',
  'Préoccupation': 'rgba(224,90,138,0.10)',
}

const CRITERES = [
  { key: 'urgence',           label: 'Urgence',           poids: '×2.0', max: 3, info: "À quel point c'est pressant." },
  { key: 'validation_marche', label: 'Validation marché', poids: '×1.5', max: 3, info: "L'impact potentiel : clients, chiffre d'affaires ?" },
  { key: 'ressources',        label: 'Ressources',        poids: '×1.0', max: 3, info: "L'effort nécessaire. Haut = facile et rapide." },
  { key: 'clarte',            label: 'Clarté',            poids: 'max 1.0', max: 2, info: "À quel point l'idée est claire et actionnable." },
]

function joursRestants(deadline) {
  if (!deadline) return null
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const d = new Date(deadline); d.setHours(0, 0, 0, 0)
  return Math.ceil((d - today) / (1000 * 60 * 60 * 24))
}

function badgeDeadline(deadline) {
  const j = joursRestants(deadline)
  if (j === null) return null
  if (j < 0) return { label: 'En retard', color: '#e74c3c', bg: '#FEF0F0' }
  if (j === 0) return { label: "Aujourd'hui", color: '#e74c3c', bg: '#FEF0F0' }
  if (j === 1) return { label: 'Demain', color: '#e74c3c', bg: '#FEF0F0' }
  if (j <= 7) return { label: `${j}j restants`, color: '#f5a623', bg: '#FFF5E0' }
  return { label: new Date(deadline).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }), color: 'var(--hb-text-muted)', bg: 'var(--hb-surface-soft)' }
}

export default function FicheIdee({
  ideeInitiale,
  projets,
  onBack,
  onUpdated,
  onDeleted,
  onUpgradeRequired,
}) {
  const [idee, setIdee] = useState(ideeInitiale)
  const [saving, setSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState(null)
  const saveTimer = useRef(null)

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [idee.id])

  function updateField(field, value) {
    const next = { ...idee, [field]: value }
    setIdee(next)
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => saveIdee(next), 1500)
  }

  async function saveIdee(next = idee) {
  setSaving(true)

  const payload = {
    texte: next.texte,
    titre: next.titre || next.texte,
    description: next.description || '',
    type: next.type,
    deadline: next.deadline || null,
    pourquoi: next.pourquoi || '',
    prochaine_action: next.prochaine_action || '',
    statut: next.statut || 'Active',
  }

  const { error } = await supabase
    .from('idees')
    .update(payload)
    .eq('id', next.id)

  if (error) {
    console.error('Erreur sauvegarde idée :', error)
  } else {
    setLastSaved(
      new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    )
    onUpdated?.(next)
  }

  setSaving(false)
}

  async function archiverIdee() {
    await supabase.from('idees').update({ archive: true }).eq('id', idee.id)
    onDeleted?.(idee.id)
    onBack()
  }

  async function supprimerIdee() {
  const ok = window.confirm('Envoyer cette idée dans la corbeille ?')
  if (!ok) return

  const { error } = await supabase
    .from('idees')
    .update({ archive: true })
    .eq('id', idee.id)

  if (error) {
    console.error('Erreur mise en corbeille :', error)
    return
  }

  onDeleted?.(idee.id)
  onBack()
}

  const createdLabel = idee.date_creation ? formatDate(idee.date_creation) : 'Sans date'

  return (
    <main className="hb-feature-page hb-idea-detail-page hb-idea-detail-v3">
      <div className="hb-idea-detail-topbar">
        <button className="hb-idea-back" type="button" onClick={onBack}>
          Retour à la banque
        </button>

        <div className="hb-idea-save-status">
          <span>{saving ? 'Sauvegarde...' : lastSaved ? `Sauvegardé à ${lastSaved}` : 'Sauvegarde automatique active'}</span>
          <Button variant="secondary" size="small" onClick={supprimerIdee}>Supprimer</Button>
          <Button variant="primary" size="small" onClick={() => saveIdee()}>Enregistrer</Button>
        </div>
      </div>

      <section className="hb-idea-detail-hero hb-idea-detail-hero-v3">
        <div className="hb-idea-hero-copy">
          <p className="hb-kicker">Fiche idée</p>

          <input
            className="hb-idea-title-input hb-idea-title-input-v3"
            value={idee.titre || idee.texte || ''}
            onChange={(event) => {
              updateField('titre', event.target.value)
              updateField('texte', event.target.value)
            }}
            placeholder="Titre de l’idée"
          />

          <div className="hb-idea-meta-row">
            <span>{idee.type || 'Idée'}</span>
            <span>Créée le {createdLabel}</span>
            {idee.deadline && <span>Échéance {formatDate(idee.deadline)}</span>}
            <span>{idee.statut || 'Active'}</span>
          </div>
        </div>
      </section>

      <section className="hb-idea-detail-layout hb-idea-detail-layout-v3">
        <Card className="hb-idea-main-card hb-idea-editor-card">
          <div className="hb-idea-section-heading">
            <p className="hb-panel-label">Description</p>
            <h2>Ce que cette idée raconte</h2>
          </div>

          <textarea
            className="hb-idea-textarea hb-idea-textarea-v3"
            value={idee.description || ''}
            onChange={(event) => updateField('description', event.target.value)}
            placeholder="Développe l’idée, ajoute le contexte, les détails utiles..."
            rows={8}
          />
        </Card>

        <Card className="hb-idea-context-card">
          <div className="hb-idea-section-heading">
            <p className="hb-panel-label">Contexte</p>
            <h2>Les repères importants</h2>
          </div>

          <div className="hb-idea-form-grid hb-idea-form-grid-v3">
            <label>
              Type
              <select value={idee.type || 'Idée'} onChange={(event) => updateField('type', event.target.value)}>
                {TYPES.filter((type) => type.id !== 'Tous').map((type) => (
                  <option key={type.id} value={type.id}>{type.label}</option>
                ))}
              </select>
            </label>

            <label>
              Statut
              <select value={idee.statut || 'Active'} onChange={(event) => updateField('statut', event.target.value)}>
                {['Active', 'En cours', 'Terminée', 'En attente'].map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </label>

            <label>
              Deadline
              <input type="date" value={idee.deadline || ''} onChange={(event) => updateField('deadline', event.target.value)} />
            </label>
          </div>
        </Card>

        <Card className="hb-idea-next-card">
          <div className="hb-idea-section-heading">
            <p className="hb-panel-label">Passage à l’action</p>
            <h2>La prochaine petite action</h2>
          </div>

          <label className="hb-idea-full-field">
            Pourquoi cette idée mérite d’être gardée ?
            <textarea
              value={idee.pourquoi || ''}
              onChange={(event) => updateField('pourquoi', event.target.value)}
              placeholder="Note la raison profonde, le besoin, le signal ou l’opportunité."
              rows={4}
            />
          </label>

          <label className="hb-idea-full-field">
            Prochaine action concrète
            <input
              value={idee.prochaine_action || ''}
              onChange={(event) => updateField('prochaine_action', event.target.value)}
              placeholder="Exemple : appeler une personne, écrire une offre, vérifier une information..."
            />
          </label>
        </Card>
      </section>
    </main>
  )
}