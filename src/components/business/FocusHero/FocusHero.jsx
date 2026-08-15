import BrainSketch from '../../sketches/Brain.jsx'
import { Button, Badge } from '../../ui'

export default function FocusHero({
 kicker = 'Focus du jour',
 title = 'Qu’est-ce qui mérite vraiment ton attention ?',
 description = 'HB+ t’aide à transformer le bruit mental en une direction claire.',
 badge = 'Aujourd’hui',
 actionLabel = 'Commencer',
 onAction,
}) {
 return (
 <section className="hb-focus-hero">
 <div className="hb-focus-hero-copy">
 <Badge variant="primary">{badge}</Badge>

 <div>
 <p className="hb-kicker">{kicker}</p>
 <h1>{title}</h1>
 <p>{description}</p>
 </div>

 {onAction && (
 <Button variant="primary" onClick={onAction}>
 {actionLabel}
 </Button>
 )}
 </div>

 <div className="hb-focus-hero-sketch">
 <BrainSketch />
 </div>
 </section>
 )
}