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

## 8. Décision métier validée — conversion après acceptation du devis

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


## 9. Modèle technique cible — dossier créé à l'acceptation

Cette section définit la cible de conception. Elle ne constitue pas encore une migration SQL à appliquer.

### Entités à distinguer

- `crm_opportunites` : dossier commercial, conservé comme source de l'historique.
- `crm_devis` : preuve commerciale et documentaire de l'offre acceptée ; `statut = 'accepted'` et `accepted_at` constituent le signal de déclenchement existant.
- `of_dossiers` : dossier administratif de formation créé à partir du devis accepté. Il référence l'organisation, l'opportunité et le devis d'origine, conserve la date d'acceptation et son état de traitement.
- `of_apprenants` : référentiel des personnes bénéficiaires, enrichi progressivement avec les données d'identité, de contact et de situation professionnelle.
- `of_dossier_apprenants` : association entre un dossier et chaque bénéficiaire, avec le statut de collecte/validation des informations et, lorsque disponible, la ligne de formation concernée.
- `of_inscriptions` : inscription pédagogique à une session ; elle reste distincte du dossier administratif et n'est créée que lorsqu'une session et les conditions d'inscription sont définies.

### Champs structurants proposés pour `of_dossiers`

- Identifiants : `id`, `organisation_id`, `opportunite_id`, `devis_id`.
- Déclenchement : `devis_accepte_at`, `created_at`, `created_by` si création manuelle.
- Suivi : `statut` (au minimum `beneficiaires_a_completer`, `a_completer`, `en_cours`, `complet`, `annule`).
- Instantané commercial : référence/numéro du devis, intitulé et montant acceptés, conservés sans dépendre des futures modifications du catalogue.
- Traçabilité : métadonnées de conversion et horodatages.

### Champs bénéficiaire à prévoir

La fiche apprenant doit être structurée, avec des champs obligatoires conditionnels selon le contexte de formation et de financement :

- Identité : prénom, nom, nom de naissance, nom d'usage, date de naissance.
- Contact : email, téléphone, adresse, code postal, ville.
- Situation : statut professionnel, fonction, employeur et informations de l'employeur si applicables.
- Parcours : formation concernée, objectifs individuels, niveau/expérience, prérequis et besoins d'adaptation.
- Administratif : mode de financement, financeur, payeur, pièces reçues et état de validation.

Les champs strictement nécessaires doivent être déterminés selon le type de dossier et les exigences applicables. Ne pas rendre systématiquement obligatoires les données qui ne concernent pas tous les publics.

### Déclenchement et robustesse

1. L'événement métier est la première transition d'un devis vers `accepted`, matérialisée par `accepted_at`.
2. La création du dossier doit être exécutée côté base dans une transaction, et non uniquement dans un effet React, afin de couvrir tous les chemins d'acceptation.
3. Une contrainte d'unicité sur le devis source garantit un seul dossier administratif par devis accepté.
4. Le traitement doit être idempotent : rejouer l'opération ne crée ni dossier ni bénéficiaire en double.
5. Si les bénéficiaires sont connus, créer/associer leurs fiches dans le même traitement transactionnel ; sinon créer le dossier avec l'état `beneficiaires_a_completer`.
6. Le rattachement à une organisation doit être explicite et vérifié. Ne pas supposer qu'un utilisateur CRM correspond automatiquement à une organisation OF sans stratégie de migration/rattachement validée.
7. Le changement de statut du devis et la création du dossier doivent réussir ou échouer ensemble.
8. Le devis accepté, ses montants et les lignes vendues doivent rester consultables même si le catalogue évolue ensuite.

### Point d'attention sur le code existant

La RPC `apply_crm_brain_quote_status` gère le statut documentaire du devis. Une migration antérieure a explicitement séparé cette action de `apply_crm_commercial_agreement`, qui gère l'accord commercial et le passage de la relation en cliente. La création du dossier OF doit donc être ajoutée comme conséquence métier du devis accepté, sans réintroduire implicitement les anciennes responsabilités dans cette RPC ni modifier le pipeline commercial par effet de bord.

## 10. Première tranche de développement

La première tranche de code sera limitée aux fondations d'organisation et à un premier flux métier, après création d'un environnement Supabase de développement isolé et validation des dépendances RLS. Aucune migration destructive ne doit être appliquée directement à la base de production.

