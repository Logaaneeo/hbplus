import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../../services/supabaseClient.js'
import { Button, Card, EmptyState, PageHeader } from '../../components/ui/index.js'
import CalendarSketch from '../../components/sketches/Calendar.jsx'
import BrainTag from '../../components/sketches/BrainTag.jsx'

const MONTHS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre']
const WEEK_DAYS = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim']
const HOURS = ['00:00','01:00','02:00','03:00','04:00','05:00','06:00','07:00','08:00','09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00','21:00','22:00','23:00']

function toDateKey(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
function todayKey() { return toDateKey(new Date()) }
function addDays(d, n) { const r = new Date(d); r.setDate(r.getDate() + n); return r }
function formatLongDate(key) {
  return new Date(key + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
}
function getWeekDays(d) {
  const day = d.getDay() === 0 ? 6 : d.getDay() - 1
  const mon = addDays(d, -day)
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i))
}
function getMonthDays(d) {
  const first = new Date(d.getFullYear(), d.getMonth(), 1)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  const startOff = first.getDay() === 0 ? 6 : first.getDay() - 1
  const endOff = last.getDay() === 0 ? 0 : 7 - last.getDay()
  const days = []
  for (let i = startOff; i > 0; i--) days.push(addDays(first, -i))
  for (let i = 0; i < last.getDate(); i++) days.push(addDays(first, i))
  for (let i = 1; i <= endOff; i++) days.push(addDays(last, i))
  return days
}
function getEaster(y) {
  const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=((h+l-7*m+114)%31)+1
  return new Date(y,month-1,day)
}
function getFrenchHolidays(year, alsace = false) {
  const h = {}
  const add = (m, d, label) => { h[`${year}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`] = label }
  add(1,1,"Jour de l'An"); add(5,1,'Fête du Travail'); add(5,8,'Victoire 1945')
  add(7,14,'Fête Nationale'); add(8,15,'Assomption'); add(11,1,'Toussaint')
  add(11,11,'Armistice'); add(12,25,'Noël')
  const easter = getEaster(year)
  const addE = (n, label) => { const d = addDays(easter, n); h[toDateKey(d)] = label }
  addE(1,'Lundi de Pâques'); addE(39,'Ascension'); addE(50,'Lundi de Pentecôte')
  if (alsace) { add(12,26,'Saint-Étienne'); addE(-2,'Vendredi Saint') }
  return h
}
function sortEvents(evs) { return [...evs].sort((a,b)=>(a.heure||'').localeCompare(b.heure||'')) }
function normalizeHeure(h) { return h ? h.slice(0, 5) : '' }
function getTag(tags, cat) { return tags.find(t => t.id === cat) || { color: '#aa3bff', label: cat || 'HB+' } }

