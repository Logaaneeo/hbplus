# Architecture CRM + LMS pour organismes de formation

Statut : cadrage fonctionnel validé, architecture initiale à implémenter progressivement.
Branche de travail : `feature/of-crm-lms-foundation`.

## 1. Objectif produit

Transformer le CRM existant en une plateforme SaaS de gestion d'organismes de formation, intégrant :
- CRM commercial B2B et B2C ;
- catalogue de formations et versions de programmes ;
- gestion administrative des dossiers ;
- planification des sessions ;
- inscriptions et gestion des apprenants ;
- LMS (contenus, évaluations, progression) ;
- suivi pédagogique et pilotage.

Le CRM existant doit être étendu, pas remplacé.

## 2. Décisions fonctionnelles validées

1. B2B et B2C dans le même produit.
2. Une opportunité peut contenir plusieurs formations.
3. Chaque formation d'une opportunité peut concerner plusieurs apprenants.
4. Une opportunité peut être liée à une session déjà programmée ou être vendue sans session définie.
5. Une opportunité peut être rattachée à plusieurs sessions.
6. Plusieurs collaborateurs peuvent travailler dans un même organisme avec des rôles distincts.
7. Un utilisateur peut appartenir à plusieurs organismes, avec un rôle par organisme.
8. Les données d'un organisme doivent être isolées de celles des autres organismes.

## 3. Modèle métier cible

### Organisation et accès
- `organisations` : espace d'un organisme client du SaaS.
- `organisation_membres` : association utilisateur / organisation, statut et rôle.
- Rôles initiaux : administrateur, gestionnaire administratif, responsable pédagogique, formateur.

### CRM et vente
- Client : personne physique ou personne morale qui achète et/ou paie.
- Contact : interlocuteur associé à un client (commercial, administratif, décideur).
- Opportunité : projet commercial, rattaché à un client et piloté dans le CRM.
- Formation de l'opportunité : ligne commerciale qui référence un programme et conserve un instantané du tarif et de la version proposés.
- Financeur : modalités de financement et organisme financeur, sans confondre payeur et apprenant.

### Offre de formation
- Formation : offre commercialisée (intitulé, objectifs, public, prérequis, durée, modalités).
- Version de programme : version datée et historisée du programme pédagogique.
- Catalogue : les prestations CRM existantes seront étudiées pour être migrées/typées comme formations ou prestations annexes, sans perte des données historiques.

### Sessions et inscriptions
- Session : occurrence planifiée d'une formation (dates, modalité, lieu/lien, capacité, formateur, statut).
- Opportunité-session : rattachement facultatif entre une opportunité et une ou plusieurs sessions.
- Apprenant : personne qui suit la formation, distincte du client payeur et du contact.
- Inscription : rattachement d'un apprenant à une formation et, lorsque connue, à une session.
- Une vente peut générer plusieurs inscriptions et plusieurs sessions.

### LMS et suivi pédagogique
- Cours, modules et contenus pédagogiques.
- Évaluations et tentatives.
- Progression et traces d'activité.
- Présences / assiduité.
- Attestations et certificats.

## 4. Parcours métier cible

1. Création ou sélection d'un client B2B/B2C.
2. Association d'un ou plusieurs contacts.
3. Création d'une opportunité.
4. Ajout d'une ou plusieurs formations et de leurs apprenants potentiels.
5. Choix facultatif d'une session existante ; sinon session à planifier.
6. Suivi commercial, devis et acceptation.
7. Constitution du dossier administratif.
8. Création/confirmation des sessions.
9. Création des inscriptions.
10. Ouverture des accès LMS selon les règles de la session/inscription.
11. Suivi pédagogique, évaluations, présence et documents de fin de formation.

## 5. État de l'existant observé

Le schéma Supabase de production contient déjà notamment :
- `contacts`, `crm_relations`, `crm_opportunites` ;
- `crm_catalogue`, `crm_opportunite_lignes` ;
- `crm_devis`, `crm_factures`, paiements et avoirs ;
- `evenements`, dont `crm_opportunite_id` pour les rendez-vous CRM.

Les tables CRM utilisent actuellement `utilisateur_id` et plusieurs références vers `auth.users`. Les événements du planning sont des événements génériques et ne constituent pas encore un vrai modèle de session de formation.

Aucune table métier de session, d'inscription, d'apprenant ou de LMS n'a été identifiée dans l'inventaire ciblé effectué pendant le cadrage.

## 6. Principes de migration

