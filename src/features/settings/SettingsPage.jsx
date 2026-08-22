import { useState } from 'react'
import SettingsSketch from '../../components/sketches/Settings.jsx'
import { Badge, Button, Card, PageHeader } from '../../components/ui'
import { THEMES, getThemeActif, appliquerTheme } from '../../lib/theme.js'

const CONNECTIONS = [
 {
 id: 'supabase',
 name: 'Supabase',
 description: 'Authentification, base de données et stockage.',
 status: 'À connecter',
 },
 {
 id: 'calendar',
 name: 'Google Calendar',
 description: 'Synchronisation du planning externe.',
 status: 'Plus tard',
 },
 {
 id: 'stripe',
 name: 'Stripe',
 description: 'Abonnements, accès bêta et paiements.',
 status: 'Plus tard',
 },
 {
 id: 'posthog',
 name: 'PostHog',
 description: 'Analytics produit et compréhension des usages.',
 status: 'Plus tard',
 },
]

export default function SettingsPage({ onNavigate }) {
 const [themeActif, setThemeActif] = useState(getThemeActif().id)

 function choisirTheme(id) {
 appliquerTheme(id)
 setThemeActif(id)
 }

 return (
 <main className="hb-feature-page">
 <PageHeader
 kicker="Réglages"
 title="Les coulisses de ton cockpit."
 description="Connexions, préférences et services externes seront configurés ici, sans polluer ton espace de travail."
 action={
 <Button variant="secondary" onClick={() => onNavigate('dashboard')}>
 Retour aujourd’hui
 </Button>
 }
 />

 <section className="hb-settings-layout">
 <Card className="hb-settings-main-card">
 <div className="hb-panel-head">
 <div>
 <p className="hb-panel-label">Connexions</p>
 <h2 className="hb-type-t3">Services externes</h2>
 </div>

 <SettingsSketch className="hb-panel-sketch" />
 </div>

 <div className="hb-settings-list">
 {CONNECTIONS.map((item) => (
 <div key={item.id} className="hb-settings-row">
 <div>
 <strong>{item.name}</strong>
 <p>{item.description}</p>
 </div>

 <Badge variant={item.status === 'À connecter' ? 'warning' : 'neutral'}>
 {item.status}
 </Badge>
 </div>
 ))}
 </div>
 </Card>

 <Card variant="soft">
 <p className="hb-panel-label">Apparence</p>
 <h2 className="hb-type-t3">La couleur de ton cockpit</h2>
 <p>Choisis la teinte qui t’accompagne. Elle colore les boutons, le bandeau du jour et les accents partout dans HB+.</p>

 <div className="hb-theme-grid">
 {THEMES.map((theme) => (
 <button
 key={theme.id}
 type="button"
 className={`hb-theme-option ${themeActif === theme.id ? 'is-active' : ''}`}
 onClick={() => choisirTheme(theme.id)}
 aria-pressed={themeActif === theme.id}
 >
 {themeActif === theme.id && (
 <span className="hb-theme-check" style={{ background: theme.hex }}>✓</span>
 )}
 <span className="hb-theme-swatch" style={{ background: theme.hex }} />
 <span className="hb-theme-name">{theme.nom}</span>
 <span className="hb-theme-sub">{theme.sousTitre}</span>
 </button>
 ))}
 </div>
 </Card>

 <Card variant="soft">
 <p className="hb-panel-label">Compte</p>
 <h2 className="hb-type-t3">Profil utilisateur</h2>
 <p>L’authentification Supabase sera reconnectée au prochain sprint technique.</p>
 </Card>
 </section>
 </main>
 )
}