import {
  useEffect,
  useMemo,
  useState,
  } from 'react'
import BulbSketch from '../../components/sketches/Bulb.jsx'
import { EmptyState } from '../../components/ui/index.js'
import { supabase } from '../../services/supabase/client.js'
import {
  restaurerIdeeAvecSynchronisation,
  ajouterAuTop3,
  retirerDuTop3,
  creerProjet,
} from '../../db.js'
import { useTempsReel } from '../../hooks/useTempsReel.js'
import DechargePage from '../decharge/DechargePage'
import FicheIdeeHB from './FicheIdeeHB.jsx'
import {
  supprimerIdeeEtSynchroniserProjet,
  archiverIdeeEtSynchroniserProjet,
  lierIdeeEtSynchroniserProjet,
  delierIdeeEtSynchroniserProjet,
} from '../../services/projectProgressService.js'
const TYPES = [
  { id: 'Tous', label: 'Toutes' },
  { id: 'Idée', label: 'Idées' },
  { id: 'Tâche', label: 'Tâches' },
]

const SORTS = [
  { id: 'score', label: 'Importance' },
  { id: 'date', label: 'Plus récentes' },
  { id: 'alpha', label: 'Alphabétique' },
]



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






export default function IdeesPage({
  user,
  onNavigate,
  ideeOuverte = null,
  onUpgradeRequired,
}) {
  const [idees, setIdees] = useState([])
  const [dechargeOpen, setDechargeOpen] = useState(false)
  const [projets, setProjets] = useState([])
  const [liensProjets, setLiensProjets] = useState([])
  const [vueBibliotheque, setVueBibliotheque] = useState('banque')
  const [selectedIdee, setSelectedIdee] = useState(null)

  const [query] = useState('')
  const [sphereFilter, setSphereFilter] = useState('Toutes')
  const [typeFilter, setTypeFilter] = useState('Tous')
  const [sort, setSort] = useState('score')
  const [hideDone, setHideDone] = useState(true)
  const [loading, setLoading] = useState(true)

  const [filtersOpen, setFiltersOpen] = useState(false)
  const [showLibrary, setShowLibrary] = useState(false)
  const [, setOpenActionsId] = useState(null)

  const [showCorbeille, setShowCorbeille] = useState(false)
  const [corbeille, setCorbeille] = useState([])

  async function ouvrirCorbeille() {
    const { data } = await supabase.from('idees').select('*').eq('utilisateur_id', user.id).eq('archive', true).order('created_at', { ascending: false })
    setCorbeille(data || [])
    setShowCorbeille(true)
  }

  async function restaurerIdee(idee) {
    if (!idee?.id || !user?.id) return

    const restored =
      await restaurerIdeeAvecSynchronisation(
        user.id,
        idee.id
      )

    const row =
      Array.isArray(restored)
        ? restored[0]
        : restored

    if (!row) {
      console.error(
        '[HB+] Impossible de restaurer cet élément.'
      )
      return
    }

    setCorbeille((current) =>
      current.filter(
        (item) =>
          String(item.id) !== String(idee.id)
      )
    )

    setIdees((current) => [
      row,
      ...current.filter(
        (item) =>
          String(item.id) !== String(row.id)
      ),
    ])
  }

  async function viderIdee(idee) {
    if (!idee?.id || !user?.id) return

    const ok = window.confirm(
      'Supprimer définitivement cette idée ? Cette action est irréversible.'
    )

    if (!ok) return

    const supprimee =
      await supprimerIdeeEtSynchroniserProjet(
        user.id,
        idee.id
      )

    if (!supprimee) {
      console.error(
        '[HB+] Impossible de supprimer définitivement cet élément.'
      )
      return
    }

    setCorbeille((current) =>
      current.filter(
        (item) =>
          String(item.id) !== String(idee.id)
      )
    )

    setIdees((current) =>
      current.filter(
        (item) =>
          String(item.id) !== String(idee.id)
      )
    )
  }

  useEffect(() => {
    loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  const ideeAffichee =
    selectedIdee ||
    (
      ideeOuverte?.id
        ? (
            idees.find(
              (idee) =>
                String(idee.id) ===
                String(ideeOuverte.id)
            ) || ideeOuverte
          )
        : null
    )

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
    () => {
      loadAll()
    },
    [
      'idees',
      'idees_projets',
      'projets',
    ]
  )

  async function archiveIdee(idee) {
    const archived =
      await archiverIdeeEtSynchroniserProjet(
        user.id,
        idee.id,
        {
          raison_sortie:
            'Élément archivé depuis la Banque à idées.',
        }
      )

    if (!archived) return

    setIdees((current) =>
      current.filter(
        (item) => item.id !== idee.id
      )
    )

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
    const projetsCrees =
      await creerProjet({
        nom: idee.texte,
        utilisateur_id: user.id,
        statut: 'En cours',
        progression: 0,
        archive: false,
      })

    const nouveauProjet =
      Array.isArray(projetsCrees)
        ? projetsCrees[0]
        : projetsCrees

    if (!nouveauProjet) {
      console.error(
        'Erreur création projet.'
      )
      return
    }

    const lien = await lierIdeeEtSynchroniserProjet(
      idee.id,
      nouveauProjet.id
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

  async function remettreEnBanque(idee) {
    if (!idee?.id) return

    const delie =
      await delierIdeeEtSynchroniserProjet(
        idee.id,
        user.id
      )

    if (!delie) {
      console.error(
        'Erreur remise en banque.'
      )
      return
    }

    setLiensProjets((current) =>
      current.filter(
        (lien) =>
          String(lien.idee_id) !== String(idee.id)
      )
    )

  }

  const filteredIdees = useMemo(() => {
    const normalized = query.trim().toLowerCase()

    let list = idees.filter((idee) => {
      if (idee.type === 'Préoccupation') {
        return false
      }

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
  const lastIdeaDate = latestIdea?.date_creation ? formatDate(latestIdea.date_creation) : ' '
  const lastDechargeLabel = idees.length > 0 ? 'Aujourd’hui' : ' '
  /*
   * Le bandeau "Idées gardées" compte uniquement
   * les véritables idées.
   *
   * La table `idees` est la source centrale de HB+ et contient
   * également des tâches et des préoccupations.
   * Elles ne doivent donc pas gonfler ce compteur.
   */
  const totalIdeas = idees.filter(
    (idee) =>
      !idee.archive &&
      idee.type === 'Idée'
  ).length


  async function terminerDechargeOverlay() {
    setDechargeOpen(false)

    await loadAll()

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  function openLibrary() {
    setShowLibrary(true)

    window.setTimeout(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }, 40)
  }

  if (ideeAffichee) {
    return (
      <FicheIdeeHB
        user={user}
        ideeInitiale={ideeAffichee}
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
    <>
      <main className={`hb-feature-page hb-ideas-page hb-ideas-v2 ${showLibrary ? 'is-library-page' : 'is-reassurance-page'}`}>
      <section className="hb-ideas-v2-hero">
        <div className="hb-ideas-v2-brain" aria-hidden="true">
          <BulbSketch />
        </div>

        <p className="hb-kicker">Banque d’idées</p>

        <h1 className="hb-type-t1">Tu n’as plus besoin de tout retenir.</h1>

        <p>
          Toutes les idées que tu confies à HB+ sont ici.
          <strong> Tu peux avancer sereinement.</strong>
        </p>

        <button
          type="button"
          className="hb-ideas-decharge-trigger"
          onClick={() => setDechargeOpen(true)}
        >
          <span aria-hidden="true">＋</span>
          Décharger mon esprit
        </button>


      </section>

      <section className="hb-ideas-v2-layout">
        <div className="hb-ideas-v2-main">
          <section className="hb-ideas-safety-card">
            <div className="hb-ideas-safety-icon" aria-hidden="true">✓</div>

            <div>
              <h2 className="hb-type-t3">Tes idées sont en sécurité.</h2>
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
            <h2 className="hb-type-t3">Certaines attendent simplement le bon moment.</h2>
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
                <h2 className="hb-type-t3">Quand tu seras prêt, elles seront là.</h2>
              </div>
            </div>

            <div className="hb-ideas-v2-toolbar">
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
                  onAction={() => setDechargeOpen(true)}
                />
              ) : (
                Object.entries(groupedByPeriod).map(([period, list]) => (
                  <div key={period} className="hb-idea-period">
                    <p>{period}</p>

                    <div className="hb-lib-list">
                      {list.map((idee) => {
                        const typeKey = idee.type === 'Idée' ? 'idee' : 'tache'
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

      {dechargeOpen && (
        <div
          className="hb-decharge-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Décharger mon esprit"
        >
          <div className="hb-decharge-modal-shell">

            <button
              type="button"
              className="hb-decharge-overlay-close"
              onClick={() => setDechargeOpen(false)}
              aria-label="Fermer la décharge"
            >
              ×
            </button>

            <DechargePage
              user={user}
              onFinish={terminerDechargeOverlay}
              onNavigate={onNavigate}
              onUpgradeRequired={onUpgradeRequired}
            />

          </div>
        </div>
      )}
    </>
  )
}
