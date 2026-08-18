import { useEffect, useMemo, useRef, useState } from 'react'
import BulbSketch from '../../components/sketches/Bulb.jsx'
import { Button, Card, EmptyState, PageHeader } from '../../components/ui/index.js'
import { supabase } from '../../services/supabase/client.js'
import {
  ajouterAuTop3,
  retirerDuTop3,
  lierElementAProjet,
} from '../../db.js'
import { analyserTexte, scoreSur10 } from '../../utils/scoring5S.js'
import CerveauMascotte from '../../components/mascotte/CerveauMascotte.jsx'
import { useTempsReel } from '../../hooks/useTempsReel.js'

const TYPES = [
  { id: 'Tous', label: 'Toutes' },
  { id: 'Idée', label: 'Idées' },
  { id: 'Tâche', label: 'Tâches' },
  { id: 'Préoccupation', label: 'Préoccupations' },
]

const SORTS = [
  { id: 'score', label: 'Importance' },
  { id: 'date', label: 'Plus récentes' },
  { id: 'alpha', label: 'Alphabétique' },
]


function todayKey() {
  return new Date().toISOString().slice(0, 10)
}

function formatDate(date) {
  if (!date) return 'Sans date'

  return new Date(date + 'T00:00:00').toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  })
}

function periodLabel(date) {
  if (!date) return 'Plus anciennes'

  const now = new Date()
  const d = new Date(date + 'T00:00:00')
  const diff = Math.floor((now.setHours(0, 0, 0, 0) - d.setHours(0, 0, 0, 0)) / 86400000)

  if (diff === 0) return "Aujourd’hui"
  if (diff === 1) return 'Hier'
  if (diff <= 7) return 'Cette semaine'
  if (diff <= 31) return 'Ce mois-ci'
  return 'Plus anciennes'
}

function getScoreDraft(text) {
  if (!text.trim()) return null

  const analysed = analyserTexte(text)
  return {
    ...analysed,
    score: scoreSur10({
      ...analysed,
      texte: text,
      plan_action: analysed.plan_action ?? 1,
    }),
  }
}

function classNameType(type) {
  if (type === 'Tâche') return 'is-task'
  if (type === 'Préoccupation') return 'is-worry'
  return 'is-idea'
}

