import { useMemo, useState } from 'react'
import { Brain, Check, ChevronRight, Home, Inbox, Mic, Moon, Plus, Send, Sparkles, UserRound } from 'lucide-react'
import '../../styles/pages/prototype.css'

const initialMemories = [
  { id: 1, text: 'Acheter les chaussures de Lucas', when: 'Samedi matin', bucket: "Cette semaine", sphere: 'Famille' },
  { id: 2, text: 'Envoyer le devis Martin', when: "Aujourd’hui avant 15 h", bucket: "Aujourd’hui", sphere: 'Entreprise' },
  { id: 3, text: 'Préparer le cadeau de la maîtresse', when: 'Jeudi en fin de journée', bucket: "Cette semaine", sphere: 'Famille' },
  { id: 4, text: 'Idée de Reel : le cerveau ouvert en permanence', when: 'Après le devis Martin', bucket: 'Plus tard', sphere: 'Entreprise' },
]

const initialActions = [
  { id: 1, title: 'Finaliser le devis Martin', reason: 'Il débloque ton paiement et prend moins de 20 minutes.', done: false, sphere: 'Entreprise' },
  { id: 2, title: 'Valider le planning éditorial', reason: 'Il sécurise le contenu de la semaine prochaine.', done: false, sphere: 'Entreprise' },
  { id: 3, title: 'Préparer le sac de danse d’Emma', reason: 'Tu pars à 17 h 05.', done: false, sphere: 'Famille' },
]

function BrainFace({ mood = 'calm', small = false }) {
  return <div className={`proto-brain ${small ? 'is-small' : ''} mood-${mood}`} aria-hidden="true"><Brain size={small ? 22 : 30} strokeWidth={1.8} /></div>
}

function TodayView({ actions, onComplete, onOpenDump, onOpenKept, storm, setStorm }) {
  const next = actions.find((item) => !item.done)
  const doneCount = actions.filter((item) => item.done).length
  return <section className="proto-view">
    <header className="proto-topbar"><div><p className="proto-eyebrow">Mercredi 22 juillet</p><h1>Bonjour Julie.</h1></div><button className="proto-avatar" type="button">JM</button></header>
    <article className="proto-presence-card"><BrainFace mood={storm ? 'alert' : 'calm'} /><div><p className="proto-presence-label">Brain garde le fil</p><h2>{storm ? 'Ta journée déborde. On protège seulement l’essentiel.' : 'Tu n’as plus besoin de tout retenir.'}</h2><p>{storm ? 'Je mets le reste à l’abri sans culpabilité.' : 'Je veille sur les rendez-vous, les échéances et ce que tu m’as confié.'}</p></div></article>
    <div className="proto-context-row"><span className="proto-context-pill is-work">Mode Entreprise</span><span className="proto-context-time">Passage en famille à 17 h 05</span></div>
    <section className="proto-now-card"><div className="proto-section-kicker"><Sparkles size={16} /> Maintenant</div>{next ? <><h2>{next.title}</h2><p className="proto-why"><strong>Pourquoi maintenant ?</strong> {next.reason}</p><button className="proto-primary" type="button" onClick={() => onComplete(next.id)}><Check size={18} /> C’est fait</button></> : <><h2>Le nécessaire est fait.</h2><p className="proto-why">Je garde la suite. Tu peux ralentir.</p></>}</section>
    <div className="proto-mini-grid">
      <button type="button" className="proto-mini-card" onClick={onOpenKept}><div><Inbox size={18} /><span>Ce que je garde</span></div><strong>4 pensées à l’abri</strong><ChevronRight size={18} /></button>
      <button type="button" className="proto-mini-card" onClick={() => setStorm(!storm)}><div><Sparkles size={18} /><span>État du jour</span></div><strong>{storm ? 'Mode tempête actif' : `${doneCount}/3 essentiels avancés`}</strong><ChevronRight size={18} /></button>
    </div>
    <section className="proto-timeline"><div className="proto-section-head"><div><p className="proto-eyebrow">Le reste de ta journée</p><h2>Je te le redonnerai au bon moment.</h2></div></div>{actions.map((action, index) => <div className={`proto-timeline-item ${action.done ? 'is-done' : ''}`} key={action.id}><span className="proto-time">{['12:20', '14:30', '16:50'][index]}</span><span className="proto-dot" /><div><strong>{action.title}</strong><p>{action.done ? 'C’est rangé.' : action.sphere}</p></div></div>)}</section>
    <section className="proto-transition-card"><Moon size={22} /><div><p className="proto-eyebrow">Avant de passer en famille</p><h3>{next ? `Je te reproposerai « ${next.title} » si elle compte encore.` : 'Tout ce qui compte est déjà protégé.'}</h3></div></section>
    <button className="proto-dump-fab" type="button" onClick={onOpenDump}><Plus size={24} /><span>Décharger</span></button>
  </section>
}

