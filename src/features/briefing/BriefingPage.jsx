import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Inbox,
  Radar,
  Sparkles,
  Target,
  TriangleAlert,
} from 'lucide-react'
import {
  getContextesDeVie,
  getEvenements,
  getProfil,
  getProjets,
  getElementsProjet,
  getTop3,
  mettreAJourIdee,
} from '../../db.js'
import { maintenant } from '../../utils/contexteEngine.js'
import { etatDuJour } from '../../utils/etatDuJour.js'
import './briefing.css'

const ACC = { perso: '226,109,143', pro: '139,123,240', neutre: '139,123,240' }

function dateISO(date) {
  return date.toISOString().slice(0, 10)
}

function addDays(base, days) {
  const d = new Date(base)
  d.setDate(d.getDate() + days)
  return d
}

function formatDate(value, options = {}) {
  if (!value) return ''
  const d = new Date(`${value}T12:00:00`)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...options })
}

function normaliseLabel(item) {
  return item?.texte || item?.titre || item?.nom || item?.title || 'Élément à suivre'
}

function estDansFenetre(value, start, end) {
  if (!value) return false
  const d = new Date(`${value}T12:00:00`)
  return d >= start && d <= end
}

function buildRadar(evenements, projets, start, end) {
  const evts = (evenements || [])
    .filter((e) => estDansFenetre(e.date, start, end))
    .map((e) => ({
      id: `evt-${e.id}`,
      type: 'Rendez-vous',
      date: e.date,
      heure: e.heure || null,
      titre: e.titre || e.nom || e.title || 'Rendez-vous',
    }))

  const deadlines = (projets || [])
    .filter((p) => !p.archive && p.statut !== 'Terminé' && estDansFenetre(p.deadline, start, end))
    .map((p) => ({
      id: `projet-${p.id}`,
      type: 'Échéance projet',
      date: p.deadline,
      heure: null,
      titre: p.nom || p.titre || 'Projet',
    }))

  return [...evts, ...deadlines].sort((a, b) => {
    const da = new Date(`${a.date}T${a.heure || '23:59'}:00`)
    const db = new Date(`${b.date}T${b.heure || '23:59'}:00`)
    return da - db
  })
}

function getTaskUpdatedDate(task) {
  return task?.updated_at || task?.date_modification || task?.completed_at || task?.date_completion || null
}

