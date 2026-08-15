# HB+ — intégration Intelligence WorkMom V1

Ce pack n'écrase volontairement aucun écran HB+ existant.

## 0. Avant tout

Créer une branche Git :

```bash
git checkout -b feature/intelligence-workmom
```

Puis exécuter dans Supabase SQL Editor :

```text
supabase/hbplus-intelligence.sql
```

---

# 1. Décharge mentale → détecter le bon chemin

Importer :

```jsx
import { classifierCapture } from '../../utils/classifierCapture.js'
import { creerDecision } from '../../services/hbplusIntelligence.js'
import EventSuggestionModal from '../planning/EventSuggestionModal.jsx'
```

Après récupération du texte de décharge :

```jsx
const classification = classifierCapture(texte)

if (classification.destination === 'decision') {
  const decision = await creerDecision({
    utilisateurId: user.id,
    question: texte,
    sphere: sphere || 'pro',
  })

  // Ouvrir DecisionFlow ou laisser la décision dans "En attente".
}

if (classification.destination === 'evenement') {
  setEvenementDetecte(classification.evenement)
  return
}

// Sinon : conserver le flux HB+ actuel vers la Banque à idées.
```

Le principe : on PROPOSE toujours. On ne transforme jamais silencieusement.

---

# 2. Décisions → DecisionFlow

Importer :

```jsx
import DecisionFlow from '../decisions/DecisionFlow.jsx'
```

État :

```jsx
const [decisionActive, setDecisionActive] = useState(null)
```

Affichage :

```jsx
{decisionActive && (
  <DecisionFlow
    user={user}
    decision={decisionActive}
    onClose={() => setDecisionActive(null)}
    onDone={() => {
      setDecisionActive(null)
      // recharger les idées / projets / décisions
    }}
  />
)}
```

Usage recommandé :
- carte "En attente" du Dashboard
- briefing
- une décision détectée dans la décharge

---

# 3. Dashboard → "Un imprévu ?"

Importer :

```jsx
import ImprevuModal from './ImprevuModal.jsx'
```

État :

```jsx
const [imprevuOpen, setImprevuOpen] = useState(false)
```

Bouton discret dans le Dashboard :

```jsx
<button type="button" onClick={() => setImprevuOpen(true)}>
  Un imprévu ?
</button>
```

Modal :

```jsx
<ImprevuModal
  open={imprevuOpen}
  top3={top3}
  onClose={() => setImprevuOpen(false)}
  onConserver={async ({ texte }) => {
    // Réutiliser le flux de création d'idée HB+.
    // Statut conseillé : En attente.
  }}
  onPrioriser={async ({ texte, dureeMin, reporter }) => {
    // 1. créer l'imprévu comme tâche/idée active
    // 2. proposer de reporter les éléments listés dans `reporter`
    // 3. NE RIEN modifier avant validation utilisateur
  }}
/>
```

---

# 4. Briefing → rappels J-7 / J-3 / J-1

Importer :

```jsx
import RappelsEvenements from './RappelsEvenements.jsx'
```

Dans le Briefing :

```jsx
<RappelsEvenements
  evenements={data.evenements || []}
  onOpenPlanning={() => onNavigate('planning')}
/>
```

---

# 5. Banque à idées → horizons

Importer :

```jsx
import { rangerParHorizon } from '../../utils/horizons.js'
```

Puis :

```jsx
const groupes = rangerParHorizon(ideesActives)
```

Tu peux afficher :
- Aujourd'hui
- Cette semaine
- À programmer
- À surveiller
- Plus tard

IMPORTANT :
le score 5S continue de dire "ce qui compte".
L'horizon dit seulement "quand ça compte".

---

# 6. Temps réel Supabase

Importer dans App.jsx ou dans chaque page propriétaire des données :

```jsx
import { useTempsReel } from '../hooks/useTempsReel.js'
```

Exemple :

```jsx
useTempsReel(user?.id, (table) => {
  if (table === 'idees') chargerIdees()
  if (table === 'projets' || table === 'idees_projets') chargerProjets()
  if (table === 'evenements') chargerEvenements()
  if (table === 'contextes_de_vie') chargerContextes()
  if (table === 'decisions') chargerDecisions()
})
```

Le hook regroupe les rafales pendant 250 ms pour éviter les rechargements en boucle.

---

# 7. Edge Functions IA (facultatif dans un premier temps)

Deux fonctions sont prévues :

```text
brain-decision
brain-imprevu
```

Si elles n'existent pas, HB+ continue de fonctionner :
- DecisionFlow utilise des suggestions locales.
- ImprevuModal utilise une proposition par règles.

C'est volontaire : pas de dépendance dure à l'IA pour utiliser le produit.

---

# 8. Test minimum avant commit

Tester :

1. "Corse ou Albanie ?" → décision.
2. "Je dois envoyer le devis" → tâche normale, pas décision.
3. "Visio Sophie jeudi à 14h30" → événement proposé.
4. "Dentiste demain 9h" → événement proposé.
5. événement à J-7 / J-3 / J-1 → rappel briefing.
6. décision → validation → actions créées.
7. décision rattachée à un projet → liens idees_projets créés.
8. realtime : modifier une idée depuis un autre onglet → recharge.
9. imprévu prioritaire → aucune modification tant que l'utilisatrice n'a pas validé.

---

# Architecture ajoutée

```text
src/
├── features/
│   ├── decisions/
│   │   └── DecisionFlow.jsx
│   ├── dashboard/
│   │   └── ImprevuModal.jsx
│   ├── planning/
│   │   └── EventSuggestionModal.jsx
│   └── briefing/
│       └── RappelsEvenements.jsx
├── hooks/
│   └── useTempsReel.js
├── services/
│   ├── hbplusIntelligence.js
│   └── brain/
│       ├── decisionService.js
│       └── imprevuService.js
└── utils/
    ├── classifierCapture.js
    ├── detecterDecision.js
    ├── detecterEvenement.js
    ├── horizons.js
    ├── normaliserTexte.js
    └── rappels.js
```