## 11. Décision validée — fiche personne unique CRM → OF

### Principe métier

La fiche contact créée depuis une nouvelle opportunité est la fiche personne de référence. Elle commence avec le statut de prospect, puis évolue vers le statut de client et/ou d'apprenant selon les événements métier. La conversion ne crée pas une nouvelle personne et ne supprime aucune donnée historique.

La distinction entre personne, relation commerciale, opportunité, payeur, bénéficiaire, dossier administratif et inscription pédagogique reste explicite :

- `contacts` : identité canonique de la personne (coordonnées et informations personnelles partagées).
- `crm_relations` : relation durable entre HB+ et le contact ; porte notamment les informations de compte/entreprise et le statut de relation.
- `crm_opportunites` : affaire commerciale ; plusieurs opportunités peuvent concerner le même contact.
- `crm_interactions`, devis, factures et actions : historique commercial rattaché à l'opportunité et/ou à la relation, sans être écrasé lors de la conversion.
- `of_dossiers` : dossier administratif d'une prestation vendue ; référence le devis accepté et conserve un instantané commercial immuable.
- Bénéficiaires : personnes effectivement formées. Lorsqu'il s'agit du contact prospect lui-même, le bénéficiaire doit pointer vers le contact existant. Lorsqu'un client entreprise achète pour un salarié, ce salarié est une autre personne, créée ou retrouvée dans le référentiel des contacts et liée au dossier comme bénéficiaire.
- `of_inscriptions` : rattachement d'un bénéficiaire à une session, distinct du dossier administratif.

### Règle de conversion

À la première acceptation d'un devis :

1. Le devis accepté reste la preuve de l'accord et la source de l'instantané commercial.
2. Le dossier OF est créé une seule fois, de façon transactionnelle et idempotente.
3. La fiche contact concernée est conservée ; son statut métier est mis à jour en fonction de son rôle réel (client, apprenant ou les deux). La qualification de l'opportunité et son historique commercial ne sont pas réécrits pour simuler un nouveau contact.
4. Si le contact est lui-même bénéficiaire, le dossier référence ce contact sans créer de doublon.
5. Si le payeur est une entreprise ou un tiers et que les bénéficiaires sont différents, chaque bénéficiaire est une personne distincte, rattachée au dossier. Le contact commercial reste conservé comme interlocuteur/payeur.
6. Si les bénéficiaires ne sont pas encore connus, le dossier est créé avec le statut `beneficiaires_a_completer`. La fiche prospect ne doit pas être déclarée apprenant tant que son rôle de bénéficiaire n'est pas confirmé.
7. Si un devis est refusé, expiré ou annulé, aucun passage automatique au statut apprenant ne se produit.

### Traçabilité obligatoire

Une piste d'audit append-only doit enregistrer chaque événement important, au minimum :

- identifiant de la personne, de la relation, de l'opportunité, du devis et du dossier concernés ;
- type d'événement (création, changement de statut, conversion, modification de donnée sensible, ajout/retrait d'un bénéficiaire, document ajouté/validé, inscription, présence et clôture) ;
- ancienne valeur et nouvelle valeur pour les changements de statut ou champs suivis ;
- auteur (utilisateur ou processus système), horodatage UTC et origine de l'action ;
- identifiant de corrélation permettant de reconstituer une conversion de bout en bout ;
- référence du document/version concerné lorsque l'événement porte sur une pièce.

Les événements d'audit ne sont ni modifiables ni supprimables depuis l'interface métier. Une correction doit produire un nouvel événement qui explique la correction ; elle ne doit pas effacer l'événement initial. Les snapshots du devis accepté restent conservés même si les coordonnées ou le catalogue évoluent ensuite.

### Conséquence sur le modèle OF existant

La première fondation OF a créé `of_apprenants` avec ses propres champs prénom, nom, email et téléphone. Ce modèle est actuellement séparé de `contacts` et crée donc un risque de doublon. La cible validée est de faire du contact la personne canonique et de ne conserver dans l'OF que les données strictement propres au parcours de formation, ou une table de liaison bénéficiaire vers le contact.

