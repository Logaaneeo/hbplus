import { useEffect, useMemo, useState } from 'react'
import '../../styles/components/dashboard-live-strip.css'

const MANTRAS = [
  'Tu n’as pas besoin de tout finir. Tu as besoin de savoir ce qui compte maintenant.',
  'Une décision claire vaut mieux que dix tâches commencées.',
  'Ce qui n’est pas pour maintenant peut rester ici.',
  'Avancer doucement reste avancer.',
]

const BOOSTS = [
  'Choisis le prochain mouvement, pas tout le chemin.',
  'Ferme une boucle avant d’en ouvrir une nouvelle.',
  'Si tout semble prioritaire, rien ne l’est vraiment.',
]

function estTermine(item) {
  const statut = String(item?.statut || '').toLowerCase()
  return Boolean(item?.traite || item?.completee || statut === 'terminé' || statut === 'terminée')
}

function label(item) {
  return item?.texte || item?.titre || item?.title || item?.nom || 'Élément'
}

export default function DashboardLiveStrip({
  top3 = [],
  enAttente = [],
  projets = [],
  prochaineBascule = null,
  onNavigate,
}) {
  const [index, setIndex] = useState(0)
  const [respirationOuverte, setRespirationOuverte] = useState(false)
  const [phaseRespiration, setPhaseRespiration] = useState(0)

  const messages = useMemo(() => {
    const list = []

    if (prochaineBascule && Number(prochaineBascule.mins) >= 0 && Number(prochaineBascule.mins) <= 45) {
      const destination = prochaineBascule.to === 'perso' ? 'temps personnel' : 'temps entreprise'
      list.push({
        type: 'transition',
        eyebrow: 'Passage de relais',
        texte: `Tu passes en ${destination} dans ${Math.max(1, Math.round(Number(prochaineBascule.mins)))} min. Ce qui n’est pas fini peut rester ici.`,
      })
    }

    const completees = top3.filter(estTermine).length
    if (top3.length && completees > 0) {
      list.push({
        type: 'success',
        eyebrow: 'Avancée',
        texte: completees >= Math.min(3, top3.length)
          ? 'Ton TOP 3 est traité. Rien ne t’oblige à remplir l’espace que tu viens de libérer.'
          : `${completees} priorité${completees > 1 ? 's' : ''} sur 3 déjà traitée${completees > 1 ? 's' : ''}. Garde le cap sur la suivante.`,
        action: 'Voir le TOP 3',
        onClick: () => document.querySelector('.hb-dash-focus')?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      })
    }

    const bloque = enAttente.find((item) => String(item?.statut || '').toLowerCase().includes('bloqu'))
    if (bloque) {
      list.push({
        type: 'attention',
        eyebrow: 'À surveiller',
        texte: `« ${label(bloque)} » est toujours bloqué. Tu peux l’analyser sans quitter ton fil.`,
        action: 'Voir les attentes',
        onClick: () => document.querySelector('.hb-wait-decision')?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      })
    }

    const projetOuvert = projets.find((p) => !p.archive && !estTermine(p))
    if (projetOuvert) {
      list.push({
        type: 'reprise',
        eyebrow: 'Boucle ouverte',
        texte: `Le projet « ${label(projetOuvert)} » est toujours ouvert. Reprendre une seule action suffit.`,
        action: 'Reprendre',
        onClick: () => onNavigate?.('projets'),
      })
    }

    list.push({
      type: 'breath',
      eyebrow: '1 minute pour toi',
      texte: 'Ton cerveau n’a pas besoin d’une nouvelle tâche. Il a peut-être besoin de 60 secondes de calme.',
      action: 'Respirer 1 min',
      onClick: () => setRespirationOuverte(true),
    })

    list.push({
      type: 'mindset',
      eyebrow: 'Mindset',
      texte: MANTRAS[new Date().getDate() % MANTRAS.length],
    })

    list.push({
      type: 'boost',
      eyebrow: 'Petit boost',
      texte: BOOSTS[new Date().getHours() % BOOSTS.length],
    })

    return list
  }, [top3, enAttente, projets, prochaineBascule, onNavigate])

  useEffect(() => {
    if (messages.length <= 1) return
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % messages.length), 12000)
    return () => window.clearInterval(timer)
  }, [messages.length])

  useEffect(() => {
    if (!respirationOuverte) {
      setPhaseRespiration(0)
      return
    }
    const timer = window.setInterval(() => setPhaseRespiration((p) => (p + 1) % 3), 4000)
    return () => window.clearInterval(timer)
  }, [respirationOuverte])

  const message = messages[index % messages.length]
  const phase = [
    ['Inspire', 'Doucement pendant 4 secondes.'],
    ['Garde', 'Reste ici quelques secondes.'],
    ['Expire', 'Relâche lentement.'],
  ][phaseRespiration]

  return <>
    <section className={`hb-live-strip is-${message.type}`}>
      <div className="hb-live-strip-label"><span /><strong>FIL HB+</strong></div>
      <div className="hb-live-strip-content">
        <b>{message.eyebrow}</b>
        <p>{message.texte}</p>
      </div>
      <div className="hb-live-strip-actions">
        {message.action && <button type="button" onClick={message.onClick}>{message.action} <span>→</span></button>}
        <div className="hb-live-strip-pager">
          {messages.map((_, i) => <button key={i} type="button" className={i === index ? 'is-active' : ''} onClick={() => setIndex(i)} />)}
        </div>
      </div>
    </section>

    {respirationOuverte && <div className="hb-breath-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setRespirationOuverte(false) }}>
      <section className="hb-breath-modal">
        <button className="hb-breath-close" type="button" onClick={() => setRespirationOuverte(false)}>×</button>
        <span>1 minute · HB+</span>
        <div className={`hb-breath-orb phase-${phaseRespiration}`}><div /></div>
        <h2>{phase[0]}</h2>
        <p>{phase[1]}</p>
        <small>Rien à réussir ici. Suis simplement le rythme.</small>
      </section>
    </div>}
  </>
}
