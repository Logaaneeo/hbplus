import {
  useEffect,
  useRef,
  useState } from 'react'
import { supabase } from '../../services/supabase/client.js'
import './FicheIdeeHB.css'
import { dateLocaleKey } from '../../utils/dateLocal.js'


import {
  mettreAJourIdeeEtSynchroniserProjet,
  archiverIdeeEtSynchroniserProjet,
  lierIdeeEtSynchroniserProjet,
} from '../../services/projectProgressService.js'
function formatDate(value) {
  if (!value) return '—'

  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(value))
}

function formatDateTime(value) {
  if (!value) return ''

  const date = new Date(value)
  const today = new Date()

  const todayKey = dateLocaleKey(today)
  const dateKey = dateLocaleKey(date)

  if (dateKey === todayKey) {
    return `Aujourd’hui · ${date.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    })}`
  }

  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}


function ficheIdeeDraftKey(userId, ideeId) {
  return `hbplus_idee_draft_${userId}_${ideeId}`
}

function ficheIdeeNoteDraftKey(userId, ideeId) {
  return `hbplus_idee_note_draft_${userId}_${ideeId}`
}

function lireBrouillonIdee(userId, ideeId) {
  if (!userId || !ideeId) return null

  try {
    const raw = localStorage.getItem(
      ficheIdeeDraftKey(userId, ideeId)
    )

    return raw ? JSON.parse(raw) : null
  } catch (error) {
    console.error('[HB+] Lecture brouillon idée :', error)
    return null
  }
}

function sauvegarderBrouillonIdee(userId, idee) {
  if (!userId || !idee?.id) return

  try {
    localStorage.setItem(
      ficheIdeeDraftKey(userId, idee.id),
      JSON.stringify({
        texte: idee.texte || '',
        description: idee.description || '',
        pourquoi: idee.pourquoi || '',
        updatedAt: new Date().toISOString(),
      })
    )
  } catch (error) {
    console.error('[HB+] Sauvegarde brouillon idée :', error)
  }
}

function effacerBrouillonIdeeSiSauve(userId, idee) {
  if (!userId || !idee?.id) return

  try {
    const key = ficheIdeeDraftKey(userId, idee.id)
    const raw = localStorage.getItem(key)

    if (!raw) return

    const draft = JSON.parse(raw)

    const correspond =
      (draft?.texte || '') === (idee.texte || '') &&
      (draft?.description || '') === (idee.description || '') &&
      (draft?.pourquoi || '') === (idee.pourquoi || '')

    /*
     * On ne supprime le brouillon que s'il correspond
     * exactement à ce qui vient d'être sauvegardé.
     *
     * Si l'utilisatrice a continué à écrire pendant
     * l'appel Supabase, son brouillon plus récent reste intact.
     */
    if (correspond) {
      localStorage.removeItem(key)
    }
  } catch (error) {
    console.error('[HB+] Nettoyage brouillon idée :', error)
  }
}

function lireBrouillonNoteIdee(userId, ideeId) {
  if (!userId || !ideeId) return ''

  try {
    return (
      localStorage.getItem(
        ficheIdeeNoteDraftKey(userId, ideeId)
      ) || ''
    )
  } catch (error) {
    console.error('[HB+] Lecture brouillon note :', error)
    return ''
  }
}

function sauvegarderBrouillonNoteIdee(
  userId,
  ideeId,
  value
) {
  if (!userId || !ideeId) return

  try {
    const key =
      ficheIdeeNoteDraftKey(userId, ideeId)

    if (!value) {
      localStorage.removeItem(key)
      return
    }

    localStorage.setItem(key, value)
  } catch (error) {
    console.error('[HB+] Sauvegarde brouillon note :', error)
  }
}

