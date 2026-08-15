import { useState, useMemo } from 'react'
import { creerContextesDeVie } from '../../db.js'

const JOURS = [
  { n: 1, court: 'Lun' }, { n: 2, court: 'Mar' }, { n: 3, court: 'Mer' },
  { n: 4, court: 'Jeu' }, { n: 5, court: 'Ven' }, { n: 6, court: 'Sam' }, { n: 7, court: 'Dim' },
]

const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
const ACC = { perso: '226,109,143', pro: '139,123,240' }

export default function OnboardingContexte({ user, onDone }) {
  const prenom = user?.user_metadata?.prenom || 'toi'

  const [lever, setLever] = useState('06:30')
  const [debut, setDebut] = useState('09:00')
  const [fin, setFin] = useState('16:45')
  const [coucher, setCoucher] = useState('22:00')
  const [joursTravail, setJoursTravail] = useState([1, 2, 3, 4, 5])
  const [saving, setSaving] = useState(false)
  const [erreur, setErreur] = useState(null)

  const L = toMin(lever), D = toMin(debut), F = toMin(fin), C = toMin(coucher)
  const ordreOk = L <= D && D < F && F <= C && L < C

  const toggleJour = (n) =>
    setJoursTravail((prev) => (prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n].sort((a, b) => a - b)))

  function construireBlocs() {
    const blocs = []
    for (let jour = 1; jour <= 7; jour++) {
      if (joursTravail.includes(jour)) {
        if (D > L) blocs.push({ jour, debut_min: L, fin_min: D, sphere: 'perso', label: 'Famille' })
        blocs.push({ jour, debut_min: D, fin_min: F, sphere: 'pro', label: 'Entreprise' })
        if (C > F) blocs.push({ jour, debut_min: F, fin_min: C, sphere: 'perso', label: 'Famille' })
      } else {
        blocs.push({ jour, debut_min: L, fin_min: C, sphere: 'perso', label: 'Perso' })
      }
    }
    return blocs.map((b) => ({ ...b, utilisateur_id: user.id }))
  }

  async function enregistrer() {
    if (!ordreOk) {
      setErreur('Vérifie l’ordre des heures : lever ≤ début de travail < fin de travail ≤ coucher.')
      return
    }
    setSaving(true); setErreur(null)
    const res = await creerContextesDeVie(construireBlocs())
    setSaving(false)
    if (!res) { setErreur('Enregistrement impossible, réessaie dans un instant.'); return }
    onDone?.()
  }

  // Aperçu d'une journée travaillée
  const segments = useMemo(() => {
    const segs = []
    if (D > L) segs.push({ from: L, to: D, sphere: 'perso', label: 'Famille' })
    segs.push({ from: D, to: F, sphere: 'pro', label: 'Entreprise' })
    if (C > F) segs.push({ from: F, to: C, sphere: 'perso', label: 'Famille' })
    return segs
  }, [L, D, F, C])
  const span = Math.max(C - L, 1)
  const nbOff = 7 - joursTravail.length

  const champ = { display: 'flex', flexDirection: 'column', gap: 6 }
  const lbl = { fontSize: 13, color: '#6a6480', fontWeight: 600 }
  const inp = {
    padding: '10px 12px', borderRadius: 10, border: '1px solid #e4e1ef',
    fontSize: 16, color: '#231d33', background: '#fff', font: 'inherit',
  }

  return (
    <div style={{
      minHeight: '100%', display: 'flex', justifyContent: 'center', alignItems: 'flex-start',
      background: 'radial-gradient(120% 60% at 50% -10%, rgba(139,123,240,.12), transparent 55%), linear-gradient(180deg,#f5f4fb,#efedf8)',
      fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif', color: '#231d33',
      padding: '40px 20px 60px',
    }}>
      <div style={{ width: '100%', maxWidth: 460 }}>
        <div style={{ fontSize: 12, letterSpacing: '.16em', textTransform: 'uppercase', color: '#8b7bf0', fontWeight: 700, marginBottom: 12 }}>
          Ton copilote se prépare
        </div>
        <h1 style={{ fontFamily: 'Georgia, serif', fontWeight: 500, fontSize: 27, lineHeight: 1.15, margin: '0 0 8px' }}>
          Bonjour {prenom}. Raconte-moi une de tes journées.
        </h1>
        <p style={{ color: '#6a6480', fontSize: 15, margin: '0 0 26px' }}>
          Juste quelques repères pour que HB+ suive ton rythme — famille le matin, travail, famille le soir. Tu pourras tout ajuster plus tard.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <label style={champ}><span style={lbl}>Je me lève à</span>
            <input type="time" value={lever} onChange={(e) => setLever(e.target.value)} style={inp} /></label>
          <label style={champ}><span style={lbl}>Je commence à travailler</span>
            <input type="time" value={debut} onChange={(e) => setDebut(e.target.value)} style={inp} /></label>
          <label style={champ}><span style={lbl}>Je m’arrête (retour famille)</span>
            <input type="time" value={fin} onChange={(e) => setFin(e.target.value)} style={inp} /></label>
          <label style={champ}><span style={lbl}>Je me couche à</span>
            <input type="time" value={coucher} onChange={(e) => setCoucher(e.target.value)} style={inp} /></label>
        </div>

        <div style={{ marginTop: 22 }}>
          <span style={lbl}>Les jours où je travaille</span>
          <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
            {JOURS.map((j) => {
              const on = joursTravail.includes(j.n)
              return (
                <button key={j.n} type="button" onClick={() => toggleJour(j.n)}
                  style={{
                    padding: '8px 12px', borderRadius: 20, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                    fontFamily: 'inherit', border: '1px solid', transition: 'all .15s',
                    borderColor: on ? 'transparent' : '#e4e1ef',
                    background: on ? '#8b7bf0' : 'transparent',
                    color: on ? '#fff' : '#6a6480',
                  }}>
                  {j.court}
                </button>
              )
            })}
          </div>
        </div>

        {/* Aperçu — voici ta journée */}
        <div style={{ marginTop: 26 }}>
          <span style={lbl}>Voici une journée travaillée</span>
          <div style={{ display: 'flex', height: 40, borderRadius: 11, overflow: 'hidden', border: '1px solid #e4e1ef', marginTop: 8 }}>
            {ordreOk ? segments.map((s, i) => (
              <div key={i} style={{
                width: `${((s.to - s.from) / span) * 100}%`,
                background: `rgba(${ACC[s.sphere]},.16)`, color: `rgb(${ACC[s.sphere]})`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, fontWeight: 600, borderRight: i < segments.length - 1 ? '1px solid #fff' : 'none',
                whiteSpace: 'nowrap', overflow: 'hidden',
              }}>{s.label}</div>
            )) : (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#c0392b' }}>
                Heures à revoir
              </div>
            )}
          </div>
          <p style={{ fontSize: 12, color: '#8b849c', margin: '8px 0 0' }}>
            {nbOff === 0
              ? 'Tu travailles tous les jours — journée identique du lundi au dimanche.'
              : `Tes ${nbOff} jour${nbOff > 1 ? 's' : ''} sans travail seront une journée famille complète, du lever au coucher.`}
          </p>
        </div>

        {erreur && <p style={{ color: '#c0392b', fontSize: 13, marginTop: 16 }}>{erreur}</p>}

        <button type="button" onClick={enregistrer} disabled={saving || !ordreOk}
          style={{
            marginTop: 28, width: '100%', padding: '14px', borderRadius: 12, border: 'none',
            background: (saving || !ordreOk) ? '#c3bdea' : '#8b7bf0', color: '#fff',
            fontSize: 15, fontWeight: 700, cursor: (saving || !ordreOk) ? 'default' : 'pointer', fontFamily: 'inherit',
          }}>
          {saving ? 'Un instant…' : 'C’est bien ma journée →'}
        </button>
      </div>
    </div>
  )
}