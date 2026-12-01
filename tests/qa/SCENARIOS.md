# HB+ — Matrice QA

## P0 — Bloquants
- Authentification : connexion, erreurs, inscription, déconnexion, session persistante.
- Décharge : saisie, analyse Brain, absence de perte de texte, persistance, reprise.
- Navigation : aucun écran blanc/crash sur Aujourd'hui, Banque, Mon entreprise, CRM, Planning, Réseau, Réglages.
- Données : rechargement après création/modification, isolation par utilisateur.
- CRM : création opportunité, prochaine action, interaction, devis/facture, routage depuis Décharge.

## P1 — Métier
- Brain : dates/heures, personnes, relances, devis, événements, préoccupations, décisions.
- Banque d'idées : création, édition, conversion, suppression.
- Projets : création, progression, priorités, persistance.
- Planning : création/conflit/modification/suppression.
- Réseau : contact, édition, lien CRM.
- Documents : templates, rendu, snapshot, statuts.
- Abonnement : free/trial/pro, paywall, absence de contournement par navigation sauvegardée.

## P2 — Robustesse
- Entrées vides, très longues, accents, apostrophes, emoji, dates ambiguës.
- Double clic, refresh pendant requête, réseau lent/indisponible.
- Desktop/mobile, console errors, requêtes 4xx/5xx, accessibilité basique.

## Scénarios Brain de référence
1. « Relancer Sophie jeudi à 14h pour le devis ».
2. « Préparer le devis de Marc avant vendredi ».
3. « RDV avec Julie mardi à 10h ».
4. « J'ai peur d'oublier le renouvellement du contrat fournisseur ».
5. « Décider si je garde cette offre ou si je la supprime ».

Ces scénarios deviennent des assertions métier déterministes dès que le compte QA et les données attendues sont figés.
