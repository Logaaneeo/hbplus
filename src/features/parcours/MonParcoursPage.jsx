import { useEffect, useMemo, useState } from 'react'
import '../../styles/pages/parcours.css'
import { Card, EmptyState, PageHeader } from '../../components/ui/index.js'
import BrainSketch from '../../components/sketches/Brain.jsx'
import { supabase } from '../../services/supabase/client.js'
import { useTempsReel } from '../../hooks/useTempsReel.js'
import { dateLocaleKey } from '../../utils/dateLocal.js'

const BADGES = [
  {
    id: 'first_dump',
    title: 'Première décharge',
    condition: 'Faire une première décharge mentale.',
    unlocked: (stats) => stats.totalDecharges >= 1,
  },
  {
    id: 'streak_7',
    title: '7 jours de clarté',
    condition: 'Atteindre 7 jours de streak.',
    unlocked: (stats) => stats.streak >= 7,
  },
  {
    id: 'streak_30',
    title: '30 jours solides',
    condition: 'Atteindre 30 jours de streak.',
    unlocked: (stats) => stats.streak >= 30,
  },
  {
    id: 'ideas_10',
    title: '10 idées capturées',
    condition: 'Créer 10 idées.',
    unlocked: (stats) => stats.totalIdees >= 10,
  },
  {
    id: 'ideas_50',
    title: '50 idées conservées',
    condition: 'Créer 50 idées.',
    unlocked: (stats) => stats.totalIdees >= 50,
  },
  {
    id: 'tasks_10',
    title: '10 tâches terminées',
    condition: 'Terminer 10 tâches.',
    unlocked: (stats) => stats.totalTachesCompletees >= 10,
  },
  {
    id: 'project_done',
    title: 'Premier projet terminé',
    condition: 'Terminer un premier projet.',
    unlocked: (stats) => stats.projetsTermines >= 1,
  },
  {
    id: 'score_7',
    title: 'Priorités nettes',
    condition: 'Obtenir un score 5S moyen supérieur à 7.',
    unlocked: (stats) => stats.scoreMoyen >= 7,
  },
  {
    id: 'planning_5',
    title: 'Temps protégé',
    condition: 'Ajouter 5 événements au planning.',
    unlocked: (stats) => stats.totalEvenements >= 5,
  },
  {
    id: 'regular_week',
    title: 'Semaine régulière',
    condition: 'Faire au moins 3 décharges cette semaine.',
    unlocked: (stats) => stats.dechargesSemaine >= 3,
  },
]

function dateKey(date) {
  return dateLocaleKey(date)
}

function addDays(date, days) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

function startOfWeek() {
  const now = new Date()
  const day = now.getDay() || 7
  now.setDate(now.getDate() - day + 1)
  now.setHours(0, 0, 0, 0)
  return now
}

