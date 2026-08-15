import { useState, useEffect } from 'react'
import { maintenant, lireContexte } from './contexteEngine'

// Recalcule le contexte de vie actuel à partir des blocs fournis.
// Se met à jour : au changement de minute, au retour de visibilité de l'onglet,
// à la reprise de focus de la fenêtre, et à chaque changement de `blocs`
// (via le re-render du parent, `lireContexte` étant recalculé à chaque rendu).
// Retourne { contexte, familleness, prochaineBascule, min, jour }.
export function useContexteActuel(blocs, ramp = 30) {
  const [now, setNow] = useState(() => maintenant())

  useEffect(() => {
    let timeoutId = null
    let intervalId = null
    const tick = () => setNow(maintenant())

    // Recalage aligné sur le prochain top de minute, puis intervalle d'1 min.
    const ms = new Date()
    const delai = Math.max(0, (60 - ms.getSeconds()) * 1000 - ms.getMilliseconds())
    timeoutId = setTimeout(() => {
      tick()
      intervalId = setInterval(tick, 60_000)
    }, delai)

    const onVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') tick()
    }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible)
    if (typeof window !== 'undefined') window.addEventListener('focus', tick)

    return () => {
      if (timeoutId) clearTimeout(timeoutId)
      if (intervalId) clearInterval(intervalId)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible)
      if (typeof window !== 'undefined') window.removeEventListener('focus', tick)
    }
  }, [])

  return lireContexte(blocs, now, ramp)
}