Aucune suppression ou migration destructive de `of_apprenants` ne doit être réalisée à ce stade. Il faut d'abord :
- inventorier les usages et les éventuelles données déjà présentes ;
- concevoir une migration de rattachement avec contrôle des doublons et stratégie de rapprochement ;
- conserver les identifiants historiques et les liens d'inscriptions ;
- migrer les données sans perte, puis adapter les lectures/écritures du CRM et de l'OF ;
- tester les cas personne individuelle, entreprise payeuse avec plusieurs salariés, plusieurs opportunités par personne et plusieurs dossiers par bénéficiaire.

### Périmètre d'implémentation

Cette décision fixe la cible fonctionnelle et technique. Elle ne déclenche pas à elle seule une migration de base ni une modification de production. Les prochaines modifications devront être livrées par étapes, avec tests sur l'environnement HB+ de développement, vérification RLS et tests de non-régression du CRM existant.



## 12. Décision produit — dossier apprenant porté par la fiche personne

Le dossier apprenant n'est pas un onglet ou une entité autonome à parcourir séparément. Il constitue la vue complète de la fiche personne lorsqu'elle est bénéficiaire d'une formation.

La fiche centralise :
- identité canonique issue de `contacts` et rattachement CRM ;
- parcours des inscriptions et sessions (à venir, en cours, terminées, annulées/absences) ;
- dossiers issus des devis acceptés, rattachés explicitement au bénéficiaire ;
- factures et règlements issus des tables CRM existantes, avec reste à payer et état financier ;
- pièces et preuves téléversées dans un stockage privé, classées par catégorie ;
- historique d'audit des événements administratifs et pédagogiques.

Les factures ne sont jamais dupliquées dans le domaine OF. Le lien financier passe par la relation CRM de la fiche personne. Un devis accepté crée un dossier administratif payeur ; le rattachement au bénéficiaire est une action explicite afin de ne pas confondre payeur et apprenant.

La table `of_dossier_documents` conserve les métadonnées des preuves et les fichiers sont stockés dans le bucket privé `documents-projets`, sous un chemin isolé par utilisateur et apprenant.


## 13. Décision produit — espace commercial OF et fiche prospect avant formation

### Périmètre

La présente tranche concerne exclusivement le parcours **avant-formation**. Elle ne modifie pas encore le suivi pédagogique, les émargements, les évaluations, les accès LMS ni le dossier apprenant post-inscription.

L'espace commercial OF regroupe toutes les entrées entrantes, quelle que soit leur origine :
- formulaire du site internet ;
- demande d'information ou de devis ;
- e-mail ;
- appel téléphonique ;
- recommandation ou apporteur ;
- prospection/saisie manuelle par un membre de l'organisme.

Une entrée entrante doit être rattachée à une personne existante ou créer une nouvelle fiche contact. Elle doit ensuite pouvoir ouvrir une opportunité commerciale. Le contact est la personne canonique ; l'opportunité représente un projet de formation donné. Un même contact peut avoir plusieurs opportunités, par exemple pour plusieurs formations ou à des périodes différentes.

### Tunnel commercial

Le tunnel reprend le fonctionnement du CRM existant et ses qualifications, sans créer un second moteur de pipeline incompatible. Les étapes initiales proposées pour l'OF sont :
1. Nouveau lead ;
2. À contacter ;
3. Contact établi ;
4. Qualification du besoin ;
5. Proposition/devis envoyé ;
6. En attente de décision ;
7. Gagnée / inscription à préparer ;
8. Perdue.

Les libellés et l'ordre doivent être configurables ou mappés proprement aux qualifications CRM existantes. Une perte doit conserver son motif et l'historique. Une opportunité gagnée ne crée pas automatiquement une inscription pédagogique : elle déclenche la préparation administrative et la vérification des bénéficiaires/session.

### La fiche « Nouvelle opportunité » est la fiche prospect

La création d'une opportunité doit permettre de créer ou sélectionner le contact et de saisir les informations utiles au traitement commercial et à la préparation d'une formation. La fiche est organisée en blocs :

**A. Identité et coordonnées**
- civilité (facultative), prénom, nom ;
- nom de naissance / nom d'usage si nécessaire au document ou au contexte ;
- date de naissance uniquement lorsqu'elle est nécessaire à la formation, au financeur ou au document concerné ;
- e-mail, téléphone ;
- adresse, complément, code postal, ville, pays ;
- personne physique ou interlocuteur d'une entreprise ;
- entreprise, fonction, SIRET et coordonnées de facturation si le prospect agit pour une personne morale.

