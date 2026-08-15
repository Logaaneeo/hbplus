// ── Thème accent HB+ ──
// Permet à l'utilisateur de changer la couleur d'accent de tout le cockpit.
// Une seule couleur pilote toutes les déclinaisons (soft, border) calculées
// automatiquement, donc rien d'autre à maintenir.

export const THEMES = [
  { id: 'violet',    nom: 'Violet HB+',       sousTitre: "L'original",        hex: '#AA3BFF', rgb: '170, 59, 255' },
  { id: 'turquoise', nom: 'Turquoise Amalfi', sousTitre: 'Calme et profond',  hex: '#0E7C7B', rgb: '14, 124, 123' },
  { id: 'bleu',      nom: 'Bleu nuit claire', sousTitre: 'Concentration',     hex: '#2563EB', rgb: '37, 99, 235' },
  { id: 'corail',    nom: 'Corail énergie',   sousTitre: 'Chaleur et élan',   hex: '#D85A30', rgb: '216, 90, 48' },
  { id: 'rose',      nom: 'Rose audace',      sousTitre: 'Douceur assumée',   hex: '#D4537E', rgb: '212, 83, 126' },
  { id: 'vert',      nom: 'Vert forêt',       sousTitre: 'Ancrage',           hex: '#3B6D11', rgb: '59, 109, 17' },
]

const STORAGE_KEY = 'hb-theme-accent'
const DEFAUT = 'violet'

export function getThemeActif() {
  try {
    const id = localStorage.getItem(STORAGE_KEY)
    return THEMES.find((t) => t.id === id) || THEMES[0]
  } catch {
    return THEMES[0]
  }
}

// Applique la couleur sur :root en surchargeant les variables de tokens.css.
export function appliquerTheme(themeId) {
  const theme = THEMES.find((t) => t.id === themeId) || THEMES[0]
  const root = document.documentElement.style

  root.setProperty('--hb-accent', theme.hex)
  root.setProperty('--hb-accent-soft', `rgba(${theme.rgb}, 0.1)`)
  root.setProperty('--hb-accent-border', `rgba(${theme.rgb}, 0.35)`)

  try { localStorage.setItem(STORAGE_KEY, theme.id) } catch { /* mode privé */ }
  return theme
}

// À appeler une fois au démarrage de l'app pour restaurer le choix.
export function initTheme() {
  appliquerTheme(getThemeActif().id)
}