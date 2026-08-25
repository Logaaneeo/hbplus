import { useMemo, useState } from 'react'
import BrainSketch from '../../components/sketches/Brain.jsx'
import BulbSketch from '../../components/sketches/Bulb.jsx'
import GridSketch from '../../components/sketches/Grid.jsx'
import { remplacerContextesDeVie } from '../../db.js'
import { enregistrerProfilOnboarding } from '../../services/supabase/auth.js'

const JOURS = [
  { n: 1, nom: 'Lundi', court: 'Lun' },
  { n: 2, nom: 'Mardi', court: 'Mar' },
  { n: 3, nom: 'Mercredi', court: 'Mer' },
  { n: 4, nom: 'Jeudi', court: 'Jeu' },
  { n: 5, nom: 'Vendredi', court: 'Ven' },
  { n: 6, nom: 'Samedi', court: 'Sam' },
  { n: 7, nom: 'Dimanche', court: 'Dim' },
]

const DEFAULT_DAY = { actif: true, debut: '09:00', fin: '17:00' }

const toMin = (hhmm) => {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number)
  return h * 60 + m
}

export default function OnboardingExperience({ user, onDone }) {
  const prenomInitial = user?.user_metadata?.prenom || ''
  const [step, setStep] = useState(0)
  const [prenom, setPrenom] = useState(prenomInitial)
  const [nomEntreprise, setNomEntreprise] = useState(
    user?.user_metadata?.nom_entreprise || ''
  )
  const [metier, setMetier] = useState(user?.user_metadata?.metier || '')
  const [heureReveil, setHeureReveil] = useState(
    user?.user_metadata?.heure_reveil || '06:30'
  )

  const [heureCoucher, setHeureCoucher] = useState(
    user?.user_metadata?.heure_coucher || '22:30'
  )

  const [modeHoraires, setModeHoraires] = useState('identiques')
  const [joursTravail, setJoursTravail] = useState([1, 2, 3, 4, 5])
  const [debutCommun, setDebutCommun] = useState('09:00')
  const [finCommune, setFinCommune] = useState('17:00')
  const [horairesParJour, setHorairesParJour] = useState(() =>
    Object.fromEntries(JOURS.map((j) => [j.n, { ...DEFAULT_DAY, actif: j.n <= 5 }]))
  )
  const [saving, setSaving] = useState(false)
  const [erreur, setErreur] = useState('')

  const totalSteps = 6

  const horairesValides = useMemo(() => {
    if (modeHoraires === 'identiques') {
      return joursTravail.length > 0 && toMin(debutCommun) < toMin(finCommune)
    }
    return JOURS.some((jour) => {
      const h = horairesParJour[jour.n]
      return h?.actif && toMin(h.debut) < toMin(h.fin)
    }) && JOURS.every((jour) => {
      const h = horairesParJour[jour.n]
      return !h?.actif || toMin(h.debut) < toMin(h.fin)
    })
  }, [modeHoraires, joursTravail, debutCommun, finCommune, horairesParJour])

  function toggleJour(n) {
    if (modeHoraires === 'identiques') {
      setJoursTravail((prev) => prev.includes(n) ? prev.filter((j) => j !== n) : [...prev, n].sort((a, b) => a - b))
      return
    }
    setHorairesParJour((prev) => ({
      ...prev,
      [n]: { ...prev[n], actif: !prev[n]?.actif },
    }))
  }

  function setHoraireJour(n, key, value) {
    setHorairesParJour((prev) => ({
      ...prev,
      [n]: { ...prev[n], [key]: value },
    }))
  }

  function construireBlocs() {
    const blocs = []

    if (modeHoraires === 'identiques') {
      for (const jour of JOURS) {
        if (!joursTravail.includes(jour.n)) continue
        blocs.push({
          utilisateur_id: user.id,
          jour: jour.n,
          debut_min: toMin(debutCommun),
          fin_min: toMin(finCommune),
          sphere: 'pro',
          label: 'Entreprise',
          regime: 'scolaire',
        })
      }
      return blocs
    }

    for (const jour of JOURS) {
      const h = horairesParJour[jour.n]
      if (!h?.actif) continue
      blocs.push({
        utilisateur_id: user.id,
        jour: jour.n,
        debut_min: toMin(h.debut),
        fin_min: toMin(h.fin),
        sphere: 'pro',
        label: 'Entreprise',
        regime: 'scolaire',
      })
    }
    return blocs
  }

  function suivant() {
    setErreur('')
    if (step === 2 && !prenom.trim()) {
      setErreur('Dis-moi simplement comment tu veux que HB+ t’appelle.')
      return
    }
    if (step === 3 && !nomEntreprise.trim()) {
      setErreur('Indique simplement le nom de ton entreprise.')
      return
    }

    if (step === 3 && !metier.trim()) {
      setErreur('Ton métier va aider HB+ à adapter son accompagnement.')
      return
    }
    if (step === 4 && !horairesValides) {
      setErreur('Vérifie tes jours et tes horaires de travail.')
      return
    }
    setStep((s) => Math.min(s + 1, totalSteps - 1))
  }

  async function terminer() {
    if (saving) return
    setSaving(true)
    setErreur('')

    try {
      const blocs = construireBlocs()
      if (!blocs.length) throw new Error('Aucun horaire de travail valide.')

      const contextes = await remplacerContextesDeVie(user.id, blocs)
      if (!contextes) throw new Error('Impossible d’enregistrer les horaires.')

      const updatedUser = await enregistrerProfilOnboarding({
        prenom: prenom.trim(),
        nom_entreprise: nomEntreprise.trim(),
        metier: metier.trim(),

        heure_reveil: heureReveil,
        heure_coucher: heureCoucher,
        rythme_travail: modeHoraires,
        onboarding_vu: true,
        onboarding_version: 3,
      })
      if (!updatedUser) throw new Error('Impossible d’enregistrer le profil.')

      onDone?.(updatedUser)
    } catch (e) {
      console.error('Erreur onboarding:', e)
      setErreur('Je n’ai pas réussi à enregistrer ta configuration. Réessaie dans un instant.')
    } finally {
      setSaving(false)
    }
  }

  const progress = ((step + 1) / totalSteps) * 100

  return (
    <main className="hb-onb-shell" aria-label="Configuration de HB+">
      <div className="hb-onb-ambient hb-onb-ambient-a" />
      <div className="hb-onb-ambient hb-onb-ambient-b" />

      <section className="hb-onb-glass" role="dialog" aria-modal="true" aria-labelledby="hb-onb-title">
        <div className="hb-onb-progress" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>

        <div className="hb-onb-card-body" key={step}>
          {step === 0 && (
            <>
              <div className="hb-onb-illustration"><BrainSketch /></div>
              <p className="hb-onb-eyebrow">Bienvenue dans HB+</p>
              <h1 className="hb-type-t1" id="hb-onb-title">Ici, tu ne vas pas apprendre à faire plus.</h1>
              <p className="hb-onb-copy">
                HB+ est là pour t’aider à garder le cap entre ton entreprise et ta vraie vie. Il retient, trie et remet au bon moment ce qui mérite ton attention.
              </p>
              <div className="hb-onb-note">
                Aujourd’hui, on pose les premières bases. Plus HB+ apprendra à te connaître, plus son IA pourra adapter son aide à ton quotidien.
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <div className="hb-onb-illustration"><GridSketch /></div>
              <p className="hb-onb-eyebrow">Ton copilote se configure</p>
              <h1 className="hb-type-t1" id="hb-onb-title">Pas le même métier. Pas le même rythme. Pas le même HB+.</h1>
              <p className="hb-onb-copy">
                Une community manager, une thérapeute ou une créatrice de boutique n’ont ni les mêmes priorités, ni les mêmes journées. Je vais donc commencer par comprendre la tienne.
              </p>
              <div className="hb-onb-data-preview">
                <span>Ton activité</span><span>Ton rythme</span><span>Ton contexte</span>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <p className="hb-onb-eyebrow">Faisons connaissance</p>
              <h1 className="hb-type-t1" id="hb-onb-title">Comment tu t’appelles ?</h1>
              <p className="hb-onb-copy">Je vais utiliser ton prénom dans les briefings et les moments où HB+ te remet sur le cap.</p>
              <label className="hb-onb-field">
                <span>Ton prénom</span>
                <input
                  autoFocus
                  type="text"
                  value={prenom}
                  onChange={(e) => setPrenom(e.target.value)}
                  placeholder="Ex. Logane"
                  autoComplete="given-name"
                  onKeyDown={(e) => { if (e.key === 'Enter') suivant() }}
                />
              </label>
            </>
          )}

          {step === 3 && (
            <>
              <div className="hb-onb-illustration hb-onb-illustration-small"><BulbSketch /></div>
              <p className="hb-onb-eyebrow">Ton entreprise</p>
              <h1 className="hb-type-t1" id="hb-onb-title">Qu’est-ce que tu fais dans la vie ?</h1>
              <p className="hb-onb-copy">
                Écris-le naturellement. Ce n’est pas une catégorie administrative : c’est une information que l’IA utilisera demain pour comprendre tes projets, ton vocabulaire et tes priorités.
              </p>
              <label className="hb-onb-field">
                <span>Nom de ton entreprise</span>
                <input
                  autoFocus
                  type="text"
                  value={nomEntreprise}
                  onChange={(e) => setNomEntreprise(e.target.value)}
                  placeholder="Ex. Studio Bloom"
                  autoComplete="organization"
                />
              </label>

              <label className="hb-onb-field">
                <span>Ton métier / ton activité</span>
                <input
                  type="text"
                  value={metier}
                  onChange={(e) => setMetier(e.target.value)}
                  placeholder="Ex. Community manager indépendante"
                  onKeyDown={(e) => { if (e.key === 'Enter') suivant() }}
                />
              </label>
              {metier.trim() && (
                <p className="hb-onb-ai-hint">HB+ retiendra : « {metier.trim()} »</p>
              )}
            </>
          )}

          {step === 4 && (
            <>
              <p className="hb-onb-eyebrow">Ta journée réelle</p>

              <h1 className="hb-type-t1" id="hb-onb-title">
                À quoi ressemble une journée normale pour toi ?
              </h1>

              <p className="hb-onb-copy">
                HB+ va utiliser ton rythme pour savoir quand ton entreprise a sa place,
                quand ta journée commence et quand il est temps de te laisser tranquille.
              </p>

              <div className="hb-onb-time-grid">
                <label className="hb-onb-field">
                  <span>Je me réveille vers</span>

                  <div className="hb-onb-time-wrap">
                    <input
                      type="time"
                      value={heureReveil}
                      onChange={(e) => setHeureReveil(e.target.value)}
                    />
                  </div>
                </label>

                <label className="hb-onb-field">
                  <span>Je me couche vers</span>

                  <div className="hb-onb-time-wrap">
                    <input
                      type="time"
                      value={heureCoucher}
                      onChange={(e) => setHeureCoucher(e.target.value)}
                    />
                  </div>
                </label>
              </div>

              <div className="hb-onb-rhythm-separator">
                <span>Et ton entreprise ?</span>
              </div>

              <div className="hb-onb-segmented" role="group" aria-label="Type d'horaires">
                <button type="button" className={modeHoraires === 'identiques' ? 'is-active' : ''} onClick={() => setModeHoraires('identiques')}>
                  Horaires similaires
                </button>
                <button type="button" className={modeHoraires === 'variables' ? 'is-active' : ''} onClick={() => setModeHoraires('variables')}>
                  Ça change selon les jours
                </button>
              </div>

              {modeHoraires === 'identiques' ? (
                <div className="hb-onb-schedule-simple">
                  <div className="hb-onb-days">
                    {JOURS.map((jour) => (
                      <button
                        key={jour.n}
                        type="button"
                        className={joursTravail.includes(jour.n) ? 'is-active' : ''}
                        onClick={() => toggleJour(jour.n)}
                        aria-pressed={joursTravail.includes(jour.n)}
                      >
                        {jour.court}
                      </button>
                    ))}
                  </div>
                  <div className="hb-onb-time-grid">
                    <label className="hb-onb-field">
                      <span>Je commence vers</span>
                      <div className="hb-onb-time-wrap"><input type="time" value={debutCommun} onChange={(e) => setDebutCommun(e.target.value)} /></div>
                    </label>
                    <label className="hb-onb-field">
                      <span>Je termine vers</span>
                      <div className="hb-onb-time-wrap"><input type="time" value={finCommune} onChange={(e) => setFinCommune(e.target.value)} /></div>
                    </label>
                  </div>
                </div>
              ) : (
                <div className="hb-onb-days-list">
                  {JOURS.map((jour) => {
                    const h = horairesParJour[jour.n]
                    return (
                      <div className={`hb-onb-day-row ${h?.actif ? 'is-active' : ''}`} key={jour.n}>
                        <label className="hb-onb-day-toggle">
                          <input type="checkbox" checked={!!h?.actif} onChange={() => toggleJour(jour.n)} />
                          <span>{jour.nom}</span>
                        </label>
                        {h?.actif ? (
                          <div className="hb-onb-day-times">
                            <div className="hb-onb-time-wrap"><input aria-label={`Début ${jour.nom}`} type="time" value={h.debut} onChange={(e) => setHoraireJour(jour.n, 'debut', e.target.value)} /></div>
                            <span>→</span>
                            <div className="hb-onb-time-wrap"><input aria-label={`Fin ${jour.nom}`} type="time" value={h.fin} onChange={(e) => setHoraireJour(jour.n, 'fin', e.target.value)} /></div>
                          </div>
                        ) : <span className="hb-onb-off">Pas de travail prévu</span>}
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )}

          {step === 5 && (
            <>
              <div className="hb-onb-illustration">
                <BrainSketch />
              </div>

              <p className="hb-onb-eyebrow">
                HB+ commence à te connaître
              </p>

              <h1 className="hb-type-t1" id="hb-onb-title">
                Parfait, {prenom.trim() || 'on y est'}.
              </h1>

              <p className="hb-onb-copy">
                Voilà les premiers repères que HB+ utilisera
                pour s’adapter à ton quotidien.
              </p>

              <div className="hb-onb-summary hb-onb-summary-final">

                <div>
                  <span>Activité</span>
                  <strong>{metier.trim()}</strong>
                </div>

                <div>
                  <span>Journée</span>
                  <strong>
                    {heureReveil} → {heureCoucher}
                  </strong>
                </div>

                <div>
                  <span>Entreprise</span>
                  <strong>
                    {modeHoraires === 'identiques'
                      ? `${debutCommun} → ${finCommune}`
                      : 'Horaires variables'}
                  </strong>
                </div>

                <div>
                  <span>Rythme</span>
                  <strong>
                    {modeHoraires === 'identiques'
                      ? 'Semaine régulière'
                      : 'Selon les jours'}
                  </strong>
                </div>

              </div>

              <div className="hb-onb-note hb-onb-note-final">
                Ces repères évolueront avec tes projets,
                tes habitudes et tes décisions.
              </div>
            </>
          )}
        </div>

        {erreur && <p className="hb-onb-error" role="alert">{erreur}</p>}

        <footer className="hb-onb-actions">
          {step > 0 && (
            <button className="hb-onb-secondary" type="button" onClick={() => { setErreur(''); setStep((s) => s - 1) }} disabled={saving}>
              Retour
            </button>
          )}
          {step < totalSteps - 1 ? (
            <button className="hb-onb-primary" type="button" onClick={suivant}>
              {step < 2 ? 'Continuer' : 'Suivant'} <span aria-hidden="true">→</span>
            </button>
          ) : (
            <button className="hb-onb-primary" type="button" onClick={terminer} disabled={saving}>
              {saving ? 'Je prépare ton espace…' : 'Entrer dans mon espace'} <span aria-hidden="true">→</span>
            </button>
          )}
        </footer>

        <p className="hb-onb-step-label">{step + 1} / {totalSteps}</p>
      </section>
    </main>
  )
}