**B. Origine et suivi commercial**
- origine du lead et canal d'entrée ;
- date de réception ;
- opportunité et formation(s) recherchée(s) ;
- responsable commercial ;
- qualification/étape du tunnel ;
- besoin exprimé, contexte, objectifs et échéance souhaitée ;
- interactions, e-mails, appels, rendez-vous et relances ;
- historique des changements de statut et des affectations.

**C. Projet de formation et qualification**
- formation ou prestation souhaitée ;
- objectifs professionnels exprimés ;
- public/situation professionnelle ;
- fonction, secteur, employeur lorsque pertinent ;
- niveau initial, expérience et prérequis à vérifier ;
- besoins d'adaptation ou accessibilité, collectés de façon proportionnée et avec accès restreint lorsque ces informations sont sensibles ;
- disponibilité, contraintes et période souhaitée ;
- modalité souhaitée (présentiel, distanciel, hybride, e-learning) ;
- session envisagée, si elle existe déjà.

**D. Financement et facturation**
- mode de financement envisagé : personnel, employeur, OPCO, CPF, France Travail ou autre ;
- organisme financeur et état de la demande ;
- payeur identifié et coordonnées de facturation ;
- montant estimé / devis associé ;
- pièces de financement attendues et reçues.

Le payeur, l'interlocuteur et le bénéficiaire doivent être des rôles distincts. Ils peuvent être la même personne, mais le système ne doit jamais le supposer. Pour une entreprise, le contact commercial peut être le payeur/interlocuteur tandis que les salariés formés sont des bénéficiaires distincts.

**E. Documents**
- documents reçus du prospect, avec catégorie, date de réception, version et statut de vérification ;
- documents générés depuis des modèles (devis, programme, convention ou contrat selon le statut juridique du bénéficiaire et le mode de financement) ;
- état du document : brouillon, généré, envoyé, signé/accepté, refusé, expiré ;
- journal des envois et preuves de signature/acceptation lorsqu'elles existent.

La liste des pièces obligatoires doit être pilotée par le contexte (B2B/B2C, financement, type de formation, bénéficiaire et document). Ne pas imposer systématiquement la date de naissance, des justificatifs ou des données non nécessaires à tous les prospects.

### Actions depuis la fiche prospect

Depuis la fiche, le membre autorisé doit pouvoir :
- modifier l'étape du tunnel et le responsable ;
- enregistrer un appel, un e-mail, une note ou un rendez-vous ;
- programmer une relance ;
- ajouter ou remplacer une formation dans le projet ;
- rechercher et affecter une session existante, changer de session ou placer le prospect en attente ;
- rattacher plusieurs bénéficiaires à une vente entreprise, sans les confondre avec le contact payeur ;
- téléverser, classer, consulter et contrôler les pièces ;
- générer un devis, un programme, une convention ou un contrat à partir des données connues ;
- suivre les versions, envois, retours, signatures et pièces manquantes ;
- gagner/perdre l'opportunité avec motif, sans supprimer son historique.

Une affectation à une session doit vérifier la cohérence de la formation, la capacité et le statut de la session. Le déplacement d'une session doit conserver l'ancienne affectation dans l'historique.

### Modèle de données et réutilisation

- `contacts` reste la source canonique de l'identité et des coordonnées personnelles.
- `crm_relations` reste la relation durable entre le contact et l'organisme.
- `crm_opportunites` reste l'affaire commerciale et porte la qualification, le suivi et la prochaine action.
- `crm_opportunite_lignes` porte les formations/prestations et quantités/prix proposés.
- Les interactions, actions, devis, factures et paiements CRM existants sont réutilisés ; aucun doublon de facturation ne doit être créé dans OF.
- Les informations propres au projet de formation, au financeur, au bénéficiaire et à la session doivent être stockées dans des structures OF liées à l'opportunité, après inventaire du schéma réel et définition des règles RLS.
- Les documents OF doivent être liés à la personne et/ou à l'opportunité selon leur portée, avec stockage privé, métadonnées, versions et journal d'événements.
- L'identifiant de l'opportunité doit être conservé tout au long du parcours. La fiche prospect ne doit pas être recréée au passage vers la préparation administrative.

