import { Badge } from '../../ui'

const DEFAULT_STEPS = [
 {
 id: 'dump',
 label: 'Décharge',
 description: 'Poser tout ce qui prend de la place.',
 status: 'done',
 },
 {
 id: 'focus',
 label: 'Focus',
 description: 'Faire émerger les priorités.',
 status: 'active',
 },
 {
 id: 'action',
 label: 'Action',
 description: 'Avancer sans se disperser.',
 status: 'idle',
 },
 {
 id: 'close',
 label: 'Clôture',
 description: 'Terminer proprement la journée.',
 status: 'idle',
 },
]

export default function DailyRoadmap({ steps = DEFAULT_STEPS }) {
 return (
 <section className="hb-daily-roadmap">
 <div className="hb-daily-roadmap-head">
 <div>
 <p className="hb-kicker">Roadmap quotidienne</p>
 <h2>Le fil de ta journée</h2>
 </div>

 <Badge variant="primary">Aujourd’hui</Badge>
 </div>

 <div className="hb-daily-roadmap-list">
 {steps.map((step, index) => (
 <article
 key={step.id}
 className={`hb-daily-roadmap-step hb-daily-roadmap-step-${step.status}`}
 >
 <span className="hb-daily-roadmap-index">
 {step.status === 'done' ? '✓' : index + 1}
 </span>

 <div>
 <strong>{step.label}</strong>
 <p>{step.description}</p>
 </div>
 </article>
 ))}
 </div>
 </section>
 )
}