export default function BriefingPage({ user, onDecharge, onEntrer }) {
  const [chargement, setChargement] = useState(true)
  const [data, setData] = useState({
    contextes: [],
    evenements: [],
    top3: [],
    projets: [],
    taches: [],
    profil: null,
  })

  useEffect(() => {
    let vivant = true

    async function charger() {
      try {
        const [cx, ev, t3, projets, profil] = await Promise.all([
          getContextesDeVie(user.id),
          getEvenements(user.id),
          getTop3(user.id),
          getProjets(user.id),
          getProfil(user.id),
        ])

        const projetsActifs = (projets || []).filter((p) => !p.archive && p.statut !== 'Terminé')
        const tachesParProjet = await Promise.all(
          projetsActifs.map(async (projet) => {
            const taches = await getElementsProjet(projet.id)
            async function basculerPriorite(idee) {
    const nouvelEtat = !idee.traite
    setData((current) => ({
      ...current,
      top3: current.top3.map((item) => item.id === idee.id ? { ...item, traite: nouvelEtat } : item),
    }))
    await mettreAJourIdee(idee.id, { traite: nouvelEtat })
  }

  return (taches || []).map((tache) => ({
              ...tache,
              projet_id: projet.id,
              projet_nom: projet.nom || projet.titre || 'Projet',
            }))
          }),
        )

        if (vivant) {
          setData({
            contextes: cx || [],
            evenements: ev || [],
            top3: t3 || [],
            projets: projets || [],
            taches: tachesParProjet.flat(),
            profil: profil || null,
          })
        }
      } catch (error) {
        console.error('Erreur chargement briefing:', error)
      } finally {
        if (vivant) setChargement(false)
      }
    }

    if (user?.id) charger()
    return () => { vivant = false }
  }, [user?.id])

  const prenom = data.profil?.prenom || user?.user_metadata?.prenom || user?.email?.split('@')[0] || 'toi'

  const now = new Date()
  const aujourdHui = dateISO(now)
  const hier = dateISO(addDays(now, -1))
  const startDemain = new Date(`${dateISO(addDays(now, 1))}T00:00:00`)
  const finJ7 = new Date(`${dateISO(addDays(now, 7))}T23:59:59`)
  const debutJ8 = new Date(`${dateISO(addDays(now, 8))}T00:00:00`)
  const finJ15 = new Date(`${dateISO(addDays(now, 15))}T23:59:59`)

  const etat = etatDuJour(
    { contextes: data.contextes, evenements: data.evenements, top3: data.top3, prenom },
    maintenant(),
    aujourdHui,
  )

  const accent = ACC[etat.contexteActuel?.sphere] || ACC.neutre
  const modes = etat.resumeJournee.filter((s) => s.type === 'mode')

  const radarJ7 = useMemo(
    () => buildRadar(data.evenements, data.projets, startDemain, finJ7),
    [data.evenements, data.projets, aujourdHui],
  )

  const radarJ15 = useMemo(
    () => buildRadar(data.evenements, data.projets, debutJ8, finJ15),
    [data.evenements, data.projets, aujourdHui],
  )

  const enAttente = useMemo(
    () => data.taches.filter((t) => !t.completee && !['terminée','terminé'].includes(String(t.statut || '').toLowerCase()) && String(t.statut || t.statut_projet || '').toLowerCase().includes('attente')),
    [data.taches],
  )

  const faitsHier = useMemo(
    () => data.taches.filter((t) => {
      if (!(t.completee || ['terminée','terminé'].includes(String(t.statut || '').toLowerCase()))) return false
      const value = getTaskUpdatedDate(t)
      return value ? String(value).slice(0, 10) === hier : false
    }),
    [data.taches, hier],
  )

  const rdvAujourdhui = etat.momentsCles.length
  const priorites = data.top3 || []
  const totalActionsJour = priorites.length + rdvAujourdhui
  const prochaineBascule = etat.prochaineBascule

  let resumeExecutif = `Tu as ${priorites.length} priorité${priorites.length > 1 ? 's' : ''}`
  if (rdvAujourdhui > 0) resumeExecutif += ` et ${rdvAujourdhui} rendez-vous aujourd'hui.`
  else resumeExecutif += ` et aucun rendez-vous aujourd'hui.`

  let conseil = 'Ton agenda est respirable : garde ton énergie pour ce qui fait avancer ton entreprise.'
  if (totalActionsJour >= 5) conseil = 'La journée est dense. Protège un vrai bloc de concentration et évite d’ajouter de nouvelles urgences.'
  else if (prochaineBascule) conseil = `Ton prochain changement de rythme est prévu à ${prochaineBascule.at}. Garde ce repère pour ne pas déborder.`

  return (
    <main className="hb-briefing-page" style={{ '--briefing-accent': `rgb(${accent})`, '--briefing-accent-rgb': accent }}>
      <section className="hb-briefing-shell">
        <div className="hb-briefing-card">
          <header className="hb-briefing-header">
            <div>
              <span className="hb-briefing-eyebrow"><Sparkles size={14} /> Briefing du jour</span>
              <h1>Bonjour {prenom}.</h1>
              <p>Voici ce qui mérite ton attention aujourd’hui.</p>
            </div>
            <div className="hb-briefing-date">
              {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </div>
          </header>

          {chargement ? (
            <div className="hb-briefing-loading">HB+ rassemble les informations utiles…</div>
          ) : (
            <>
              <section className="hb-exec-summary">
                <div className="hb-section-icon"><Target size={20} /></div>
                <div>
                  <span className="hb-section-kicker">Situation du jour</span>
                  <h2>{resumeExecutif}</h2>
                  <p>{conseil}</p>
                </div>
              </section>

              <div className="hb-briefing-grid hb-briefing-grid-main">
                <section className="hb-briefing-panel">
                  <div className="hb-panel-title">
                    <Target size={18} />
                    <div><span>Ton cap</span><small>Les 3 sujets à protéger aujourd’hui</small></div>
                  </div>
                  <div className="hb-priority-list">
                    {priorites.length > 0 ? priorites.slice(0, 3).map((item, index) => (
                      <div className={`hb-priority-row ${item.traite ? 'is-done' : ''}`} key={item.id || index}>
                        <button
                          type="button"
                          className={`hb-priority-check ${item.traite ? 'is-checked' : ''}`}
                          onClick={() => basculerPriorite(item)}
                          aria-label={item.traite ? 'Rouvrir cette priorité' : 'Marquer cette priorité comme terminée'}
                        >
                          {item.traite ? '✓' : `0${index + 1}`}
                        </button>
                        <div>
                          <strong>{normaliseLabel(item)}</strong>
                          <small>{item.projet_nom || item.categorie || item.type || 'Priorité HB+'}</small>
                        </div>
                      </div>
                    )) : (
                      <p className="hb-empty">Aucune priorité définie pour aujourd’hui.</p>
                    )}
                  </div>
                </section>

                <section className="hb-briefing-panel">
                  <div className="hb-panel-title">
                    <CalendarDays size={18} />
                    <div><span>Ta journée</span><small>Rythme et rendez-vous</small></div>
                  </div>
                  <div className="hb-timeline">
                    {[...modes, ...etat.momentsCles.map((m) => ({ heure: m.heure, texte: m.titre, type: 'evenement', passe: m.passe }))]
                      .filter((item) => item.heure)
                      .sort((a, b) => String(a.heure).localeCompare(String(b.heure)))
                      .map((item, index) => (
                        <div className={`hb-timeline-row ${item.passe ? 'is-past' : ''}`} key={`${item.heure}-${index}`}>
                          <span className="hb-timeline-time">{item.heure}</span>
                          <span className="hb-timeline-dot" />
                          <span>{item.texte}</span>
                        </div>
                      ))}
                    {modes.length === 0 && etat.momentsCles.length === 0 && <p className="hb-empty">Rien de bloqué dans ton agenda aujourd’hui.</p>}
                  </div>
                </section>
              </div>

              <section className="hb-radar-section">
                <div className="hb-panel-title hb-panel-title-wide">
                  <Radar size={19} />
                  <div><span>Radar</span><small>Ce qui approche avant que ça devienne urgent</small></div>
                </div>
                <div className="hb-radar-columns">
                  <RadarColumn title="Dans les 7 jours" items={radarJ7} />
                  <RadarColumn title="J+8 à J+15" items={radarJ15} />
                </div>
              </section>

              <div className="hb-briefing-grid">
                <section className="hb-briefing-panel">
                  <div className="hb-panel-title">
                    <Inbox size={18} />
                    <div><span>En attente</span><small>Les sujets qui dépendent d’une réponse ou d’une validation</small></div>
                  </div>
                  {enAttente.length > 0 ? (
                    <div className="hb-compact-list">
                      {enAttente.slice(0, 5).map((item) => (
                        <div className="hb-compact-row" key={item.id}>
                          <div><strong>{normaliseLabel(item)}</strong><small>{item.projet_nom}</small></div>
                          <span>À suivre</span>
                        </div>
                      ))}
                    </div>
                  ) : <p className="hb-empty">Rien n’est actuellement marqué “En attente”.</p>}
                </section>

                <section className="hb-briefing-panel">
                  <div className="hb-panel-title">
                    <CheckCircle2 size={18} />
                    <div><span>Depuis hier</span><small>La continuité de ton travail</small></div>
                  </div>
                  {faitsHier.length > 0 ? (
                    <div className="hb-yesterday-summary">
                      <strong>{faitsHier.length} action{faitsHier.length > 1 ? 's' : ''} terminée{faitsHier.length > 1 ? 's' : ''}</strong>
                      {faitsHier.slice(0, 4).map((item) => <span key={item.id}>✓ {normaliseLabel(item)}</span>)}
                    </div>
                  ) : (
                    <p className="hb-empty">Aucune action terminée hier n’est datée dans la base pour le moment.</p>
                  )}
                </section>
              </div>

              <section className="hb-attention-box">
                <TriangleAlert size={19} />
                <div>
                  <span>Point d’attention</span>
                  <p>{totalActionsJour >= 5
                    ? `Tu cumules ${totalActionsJour} éléments importants aujourd’hui. Garde de la marge plutôt que de remplir chaque créneau.`
                    : radarJ7.length >= 4
                      ? `${radarJ7.length} éléments arrivent dans les 7 prochains jours. Rien d’alarmant, mais c’est le bon moment pour anticiper.`
                      : 'Aucun signal de surcharge évident ce matin. Tu peux avancer sans chercher à remplir davantage ta journée.'}
                  </p>
                </div>
              </section>

              <footer className="hb-briefing-actions">
                <button type="button" className="hb-btn-secondary" onClick={onDecharge}>Vider ma tête</button>
                <button type="button" className="hb-btn-primary" onClick={onEntrer}>Entrer dans ma journée <Clock3 size={16} /></button>
              </footer>
            </>
          )}
        </div>
      </section>
    </main>
  )
}

function RadarColumn({ title, items }) {
  return (
    <div className="hb-radar-column">
      <h3>{title}</h3>
      {items.length > 0 ? items.slice(0, 6).map((item) => (
        <div className="hb-radar-row" key={item.id}>
          <div className="hb-radar-date">
            <strong>{formatDate(item.date)}</strong>
            {item.heure && <span>{item.heure}</span>}
          </div>
          <div>
            <strong>{item.titre}</strong>
            <small>{item.type}</small>
          </div>
        </div>
      )) : <p className="hb-empty">Rien à signaler dans cette fenêtre.</p>}
    </div>
  )
}