const DEFAULT_TAGS = [
  { id: 'HB+', label: 'HB+', color: '#aa3bff' },
  { id: 'Perso', label: 'Perso', color: '#0E7C7B' },
  { id: 'Admin', label: 'Admin', color: '#f59e0b' },
]
export default function PlanningPage({ user, onNavigate }) {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState('week')
  const [currentDate, setCurrentDate] = useState(new Date())
  const [tags, setTags] = useState(DEFAULT_TAGS)
  const [alsace, setAlsace] = useState(false)
  const [newTagLabel, setNewTagLabel] = useState('')
  const [newTagColor, setNewTagColor] = useState('#aa3bff')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState(null)
  const [tagManagerOpen, setTagManagerOpen] = useState(false)
  const [currentHour, setCurrentHour] = useState(new Date().toTimeString().slice(0, 5))
  const [eventForm, setEventForm] = useState({
    titre: '', date: todayKey(), heure: '09:00', duree_minutes: 60, tag: 'HB+', recurrence: 'none', notes: '',
  })

  useEffect(() => { loadEvents(); loadSettings() }, [])

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentHour(new Date().toTimeString().slice(0, 5))
    }, 60000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (view === 'week') {
      const hour = new Date().getHours()
      const el = document.querySelector('.hb-week-grid')
      if (el) el.scrollTop = Math.max(0, (hour - 2) * 32 + 40)
    }
  }, [view])

  async function loadSettings() {
    // La table `utilisateurs` n'est pas alimentée (0 ligne) → on ne l'interroge plus.
    // Les réglages de planning retombent sur leurs valeurs par défaut.
    // TODO : rebrancher sur user_settings quand le module Planning sera repensé.
  }

  async function saveSettings(/* nextTags, nextAlsace */) {
    // Neutralisé : aucun stockage tant que le foyer des réglages n'est pas décidé.
    // (La sauvegarde ne fonctionnait pas non plus avant — 0 ligne touchée.)
  }
  async function loadEvents() {
    const { data, error } = await supabase.from('evenements').select('*').eq('utilisateur_id', user.id).order('date').order('heure')
    if (error) console.error('Erreur chargement planning :', error)
    setEvents(data || [])
    setLoading(false)
  }

  function openForm(date, hour = '09:00') {
    setEditingEvent(null)
    setTagManagerOpen(false)
    setEventForm({ titre: '', date, heure: hour, duree_minutes: 60, tag: 'HB+', recurrence: 'none', notes: '' })
    setModalOpen(true)
  }

  function openEdit(event) {
    setEditingEvent(event)
    setTagManagerOpen(false)
    setEventForm({
      titre: event.titre,
      date: event.date,
      heure: normalizeHeure(event.heure) || '09:00',
      duree_minutes: event.duree_minutes || 60,
      tag: event.tag || 'HB+',
      recurrence: 'none',
      notes: event.notes || '',
    })
    setModalOpen(true)
  }

  async function createEvent() {
    if (!eventForm.titre.trim()) return
    const baseEvent = {
      utilisateur_id: user.id,
      titre: eventForm.titre.trim(),
      date: eventForm.date,
      heure: eventForm.heure,
      duree_minutes: Number(eventForm.duree_minutes) || 60,
      tag: eventForm.tag,
      notes: eventForm.notes,
      source: 'hbplus',
      groupe_id: eventForm.recurrence !== 'none' ? crypto.randomUUID() : null,
    }
    const eventsToCreate = [baseEvent]
    if (eventForm.recurrence === 'weekly') {
      for (let i = 1; i < 8; i++) eventsToCreate.push({ ...baseEvent, date: toDateKey(addDays(new Date(eventForm.date + 'T00:00:00'), i * 7)) })
    }
    if (eventForm.recurrence === 'monthly') {
      for (let i = 1; i < 6; i++) {
        const d = new Date(eventForm.date + 'T00:00:00')
        d.setMonth(d.getMonth() + i)
        eventsToCreate.push({ ...baseEvent, date: toDateKey(d) })
      }
    }
    const { error } = await supabase.from('evenements').insert(eventsToCreate)
    if (error) { console.error('Erreur création événement :', error); return }
    setModalOpen(false)
    await loadEvents()
  }

  async function updateEvent() {
    if (!eventForm.titre.trim() || !editingEvent) return
    const { error } = await supabase.from('evenements').update({
      titre: eventForm.titre.trim(),
      date: eventForm.date,
      heure: eventForm.heure,
      duree_minutes: Number(eventForm.duree_minutes) || 60,
      tag: eventForm.tag,
      notes: eventForm.notes,
    }).eq('id', editingEvent.id)
    if (error) { console.error('Erreur mise à jour :', error); return }
    setModalOpen(false)
    setEditingEvent(null)
    await loadEvents()
  }

  async function deleteEvent() {
    if (!editingEvent) return
    if (!window.confirm('Supprimer cet événement ?')) return
    const { error } = await supabase.from('evenements').delete().eq('id', editingEvent.id)
    if (error) { console.error('Erreur suppression :', error); return }
    setModalOpen(false)
    setEditingEvent(null)
    await loadEvents()
  }

  async function addTag() {
    if (!newTagLabel.trim() || tags.length >= 8) return
    const nextTags = [...tags, { id: newTagLabel.trim(), label: newTagLabel.trim(), color: newTagColor }]
    setTags(nextTags)
    setNewTagLabel('')
    await saveSettings(nextTags, alsace)
  }

  async function deleteTag(tagId) {
    const nextTags = tags.filter(t => t.id !== tagId)
    setTags(nextTags)
    await saveSettings(nextTags, alsace)
  }

  async function updateTagColor(tagId, color) {
    const nextTags = tags.map(t => t.id === tagId ? { ...t, color } : t)
    setTags(nextTags)
    await saveSettings(nextTags, alsace)
  }

  const today = todayKey()
  const year = currentDate.getFullYear()
  const holidays = getFrenchHolidays(year, alsace)
  const eventsToday = sortEvents(events.filter(e => e.date === today))
  const monthDays = getMonthDays(currentDate)
  const weekDays = getWeekDays(currentDate)
  const currentHourRounded = currentHour.slice(0, 2) + ':00'
  const groupedWeekEvents = useMemo(() => weekDays.map(day => {
    const key = toDateKey(day)
    return { key, day, events: sortEvents(events.filter(e => e.date === key)) }
  }), [events, currentDate])
  return (
    <main className="hb-feature-page hb-planning-page">
      <PageHeader
        kicker="Planning"
        title="Le temps au service de tes priorités."
        description="Organise tes créneaux sans transformer HB+ en calendrier classique."
        action={
          <Button variant="primary" onClick={() => openForm(today)}>
            Nouvel événement
          </Button>
        }
      />

      <section className="hb-planning-shell">
        <div className="hb-planning-left">
          <Card className="hb-planning-calendar-card">
            <div className="hb-planning-toolbar">
              <div className="hb-planning-tabs">
                <button type="button" className={view === 'week' ? 'is-active' : ''} onClick={() => setView('week')}>Semaine</button>
                <button type="button" className={view === 'month' ? 'is-active' : ''} onClick={() => setView('month')}>Mois</button>
                <button type="button" className={view === 'year' ? 'is-active' : ''} onClick={() => setView('year')}>Année</button>
              </div>
              <div className="hb-planning-month-switch">
                <button type="button" onClick={() => setCurrentDate(addDays(currentDate, -30))}>Préc.</button>
                <strong>{MONTHS[currentDate.getMonth()]} {currentDate.getFullYear()}</strong>
                <button type="button" onClick={() => setCurrentDate(addDays(currentDate, 30))}>Suiv.</button>
              </div>
            </div>

            {view === 'week' && (
              <div className="hb-week-grid">
                <div className="hb-week-grid-head" />
                {weekDays.map(day => (
                  <div key={toDateKey(day)} className={`hb-week-grid-head ${toDateKey(day) === today ? 'is-today' : ''}`}>
                    <strong>{day.toLocaleDateString('fr-FR', { weekday: 'short' })}</strong>
                    <span>{day.getDate()}</span>
                  </div>
                ))}
                {HOURS.map(hour => (
                  <div className="hb-week-row" key={hour}>
                    <div className={`hb-week-hour ${hour === currentHourRounded ? 'is-now' : ''}`}>{hour}</div>
                    {weekDays.map(day => {
                      const key = toDateKey(day)
                      const eventAtHour = events.find(e => e.date === key && normalizeHeure(e.heure) === hour)
                      const tag = eventAtHour ? getTag(tags, eventAtHour.tag) : null
                      const isNowSlot = key === today && hour === currentHourRounded
                      return (
                        <button key={`${key}-${hour}`} type="button" className={`hb-week-slot ${eventAtHour ? 'has-event' : ''} ${isNowSlot ? 'is-now' : ''}`} onClick={() => eventAtHour ? openEdit(eventAtHour) : openForm(key, hour)}>
                          {eventAtHour && <span><BrainTag color={tag.color} size={12} />{eventAtHour.titre}</span>}
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            )}

            {view === 'month' && (
              <div className="hb-month-grid">
                {WEEK_DAYS.map(day => <span key={day} className="hb-month-day-label">{day}</span>)}
                {monthDays.map(day => {
                  const key = toDateKey(day)
                  const dayEvents = events.filter(e => e.date === key)
                  const isCurrentMonth = day.getMonth() === currentDate.getMonth()
                  const isToday = key === today
                  const holiday = holidays[key]
                  return (
                    <button key={key} type="button" className={`hb-month-cell ${!isCurrentMonth ? 'is-muted' : ''} ${isToday ? 'is-today' : ''} ${holiday ? 'is-holiday' : ''}`} onClick={() => { const dayEvs = events.filter(e => e.date === key); if (dayEvs.length === 1) openEdit(dayEvs[0]); else openForm(key) }} title={holiday || ''}>
                      <span>{day.getDate()}</span>
                      {holiday && isCurrentMonth && <span className="hb-year-cell-dot" style={{ background: 'var(--hb-accent)' }} />}
                      <div className="hb-month-dots">
                        {dayEvents.slice(0, 4).map(event => {
                          const tag = getTag(tags, event.tag)
                          return <i key={event.id} style={{ background: tag.color }} />
                        })}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}

            {view === 'year' && (
              <div className="hb-year-grid">
                {Array.from({ length: 12 }, (_, i) => {
                  const monthDate = new Date(currentDate.getFullYear(), i, 1)
                  const days = getMonthDays(monthDate)
                  return (
                    <div key={i} className="hb-year-month">
                      <div className="hb-year-month-title">{MONTHS[i]}</div>
                      <div className="hb-year-mini-grid">
                        {WEEK_DAYS.map(d => <span key={d} className="hb-year-day-label">{d[0]}</span>)}
                        {days.map(day => {
                          const key = toDateKey(day)
                          const dayEvents = events.filter(e => e.date === key)
                          const isCurrentMonth = day.getMonth() === i
                          const isToday = key === today
                          const holiday = holidays[key]
                          return (
                            <button key={key} type="button" className={`hb-year-cell ${!isCurrentMonth ? 'is-muted' : ''} ${isToday ? 'is-today' : ''} ${holiday ? 'is-holiday' : ''}`} onClick={() => openForm(key)} title={holiday || ''}>
                              {day.getDate()}
                              {holiday && isCurrentMonth && <span className="hb-year-cell-dot" style={{ background: 'var(--hb-accent)' }} />}
                              {!holiday && dayEvents.length > 0 && isCurrentMonth && <span className="hb-year-cell-dot" />}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </div>

        <div className="hb-planning-right">
          <Card className="hb-planning-today-card">
            <div className="hb-panel-head">
              <div>
                <p className="hb-panel-label">Aujourd'hui</p>
                <h2>{formatLongDate(today)}</h2>
              </div>
              <CalendarSketch className="hb-panel-sketch" />
            </div>
            {eventsToday.length === 0 ? (
              <EmptyState
                sketch={<CalendarSketch />}
                title="Aucun événement aujourd'hui."
                description="Ta journée est libre. Protège un créneau pour ce qui compte vraiment."
                actionLabel="Ajouter un créneau"
                onAction={() => openForm(today)}
              />
            ) : (
              <div className="hb-planning-timeline">
                {eventsToday.map(event => {
                  const tag = getTag(tags, event.tag)
                  return (
                    <button key={event.id} type="button" className="hb-planning-event-row" onClick={() => openEdit(event)}>
                      <span className="hb-planning-time">{normalizeHeure(event.heure) || '—'}</span>
                      <span className="hb-planning-event-content">
                        <strong>{event.titre}</strong>
                        <small><BrainTag color={tag.color} size={12} />{event.tag || 'HB+'}{event.source === 'google' ? ' · Google Calendar' : ''}</small>
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </Card>
        </div>
      </section>

      {modalOpen && (
        <div className="hb-modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="hb-planning-modal" onClick={e => e.stopPropagation()}>
            <div className="hb-planning-modal-head">
              <h2>{editingEvent ? "Modifier l'événement" : 'Nouvel événement'}</h2>
              <button type="button" className="hb-modal-close" onClick={() => setModalOpen(false)}>✕</button>
            </div>
            <div className="hb-planning-form">
              <label>
                Titre
                <input
                  value={eventForm.titre}
                  onChange={e => setEventForm(c => ({ ...c, titre: e.target.value }))}
                  onKeyDown={e => { if (e.key === 'Enter') editingEvent ? updateEvent() : createEvent() }}
                  placeholder="Ex : Avancer sur HB+"
                  autoFocus
                />
              </label>
              <div className="hb-planning-form-grid">
                <label>Date<input type="date" value={eventForm.date} onChange={e => setEventForm(c => ({ ...c, date: e.target.value }))} /></label>
                <label>Heure<input type="time" value={eventForm.heure} onChange={e => setEventForm(c => ({ ...c, heure: e.target.value }))} /></label>
              </div>
              <div className="hb-planning-form-grid">
                <label>
                  Durée
                  <select value={eventForm.duree_minutes} onChange={e => setEventForm(c => ({ ...c, duree_minutes: e.target.value }))}>
                    <option value="30">30 min</option>
                    <option value="60">1 h</option>
                    <option value="90">1 h 30</option>
                    <option value="120">2 h</option>
                  </select>
                </label>
                <label>
                  Récurrence
                  <select value={eventForm.recurrence} onChange={e => setEventForm(c => ({ ...c, recurrence: e.target.value }))}>
                    <option value="none">Aucune</option>
                    <option value="weekly">Chaque semaine</option>
                    <option value="monthly">Chaque mois</option>
                  </select>
                </label>
              </div>

              <div className="hb-tag-section">
                <div className="hb-tag-section-head">
                  <span className="hb-tag-section-label">Catégorie</span>
                  <button type="button" className="hb-tag-section-toggle" onClick={() => setTagManagerOpen(c => !c)}>
                    {tagManagerOpen ? 'Fermer' : 'Gérer les tags'}
                  </button>
                </div>
                <div className="hb-planning-tag-picker">
                  {tags.map(tag => (
                    <button
                      key={tag.id}
                      type="button"
                      className={`hb-tag-chip ${eventForm.tag === tag.id ? 'is-active' : ''}`}
                      style={eventForm.tag === tag.id ? { borderColor: tag.color, background: tag.color + '22' } : {}}
                      onClick={() => setEventForm(c => ({ ...c, tag: tag.id }))}
                    >
                      <BrainTag color={tag.color} size={12} />
                      {tag.label}
                    </button>
                  ))}
                </div>
                {tagManagerOpen && (
                  <div className="hb-tag-manager">
                    <div className="hb-tag-manager-list">
                      {tags.map(tag => (
                        <div key={tag.id} className="hb-tag-manager-row">
                          <input
                            type="color"
                            value={tag.color}
                            onChange={e => updateTagColor(tag.id, e.target.value)}
                            className="hb-tag-color-input"
                            style={{ background: tag.color }}
                          />
                          <span>{tag.label}</span>
                          <button type="button" className="hb-tag-delete" onClick={() => deleteTag(tag.id)}>✕</button>
                        </div>
                      ))}
                      <div className="hb-tag-manager-row">
                        <input
                          type="color"
                          value={newTagColor}
                          onChange={e => setNewTagColor(e.target.value)}
                          className="hb-tag-color-input"
                          style={{ background: newTagColor }}
                          disabled={tags.length >= 8}
                        />
                        <input
                          value={newTagLabel}
                          onChange={e => setNewTagLabel(e.target.value)}
                          placeholder="Nouveau tag..."
                          disabled={tags.length >= 8}
                          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag() } }}
                          className="hb-tag-name-input"
                        />
                        <button type="button" className="hb-tag-delete" onClick={addTag} disabled={!newTagLabel.trim() || tags.length >= 8}>+</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <label>
                Notes
                <textarea
                  value={eventForm.notes || ''}
                  onChange={e => setEventForm(c => ({ ...c, notes: e.target.value }))}
                  placeholder="Ajoute des détails, liens, rappels..."
                  rows={3}
                />
              </label>

              <div className="hb-planning-modal-actions">
                {editingEvent && (
                  <button type="button" className="hb-btn-delete" onClick={deleteEvent}>
                    Supprimer
                  </button>
                )}
                <Button variant="primary" onClick={editingEvent ? updateEvent : createEvent} disabled={!eventForm.titre.trim()}>
                  {editingEvent ? 'Enregistrer' : "Créer l'événement"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}