- Ne pas supprimer ni renommer les tables CRM historiques dans la première phase.
- Ne pas remplacer immédiatement `utilisateur_id` par `organisation_id`.
- Introduire d'abord organisations et adhésions, puis une stratégie de rattachement/migration progressive des données.
- Conserver les identifiants historiques et les relations existantes.
- Prévoir des contraintes et politiques RLS qui vérifient l'appartenance à l'organisation et le rôle ; ne jamais faire confiance à un rôle fourni par `user_metadata`.
- Séparer opportunité, session et inscription.
- Conserver des instantanés de programme et de prix pour les dossiers déjà vendus.
- Les rendez-vous commerciaux restent dans `evenements` ; les sessions pédagogiques ont leur propre entité et pourront être affichées dans le planning par intégration explicite.

## 7. Phasage de réalisation

### Phase 0 — Sécurisation
- Travailler sur une branche Git dédiée.
- Préparer un environnement Supabase isolé avant toute migration DDL.
- Vérifier les tables, politiques RLS, triggers, RPC et fonctions qui utilisent `utilisateur_id`.
- Définir les scénarios de tests de non-régression et d'isolation.

### Phase 1 — Fondations SaaS
- Organisations, membres, rôles et appartenance.
- Fonctions/policies RLS centralisées et testées.
- Rattachement progressif des données existantes à une organisation par défaut.

### Phase 2 — CRM métier OF
- Client personne morale / personne physique.
- Contacts multiples par client.
- Catalogue de formations et versions de programmes.
- Lignes d'opportunité spécialisées, financeurs et apprenants pressentis.

### Phase 3 — Sessions et inscriptions
- Sessions indépendantes des opportunités.
- Session existante ou à planifier.
- Plusieurs sessions par opportunité.
- Inscriptions multiples et dossiers administratifs.

### Phase 4 — LMS
- Espaces apprenants, contenus, évaluations, progression et traces.
- Gestion des accès par inscription et période de formation.

### Phase 5 — Pilotage et conformité
- Tableaux de bord commerciaux, administratifs et pédagogiques.
- Exports et documents de suivi.
- Vérification des obligations applicables à chaque processus de formation.

## ## Décision métier validée — conversion après acceptation du devis

**Déclencheur :** dès que le devis est accepté, HB+ déclenche la création ou la conversion du dossier apprenant pour chaque bénéficiaire identifié sur les lignes de formation concernées. La signature ultérieure d'un contrat ou d'une convention ne constitue pas le déclencheur de création du dossier ; elle reste une étape documentaire et administrative du dossier.

Règles associées :

- L'opportunité reste le dossier commercial de référence et conserve son historique, ses échanges, ses lignes, les versions/prix proposés et le devis accepté.
- L'acceptation du devis fait passer le dossier dans le parcours administratif et déclenche la création des dossiers apprenants liés aux bénéficiaires connus.
- Le client/payeur (personne physique ou morale), le contact commercial et le bénéficiaire/apprenant sont des rôles distincts. Ils peuvent correspondre à une même personne, mais ne doivent jamais être confondus par défaut.
- Une opportunité peut concerner plusieurs formations ; chaque ligne de formation peut concerner plusieurs bénéficiaires.
- Si les bénéficiaires ne sont pas encore connus au moment de l'acceptation, le dossier passe dans un état « bénéficiaires à compléter » et le gestionnaire peut les ajouter ensuite. L'acceptation du devis ne doit pas être bloquée pour cette seule raison.
- Avant de créer un apprenant, rechercher une fiche existante dans le périmètre de l'organisme afin d'éviter les doublons ; proposer un rapprochement contrôlé en cas de correspondance incertaine.
- La création du dossier apprenant ne signifie pas que l'inscription à une session est déjà réalisée : l'inscription reste une étape distincte, liée à une session lorsqu'elle est connue.
- Le système doit conserver la preuve de l'acceptation du devis (statut, date et référence du devis accepté) et rendre la conversion traçable et idempotente pour éviter les créations en double lors d'une nouvelle tentative.

8. Critères d'acceptation transverses

- Un organisme ne peut jamais lire ou modifier les données d'un autre organisme.
- Un membre ne peut effectuer que les actions permises par son rôle.
- Un même utilisateur peut appartenir à plusieurs organismes.
- Un client entreprise peut avoir plusieurs contacts et plusieurs apprenants.
- Un particulier peut être à la fois client et apprenant, sans imposer cette identité à tous les cas.
- Une opportunité peut contenir plusieurs formations.
- Une formation vendue peut être planifiée plus tard ou rattachée à une session existante.
- Une opportunité peut produire plusieurs sessions et inscriptions.
- Les données commerciales et factures existantes restent consultables après migration.

## 9. Première tranche de développement

La première tranche de code sera limitée aux fondations d'organisation et à un premier flux métier, après création d'un environnement Supabase de développement isolé et validation des dépendances RLS. Aucune migration destructive ne doit être appliquée directement à la base de production.
