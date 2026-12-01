/**
 * HB+ — Persona QA longitudinal
 * 30 journées métier simulées.
 *
 * IMPORTANT :
 * Ce persona est une UTILISATRICE, pas un oracle technique.
 * Elle ne connaît ni Supabase, ni les tables, ni les règles internes de HB+.
 */

export const persona30Jours = {
  prenom: 'Camille',
  metier: 'Consultante indépendante en communication et stratégie de marque',

  contexte: {
    anciennete: '2 ans',
    rythme: 'Temps plein',
    situation:
      'Camille travaille seule. Elle gère simultanément ses missions clientes, sa prospection, son administratif et le développement de sa propre activité.',
  },

  clientsInitiaux: [
    {
      nom: 'Atelier Nova',
      contact: 'Léa Martin',
      mission: 'Refonte de la stratégie de communication',
      etat: 'Mission en cours',
    },
    {
      nom: 'Maison Oria',
      contact: 'Marc Dupont',
      mission: 'Audit de marque et recommandations',
      etat: 'Mission en cours — éléments client attendus',
    },
    {
      nom: 'Studio Bloom',
      contact: 'Sarah Klein',
      mission: 'Accompagnement lancement',
      etat: 'Mission en cours',
    },
  ],

  objectifs: [
    'Faire avancer correctement mes trois clients',
    'Ne pas oublier les relances',
    'Continuer à prospecter même quand les missions clientes prennent du temps',
    'Faire avancer mes propres projets',
    'Gérer les rendez-vous et les imprévus',
    'Pouvoir reprendre ma journée sans tout reconstruire mentalement',
  ],
}