### Règles de conformité et de traçabilité

1. La collecte est limitée aux informations nécessaires à la qualification, à la contractualisation, au financement et à la formation.
2. Les champs obligatoires sont conditionnels au contexte ; leur règle doit être explicite et testable.
3. Les informations sensibles relatives à l'adaptation ou au handicap ne sont pas exposées dans les vues commerciales générales ; elles nécessitent une collecte proportionnée et des droits d'accès dédiés.
4. Chaque modification importante, changement d'étape, affectation/désaffectation, document généré/envoyé/signé et changement de responsable est horodaté avec auteur et origine.
5. Les documents générés conservent leur version et leur instantané de données ; une modification ultérieure de la fiche ne réécrit pas un document déjà envoyé ou signé.
6. La perte ou l'archivage d'une opportunité ne supprime ni le contact ni les interactions et documents historiques.
7. Les migrations restent additives et limitées à l'environnement HB+ de développement. Aucune suppression de données ou migration destructive n'est autorisée dans cette tranche.

### Ordre d'implémentation

1. Inventorier les formulaires, fonctions, qualifications, tables et documents du CRM existant qui peuvent être réutilisés.
2. Définir les champs OF spécifiques et leurs règles conditionnelles, puis leur modèle de données et RLS.
3. Construire l'espace d'entrée des leads et le pipeline commercial OF.
4. Construire la fiche prospect/opportunité et ses sections.
5. Ajouter l'affectation à une session et le suivi des bénéficiaires.
6. Brancher la gestion documentaire et la génération de documents sur les modèles existants.
7. Tester les parcours particulier, entreprise avec plusieurs bénéficiaires, financement externe, changement de session, opportunité perdue et prospect déjà présent dans le CRM.


## 14. Implémentation — espace commercial OF et fiche prospect

La première intégration du parcours pré-formation est livrée sur la branche de développement :

- L'entrée « CRM » autonome est retirée de la navigation principale ; le CRM existant est affiché dans l'onglet « Espace commercial » de l'OF.
- Les fonctionnalités commerciales existantes sont conservées : relations, opportunités, pipeline, interactions, relances, devis, factures et documents.
- La création d'une opportunité OF peut commencer sans formation ni prestation déjà sélectionnée. La qualification peut donc précéder la définition exacte du besoin.
- L'origine de la demande est enregistrée dans l'interaction initiale (site internet, e-mail, téléphone, recommandation, réseau ou saisie manuelle). Les leads entrants non saisis manuellement peuvent recevoir le signal NEW.
- Le tunnel et les qualifications CRM existantes sont réutilisés ; aucune seconde table de pipeline n'est créée.
- La fiche d'opportunité conserve la fiche contact CRM et affiche un bloc complémentaire de qualification OF.
- `of_opportunite_details` porte les informations OF liées à l'opportunité : origine, date de demande, type de prospect, identité/adresse conditionnelles, formation souhaitée, objectifs, situation professionnelle, prérequis, modalité, période, financement, payeur et session envisagée.
- Les données personnelles optionnelles (notamment date de naissance) ne doivent être collectées que lorsqu'elles sont nécessaires au dossier, au document ou au financement concerné.
- L'affectation à une session reste une intention commerciale et ne crée pas une inscription pédagogique. La capacité de la session est vérifiée à l'enregistrement ; une session complète ou indisponible est refusée.
- Les documents commerciaux et fichiers déjà rattachés à l'opportunité sont réutilisés. Les modèles peuvent être typés « convention de formation », « contrat de formation » ou « programme de formation ». Le moteur de documents expose les variables de prospect, financement et session pour composer ces modèles.
- Le répertoire et les actions d'inscription apprenant ne sont plus affichés dans cette tranche pré-formation. Le catalogue et le planning des sessions restent accessibles.

### Limite d'intégration connue

L'origine « site internet » peut être enregistrée lorsqu'un collaborateur saisit une demande reçue sur le site. Le formulaire public autonome et son raccordement au site externe ne sont pas encore déployés : ils nécessitent une URL publique/token d'organisme, une protection anti-spam et un flux serveur sécurisé pour créer le contact, la relation, l'opportunité et le détail OF en une seule transaction. Ne pas présenter la collecte web comme automatisée tant que ce formulaire n'est pas activé.
