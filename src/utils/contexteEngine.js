// ============================================================
// HB+ · MOTEUR DES CONTEXTES DE VIE (fond / blocs) · durci
// Fonctions PURES, sans React ni Supabase. Ne mutent jamais
// le tableau ni les objets reçus. Ne plantent jamais.
//
// Bloc attendu = { jour, debut_min, fin_min, sphere, label? }
//   jour: 1..7 (ISO)  · debut_min/fin_min: minutes depuis minuit
//   sphere: 'pro' | 'perso'
// ============================================================

export const RAMP_DEFAUT = 30 // minutes de fondu de part et d'autre d'une bascule

const lerp = (a, b, t) => a + (b - a) * t
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
const clamp01 = (t) => Math.max(0, Math.min(1, t))
const tgt = (sphere) => (sphere === 'perso' ? 1 : 0)

const SPHERES = new Set(['pro', 'perso'])
const estFini = (n) => typeof n === 'number' && Number.isFinite(n)

// Valide + normalise un bloc, ou renvoie null s'il est inexploitable.
// Ne modifie jamais l'objet reçu : renvoie une copie.
export function normaliserBloc(b) {
  if (!b || typeof b !== 'object') return null
  const rawD = b.debut_min
  const rawF = b.fin_min
  // heure absente (null / undefined / '') → bloc inexploitable, on ne coerce pas vers 0
  if (rawD === null || rawD === undefined || rawD === '') return null
  if (rawF === null || rawF === undefined || rawF === '') return null
  const jour = Number(b.jour)
  const debut_min = Number(rawD)
  const fin_min = Number(rawF)
  if (!Number.isInteger(jour) || jour < 1 || jour > 7) return null
  if (!estFini(debut_min) || !estFini(fin_min)) return null
  if (fin_min <= debut_min) return null
  if (!SPHERES.has(b.sphere)) return null
  return {
    jour,
    debut_min,
    fin_min,
    sphere: b.sphere,
    label: typeof b.label === 'string' && b.label ? b.label : b.sphere === 'perso' ? 'Perso' : 'Pro',
  }
}

// Blocs valides d'un jour, triés déterministiquement. N'altère pas l'entrée.
export function blocsDuJour(blocs, jour) {
  if (!Array.isArray(blocs)) return []
  const cible = Number(jour)
  return blocs
    .map(normaliserBloc)
    .filter((b) => b && b.jour === cible)
    .sort(
      (a, b) =>
        a.debut_min - b.debut_min ||
        a.fin_min - b.fin_min ||
        (a.sphere < b.sphere ? -1 : a.sphere > b.sphere ? 1 : 0),
    )
}

// Bloc actif = celui qui contient `min`. Chevauchement → on garde le bloc
// ayant COMMENCÉ LE PLUS RÉCEMMENT (debut_min max), puis la fin la plus tardive.
function blocActif(jd, m) {
  let choisi = null
  for (const b of jd) {
    if (m >= b.debut_min && m < b.fin_min) {
      if (
        !choisi ||
        b.debut_min > choisi.debut_min ||
        (b.debut_min === choisi.debut_min && b.fin_min > choisi.fin_min)
      ) {
        choisi = b
      }
    }
  }
  return choisi
}

export function contexteActif(blocs, jour, min) {
  const m = Number(min)
  if (!estFini(m)) return null
  const actif = blocActif(blocsDuJour(blocs, jour), m)
  return actif ? { sphere: actif.sphere, label: actif.label } : null
}

// Prochaine VRAIE bascule : bloc actif + bloc suivant contigu (début = fin de
// l'actif) + sphère différente. Sinon null.
export function prochaineBascule(blocs, jour, min) {
  const m = Number(min)
  if (!estFini(m)) return null
  const jd = blocsDuJour(blocs, jour)
  const actif = blocActif(jd, m)
  if (!actif) return null
  const suivant = jd.find((b) => b.debut_min === actif.fin_min)
  if (!suivant || suivant.sphere === actif.sphere) return null
  return {
    at: actif.fin_min,
    from: actif.sphere,
    to: suivant.sphere,
    mins: Math.max(0, Math.round(actif.fin_min - m)),
  }
}

// familleness : 0 = pleinement pro, 1 = pleinement perso. Toujours dans [0,1].
// Fondu UNIQUEMENT autour d'une frontière réellement contiguë entre deux
// sphères différentes, et seulement si `min` en est proche (< ramp).
export function familleness(blocs, jour, min, ramp = RAMP_DEFAUT) {
  const m = Number(min)
  if (!estFini(m)) return 0
  const r = estFini(Number(ramp)) && Number(ramp) > 0 ? Number(ramp) : RAMP_DEFAUT
  const jd = blocsDuJour(blocs, jour)
  if (jd.length === 0) return 0

  let meilleur = null // { dist, val }
  for (let i = 0; i < jd.length - 1; i++) {
    const a = jd[i]
    const b = jd[i + 1]
    if (a.fin_min !== b.debut_min) continue // pas contigu → pas de fondu
    if (a.sphere === b.sphere) continue // même sphère → pas de bascule
    const frontiere = a.fin_min
    const dist = Math.abs(m - frontiere)
    if (dist >= r) continue
    const local = clamp01((m - (frontiere - r)) / (2 * r))
    const val = lerp(tgt(a.sphere), tgt(b.sphere), smooth(local))
    if (!meilleur || dist < meilleur.dist) meilleur = { dist, val }
  }
  if (meilleur) return clamp01(meilleur.val)

  const actif = blocActif(jd, m)
  if (actif) return clamp01(tgt(actif.sphere))

  // Hors de tout bloc (avant / après / trou) : bloc le plus proche dans le temps.
  let proche = jd[0]
  let best = Infinity
  for (const b of jd) {
    const d = m < b.debut_min ? b.debut_min - m : m >= b.fin_min ? m - b.fin_min : 0
    if (d < best) {
      best = d
      proche = b
    }
  }
  return clamp01(tgt(proche.sphere))
}

// Dernière fin configurée pour un jour.
// Renvoie null lorsqu'aucun bloc exploitable n'existe.
export function finJournee(blocs, jour) {
  const jd = blocsDuJour(blocs, jour)

  if (jd.length === 0) {
    return null
  }

  return Math.max(
    ...jd.map((bloc) => bloc.fin_min)
  )
}

// Indique si l'instant courant se situe après la dernière
// plage configurée de la journée.
//
// Important : cela signifie uniquement que le rythme configuré
// est terminé. Cette fonction ne décide jamais d'ouvrir ou
// d'imposer la clôture à l'utilisatrice.
export function journeeTerminee(blocs, jour, min) {
  const m = Number(min)

  if (!estFini(m)) {
    return false
  }

  const fin = finJournee(blocs, jour)

  if (fin === null) {
    return false
  }

  return m >= fin
}

// Date -> { min, jour } (jour ISO 1..7). Impur par nature : isolé ici.
export function maintenant(date = new Date()) {
  const min = date.getHours() * 60 + date.getMinutes()
  const jsDay = date.getDay()
  const jour = jsDay === 0 ? 7 : jsDay
  return { min, jour }
}

// Réponse complète · API consommée par les composants (inchangée).
export function lireContexte(blocs, instant, ramp = RAMP_DEFAUT) {
  const { min, jour } = instant || {}
  return {
    contexte: contexteActif(blocs, jour, min),
    familleness: familleness(blocs, jour, min, ramp),
    prochaineBascule: prochaineBascule(blocs, jour, min),
    finJournee: finJournee(blocs, jour),
    journeeTerminee: journeeTerminee(blocs, jour, min),
    min,
    jour,
  }
}