function KeptView({ memories }) {
  const buckets = ['Aujourd’hui', 'Cette semaine', 'Plus tard']
  return <section className="proto-view"><header className="proto-topbar"><div><p className="proto-eyebrow">Mémoire extérieure</p><h1>Ce que Brain garde</h1></div><BrainFace small /></header><article className="proto-quiet-card"><p>Tu n’as rien à organiser ici.</p><h2>Je garde ces pensées et je les ferai revenir quand elles redeviendront utiles.</h2></article>{buckets.map((bucket) => <section className="proto-bucket" key={bucket}><div className="proto-bucket-title"><h2>{bucket}</h2><span>{memories.filter((m) => m.bucket === bucket).length}</span></div>{memories.filter((m) => m.bucket === bucket).map((memory) => <article className="proto-memory" key={memory.id}><div className={`proto-memory-sphere ${memory.sphere === 'Famille' ? 'is-family' : ''}`} /><div><h3>{memory.text}</h3><p>Je te le ressortirai : {memory.when.toLowerCase()}.</p></div></article>)}</section>)}</section>
}

function MeView() {
  return <section className="proto-view"><header className="proto-topbar"><div><p className="proto-eyebrow">Ton rythme</p><h1>Moi</h1></div><button className="proto-avatar">JM</button></header><article className="proto-presence-card compact"><BrainFace /><div><p className="proto-presence-label">Ce que j’ai compris</p><h2>Tu travailles mieux quand la prochaine étape est claire.</h2><p>Je protège tes transitions et je limite ce que je te montre.</p></div></article><section className="proto-settings-list">{['Mes rythmes de vie', 'Mes contextes', 'Ce que Brain peut utiliser', 'Mes préférences de rappel'].map((label) => <button key={label} type="button"><span>{label}</span><ChevronRight size={18} /></button>)}</section></section>
}

function DumpSheet({ onClose, onSave }) {
  const [value, setValue] = useState('')
  const [saved, setSaved] = useState(false)
  function submit() { if (!value.trim()) return; onSave(value.trim()); setSaved(true) }
  return <div className="proto-sheet-backdrop" onMouseDown={onClose}><section className="proto-sheet" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>{!saved ? <><div className="proto-sheet-handle" /><BrainFace mood="listening" /><p className="proto-eyebrow">Décharge mentale</p><h2>Dis-moi. Je m’occupe du reste.</h2><textarea autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="Ex. Penser au cadeau de la maîtresse…" /><div className="proto-sheet-actions"><button className="proto-mic" type="button"><Mic size={20} /></button><button className="proto-primary" type="button" onClick={submit}><Send size={18} /> Confier à Brain</button></div></> : <div className="proto-saved-state"><BrainFace mood="happy" /><p className="proto-eyebrow">C’est gardé</p><h2>Tu peux arrêter d’y penser.</h2><p>Je te le redonnerai quand ce sera utile.</p><button className="proto-primary" type="button" onClick={onClose}>Revenir à ma journée</button></div>}</section></div>
}

export default function PrototypePage() {
  const [tab, setTab] = useState('today'); const [dumpOpen, setDumpOpen] = useState(false); const [actions, setActions] = useState(initialActions); const [memories, setMemories] = useState(initialMemories); const [storm, setStorm] = useState(false)
  const nav = useMemo(() => [{ id: 'today', label: "Aujourd’hui", icon: Home }, { id: 'kept', label: 'Brain garde', icon: Inbox }, { id: 'dump', label: 'Décharger', icon: Plus, central: true }, { id: 'me', label: 'Moi', icon: UserRound }], [])
  function complete(id) { setActions((items) => items.map((item) => item.id === id ? { ...item, done: true } : item)) }
  function saveThought(text) { setMemories((items) => [{ id: Date.now(), text, when: 'Au moment utile', bucket: 'Cette semaine', sphere: 'Entreprise' }, ...items]) }
  return <div className="proto-app"><div className="proto-shell">{tab === 'today' && <TodayView actions={actions} onComplete={complete} onOpenDump={() => setDumpOpen(true)} onOpenKept={() => setTab('kept')} storm={storm} setStorm={setStorm} />}{tab === 'kept' && <KeptView memories={memories} />}{tab === 'me' && <MeView />}</div><nav className="proto-nav">{nav.map((item) => { const Icon = item.icon; if (item.central) return <button key={item.id} className="proto-nav-central" type="button" onClick={() => setDumpOpen(true)}><Icon size={24} /><span>{item.label}</span></button>; return <button key={item.id} className={tab === item.id ? 'is-active' : ''} type="button" onClick={() => setTab(item.id)}><Icon size={21} /><span>{item.label}</span></button> })}</nav>{dumpOpen && <DumpSheet onClose={() => setDumpOpen(false)} onSave={saveThought} />}</div>
}
