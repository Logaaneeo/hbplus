import { rappelsBriefing } from '../../utils/rappels.js'

export default function RappelsEvenements({
  evenements = [],
  onOpenPlanning,
}) {
  const rappels = rappelsBriefing(evenements)

  if (!rappels.length) return null

  return (
    <section className="hb-briefing-reminders">
      <div>
        <span>À anticiper</span>
        <h3>Les rendez-vous qui approchent</h3>
      </div>

      <div className="hb-briefing-reminder-list">
        {rappels.map((event) => (
          <button
            type="button"
            key={event.id}
            onClick={onOpenPlanning}
          >
            <strong>{event.titre}</strong>
            <small>
              {event.echeance}
              {event.heure ? ` · ${event.heure}` : ''}
            </small>
          </button>
        ))}
      </div>
    </section>
  )
}