function FicheIdee({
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
  const [linkedProjectId, setLinkedProjectId] = useState('')
  const [links, setLinks] = useState([])
  const saveTimer = useRef(null)

  useEffect(() => {
    loadLinks()

    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [idee.id])

  async function loadLinks() {
    const { data, error } = await supabase
      .from('idees_projets')
      .select('*')
      .eq('idee_id', idee.id)

    if (error) {
      console.warn('Table idees_projets indisponible ou erreur :', error.message)
      return
    }

    setLinks(data || [])
  }

  function computeNextScore(next) {
    return scoreSur10({
      ...next,
      texte: next.texte || '',
      plan_action: next.plan_action ?? 1,
    })
  }

  function updateField(field, value) {
    const next = { ...idee, [field]: value }
    const scoreFields = ['type', 'impact', 'urgence', 'effort', 'clarte', 'texte']

    if (scoreFields.includes(field)) {
      next.score = computeNextScore(next)
    }

    setIdee(next)

    if (saveTimer.current) clearTimeout(saveTimer.current)

    saveTimer.current = setTimeout(() => saveIdee(next), 1500)
  }

  async function saveIdee(next = idee) {
    setSaving(true)

    const payload = {
      texte: next.texte,
      description: next.description || '',
      type: next.type,
      deadline: next.deadline || null,
      pourquoi: next.pourquoi || '',
      prochaine_action: next.prochaine_action || '',
      impact: Number(next.impact || 1),
      urgence: Number(next.urgence || 1),
      effort: Number(next.effort || 1),
      clarte: Number(next.clarte || 1),
      score: Number(next.score || 0),
      statut: next.statut || 'Active',
      archive: Boolean(next.archive),
    }

    const { error } = await supabase
      .from('idees')
      .update(payload)
      .eq('id', next.id)

    if (error) {
      console.error('Erreur sauvegarde idée :', error)
    } else {
      setLastSaved(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))
      onUpdated?.(next)

    }

    setSaving(false)
  }


  async function attachProject() {
    if (!linkedProjectId) return

    const lien = await lierElementAProjet(
      idee.id,
      linkedProjectId
    )

    if (!lien) {
      console.error(
        'Erreur rattachement projet'
      )
      return
    }

    setLinkedProjectId('')
    await loadLinks()
  }

  async function deleteIdee() {
    const ok = window.confirm('Supprimer cette idée ?')
    if (!ok) return

    await supabase.from('idees_projets').delete().eq('idee_id', idee.id)
    const { error } = await supabase
  .from('idees')
  .update({ archive: true })
  .eq('id', idee.id)

    if (error) {
      console.error('Erreur suppression idée :', error)
      return
    }

    onDeleted?.(idee.id)
    onBack()
  }

  const projectNamesById = Object.fromEntries(projets.map((project) => [project.id, project.nom]))
  const scoreValue = Number(idee.score || 0).toFixed(1)
  const createdLabel = idee.date_creation ? formatDate(idee.date_creation) : 'Sans date'

  return (
    <main className="hb-feature-page hb-idea-detail-page hb-idea-detail-v3">
      <div className="hb-idea-detail-topbar">
        <button className="hb-idea-back" type="button" onClick={onBack}>
          Retour à la banque
        </button>

        <div className="hb-idea-save-status">
       <span>
       {saving ? 'Sauvegarde...' : lastSaved ? `Sauvegardé à ${lastSaved}` : 'Sauvegarde automatique active'}
      </span>

      <Button variant="ghost" size="small" onClick={deleteIdee}>
      Supprimer
      </Button>

      <Button variant="primary" size="small" onClick={() => saveIdee()}>
      Enregistrer
      </Button>
      </div>
       </div>

      <section className="hb-idea-detail-hero hb-idea-detail-hero-v3">
        <div className="hb-idea-hero-copy">
          <p className="hb-kicker">Fiche idée</p>

          <input
            className="hb-idea-title-input hb-idea-title-input-v3"
            value={idee.texte || ''}
            onChange={(event) => {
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

        <aside className={`hb-idea-score-card hb-idea-score-card-v3 ${classNameType(idee.type)}`}>
          <span>Score HB+</span>
          <strong>{scoreValue}</strong>
          <small>/10</small>
        </aside>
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
          <Card className="hb-idea-project-card">
            <div className="hb-idea-section-heading">
              <p className="hb-panel-label">Projet associé</p>
              <h2>Relier cette idée à un projet</h2>
            </div>

            {links.length > 0 && (
              <div className="hb-idea-project-links">
                {links.map((link) => (
                  <div
                    key={link.id || `${link.idee_id}-${link.projet_id}`}
                    className="hb-idea-project-badge"
                  >
                    ✓ {projectNamesById[link.projet_id] || 'Projet'}
                  </div>
                ))}
              </div>
            )}

            <div className="hb-idea-project-selector">
              <select
                value={linkedProjectId}
                onChange={(event) =>
                  setLinkedProjectId(event.target.value)
                }
              >
                <option value="">
                  Choisir un projet...
                </option>

                {projets
                  .filter(
                    (project) =>
                      !links.some(
                        (link) =>
                          String(link.projet_id) === String(project.id)
                      )
                  )
                  .map((project) => (
                    <option
                      key={project.id}
                      value={project.id}
                    >
                      {project.nom}
                    </option>
                  ))}
              </select>

              <Button
                variant="primary"
                size="small"
                disabled={!linkedProjectId}
                onClick={attachProject}
              >
                Associer
              </Button>
            </div>

            <p className="hb-idea-project-help">
              L’idée reste dans ta banque. Elle est simplement reliée au projet sélectionné.
            </p>
          </Card>
      </section>
    </main>
  )
}

export default function IdeesPage({
  user,
  onNavigate,
  ideeOuverte = null,
  onUpgradeRequired,
}) {
  const [idees, setIdees] = useState([])
  const [projets, setProjets] = useState([])
  const [liensProjets, setLiensProjets] = useState([])
  const [vueBibliotheque, setVueBibliotheque] = useState('banque')
  const [selectedIdee, setSelectedIdee] = useState(null)
  const [quickText, setQuickText] = useState('')
  const [query, setQuery] = useState('')
  const [sphereFilter, setSphereFilter] = useState('Toutes')
  const [typeFilter, setTypeFilter] = useState('Tous')
  const [sort, setSort] = useState('score')
  const [hideDone, setHideDone] = useState(true)
  const [loading, setLoading] = useState(true)
  const [showRefine, setShowRefine] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [showLibrary, setShowLibrary] = useState(false)
  const [openActionsId, setOpenActionsId] = useState(null)

  const [showCorbeille, setShowCorbeille] = useState(false)
  const [corbeille, setCorbeille] = useState([])

  async function ouvrirCorbeille() {
    const { data } = await supabase.from('idees').select('*').eq('utilisateur_id', user.id).eq('archive', true).order('created_at', { ascending: false })
    setCorbeille(data || [])
    setShowCorbeille(true)
  }

  async function restaurerIdee(idee) {
    await supabase.from('idees').update({ archive: false }).eq('id', idee.id)
    setCorbeille((c) => c.filter((i) => i.id !== idee.id))
    setIdees((current) => [idee, ...current])
  }

  async function viderIdee(idee) {
    const ok = window.confirm('Supprimer définitivement cette idée ? Cette action est irréversible.')
    if (!ok) return
    await supabase.from('idees_projets').delete().eq('idee_id', idee.id)
    await supabase.from('idees').delete().eq('id', idee.id)
    setCorbeille((c) => c.filter((i) => i.id !== idee.id))
  }

  useEffect(() => {
    loadAll()
  }, [user?.id])

  useEffect(() => {
    if (!ideeOuverte?.id) return

    const ideeLocale =
      idees.find(
        (idee) =>
          String(idee.id) ===
          String(ideeOuverte.id)
      )

    setSelectedIdee(
      ideeLocale || ideeOuverte
    )
  }, [ideeOuverte, idees])

  async function loadAll() {
    if (!user?.id) return

    setLoading(true)

    const [
      { data: ideaData, error: ideaError },
      { data: projectData, error: projectError },
      { data: linksData, error: linksError },
    ] = await Promise.all([
      supabase
        .from('idees')
        .select('*')
        .eq('utilisateur_id', user.id)
        .eq('archive', false)
        .order('date_creation', { ascending: false }),

      supabase
        .from('projets')
        .select('id, nom, statut, archive')
        .eq('utilisateur_id', user.id)
        .eq('archive', false)
        .neq('statut', 'Terminé')
        .order('nom', { ascending: true }),

      supabase
        .from('idees_projets')
        .select('id, idee_id, projet_id'),
    ])

    if (ideaError) console.error('Erreur idées :', ideaError)
    if (projectError) console.error('Erreur projets :', projectError)
    if (linksError) console.error('Erreur liens idées/projets :', linksError)

    setIdees(ideaData || [])
    setProjets(projectData || [])

    const ideaIds = new Set((ideaData || []).map((idee) => String(idee.id)))

    setLiensProjets(
      (linksData || []).filter((lien) =>
        ideaIds.has(String(lien.idee_id))
      )
    )
    setLoading(false)
  }

  useTempsReel(
    user?.id,
    (table) => {

      loadAll()
    },
    [
      'idees',
      'idees_projets',
      'projets',
    ]
  )

  async function quickCreate() {
    if (!quickText.trim()) return

    const isFree = user?.user_metadata?.estPremium === false || user?.estPremium === false

    if (isFree && idees.length >= 30) {
      onUpgradeRequired?.('ideas_limit')
      return
    }

    const analyse = getScoreDraft(quickText)

    const payload = {
      utilisateur_id: user.id,
      texte: quickText.trim(),
      description: '',
      type: analyse?.type || 'Idée',
      clarte: analyse?.clarte ?? 1,
      validation_marche: analyse?.validation_marche ?? 1,
      ressources: analyse?.ressources ?? 1,
      plan_action: analyse?.plan_action ?? 1,
      urgence: analyse?.urgence ?? 1,
      impact: analyse?.impact ?? analyse?.validation_marche ?? 1,
      effort: analyse?.effort ?? analyse?.ressources ?? 1,
      score: analyse?.score ?? 0,
      statut: 'Active',
      archive: false,
      traite: false,
      date_creation: todayKey(),
    }

    const { data, error } = await supabase
      .from('idees')
      .insert(payload)
      .select()
      .single()

    if (error) {
      console.error('Erreur création idée :', error)
      return
    }

    setIdees((current) => [data, ...current])
    setQuickText('')
  }

  async function archiveIdee(idee) {
    await supabase.from('idees').update({ archive: true }).eq('id', idee.id)
    setIdees((current) => current.filter((item) => item.id !== idee.id))
    setOpenActionsId(null)
  }

  async function promoteTop3(idee) {
    if (idee.est_top3) {
      const next = await retirerDuTop3(user.id, idee.id)
      if (next) setIdees((current) => current.map((item) => (item.id === idee.id ? { ...item, est_top3: false } : item)))
    } else {
      const next = await ajouterAuTop3(user.id, idee.id)
      if (!next) {
        window.alert('Ton TOP 3 contient déjà 3 priorités. Retire-en une avant d’en ajouter une autre.')
        return
      }
      setIdees((current) => current.map((item) => (item.id === idee.id ? { ...item, est_top3: true } : item)))
    }
    setOpenActionsId(null)
  }

  async function ideeVersProjet(idee) {
    const { data, error } =
      await supabase
        .from('projets')
        .insert({
          nom: idee.texte,
          utilisateur_id: user.id,
          statut: 'En cours',
          progression: 0,
          archive: false,
        })
        .select()
        .single()

    if (error) {
      console.error(
        'Erreur création projet :',
        error
      )
      return
    }

    const lien = await lierElementAProjet(
      idee.id,
      data.id
    )

    if (!lien) {
      console.error(
        'Projet créé mais rattachement impossible'
      )
      return
    }

    /*
     * Pas de projet_id écrit dans idees.
     * La relation officielle est idees_projets.
     */
    onNavigate?.('projets')
  }

  async function deleteIdee() {
  const ok = window.confirm("Envoyer cette idée dans la corbeille ?")
  if (!ok) return

  const { error } = await supabase
    .from("idees")
    .update({ archive: true })
    .eq("id", idee.id)

  if (error) {
    console.error("Erreur mise en corbeille :", error)
    return
  }

  onDeleted?.(idee.id)
  onBack()
}

  async function remettreEnBanque(idee) {
    if (!idee?.id) return

    const { error } = await supabase
      .from('idees_projets')
      .delete()
      .eq('idee_id', idee.id)

    if (error) {
      console.error('Erreur remise en banque :', error)
      return
    }

    setLiensProjets((current) =>
      current.filter(
        (lien) =>
          String(lien.idee_id) !== String(idee.id)
      )
    )

  }
  async function toggleDone(idee) {
    const next = { ...idee, traite: !idee.traite }
    await supabase.from('idees').update({ traite: next.traite }).eq('id', idee.id)
    setIdees((current) => current.map((item) => (item.id === idee.id ? next : item)))
    setOpenActionsId(null)
  }

  const quickScore = getScoreDraft(quickText)

  const top3 = useMemo(() => {
    return [...idees]
      .filter((idee) => !idee.archive && !idee.traite)
      .sort((a, b) => Number(b.score || 0) - Number(a.score || 0))
      .slice(0, 3)
  }, [idees])

  const activeCount = useMemo(
    () => idees.filter((idee) => !idee.traite).length,
    [idees],
  )

  const isRefining = typeFilter !== 'Tous' || sort !== 'score' || !hideDone || query.trim() !== '' || sphereFilter !== 'Toutes'

  const filteredIdees = useMemo(() => {
    const normalized = query.trim().toLowerCase()

    let list = idees.filter((idee) => {
      const matchType = typeFilter === 'Tous' || idee.type === typeFilter
      const matchDone = !hideDone || !idee.traite
      const matchSphere = sphereFilter === 'Toutes' || (idee.sphere ?? 'pro') === sphereFilter
      const text = `${idee.texte || ''} ${idee.titre || ''} ${idee.description || ''}`.toLowerCase()
      const matchQuery = !normalized || text.includes(normalized)

      const estRattachee = liensProjets.some(
        (lien) => String(lien.idee_id) === String(idee.id)
      )

      const matchVue =
        vueBibliotheque === 'projets'
          ? estRattachee
          : !estRattachee

      return matchType && matchDone && matchQuery && matchSphere && matchVue
    })

    if (sort === 'score') list = list.sort((a, b) => Number(b.score || 0) - Number(a.score || 0))
    if (sort === 'date') list = list.sort((a, b) => String(b.date_creation || '').localeCompare(String(a.date_creation || '')))
    if (sort === 'alpha') list = list.sort((a, b) => String(a.texte || '').localeCompare(String(b.texte || '')))

    return list
  }, [idees, query, typeFilter, hideDone, sort, sphereFilter, liensProjets, vueBibliotheque])

  const groupedByPeriod = useMemo(() => {
    const result = {}

    filteredIdees.forEach((idee) => {
      const period = periodLabel(idee.date_creation)
      if (!result[period]) result[period] = []
      result[period].push(idee)
    })

    return result
  }, [filteredIdees])

  const latestIdea = useMemo(() => {
    return [...idees]
      .filter((idee) => !idee.archive)
      .sort((a, b) => String(b.date_creation || '').localeCompare(String(a.date_creation || '')))[0]
  }, [idees])

  const lastIdeaLabel = latestIdea?.texte || latestIdea?.titre || 'Aucune idée pour l’instant'
  const lastIdeaDate = latestIdea?.date_creation ? formatDate(latestIdea.date_creation) : '—'
  const lastDechargeLabel = idees.length > 0 ? 'Aujourd’hui' : '—'
  const totalIdeas = idees.filter((idee) => !idee.archive).length


  function scoreTone(score) {
    const value = Number(score || 0)
    if (value >= 7) return 'is-high'
    if (value >= 5.5) return 'is-medium'
    return 'is-low'
  }

  function scoreLabel(score) {
    const value = Number(score || 0)
    if (value >= 7) return 'Important'
    if (value >= 5.5) return 'Moyen'
    return 'Faible'
  }

  function openLibrary() {
    setShowLibrary(true)

    window.setTimeout(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }, 40)
  }

  const libraryInputMode = query.trim() ? 'search' : quickText.trim() ? 'capture' : 'empty'

  if (selectedIdee) {
    return (
      <FicheIdee
        ideeInitiale={selectedIdee}
        projets={projets}
        onBack={() => setSelectedIdee(null)}
        onUpdated={(updated) => {
          setIdees((current) => current.map((idee) => (idee.id === updated.id ? updated : idee)))
          setSelectedIdee(updated)
        }}
        onDeleted={(id) => {
          setIdees((current) => current.filter((idee) => idee.id !== id))
        }}
        onUpgradeRequired={onUpgradeRequired}
      />
    )
  }

  return (
    <main className={`hb-feature-page hb-ideas-page hb-ideas-v2 ${showLibrary ? 'is-library-page' : 'is-reassurance-page'}`}>
      <section className="hb-ideas-v2-hero">
        <div className="hb-ideas-v2-brain" aria-hidden="true">
          <BulbSketch />
        </div>

        <p className="hb-kicker">Banque d’idées</p>

        <h1>Tu n’as plus besoin de tout retenir.</h1>

        <p>
          Toutes les idées que tu confies à HB+ sont ici.
          <strong> Tu peux avancer sereinement.</strong>
        </p>

        <div className={`hb-ideas-v2-capture ${libraryInputMode !== 'empty' ? 'is-active' : ''}`}>
          <span aria-hidden="true">💡</span>

          <input
            value={quickText || query}
            onChange={(event) => {
              const value = event.target.value
              setQuickText(value)
              setQuery(value)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && quickText.trim()) quickCreate()
            }}
            placeholder="Une idée te traverse l’esprit ? Écris-la ici... ou retrouve-la"
          />

          <Button variant="primary" onClick={quickCreate} disabled={!quickText.trim()}>
            Ajouter
          </Button>
        </div>

        {quickScore && (
          <div className={`hb-live-score ${classNameType(quickScore.type)} ${scoreTone(quickScore.score)}`}>
            <span>{quickScore.type}</span>
            <strong>{quickScore.score}/10 · {scoreLabel(quickScore.score)}</strong>
          </div>
        )}
      </section>

      <section className="hb-ideas-v2-layout">
        <div className="hb-ideas-v2-main">
          <section className="hb-ideas-safety-card">
            <div className="hb-ideas-safety-icon" aria-hidden="true">✓</div>

            <div>
              <h2>Tes idées sont en sécurité.</h2>
              <p>Tu peux avancer. Rien ne se perd ici.</p>
            </div>

            <div className="hb-ideas-safety-stat">
              <span>Idées gardées</span>
              <strong>{totalIdeas} idées</strong>
              <small>te libèrent l’esprit</small>
            </div>

            <div className="hb-ideas-safety-stat">
              <span>Dernière idée</span>
              <strong>{lastIdeaDate}</strong>
              <small>{lastIdeaLabel}</small>
            </div>

            <div className="hb-ideas-safety-stat">
              <span>Dernière décharge</span>
              <strong>{lastDechargeLabel}</strong>
              <small>{idees.length > 0 ? 'Ton esprit est plus léger' : 'Commence quand tu veux'}</small>
            </div>
          </section>

          <section className="hb-ideas-elevator" aria-label="Aller à la bibliothèque">
            <p>Chaque idée mérite d’être explorée.</p>
            <h2>Certaines attendent simplement le bon moment.</h2>
            <button type="button" onClick={openLibrary}>
              Voir toutes mes idées
              <span aria-hidden="true">↓</span>
            </button>
          </section>

          {showLibrary && (
            <section className="hb-ideas-library hb-ideas-library-reveal" id="hb-ideas-library">
            <div className="hb-ideas-library-header hb-ideas-library-header-v28">
                <button
                type="button"
                className="hb-ideas-back-to-safe"
                onClick={() => {
                  if (showCorbeille) {
                    setShowCorbeille(false)
                  } else {
                    setShowLibrary(false)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }
                }}
              >
                {showCorbeille ? '← Retour à la bibliothèque' : '← Retour à la banque'}
              </button>

              <div>
                <p className="hb-kicker">Bibliothèque</p>
                <h2>Quand tu seras prêt, elles seront là.</h2>
              </div>
            </div>

              {!showCorbeille && (
                <div className="hb-ideas-library-tabs">
                  <button
                    type="button"
                    className={vueBibliotheque === 'banque' ? 'is-active' : ''}
                    onClick={() => setVueBibliotheque('banque')}
                  >
                    Mes idées
                  </button>

                  <button
                    type="button"
                    className={vueBibliotheque === 'projets' ? 'is-active' : ''}
                    onClick={() => setVueBibliotheque('projets')}
                  >
                    Rattachées à un projet
                  </button>
                </div>
              )}
            <div className="hb-ideas-v2-toolbar">
              <div className="hb-ideas-filter-menu">
                <button
                  type="button"
                  className={`hb-ideas-filter-trigger ${filtersOpen ? 'is-active' : ''}`}
                  onClick={() => setFiltersOpen((value) => !value)}
                >
                  <span aria-hidden="true"></span>
                  {typeFilter === 'Tous' ? 'Toutes les idées' : TYPES.find((type) => type.id === typeFilter)?.label}
                  <small>· {SORTS.find((item) => item.id === sort)?.label}</small>
                  <strong aria-hidden="true">⌄</strong>
                </button>

                {filtersOpen && (
                  <div className="hb-ideas-filter-popover">
                    <p>Afficher</p>

                    {TYPES.map((type) => (
                      <button
                        key={type.id}
                        type="button"
                        className={typeFilter === type.id ? 'is-active' : ''}
                        onClick={() => setTypeFilter(type.id)}
                      >
                        {type.label}
                      </button>
                    ))}

                    <p>Sphère</p>

                    {['Toutes', 'pro', 'perso'].map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={sphereFilter === s ? 'is-active' : ''}
                        onClick={() => setSphereFilter(s)}
                      >
                        {s === 'Toutes' ? 'Toutes' : s === 'pro' ? 'Pro' : 'Perso'}
                      </button>
                    ))}

                    <hr />

                    <p>Trier par</p>

                    {SORTS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={sort === item.id ? 'is-active' : ''}
                        onClick={() => setSort(item.id)}
                      >
                        {item.label}
                      </button>
                    ))}

                    <hr />

                    <button
                      type="button"
                      className={hideDone ? 'is-active' : ''}
                      onClick={() => setHideDone((value) => !value)}
                    >
                      {hideDone ? '✓ ' : ''}Actives uniquement
                    </button>
                  </div>
                )}
              </div>

              {!showCorbeille && (
                <button type="button" className="hb-ideas-trash-btn" onClick={ouvrirCorbeille} aria-label="Corbeille">
                  <svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              )}
            </div>

            {showCorbeille && (
              <div className="hb-corbeille">
                <div className="hb-corbeille-head">
                </div>
                {corbeille.length === 0 ? (
                  <p className="hb-corbeille-empty">La corbeille est vide.</p>
                ) : (
                  <div className="hb-lib-list">
                    {corbeille.map((idee) => (
                      <div key={idee.id} className="hb-lib-row hb-corbeille-row">
                        <span className="hb-lib-title">{idee.texte}</span>
                        <span className="hb-lib-meta">
                              {idee.type || 'Idée'} · {formatDate(idee.date_creation)} ·{' '}
                              <span style={{ color: (idee.sphere ?? 'pro') === 'perso' ? '#e26d8f' : '#94a3b8', fontWeight: 600 }}>
                                {(idee.sphere ?? 'pro') === 'perso' ? 'Perso' : 'Pro'}
                              </span>
                            </span>
                        <span className="hb-lib-actions" style={{ display: 'flex' }}>
                          <button type="button" className="hb-lib-act" onClick={() => restaurerIdee(idee)}>Restaurer</button>
                          <button type="button" className="hb-lib-act hb-lib-act-danger" onClick={() => viderIdee(idee)}>Supprimer</button>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="hb-ideas-stream" style={{ display: showCorbeille ? 'none' : undefined }}>
              {loading ? (
                <div className="hb-loading">Chargement...</div>
              ) : filteredIdees.length === 0 ? (
                <EmptyState
                  sketch={<BulbSketch />}
                  title="Rien ici pour l’instant."
                  description="Tout ce que tu déposeras restera en sécurité jusqu’à ce que tu sois prêt à agir."
                  actionLabel="Faire une décharge"
                  onAction={() => onNavigate?.('decharge')}
                />
              ) : (
                Object.entries(groupedByPeriod).map(([period, list]) => (
                  <div key={period} className="hb-idea-period">
                    <p>{period}</p>

                    <div className="hb-lib-list">
                      {list.map((idee) => {
                        const typeKey = idee.type === 'Idée' ? 'idee' : idee.type === 'Préoccupation' ? 'preo' : 'tache'
                        const tone = idee.score >= 7 ? 'high' : idee.score >= 5.8 ? 'mid' : 'low'
                          const liensIdee =
                            liensProjets.filter(
                              (lien) =>
                                String(lien.idee_id) ===
                                String(idee.id)
                            )

                          const nomsProjets =
                            liensIdee
                              .map((lien) =>
                                projets.find(
                                  (projet) =>
                                    String(projet.id) ===
                                    String(lien.projet_id)
                                )?.nom
                              )
                              .filter(Boolean)
                        return (
                          <div
                            key={idee.id}
                            className={`hb-lib-row t-${typeKey} ${idee.traite ? 'is-done' : ''}`}
                            onClick={() => setSelectedIdee(idee)}
                          >
                            <span className="hb-lib-dot" />
                            {idee.est_top3 && (
                              <span className="hb-lib-star" title="Dans ton TOP 3" aria-label="Dans ton TOP 3">★</span>
                            )}
                            <span className="hb-lib-title">{idee.texte}</span>
                            <span className="hb-lib-meta">
                              {idee.type || 'Idée'} · {formatDate(idee.date_creation)} ·{' '}
                              <span style={{ color: (idee.sphere ?? 'pro') === 'perso' ? '#e26d8f' : '#94a3b8', fontWeight: 600 }}>
                                {(idee.sphere ?? 'pro') === 'perso' ? 'Perso' : 'Pro'}
                              </span>
                                {vueBibliotheque === 'projets' && nomsProjets.length > 0 && (
                                  <>
                                    {' · '}
                                    <strong>
                                      Projet : {nomsProjets.join(', ')}
                                    </strong>
                                  </>
                                )}
                            </span>
                              <span
                                className="hb-lib-actions"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {vueBibliotheque === 'projets' ? (
                                  <>
                                    <button
                                      type="button"
                                      className="hb-lib-act"
                                      onClick={() => setSelectedIdee(idee)}
                                    >
                                      Ouvrir
                                    </button>

                                    <button
                                      type="button"
                                      className="hb-lib-act"
                                      onClick={() => remettreEnBanque(idee)}
                                    >
                                      Remettre en banque
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      className="hb-lib-act"
                                      onClick={() => ideeVersProjet(idee)}
                                    >
                                      ＋ Projet
                                    </button>

                                    <button
                                      type="button"
                                      className="hb-lib-act"
                                      onClick={() => promoteTop3(idee)}
                                    >
                                      {idee.est_top3 ? '★ Retirer du TOP 3' : '★ TOP 3'}
                                    </button>

                                    <button
                                      type="button"
                                      className="hb-lib-act hb-lib-act-ic"
                                      aria-label="Archiver"
                                      onClick={() => archiveIdee(idee)}
                                    >
                                      <svg viewBox="0 0 24 24">
                                        <path
                                          d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"
                                          fill="none"
                                          stroke="currentColor"
                                          strokeWidth="1.8"
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                        />
                                      </svg>
                                    </button>
                                  </>
                                )}
                              </span>
                            <span className={`hb-lib-score s-${tone}`}>{Number(idee.score || 0).toFixed(1)}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
            </section>
          )}
        </div>
      </section>
    </main>
  )
}