function formatActivityDate(dateString) {
  return new Date(dateString).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

function formatTime(dateString) {
  return new Date(dateString).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function groupByDate(items) {
  return items.reduce((acc, item) => {
    const key = item.created_at?.slice(0, 10) || item.date_creation || dateKey(new Date())

    if (!acc[key]) acc[key] = []
    acc[key].push(item)

    return acc
  }, {})
}

export default function MonParcoursPage({ user }) {
  const [loading, setLoading] = useState(true)
  const [streak, setStreak] = useState(null)
  const [history, setHistory] = useState([])
  const [idees, setIdees] = useState([])
  const [evenements, setEvenements] = useState([])
  const [projets, setProjets] = useState([])

  useEffect(() => {
    loadData()
    // Le chargement doit être relancé uniquement lorsque l'utilisateur change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id])

  async function loadData() {
    if (!user?.id) return

    setLoading(true)

    const [
      streakResponse,
      historyResponse,
      ideasResponse,
      eventsResponse,
      projectsResponse,
    ] = await Promise.all([
      supabase
        .from('streaks')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle(),

      supabase
        .from('historique_global')
        .select('*')
        .eq('utilisateur_id', user.id)
        .order('created_at', { ascending: false })
        .limit(80),

      supabase
        .from('idees')
        .select('*')
        .eq('utilisateur_id', user.id),

      supabase
        .from('evenements')
        .select('*')
        .eq('utilisateur_id', user.id),

      supabase
        .from('projets')
        .select('*')
        .eq('utilisateur_id', user.id),
    ])

    if (streakResponse.error) console.warn('Erreur streak :', streakResponse.error.message)
    if (historyResponse.error) console.warn('Erreur historique :', historyResponse.error.message)
    if (ideasResponse.error) console.warn('Erreur idées :', ideasResponse.error.message)
    if (eventsResponse.error) console.warn('Erreur événements :', eventsResponse.error.message)
    if (projectsResponse.error) console.warn('Erreur projets :', projectsResponse.error.message)

    setStreak(streakResponse.data || null)
    setHistory(historyResponse.data || [])
    setIdees(ideasResponse.data || [])
    setEvenements(eventsResponse.data || [])
    setProjets(projectsResponse.data || [])
    setLoading(false)
  }

  function estTacheTerminee(tache) {
    return (
      tache?.traite === true ||
      tache?.completee === true ||
      tache?.statut === 'Terminée' ||
      tache?.statut === 'Terminé' ||
      tache?.statut_tache === 'Terminé'
    )
  }

  useTempsReel(
    user?.id,
    () => {
      loadData()
    },
    [
      'idees',
      'projets',
      'evenements',
    ]
  )

  const taches = useMemo(
    () =>
      idees.filter(
        (idee) =>
          String(idee?.type || '').trim().toLowerCase() === 'tâche' ||
          String(idee?.type || '').trim().toLowerCase() === 'tache'
      ),
    [idees]
  )

  const stats = useMemo(() => {
    const weekStart = startOfWeek()
    const weekStartKey = dateKey(weekStart)

    const decharges = history.filter((item) =>
      ['decharge', 'mental_dump', 'décharge'].includes(String(item.module || item.type || '').toLowerCase()),
    )

    const dechargesSemaine = decharges.filter((item) =>
      String(item.created_at || '').slice(0, 10) >= weekStartKey,
    ).length

    const ideesSemaine = idees.filter((idee) =>
      String(idee.date_creation || idee.created_at || '').slice(0, 10) >= weekStartKey,
    ).length

    const tachesCompletees =
      taches.filter(estTacheTerminee)
    const tachesSemaine = tachesCompletees.filter((tache) =>
      String(tache.updated_at || tache.created_at || '').slice(0, 10) >= weekStartKey,
    ).length

    const scores = idees.map((idee) => Number(idee.score || 0)).filter(Boolean)
    const scoreMoyen = scores.length
      ? Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 10) / 10
      : 0

    return {
      streak: streak?.streak_actuel || streak?.current_streak || streak?.streak || 0,
      record: streak?.record_streak || streak?.record || 0,
      totalDecharges: decharges.length,
      dechargesSemaine,
      totalIdees: idees.length,
      ideesSemaine,
      totalTachesCompletees: tachesCompletees.length,
      tachesSemaine,
      totalEvenements: evenements.length,
      projetsTermines: projets.filter((projet) => projet.statut === 'Terminé' || projet.archive).length,
      scoreMoyen,
    }
  }, [history, idees, taches, evenements, projets, streak])

  const last30Days = useMemo(() => {
    const today = new Date()

    return Array.from({ length: 30 }, (_, index) => {
      const date = addDays(today, index - 29)
      const key = dateKey(date)

      const hasDecharge = history.some((item) =>
        String(item.created_at || '').slice(0, 10) === key &&
        ['decharge', 'mental_dump', 'décharge'].includes(String(item.module || item.type || '').toLowerCase()),
      )

      const ideaCount = idees.filter((idee) =>
        String(idee.date_creation || idee.created_at || '').slice(0, 10) === key,
      ).length

      const taskCount = taches.filter((tache) =>
        estTacheTerminee(tache) &&
        String(tache.updated_at || tache.created_at || '').slice(0, 10) === key,
      ).length

      const level = hasDecharge ? 3 : ideaCount > 0 ? 2 : taskCount > 0 ? 1 : 0

      return {
        key,
        date,
        hasDecharge,
        ideaCount,
        taskCount,
        level,
      }
    })
  }, [history, idees, taches])

  const weeklyProgress = [
    { label: 'Décharges', value: stats.dechargesSemaine, target: 5 },
    { label: 'Idées ajoutées', value: stats.ideesSemaine, target: 10 },
    { label: 'Tâches terminées', value: stats.tachesSemaine, target: 10 },
  ]

  const badgeStates = BADGES.map((badge) => ({
    ...badge,
    isUnlocked: badge.unlocked(stats),
  }))

  const groupedHistory = groupByDate(history.slice(0, 30))

  return (
    <main className="hb-feature-page hb-parcours-page">
      <PageHeader
        kicker="Mon Parcours"
        title="Ta régularité construit ta clarté."
        description="Suis ton streak, tes actions et les habitudes qui font avancer ton cockpit mental."
      />

      {loading ? (
        <div className="hb-loading">Chargement...</div>
      ) : (
        <>
          <section className="hb-parcours-hero">
            <Card className="hb-streak-card">
              <div className="hb-streak-visual">
                <BrainSketch className="hb-streak-brain" />
                <div>
                  <span>Série actuelle</span>
                  <strong>{stats.streak}</strong>
                  <small>jour{stats.streak > 1 ? 's' : ''} consécutif{stats.streak > 1 ? 's' : ''}</small>
                </div>
              </div>

              <p>
                Ton record personnel est de <strong>{stats.record}</strong> jour{stats.record > 1 ? 's' : ''}.
                Chaque jour où tu reviens dans HB+ fait grandir ta série.
              </p>
            </Card>

            <Card className="hb-parcours-global-card">
              <p className="hb-panel-label">Depuis le début</p>

              <div className="hb-global-stats-grid">
                <div>
                  <strong>{stats.totalDecharges}</strong>
                  <span>Décharges</span>
                </div>

                <div>
                  <strong>{stats.totalIdees}</strong>
                  <span>Idées</span>
                </div>

                <div>
                  <strong>{stats.totalTachesCompletees}</strong>
                  <span>Tâches terminées</span>
                </div>

                <div>
                  <strong>{stats.scoreMoyen}</strong>
                  <span>Score 5S moyen</span>
                </div>
              </div>
            </Card>
          </section>

          <section className="hb-parcours-grid">
            <Card className="hb-calendar-card">
              <div className="hb-panel-head">
                <div>
                  <p className="hb-panel-label">30 derniers jours</p>
                  <h2 className="hb-type-t3">Régularité</h2>
                </div>
              </div>

              <div className="hb-activity-calendar">
                {last30Days.map((day) => (
                  <span
                    key={day.key}
                    className={`hb-activity-day level-${day.level}`}
                    title={`${day.key} · ${day.ideaCount} idée(s), ${day.taskCount} tâche(s)`}
                  />
                ))}
              </div>

              <div className="hb-calendar-legend">
                <span>Repos</span>
                <span className="level-1" />
                <span className="level-2" />
                <span className="level-3" />
                <span>Actif</span>
              </div>
            </Card>

            <Card className="hb-weekly-card">
              <p className="hb-panel-label">Cette semaine</p>
              <h2 className="hb-type-t3">Progression</h2>

              <div className="hb-weekly-progress">
                {weeklyProgress.map((item) => {
                  const progress = Math.min(100, Math.round((item.value / item.target) * 100))

                  return (
                    <div key={item.label} className="hb-weekly-row">
                      <div>
                        <span>{item.label}</span>
                        <strong>{item.value}/{item.target}</strong>
                      </div>

                      <div className="hb-weekly-bar">
                        <i style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>
          </section>

          <section className="hb-badges-section">
            <div className="hb-section-head">
              <div>
                <p className="hb-panel-label">Badges</p>
                <h2 className="hb-type-t3">Accomplissements</h2>
              </div>

              <span>{badgeStates.filter((badge) => badge.isUnlocked).length}/{badgeStates.length}</span>
            </div>

            <div className="hb-badges-grid">
              {badgeStates.map((badge) => (
                <article
                  key={badge.id}
                  className={`hb-badge-card ${badge.isUnlocked ? 'is-unlocked' : 'is-locked'}`}
                >
                  <div className="hb-badge-mark">
                    {badge.isUnlocked ? '✓' : '·'}
                  </div>

                  <strong>{badge.title}</strong>
                  <p>{badge.condition}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="hb-activity-section">
            <div className="hb-section-head">
              <div>
                <p className="hb-panel-label">Journal</p>
                <h2 className="hb-type-t3">Activité récente</h2>
              </div>
            </div>

            {history.length === 0 ? (
              <EmptyState
                sketch={<BrainSketch />}
                title="Aucune activité enregistrée."
                description="Tes actions apparaîtront ici au fur et à mesure."
              />
            ) : (
              <div className="hb-activity-log">
                {Object.entries(groupedHistory).map(([date, items]) => (
                  <div key={date} className="hb-activity-group">
                    <h3 className="hb-type-t4">{formatActivityDate(date)}</h3>

                    <div>
                      {items.map((item) => (
                        <article key={item.id || `${item.created_at}-${item.action}`} className="hb-activity-item">
                          <span>{formatTime(item.created_at)}</span>
                          <strong>{item.action || item.titre || item.description || 'Action enregistrée'}</strong>
                          <small>{item.module || item.type || 'HB+'}</small>
                        </article>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  )
}
