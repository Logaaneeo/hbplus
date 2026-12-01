# HB+ QA Agent

Ce dossier ajoute une couche QA automatisée sans modifier la logique métier de HB+.

## Installation (une seule fois)
```bash
npm install -D @playwright/test
npx playwright install chromium
```

## Commandes
```bash
npm run qa:source       # audit statique rapide
npm run qa:e2e          # tests navigateur
npm run test:hbplus     # build + audit + E2E
npm run qa:report       # ouvre le rapport HTML
```

## Compte QA premium (optionnel mais recommandé)
Ne jamais mettre les identifiants dans Git. Dans le terminal :
```bash
export HBPLUS_TEST_EMAIL='compte-qa@exemple.fr'
export HBPLUS_TEST_PASSWORD='mot-de-passe-du-compte-qa'
npm run test:hbplus
```
Sans ces variables, le sweep premium est ignoré et les tests publics/démo restent exécutables.

## Tester la production
```bash
HBPLUS_BASE_URL='https://app.stratplus.fr' npm run qa:e2e
```
Attention : les scénarios qui écrivent des données doivent utiliser exclusivement un compte QA dédié.

## Résultats
`qa-report/html/` : rapport Playwright. `qa-report/artifacts/` : traces, captures et vidéos d'échec. `qa-report/source-audit.json` : audit source.

## Philosophie
Un test ne doit jamais être assoupli pour masquer un bug produit. Les P0 protègent les parcours qui empêchent une cliente d'utiliser HB+; les P1 couvrent la logique métier; les P2 couvrent robustesse et UX technique.
