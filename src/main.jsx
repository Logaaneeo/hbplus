import './styles/components/legal.css'
import React from 'react'
import ReactDOM from 'react-dom/client'

import App from './app/App.jsx'
import { initTheme } from './lib/theme.js'
import { supabase } from './services/supabase/client.js'

import './styles/foundation/reset.css'
import './styles/foundation/tokens.css'
import './styles/foundation/typography.css'
import './styles/foundation/animations.css'

import './styles/layout/layout.css'
import './styles/layout/sidebar.css'

import './styles/ui/button.css'
import './styles/ui/card.css'
import './styles/ui/forms.css'
import './styles/ui/page-header.css'
import './styles/ui/modal.css'
import './styles/ui/loader.css'
import './styles/ui/empty-state.css'
import './styles/ui/sketches.css'

import './styles/pages/dev.css'
import './styles/pages/auth.css'
import './styles/pages/auth-glass.css'
import './styles/pages/onboarding.css'
import './styles/pages/trial-welcome.css'
import './styles/pages/decharge.css'
import './styles/pages/top3-flip.css'
import './styles/pages/top3-scores.css'
import './styles/pages/separer.css'
import './styles/pages/decharge-saisie.css'
import './styles/pages/decharge-popup.css'
import './styles/pages/dashboard.css'
import './styles/pages/idees.css'
import './styles/pages/projets.css'
import './styles/pages/planning.css'
import './styles/pages/settings.css'
import './styles/pages/shared.css'

import './styles/utilities/responsive.css'

initTheme()

ReactDOM.createRoot(document.getElementById('root')).render(
<React.StrictMode>
<App />
</React.StrictMode>,
)
import './styles/ui/badge.css'
import './styles/ui/progress.css'
import './styles/business/idea-card.css'
import './styles/business/project-card.css'
import './styles/business/priority-card.css'
import './styles/business/mental-dump-composer.css'
import './styles/business/focus-hero.css'
import './styles/business/daily-roadmap.css'
import './styles/business/insight-panel.css'
import './styles/business/command-palette.css'
import './styles/pages/reseau.css'
import './styles/pages/incubateur.css'
import './styles/pages/idees-liste.css'
import './styles/pages/bibliotheque.css'
import './styles/utilities/typography-system.css'