export default function FicheIdeeHB({
  user,
  ideeInitiale,
  projets = [],
  onBack,
  onUpdated,
  onDeleted,
}) {
  const [idee, setIdee] = useState(ideeInitiale)

  const [saving, setSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState(null)

  const [notes, setNotes] = useState([])
  const [nouvelleNote, setNouvelleNote] = useState('')
  const [ajoutNote, setAjoutNote] = useState(false)

  const [historique, setHistorique] = useState([])

  const [projetMenu, setProjetMenu] = useState(false)
  const [scoreHelpOpen, setScoreHelpOpen] = useState(false)
  const [linkedProjectId, setLinkedProjectId] = useState('')
  const [links, setLinks] = useState([])

  const saveTimer = useRef(null)

  async function chargerFiche() {
    await Promise.all([
      chargerNotes(),
      chargerHistorique(),
      chargerLiens(),
    ])
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const utilisateurId =
        user?.id ||
        ideeInitiale?.utilisateur_id

      const brouillon =
        lireBrouillonIdee(
          utilisateurId,
          ideeInitiale?.id
        )

      const ideeARestaurer = brouillon
        ? {
            ...ideeInitiale,
            texte:
              brouillon.texte ??
              ideeInitiale.texte ??
              '',
            description:
              brouillon.description ??
              ideeInitiale.description ??
              '',
            pourquoi:
              brouillon.pourquoi ??
              ideeInitiale.pourquoi ??
              '',
          }
        : ideeInitiale

      setIdee(ideeARestaurer)

      setNouvelleNote(
        lireBrouillonNoteIdee(
          utilisateurId,
          ideeInitiale?.id
        )
      )
    }, 0)

    return () => {
      window.clearTimeout(timer)
    }
  }, [ideeInitiale, user?.id])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      chargerFiche()
    }, 0)

    return () => {
      window.clearTimeout(timer)
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }

    // Le contenu de la fiche doit être rechargé quand l'idée change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idee.id])

  async function chargerNotes() {
    const { data, error } = await supabase
      .from('idee_notes')
      .select('*')
      .eq('idee_id', idee.id)
      .order('created_at', { ascending: false })

    if (error) {
      console.warn('Notes indisponibles :', error.message)
      setNotes([])
      return
    }

    setNotes(data || [])
  }

  async function chargerHistorique() {
    const { data, error } = await supabase
      .from('idee_historique')
      .select('*')
      .eq('idee_id', idee.id)
      .order('created_at', { ascending: false })
      .limit(30)

    if (error) {
      console.warn('Historique indisponible :', error.message)
      setHistorique([])
      return
    }

    setHistorique(data || [])
  }

  async function chargerLiens() {
    const { data, error } = await supabase
      .from('idees_projets')
      .select('*')
      .eq('idee_id', idee.id)

    if (error) {
      console.warn('Liens projets indisponibles :', error.message)
      return
    }

    setLinks(data || [])
  }

  function updateField(field, value) {
    const next = {
      ...idee,
      [field]: value,
    }

    setIdee(next)

    sauvegarderBrouillonIdee(
      user?.id || idee?.utilisateur_id,
      next
    )

    if (saveTimer.current) {
      clearTimeout(saveTimer.current)
    }

    saveTimer.current = setTimeout(() => {
      saveIdee(next, field)
    }, 1200)
  }

  async function saveIdee(next, field) {
    setSaving(true)

    const updated = await mettreAJourIdeeEtSynchroniserProjet(
      next.id,
      {
        texte: next.texte || '',
        description: next.description || '',
        pourquoi: next.pourquoi || '',
      }
    )

    if (!updated) {
      console.error('Erreur sauvegarde idée.')
      setSaving(false)
      return
    }

    setLastSaved(
      new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    )

    onUpdated?.(next)

    effacerBrouillonIdeeSiSauve(
      user?.id || next?.utilisateur_id,
      next
    )

    const actions = {
      texte: 'Titre modifié',
      description: 'Description modifiée',
      pourquoi: 'Détail de l’idée modifié',
    }

    if (actions[field]) {
      await ajouterHistorique(actions[field])
    }

    setSaving(false)
  }

  async function ajouterHistorique(action) {
    const utilisateurId = user?.id || idee?.utilisateur_id

    if (!utilisateurId || !idee?.id) {
      console.error('Historique : utilisateur ou idée manquant.', {
        utilisateurId,
        ideeId: idee?.id,
      })
      return false
    }

    const { error } = await supabase
      .from('idee_historique')
      .insert({
        idee_id: idee.id,
        utilisateur_id: utilisateurId,
        action,
      })

    if (error) {
      console.error('Erreur ajout historique :', error)
      return false
    }

    await chargerHistorique()
    return true
  }

  async function ajouterNote() {
    const contenu = nouvelleNote.trim()
    const utilisateurId = user?.id || idee?.utilisateur_id

    if (!contenu || ajoutNote) return

    if (!utilisateurId || !idee?.id) {
      console.error('Note : utilisateur ou idée manquant.', {
        utilisateurId,
        ideeId: idee?.id,
      })
      return
    }

    setAjoutNote(true)

    try {
      const { data, error } = await supabase
        .from('idee_notes')
        .insert({
          idee_id: idee.id,
          utilisateur_id: utilisateurId,
          contenu,
        })
        .select()
        .single()

      if (error) throw error

      setNouvelleNote('')

      sauvegarderBrouillonNoteIdee(
        utilisateurId,
        idee.id,
        ''
      )

      if (data) {
        setNotes((prev) => [data, ...prev])
      } else {
        await chargerNotes()
      }

      await ajouterHistorique('Note ajoutée')
    } catch (error) {
      console.error('Erreur ajout note :', error)
      alert("La note n'a pas pu être ajoutée. Réessaie dans un instant.")
    } finally {
      setAjoutNote(false)
    }
  }

  async function supprimerNote(id) {
    const { error } = await supabase
      .from('idee_notes')
      .delete()
      .eq('id', id)

    if (error) {
      console.error('Erreur suppression note :', error)
      return
    }

    setNotes((prev) =>
      prev.filter((note) => String(note.id) !== String(id))
    )

    await ajouterHistorique('Note supprimée')
  }

  async function associerProjet() {
    if (!linkedProjectId) return

    const existe = links.some(
      (link) =>
        String(link.projet_id) === String(linkedProjectId)
    )

    if (existe) {
      setProjetMenu(false)
      return
    }

    const lien = await lierIdeeEtSynchroniserProjet(
      idee.id,
      linkedProjectId
    )

    if (!lien) return

    const projet = projets.find(
      (item) =>
        String(item.id) === String(linkedProjectId)
    )

    await ajouterHistorique(
      projet
        ? `Associée au projet « ${projet.nom} »`
        : 'Associée à un projet'
    )

    setLinkedProjectId('')
    setProjetMenu(false)

    await chargerLiens()
  }

  async function supprimerIdee() {
    const ok = window.confirm(
      'Supprimer cette idée ? Elle sera placée dans la corbeille.'
    )

    if (!ok) return

    const archived =
      await archiverIdeeEtSynchroniserProjet(
        user?.id || idee.utilisateur_id,
        idee.id,
        {
          raison_sortie:
            'Élément archivé depuis la fiche idée.',
        }
      )

    if (!archived) {
      console.error(
        'Erreur suppression idée.'
      )
      return
    }

    onDeleted?.(idee.id)
    onBack?.()
  }

  const projectNames = Object.fromEntries(
    projets.map((projet) => [
      String(projet.id),
      projet.nom,
    ])
  )

  const scoreValue = Number(idee.score || 0)

  const scoreLabel = scoreValue
    .toFixed(1)
    .replace('.', ',')

  const impactValue = Number(idee.impact || 1)
  const urgenceValue = Number(idee.urgence || 1)
  const effortValue = Number(idee.effort || 1)
  const clarteValue = Number(idee.clarte || 1)

  const pointsForts = []
  const pointsAttention = []

  if (impactValue >= 4) {
    pointsForts.push('son impact potentiel est élevé')
  } else if (impactValue <= 2) {
    pointsAttention.push('son impact reste encore limité')
  }

  if (urgenceValue >= 4) {
    pointsForts.push('elle mérite une attention assez rapide')
  } else if (urgenceValue <= 2) {
    pointsAttention.push('elle n’est pas particulièrement urgente')
  }

  if (clarteValue >= 4) {
    pointsForts.push('l’idée est déjà bien définie')
  } else if (clarteValue <= 2) {
    pointsAttention.push('elle demande encore à être clarifiée')
  }

  if (effortValue <= 2) {
    pointsForts.push('elle semble relativement simple à mettre en mouvement')
  } else if (effortValue >= 4) {
    pointsAttention.push('elle demande un effort important')
  }

  const scoreIntro =
    scoreValue >= 8
      ? 'Cette idée ressort comme très solide.'
      : scoreValue >= 6
        ? 'Cette idée présente un bon potentiel.'
        : scoreValue >= 4
          ? 'Cette idée mérite encore d’être creusée.'
          : 'Cette idée peut rester au chaud pour le moment.'

  return (
    <main className="hb-idea-two">

      {/* TOP BAR */}
      <header className="hb-idea-two__topbar">

        <button
          type="button"
          className="hb-idea-two__back"
          onClick={onBack}
        >
          ← Retour aux idées
        </button>

        <div className="hb-idea-two__actions">

          <div className="hb-idea-two__project-control">

            <button
              type="button"
              className="hb-idea-two__associate"
              onClick={() =>
                setProjetMenu((current) => !current)
              }
            >
              <span>↗</span>
              Associer à un projet
            </button>

            {projetMenu && (
              <div className="hb-idea-two__project-menu">

                <span>Associer l’idée</span>

                <select
                  value={linkedProjectId}
                  onChange={(event) =>
                    setLinkedProjectId(event.target.value)
                  }
                >
                  <option value="">
                    Choisir un projet…
                  </option>

                  {projets.map((projet) => (
                    <option
                      key={projet.id}
                      value={projet.id}
                    >
                      {projet.nom}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={!linkedProjectId}
                  onClick={associerProjet}
                >
                  Associer
                </button>

              </div>
            )}

          </div>

          <button
            type="button"
            className="hb-idea-two__delete"
            onClick={supprimerIdee}
          >
            Supprimer
          </button>

        </div>

      </header>


      {/* HERO */}
      <section className="hb-idea-two__hero">

        <div className="hb-idea-two__icon">
          ✦
        </div>

        <div className="hb-idea-two__hero-content">

          <span className="hb-idea-two__kicker">
            Idée
          </span>

          <textarea
            className="hb-idea-two__title"
            value={idee.texte || ''}
            onChange={(event) =>
              updateField('texte', event.target.value)
            }
            placeholder="Titre de l’idée"
            rows={1}
          />

          <textarea
            className="hb-idea-two__description"
            value={idee.description || ''}
            onChange={(event) =>
              updateField(
                'description',
                event.target.value
              )
            }
            placeholder="Une courte phrase pour te rappeler immédiatement ce que tu avais en tête…"
            rows={2}
          />

          <div className="hb-idea-two__meta">

            <span>
              Créée le {formatDate(idee.date_creation)}
            </span>

            <span>·</span>

            <span>
              {saving
                ? 'Sauvegarde…'
                : lastSaved
                  ? `Modifiée à ${lastSaved}`
                  : 'Sauvegarde automatique'}
            </span>

          </div>

          {links.length > 0 && (
            <div className="hb-idea-two__projects">

              {links.map((link) => (
                <span key={link.id || link.projet_id}>
                  ↗{' '}
                  {projectNames[
                    String(link.projet_id)
                  ] || 'Projet'}
                </span>
              ))}

            </div>
          )}

        </div>

        <div className="hb-idea-two__score-area">

          <div className="hb-idea-two__score-badge">

            <span className="hb-idea-two__score-label">
              Score HB+
            </span>

            <strong>
              {scoreLabel}
            </strong>

            <small>/10</small>

            <button
              type="button"
              className="hb-idea-two__score-help"
              aria-label="Comprendre le score HB+"
              aria-expanded={scoreHelpOpen}
              onClick={() =>
                setScoreHelpOpen((current) => !current)
              }
            >
              ?
            </button>

          </div>

          {scoreHelpOpen && (

            <div className="hb-idea-two__score-popover">

              <div className="hb-idea-two__score-popover-head">

                <div>
                  <span>Score HB+</span>
                  <strong>
                    Pourquoi {scoreLabel}/10 ?
                  </strong>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setScoreHelpOpen(false)
                  }
                  aria-label="Fermer"
                >
                  ×
                </button>

              </div>

              <p className="hb-idea-two__score-intro">
                {scoreIntro}
              </p>

              <div className="hb-idea-two__score-method">

                <span>
                  HB+ observe quatre signaux :
                </span>

                <div>
                  <span>Impact</span>
                  <span>Urgence</span>
                  <span>Clarté</span>
                  <span>Effort</span>
                </div>

              </div>

              {pointsForts.length > 0 && (

                <div className="hb-idea-two__score-reading">

                  <span className="is-positive">
                    Ce qui soutient le score
                  </span>

                  <p>
                    {pointsForts
                      .map(
                        (texte, index) =>
                          `${index === 0 ? '' : ' ; '}${texte}`
                      )
                      .join('')}.
                  </p>

                </div>

              )}

              {pointsAttention.length > 0 && (

                <div className="hb-idea-two__score-reading">

                  <span>
                    Ce qui le tempère
                  </span>

                  <p>
                    {pointsAttention
                      .map(
                        (texte, index) =>
                          `${index === 0 ? '' : ' ; '}${texte}`
                      )
                      .join('')}.
                  </p>

                </div>

              )}

              <div className="hb-idea-two__score-footnote">
                Tu n’as rien à noter toi-même.
                HB+ utilise ces informations pour t’aider à
                faire ressortir ce qui compte.
              </div>

            </div>

          )}

        </div>

      </section>


      {/* DEUX COLONNES */}
      <div className="hb-idea-two__grid">

        {/* COLONNE GAUCHE */}
        <section className="hb-idea-two__main">

          <div className="hb-idea-two__block-head">

            <div className="hb-idea-two__block-icon">
              ✎
            </div>

            <div>
              <h2>Détail de l’idée</h2>

              <p>
                Développe librement tout ce que tu veux garder autour de cette idée.
              </p>
            </div>

          </div>

          <textarea
            className="hb-idea-two__editor"
            value={idee.pourquoi || ''}
            onChange={(event) =>
              updateField(
                'pourquoi',
                event.target.value
              )
            }
            placeholder="Contexte, fonctionnement, pistes, réflexion, éléments importants, ce que tu imagines déjà…"
            rows={20}
          />

        </section>


        {/* COLONNE DROITE */}
        <aside className="hb-idea-two__sidebar">

          {/* NOTES */}
          <section className="hb-idea-two__notes">

            <div className="hb-idea-two__side-title">

              <div className="hb-idea-two__block-icon">
                +
              </div>

              <div>
                <h2>Notes</h2>
                <p>Les nouvelles réflexions autour de l’idée.</p>
              </div>

            </div>


            <div className="hb-idea-two__composer">

              <textarea
                value={nouvelleNote}
                onChange={(event) => {
                  const value = event.target.value

                  setNouvelleNote(value)

                  sauvegarderBrouillonNoteIdee(
                    user?.id || idee?.utilisateur_id,
                    idee?.id,
                    value
                  )
                }}
                placeholder="Ajouter une note…"
                rows={3}
                onKeyDown={(event) => {
                  if (
                    event.key === 'Enter' &&
                    (event.metaKey || event.ctrlKey)
                  ) {
                    event.preventDefault()
                    ajouterNote()
                  }
                }}
              />

              <div className="hb-idea-two__composer-bottom">

                <span>
                  ⌘ + Entrée
                </span>

                <button
                  type="button"
                  onClick={ajouterNote}
                  disabled={
                    ajoutNote ||
                    !nouvelleNote.trim()
                  }
                >
                  {ajoutNote ? 'Ajout…' : 'Ajouter'}
                </button>

              </div>

            </div>


            <div className="hb-idea-two__note-list">

              {notes.length === 0 ? (

                <div className="hb-idea-two__empty">
                  Aucune note pour le moment.
                </div>

              ) : (

                notes.map((note) => (
                  <article
                    key={note.id}
                    className="hb-idea-two__note"
                  >

                    <div className="hb-idea-two__note-top">

                      <time>
                        {formatDateTime(note.created_at)}
                      </time>

                      <button
                        type="button"
                        onClick={() =>
                          supprimerNote(note.id)
                        }
                      >
                        ×
                      </button>

                    </div>

                    <p>
                      {note.contenu}
                    </p>

                  </article>
                ))

              )}

            </div>

          </section>


          {/* HISTORIQUE */}
          <section className="hb-idea-two__history">

            <div className="hb-idea-two__side-title">

              <div className="hb-idea-two__block-icon">
                ↺
              </div>

              <div>
                <h2>Historique</h2>
                <p>HB+ garde le fil.</p>
              </div>

            </div>


            <div className="hb-idea-two__history-list">

              {historique.length === 0 ? (

                <div className="hb-idea-two__history-row">

                  <span className="hb-idea-two__history-dot" />

                  <div>
                    <strong>Idée créée</strong>
                    <time>
                      {formatDate(idee.date_creation)}
                    </time>
                  </div>

                </div>

              ) : (

                historique.map((item) => (

                  <div
                    key={item.id}
                    className="hb-idea-two__history-row"
                  >

                    <span className="hb-idea-two__history-dot" />

                    <div>

                      <strong>
                        {item.action}
                      </strong>

                      <time>
                        {formatDateTime(
                          item.created_at
                        )}
                      </time>

                    </div>

                  </div>

                ))

              )}

            </div>

          </section>

        </aside>

      </div>

    </main>
  )
}
