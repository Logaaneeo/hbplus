import { useState, useEffect, useRef } from 'react'
import {
  creerEvenement,
  getEvenements,
  mettreAJourEvenement,
  supprimerEvenement,
} from '../../db.js'
import { Button, Card, EmptyState, PageHeader } from '../../components/ui/index.js'
import CalendarSketch from '../../components/sketches/Calendar.jsx'
import { dateLocaleKey } from '../../utils/dateLocal.js'

const MONTHS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre']
const WEEK_DAYS = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim']
const HOURS = ['00:00','01:00','02:00','03:00','04:00','05:00','06:00','07:00','08:00','09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00','21:00','22:00','23:00']

function toDateKey(d) {
  return dateLocaleKey(d)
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

function sphereDepuisTag(tag) {
  return tag === 'Pro'
    ? 'pro'
    : 'perso'
}
function getTag(tags, cat) {
  const categorie =
    ['HB+', 'Entreprise', 'Admin', 'Rendez-vous'].includes(cat)
      ? 'Pro'
      : cat

  return (
    tags.find(
      (tag) => tag.id === categorie
    ) ||
    tags[0]
  )
}

const DEFAULT_TAGS = [
  {
    id: 'Pro',
    label: 'Pro',
    color: '#AA3BFF',
  },
  {
    id: 'Perso',
    label: 'Perso',
    color: '#E26D8F',
  },
  {
    id: 'Famille',
    label: 'Famille',
    color: '#D98267',
  },
]

export default function PlanningPage({ user }) {
  const [events, setEvents] = useState([])
  const [, setLoading] = useState(true)
  const [view, setView] = useState('week')
  const [currentDate, setCurrentDate] = useState(new Date())
  const [tags] = useState(DEFAULT_TAGS)
  const [alsace] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState(null)
  const [currentHour, setCurrentHour] = useState(new Date().toTimeString().slice(0, 5))

  // ── Déplacement direct des événements ────────────────────
  const dragEventRef = useRef(null)
  const ignoreEventClickRef = useRef(false)

  const [draggingEventId, setDraggingEventId] =
    useState(null)

  const [dragTarget, setDragTarget] =
    useState(null)
  const [eventForm, setEventForm] = useState({
    titre: '', date: todayKey(), heure: '09:00', duree_minutes: 60, tag: 'Pro', recurrence: 'none', notes: '',
  })

  useEffect(() => {
    loadEvents()
    loadSettings()

    // Initialisation volontaire au montage du Planning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  async function loadEvents() {
    const data = await getEvenements(user.id)
    /*
     * Sécurité :
     * une seule occurrence par ID dans le Planning.
     */
    const uniques = Array.from(
      new Map(
        (data || []).map(
          (event) => [
            String(event.id),
            event,
          ]
        )
      ).values()
    )

    setEvents(uniques)
    setLoading(false)
  }

  function openForm(date, hour = '09:00') {
    setEditingEvent(null)
    setEventForm({ titre: '', date, heure: hour, duree_minutes: 60, tag: 'Pro', recurrence: 'none', notes: '' })
    setModalOpen(true)
  }

  function openEdit(event) {
    setEditingEvent(event)
    setEventForm({
      titre: event.titre,
      date: event.date,
      heure: normalizeHeure(event.heure) || '09:00',
      duree_minutes: event.duree_minutes || 60,
      tag:
        ['HB+', 'Entreprise', 'Admin', 'Rendez-vous'].includes(event.tag)
          ? 'Pro'
          : (event.tag || 'Pro'),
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
      sphere: sphereDepuisTag(eventForm.tag),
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
    const created = await creerEvenement(eventsToCreate)

    if (!created) {
      console.error(
        'Erreur création événement'
      )
      return
    }

    setModalOpen(false)
    await loadEvents()
  }

  async function updateEvent() {
    if (!eventForm.titre.trim() || !editingEvent) return
    const updated = await mettreAJourEvenement(
      editingEvent.id,
      {
        titre: eventForm.titre.trim(),
        date: eventForm.date,
        heure: eventForm.heure,
        duree_minutes:
          Number(eventForm.duree_minutes) || 60,
        tag: eventForm.tag,

        /*
         * Le tag visible et la sphère HB+
         * doivent toujours rester synchronisés.
         *
         * Pro     → pro
         * Perso   → perso
         * Famille → perso
         */
        sphere:
          sphereDepuisTag(eventForm.tag),

        notes: eventForm.notes,
      }
    )

    if (!updated) {
      console.error(
        'Erreur mise à jour événement'
      )
      return
    }
    /*
     * On remplace directement l'objet existant dans l'état.
     * Pas de recréation, pas de deuxième ligne visuelle.
     */
    /*
     * RÈGLE PLANNING :
     * un ID Supabase = un seul événement dans l'état React.
     *
     * On remplace la ligne modifiée puis on déduplique
     * systématiquement la collection par ID.
     */
    setEvents((current) => {
      const evenementMisAJour = {
        ...editingEvent,
        ...updated,
      }

      const sansAncienneVersion =
        current.filter(
          (event) =>
            String(event.id) !==
            String(editingEvent.id)
        )

      const nouvelleListe = [
        ...sansAncienneVersion,
        evenementMisAJour,
      ]

      return Array.from(
        new Map(
          nouvelleListe.map(
            (event) => [
              String(event.id),
              event,
            ]
          )
        ).values()
      )
    })

    setModalOpen(false)
    setEditingEvent(null)
  }


  // ==========================================================
  // DRAG & DROP DU PLANNING
  // ==========================================================

  function heureDepuisMinutes(totalMinutes) {
    const total = Math.max(
      0,
      Math.min(
        23 * 60 + 45,
        totalMinutes
      )
    )

    const heure =
      Math.floor(total / 60)

    const minute =
      total % 60

    return (
      String(heure).padStart(2, '0') +
      ':' +
      String(minute).padStart(2, '0')
    )
  }


  function cibleDepuisPointeur(clientX, clientY) {
    const element =
      document.elementFromPoint(
        clientX,
        clientY
      )

    const slot =
      element?.closest?.(
        '.hb-week-slot'
      )

    if (!slot) return null

    const date =
      slot.dataset.date

    const slotHour =
      slot.dataset.hour

    if (!date || !slotHour) {
      return null
    }

    const rect =
      slot.getBoundingClientRect()

    const ratio =
      Math.max(
        0,
        Math.min(
          0.999,
          (clientY - rect.top) /
          Math.max(rect.height, 1)
        )
      )

    /*
     * Snap par tranches de 15 minutes.
     */
    const minuteDansHeure =
      Math.min(
        45,
        Math.floor(
          (ratio * 60) / 15
        ) * 15
      )

    const heureBase =
      Number(
        slotHour.slice(0, 2)
      ) || 0

    const total =
      heureBase * 60 +
      minuteDansHeure

    return {
      date,
      heure:
        heureDepuisMinutes(total),
      slotHour,
    }
  }


  async function deplacerEvenement(
    event,
    cible
  ) {
    if (
      !event ||
      !cible?.date ||
      !cible?.heure
    ) {
      return
    }

    const ancienneDate =
      event.date

    const ancienneHeure =
      normalizeHeure(event.heure)

    if (
      ancienneDate === cible.date &&
      ancienneHeure === cible.heure
    ) {
      return
    }

    /*
     * Optimistic UI :
     * l'événement bouge immédiatement.
     */
    setEvents((current) =>
      current.map((item) =>
        item.id === event.id
          ? {
              ...item,
              date: cible.date,
              heure: cible.heure,
            }
          : item
      )
    )

    const updated =
      await mettreAJourEvenement(
        event.id,
        {
          date: cible.date,
          heure: cible.heure,
        }
      )

    /*
     * En cas d'échec DB :
     * retour à la position précédente.
     */
    if (!updated) {
      setEvents((current) =>
        current.map((item) =>
          item.id === event.id
            ? {
                ...item,
                date: ancienneDate,
                heure: ancienneHeure,
              }
            : item
        )
      )

      return
    }

    /*
     * Synchronisation avec la vraie ligne Supabase.
     */
    setEvents((current) =>
      current.map((item) =>
        item.id === event.id
          ? {
              ...item,
              ...updated,
            }
          : item
      )
    )
  }


  function commencerDragEvenement(
    pointerEvent,
    event
  ) {
    if (pointerEvent.button !== 0) {
      return
    }

    pointerEvent.stopPropagation()

    dragEventRef.current = {
      event,
      startX: pointerEvent.clientX,
      startY: pointerEvent.clientY,
      moved: false,
    }

    const onMove = (moveEvent) => {
      const drag =
        dragEventRef.current

      if (!drag) return

      const distance =
        Math.hypot(
          moveEvent.clientX -
            drag.startX,
          moveEvent.clientY -
            drag.startY
        )

      /*
       * Un petit mouvement involontaire ne déclenche
       * pas immédiatement le drag.
       */
      if (
        !drag.moved &&
        distance < 6
      ) {
        return
      }

      drag.moved = true

      setDraggingEventId(
        drag.event.id
      )

      const cible =
        cibleDepuisPointeur(
          moveEvent.clientX,
          moveEvent.clientY
        )

      setDragTarget(cible)
    }

    const onUp = async (upEvent) => {
      document.removeEventListener(
        'pointermove',
        onMove
      )

      document.removeEventListener(
        'pointerup',
        onUp
      )

      const drag =
        dragEventRef.current

      if (!drag) return

      if (drag.moved) {
        ignoreEventClickRef.current = true

        const cible =
          cibleDepuisPointeur(
            upEvent.clientX,
            upEvent.clientY
          ) ||
          dragTarget

        if (cible) {
          await deplacerEvenement(
            drag.event,
            cible
          )
        }

        /*
         * Le click généré après pointerup
         * ne doit pas ouvrir la modal.
         */
        setTimeout(() => {
          ignoreEventClickRef.current =
            false
        }, 0)
      }

      dragEventRef.current = null

      setDraggingEventId(null)
      setDragTarget(null)
    }

    document.addEventListener(
      'pointermove',
      onMove
    )

    document.addEventListener(
      'pointerup',
      onUp
    )
  }


  async function deleteEvent() {
    if (!editingEvent) return
    if (!window.confirm('Supprimer cet événement ?')) return
    await supprimerEvenement(editingEvent.id)
    setModalOpen(false)
    setEditingEvent(null)
    await loadEvents()
  }

  const today = todayKey()
  const year = currentDate.getFullYear()
  const holidays = getFrenchHolidays(year, alsace)
  const eventsToday = sortEvents(events.filter(e => e.date === today))
  const monthDays = getMonthDays(currentDate)
  const weekDays = getWeekDays(currentDate)
  const currentHourRounded = currentHour.slice(0, 2) + ':00'

  // Position réelle dans le créneau courant.
  // Ex : 16:45 = 75 % de la case 16h-17h.
  const currentMinute = Number(currentHour.slice(3, 5)) || 0
  const currentMinuteRatio = currentMinute / 60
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

                      /*
                       * Tous les événements qui COMMENCENT
                       * pendant cette heure.
                       *
                       * 15:00 → ligne 15h
                       * 15:30 → ligne 15h + décalage 50 %
                       */
                      const eventsAtHour = events.filter((event) => {
                        if (event.date !== key) return false

                        const heure =
                          normalizeHeure(event.heure)

                        if (!heure) return false

                        return (
                          heure.slice(0, 2) ===
                          hour.slice(0, 2)
                        )
                      })

                      const isNowSlot =
                        key === today &&
                        hour === currentHourRounded

                      return (
                        <div
                          key={`${key}-${hour}`}
                          data-date={key}
                          data-hour={hour}
                          className={`hb-week-slot ${eventsAtHour.length ? 'has-event' : ''} ${isNowSlot ? 'is-now' : ''} ${
                            dragTarget?.date === key &&
                            dragTarget?.slotHour === hour
                              ? 'is-drop-target'
                              : ''
                          }`}
                          style={
                            isNowSlot
                              ? {
                                  '--hb-now-position':
                                    `${currentMinuteRatio * 100}%`,
                                }
                              : undefined
                          }
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            openForm(key, hour)
                          }
                          onKeyDown={(event) => {
                            if (
                              event.key === 'Enter' ||
                              event.key === ' '
                            ) {
                              event.preventDefault()
                              openForm(key, hour)
                            }
                          }}
                        >
                          {eventsAtHour.map((event) => {
                            const tag =
                              getTag(tags, event.tag)

                            const heure =
                              normalizeHeure(event.heure)

                            /*
                             * CHEVAUCHEMENTS :
                             * plusieurs événements qui commencent
                             * exactement au même moment doivent
                             * rester tous visibles.
                             *
                             * Ils se partagent horizontalement
                             * la largeur du créneau.
                             */
                            const simultaneousEvents =
                              eventsAtHour.filter(
                                (candidate) =>
                                  normalizeHeure(
                                    candidate.heure
                                  ) === heure
                              )

                            const simultaneousIndex =
                              simultaneousEvents.findIndex(
                                (candidate) =>
                                  String(candidate.id) ===
                                  String(event.id)
                              )

                            const simultaneousCount =
                              Math.max(
                                1,
                                simultaneousEvents.length
                              )

                            const minute =
                              Number(
                                heure.slice(3, 5)
                              ) || 0

                            const duree =
                              Math.max(
                                15,
                                Number(
                                  event.duree_minutes
                                ) || 60
                              )

                            const top =
                              (minute / 60) * 100

                            /*
                             * Une heure = 32px dans la grille.
                             * Le bloc peut dépasser visuellement
                             * sur les lignes suivantes.
                             */
                            const height =
                              Math.max(
                                24,
                                (duree / 60) * 32
                              )

                            return (
                              <div
                                key={event.id}
                                className={`hb-week-event ${
                                  draggingEventId === event.id
                                    ? 'is-dragging'
                                    : ''
                                }`}
                                style={{
                                  '--hb-event-color':
                                    tag.color,
                                  '--hb-event-top':
                                    `${top}%`,
                                  '--hb-event-height':
                                    `${height}px`,
                                  '--hb-event-column-count':
                                    simultaneousCount,
                                  '--hb-event-column-index':
                                    simultaneousIndex,
                                }}
                                role="button"
                                tabIndex={0}
                                onPointerDown={(pointerEvent) =>
                                  commencerDragEvenement(
                                    pointerEvent,
                                    event
                                  )
                                }
                                onClick={(clickEvent) => {
                                  clickEvent.stopPropagation()

                                  if (
                                    ignoreEventClickRef.current
                                  ) {
                                    return
                                  }

                                  openEdit(event)
                                }}
                                onKeyDown={(keyEvent) => {
                                  if (
                                    keyEvent.key === 'Enter' ||
                                    keyEvent.key === ' '
                                  ) {
                                    keyEvent.preventDefault()
                                    keyEvent.stopPropagation()
                                    openEdit(event)
                                  }
                                }}
                                title={`${heure} · ${event.titre}`}
                              >
                                <span className="hb-week-event-accent" />

                                <div className="hb-week-event-copy">
                                  <small>
                                    {heure}
                                  </small>

                                  <strong>
                                    {event.titre}
                                  </strong>

                                  {height >= 48 && (
                                    <span>
                                      {tag.label}
                                    </span>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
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
                <h2 className="hb-type-t3">{formatLongDate(today)}</h2>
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
                      <span className="hb-planning-time">{normalizeHeure(event.heure) || ' '}</span>
                      <span className="hb-planning-event-content">
                        <strong>{event.titre}</strong>
                        <small>
                          <i
                            className="hb-tag-dot"
                            style={{ background: tag.color }}
                          />
                          {tag.label}
                        </small>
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
              <h2 className="hb-type-t3">{editingEvent ? "Modifier l'événement" : 'Nouvel événement'}</h2>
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
                <span className="hb-tag-section-label">
                  Catégorie
                </span>

                <div className="hb-planning-tag-picker">
                  {tags.map((tag) => (
                    <button
                      key={tag.id}
                      type="button"
                      className={`hb-tag-chip ${
                        eventForm.tag === tag.id
                          ? 'is-active'
                          : ''
                      }`}
                      style={
                        eventForm.tag === tag.id
                          ? {
                              borderColor: tag.color,
                              background: tag.color + '22',
                            }
                          : {}
                      }
                      onClick={() =>
                        setEventForm((current) => ({
                          ...current,
                          tag: tag.id,
                        }))
                      }
                    >
                      <i
                        className="hb-tag-dot"
                        style={{
                          background: tag.color,
                        }}
                      />

                      {tag.label}
                    </button>
                  ))}
                </div>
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