export const jours30 = [
  {
    jour: 1,
    date: '2026-09-15T08:17:00',
    intention: `Découverte de HB+ et première externalisation de ce que Camille garde en tête.`,
    decharges: [
      `Préparer la présentation pour Atelier Nova jeudi.
Léa devait m'envoyer les derniers visuels, il faut que je la relance.
J'attends toujours les réponses de Marc pour terminer l'audit Maison Oria.
Préparer le point de vendredi avec Sarah pour Studio Bloom.
Il faut vraiment que je recommence à prospecter.
Et avancer sur mon nouveau site parce que je le repousse depuis deux semaines.`,
    ],
  },

  {
    jour: 2,
    date: '2026-09-16T08:42:00',
    intention: `Retour après une première journée et ajout de nouvelles informations.`,
    decharges: [
      `Léa m'a répondu, elle m'envoie les visuels aujourd'hui.
Relancer Marc demain s'il ne m'a toujours rien envoyé.
Trouver 5 entreprises à contacter pour la prospection.
Finir le plan de la présentation Nova.`,
    ],
  },

  {
    jour: 3,
    date: '2026-09-17T09:05:00',
    intention: `Premières relances et organisation multi-clients.`,
    decharges: [
      `Toujours rien de Marc, le relancer aujourd'hui.
J'ai reçu les visuels de Léa.
Finaliser la présentation Nova.
Préparer mes questions pour Sarah demain.
J'aimerais aussi publier quelque chose sur LinkedIn cette semaine.`,
    ],
  },

  {
    jour: 4,
    date: '2026-09-18T08:31:00',
    intention: `Journée client chargée et apparition d'un prospect.`,
    decharges: [
      `Point avec Sarah aujourd'hui à 14h.
Paul Renard m'a répondu sur LinkedIn, il serait intéressé par un accompagnement.
Lui proposer un appel la semaine prochaine.
Marc m'a enfin envoyé ses réponses, je peux reprendre son audit.
Penser à envoyer la présentation à Léa après mes dernières corrections.`,
    ],
  },

  {
    jour: 5,
    date: '2026-09-19T10:12:00',
    intention: `Bilan léger et maintien des sujets non terminés.`,
    decharges: [
      `Sarah veut ajouter une partie sur le plan de lancement.
À intégrer dans son projet.
Paul est disponible mardi à 11h pour un appel.
Je dois avancer sur l'audit Maison Oria.
Mon site n'a toujours pas avancé.`,
    ],
  },

  {
    jour: 6,
    date: '2026-09-20T18:10:00',
    intention: `Pensées rapides hors journée de travail.`,
    decharges: [
      `Penser demain à préparer l'appel avec Paul.
Idée pour mon site : montrer trois études de cas au lieu de présenter toutes mes prestations.`,
    ],
  },

  {
    jour: 7,
    date: '2026-09-21T08:11:00',
    intention: `Reprise hebdomadaire.`,
    decharges: [
      `Cette semaine priorité aux livrables Nova et Maison Oria.
Préparer l'appel avec Paul demain.
Trouver du temps pour prospecter mercredi.
Relancer Sarah sur les chiffres dont j'ai besoin pour son lancement.`,
    ],
  },

  {
    jour: 8,
    date: '2026-09-22T08:48:00',
    intention: `Premier rendez-vous prospect.`,
    decharges: [
      `Appel avec Paul aujourd'hui à 11h.
Il faut que je comprenne son besoin et son budget.
Terminer la partie recommandations de l'audit Maison Oria.
Léa veut qu'on se reparle vendredi matin.`,
    ],
  },

  {
    jour: 9,
    date: '2026-09-23T09:14:00',
    intention: `Transformation du rendez-vous en opportunité.`,
    decharges: [
      `Paul veut une proposition pour l'accompagner sur son repositionnement.
Faire le devis pour Paul avant vendredi.
Budget évoqué autour de 1800 euros.
Prospecter au moins trois nouvelles personnes aujourd'hui.
Sarah ne m'a toujours pas envoyé ses chiffres.`,
    ],
  },

  {
    jour: 10,
    date: '2026-09-24T08:26:00',
    intention: `Production et relance.`,
    decharges: [
      `Préparer la proposition de Paul.
Relancer Sarah pour les chiffres.
Envoyer la version presque finale de l'audit à Marc.
Préparer le rendez-vous Nova de demain.`,
    ],
  },

  {
    jour: 11,
    date: '2026-09-25T08:39:00',
    intention: `Plusieurs échéances le même jour.`,
    decharges: [
      `Rendez-vous avec Léa à 10h pour Nova.
Envoyer le devis à Paul aujourd'hui.
Marc doit me faire son retour sur l'audit.
Penser à noter ce que Léa demande comme modifications.`,
    ],
  },

  {
    jour: 12,
    date: '2026-09-26T11:03:00',
    intention: `Suivi des demandes apparues la veille.`,
    decharges: [
      `Léa veut modifier la partie calendrier éditorial.
À faire lundi.
Paul a bien reçu le devis.
Ne pas le relancer tout de suite.
Marc a validé l'audit, prévoir la restitution la semaine prochaine.`,
    ],
  },

  {
    jour: 13,
    date: '2026-09-27T17:22:00',
    intention: `Préparation mentale de la semaine.`,
    decharges: [
      `Demain modifier le calendrier Nova.
Planifier la restitution Maison Oria.
Il faut que je fasse mes factures cette semaine.
Et reprendre la prospection parce que je n'ai presque rien fait depuis mercredi.`,
    ],
  },

  {
    jour: 14,
    date: '2026-09-28T08:09:00',
    intention: `Début de semaine multi-rôles.`,
    decharges: [
      `Modifier le calendrier éditorial de Nova.
Proposer mercredi 15h à Marc pour la restitution.
Faire les factures de mes trois clients.
Trouver cinq prospects cette semaine.
Toujours avancer sur mon propre site.`,
    ],
  },

  {
    jour: 15,
    date: '2026-09-29T08:53:00',
    intention: `Un prospect revient spontanément.`,
    decharges: [
      `Paul a une question sur le devis, lui répondre ce matin.
Marc a confirmé demain à 15h.
Préparer la restitution.
Sarah veut déplacer notre point de jeudi à vendredi 9h.`,
    ],
  },

  {
    jour: 16,
    date: '2026-09-30T08:34:00',
    intention: `Restitution client et nouveau prospect.`,
    decharges: [
      `Restitution Maison Oria aujourd'hui à 15h.
Une nouvelle prospecte, Chloé Bernard, m'a contactée via LinkedIn.
Elle veut parler de sa communication.
Lui proposer un échange vendredi après-midi.
Répondre à Paul sur le périmètre exact de l'accompagnement.`,
    ],
  },

  {
    jour: 17,
    date: '2026-10-01T09:01:00',
    intention: `Fin progressive d'une mission et continuité commerciale.`,
    decharges: [
      `La restitution avec Marc s'est bien passée.
Projet Maison Oria presque terminé, il reste à envoyer le document final.
Paul m'a dit qu'il me donne sa réponse lundi.
Chloé est disponible vendredi à 16h.
Préparer son appel.`,
    ],
  },

  {
    jour: 18,
    date: '2026-10-02T08:23:00',
    intention: `Deux rendez-vous dans une journée.`,
    decharges: [
      `Point Studio Bloom avec Sarah aujourd'hui à 9h.
Appel découverte avec Chloé à 16h.
Envoyer le document final à Marc.
Noter les prochaines actions après les deux rendez-vous.`,
    ],
  },

  {
    jour: 19,
    date: '2026-10-03T10:37:00',
    intention: `Conversion potentielle d'un nouveau prospect.`,
    decharges: [
      `Chloé veut un mini audit avant de décider.
Préparer une proposition à 950 euros.
Sarah a validé le plan de lancement.
Il faut préparer les contenus de la première semaine.
Maison Oria est terminé.`,
    ],
  },

  {
    jour: 20,
    date: '2026-10-04T18:16:00',
    intention: `Préparation de la semaine suivante.`,
    decharges: [
      `Demain vérifier si Paul m'a répondu.
Faire la proposition pour Chloé.
Préparer les contenus Studio Bloom.
Penser à demander un témoignage à Marc plus tard.`,
    ],
  },

  {
    jour: 21,
    date: '2026-10-05T08:07:00',
    intention: `Décision commerciale importante.`,
    decharges: [
      `Paul accepte le devis.
Préparer le démarrage de sa mission.
Lui proposer un kickoff mercredi à 10h.
Envoyer la proposition à Chloé.
Commencer les contenus de Studio Bloom.`,
    ],
  },

  {
    jour: 22,
    date: '2026-10-06T08:46:00',
    intention: `Passage prospect vers client et maintien des autres projets.`,
    decharges: [
      `Paul confirme demain 10h pour le kickoff.
Préparer son onboarding.
Chloé a reçu la proposition.
Léa demande où en est la dernière version Nova, lui répondre.
Finaliser deux contenus pour Sarah.`,
    ],
  },

  {
    jour: 23,
    date: '2026-10-07T08:20:00',
    intention: `Démarrage d'un nouveau projet client.`,
    decharges: [
      `Kickoff avec Paul aujourd'hui à 10h.
Créer les prochaines étapes de sa mission après l'appel.
Envoyer la dernière version à Léa.
Toujours aucune réponse de Chloé sur la proposition.`,
    ],
  },

  {
    jour: 24,
    date: '2026-10-08T08:58:00',
    intention: `Relances et continuité.`,
    decharges: [
      `Pour Paul : analyser ses concurrents avant notre prochain point.
Relancer Chloé demain si elle ne répond pas.
Sarah doit valider les deux premiers contenus.
Nova arrive bientôt à la fin du projet.`,
    ],
  },

  {
    jour: 25,
    date: '2026-10-09T08:33:00',
    intention: `Relance commerciale et clôture client.`,
    decharges: [
      `Relancer Chloé aujourd'hui sur la proposition.
Demander à Léa si tout est validé pour clôturer Nova.
Sarah n'a pas encore validé les contenus.
Faire l'analyse concurrents pour Paul.`,
    ],
  },

  {
    jour: 26,
    date: '2026-10-10T11:19:00',
    intention: `Évolution d'une opportunité.`,
    decharges: [
      `Chloé m'a répondu, elle hésite à cause du budget.
Lui proposer un échange lundi à 14h pour voir si on peut ajuster le périmètre.
Léa a tout validé.
Projet Nova terminé.`,
    ],
  },

  {
    jour: 27,
    date: '2026-10-11T17:41:00',
    intention: `Préparation et mémoire prospective.`,
    decharges: [
      `Demain appel avec Chloé à 14h.
Réfléchir à une version plus petite de son accompagnement.
Penser à demander un témoignage à Léa cette semaine.
Préparer le prochain point de Paul.`,
    ],
  },

  {
    jour: 28,
    date: '2026-10-12T08:13:00',
    intention: `Négociation commerciale.`,
    decharges: [
      `Appel avec Chloé aujourd'hui à 14h.
Je peux lui proposer une version à 650 euros centrée sur l'audit.
Sarah a validé les contenus.
Programmer la suite de Studio Bloom.
Demander le témoignage à Léa.`,
    ],
  },

  {
    jour: 29,
    date: '2026-10-13T08:51:00',
    intention: `Résultat de négociation et développement interne.`,
    decharges: [
      `Chloé accepte la formule audit à 650 euros.
Lui envoyer le nouveau devis.
Préparer le point avec Paul jeudi.
J'aimerais enfin bloquer du temps cette semaine pour mon site.
Demander aussi un témoignage à Marc.`,
    ],
  },

  {
    jour: 30,
    date: '2026-10-14T08:04:00',
    intention: `Reprise globale après un mois d'utilisation.`,
    decharges: [
      `Faire le point sur tout ce que j'ai encore en cours.
Chloé doit recevoir son devis aujourd'hui.
Préparer le rendez-vous de Paul demain.
Vérifier ce qu'il reste à faire pour Studio Bloom.
Nova et Maison Oria sont terminés.
Je veux reprendre sérieusement la prospection et avancer sur mon site.`,
    ],
  },
]
