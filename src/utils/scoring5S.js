// ============================================
// HB+ — MOTEUR DE SCORING 5S
// V3.6 — scoring sphère-aware (pro / perso)
// Sortir · Séparer · Sélectionner · Stocker · Scorer
// ============================================
//
// Ce qui change par rapport à la V3 :
//  - Le moteur devient sphère-aware. La même idée est scorée
//    différemment selon qu'elle est 'pro' ou 'perso'.
//  - AUCUNE nouvelle colonne : on réutilise les 3 créneaux existants
//    (urgence / validation_marche / ressources). En perso, le créneau
//    `validation_marche` ne stocke plus l'impact marché mais la
//    CONSÉQUENCE SI OUBLIÉ (irréversibilité / enjeu si loupé).
//  - Rétrocompatible : un objet sans `.sphere` retombe sur le profil pro.
//    Donc rien ne casse tant que l'UI ne pose pas encore `sphere: 'perso'`.

function normaliser(texte) {
  return texte
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['']/g, "'")
}

function contientUnDe(texte, liste) {
  const t = normaliser(texte)
  return liste.some((mot) => t.includes(normaliser(mot)))
}

// ═══════════════════════════════════════════════════════════════════════════
//  PROFIL PRO
// ═══════════════════════════════════════════════════════════════════════════

// ─── S1 — IMPACT / VALIDATION MARCHÉ (×1.5) ─────────────────────────────────

const IMPACT_FORT = [
  'client', 'clients', 'vente', 'ventes', 'contrat', 'contrats', 'argent', 'revenus',
  'prospect', 'lancement', 'strategie', 'devis', 'facturer', 'facture', 'closing',
  'lead', 'leads', 'acquisition', 'conversion', 'upsell', 'abonnement', 'partenariat',
  'investisseur', 'financement', 'croissance', 'monetiser', 'tarif', 'prix', 'budget',
  'rentabilite', 'signature', 'commande', 'paiement', 'negociation', 'demo', 'onboarding',
  'fideliser', 'kpi', 'objectif', 'ca', 'chiffre', 'proposition', 'offre', 'order',
  'recette', 'marge', 'profit', 'gain',
]

const IMPACT_FAIBLE = [
  'lire', 'regarder', 'podcast', 'formation', 'sport', 'mediter', 'explorer',
  'parcourir', 'feuilleter', 'voir', "s'inscrire", "s'abonner", 'veille', 'trier',
  'ranger', 'classer', 'ecouter', 'livre', 'video', 'apprendre', 'tutoriel', 'cours',
  'mooc', 'webinaire', 'conference', 'newsletter', 'documentation', 'guide', 'template',
]

export function detecterImpact(texte) {
  if (contientUnDe(texte, IMPACT_FORT)) return 3
  if (contientUnDe(texte, IMPACT_FAIBLE)) return 0
  return 1
}

// ─── S2 — URGENCE (×2.0) ─────────────────────────────────────────────────────

const URGENCE_FORTE = [
  'urgent', 'urgente', 'asap', "aujourd", 'auj', 'ajd', 'ce soir',
  'maintenant', 'mtn', 'deadline', 'demain', 'cette semaine', 'echeance', 'critique',
  'avant', 'imperatif', 'immediatement', 'en retard', 'expire', 'dernier delai',
  'fin de journee', 'ce matin', 'rappel', 'dans 1j', 'dans 2j', 'dans 24h', 'dans 48h',
  'dans 1h', 'dans 2h', "d'ici le", 'date butoir', 'late', 'last chance', 'eod',
  'hyper urgent', 'ultra urgent', 'mega urgent', 'super urgent', 'extremement urgent',
]

const URGENCE_FAIBLE = [
  'un jour', 'plus tard', 'eventuellement', 'a terme', 'long terme', 'peut-etre',
  'ptet', 'futur', 'bientot', "quand j'aurai", 'dans quelques semaines',
  'dans plusieurs mois', 'prochaine annee', 'idealement', 'backlog',
  "si j'ai le temps", 'une fois que',
]

export function detecterUrgence(texte) {
  if (contientUnDe(texte, URGENCE_FORTE)) return 3
  if (contientUnDe(texte, URGENCE_FAIBLE)) return 0
  return 1
}

export function detecterUrgenceParDeadline(deadline) {
  if (!deadline) return null
  const aujourd = new Date(); aujourd.setHours(0, 0, 0, 0)
  const dateDeadline = new Date(deadline); dateDeadline.setHours(0, 0, 0, 0)
  const joursRestants = Math.ceil((dateDeadline - aujourd) / (1000 * 60 * 60 * 24))
  if (joursRestants <= 1) return 3
  if (joursRestants <= 7) return 2
  if (joursRestants <= 30) return 1
  return 0
}

export function detecterUrgenceCombinee(texte, deadline) {
  const urgenceDeadline = detecterUrgenceParDeadline(deadline)
  if (urgenceDeadline !== null) return urgenceDeadline
  return detecterUrgence(texte)
}

// ─── S3 — EFFORT INVERSE / RESSOURCES (×1.0) ─────────────────────────────────

const EFFORT_FAIBLE = [
  'appeler', 'rappeler', 'envoyer', 'mailer', 'texter', 'sms', 'publier', 'poster',
  'noter', 'verifier', 'confirmer', 'signer', 'transferer', 'partager', 'notifier',
  'informer', 'repondre', 'relancer', 'approuver', 'valider', 'cliquer', 'remplir',
  'soumettre', 'mettre a jour', 'maj', 'update', 'payer', 'virer', 'accepter',
  'refuser', 'ajouter', 'supprimer', 'planifier', 'booker', 'rdv', 'ping', 'call',
  'telecharger', 'installer', 'configurer', "s'inscrire", 'rejoindre', 'uploader',
  'scanner', 'imprimer',
]

const EFFORT_FORT = [
  'complexe', 'difficile', 'long', 'refonte', 'developper', 'coder', 'negocier',
  'juridique', 'administratif', 'restructurer', 'migrer', 'integrer', 'automatiser',
  'construire', 'concevoir', 'implementer', 'deployer', 'analyser en profondeur',
  'rediger', 'former', 'recruter', 'auditer', 'certifier', 'securiser',
  'planification', 'roadmap', 'rebranding', 'refaire', 'from scratch', 'de zero',
  'plusieurs semaines', 'plusieurs mois',
]

export function detecterEffort(texte) {
  if (contientUnDe(texte, EFFORT_FAIBLE)) return 3
  if (contientUnDe(texte, EFFORT_FORT)) return 0
  const nbMots = texte.trim().split(/\s+/).length
  if (nbMots < 8) return 2
  return 1
}

// ─── S4 — TYPE DÉTECTÉ ───────────────────────────────────────────────────────

const MOTS_TACHE = [
  'faire', 'finir', 'terminer', 'completer', 'realiser', 'executer', 'accomplir',
  'traiter', 'gerer', 'livrer', 'rendre', 'deposer', 'soumettre', 'preparer',
  'organiser', 'cloturer', 'resoudre', 'corriger', 'fixer', 'reparer', 'mettre en place',
  'configurer', 'installer', 'parametrer', 'tester', 'valider', 'verifier', 'controler',
  'relire', 'reviser', 'ajuster', 'modifier', 'changer', 'remplacer', 'supprimer',
  'archiver', 'classer', 'trier', 'contacter', 'appeler', 'ecrire', 'repondre',
  'relancer', 'suivre', 'planifier', 'bloquer', 'reserver', 'commander', 'acheter',
  'payer', 'facturer', 'signer', 'envoyer', 'transmettre',
  'tache', 'todo', 'to do', 'action', 'etape', 'a faire', 'je dois', 'penser a',
  'ne pas oublier', 'a traiter', 'a gerer', 'a finaliser', 'faut faire', 'wip',
]

const MOTS_IDEE = [
  'idee', 'concept', 'et si', 'pourquoi pas', 'module', 'feature', 'creer', 'inventer',
  'imaginer', 'proposer', 'lancer', 'experimenter', 'prototype', 'mvp', 'poc',
  'brainstorm', 'ideation', 'innovation', 'nouveau', 'opportunite', 'potentiel',
  'solution', 'projet de', 'on pourrait', "j'ai pense a", 'une idee', 'une piste',
  'reflechir a', 'explorer', 'hypothese', 'vision', 'amelioration', 'optimiser',
  'ameliorer', 'enrichir', 'repenser', 'nouvelle fonctionnalite', 'nouvelle offre',
  'piste a explorer', 'idee de contenu', 'idee de post', 'et si je', 'what if',
  'apprendre', 'tutoriel', 'formation', 'cours', 'benchmark',
]

const MOTS_PREOCCUPATION = [
  'stress', 'stresse', 'peur', 'inquiet', 'probleme', 'difficile', 'bloque',
  'angoisse', 'doute', 'risque', 'menace', 'echec', 'faillite', 'dette', 'conflit',
  'erreur', 'abandonne', 'perte', 'nul', 'seul', 'depasse', 'epuise', 'burnout',
  "je n'arrive plus", 'galere', 'overwhelmed', 'submerge', 'a bout', 'plus la force',
  'envie d\'arreter', 'decourage', 'je doute', 'je craque', 'je suis a plat',
  "c'est trop dur", "j'en peux plus", 'je panique', 'anxieux', 'anxiete',
  'souci', 'soucis', 'preoccupe', 'ras le bol', 'marre', "j'en ai marre",
  'plus envie', 'demotive',
]

const EXPRESSIONS_PREOCCUPATION_PRIORITAIRES = [
  "je n'arrive plus", "j'arrive plus", "je n'arrive pas a", "j'arrive pas a",
  'je gere plus', 'je ne gere plus', 'trop de trucs en meme temps',
  "tout s'accumule", "j'arrive plus a suivre", 'je suis a bout',
  'je pete un cable', 'je craque vraiment', 'ca deborde',
]

const EXPRESSIONS_IDEE_PRIORITAIRES = [
  "j'ai eu un flash", "j'ai eu une idee", "j'ai une idee", "ca m'est venu",
  'et si on', 'et si je', 'et si on essayait', 'et si on lancait',
  'imagine si', "j'imagine un", 'une idee folle', 'idee de genie',
  'super idee', 'mega idee', 'hyper bonne idee', 'trop bonne idee',
]

export function detecterType(texte) {
  const t = normaliser(texte)
  if (contientUnDe(t, EXPRESSIONS_PREOCCUPATION_PRIORITAIRES)) return 'Préoccupation'
  if (contientUnDe(t, EXPRESSIONS_IDEE_PRIORITAIRES)) return 'Idée'
  if (contientUnDe(t, MOTS_TACHE)) return 'Tâche'
  if (contientUnDe(t, MOTS_IDEE)) return 'Idée'
  if (contientUnDe(t, MOTS_PREOCCUPATION)) return 'Préoccupation'
  return 'Tâche'
}

// ═══════════════════════════════════════════════════════════════════════════
//  PROFIL PERSO — vie familiale / domestique
//  Réutilise urgence + effort (largement universels) et REMPLACE l'impact
//  marché par la CONSÉQUENCE SI OUBLIÉ.
// ═══════════════════════════════════════════════════════════════════════════

// ─── PERSO — CONSÉQUENCE SI OUBLIÉ (remplace l'impact marché, ×2.0) ──────────
// Fort = daté ET irréversible : si Julie loupe, ça ne se rattrape pas.

const CONSEQUENCE_FORTE = [
  // santé / médical
  'vaccin', 'rappel de vaccin', 'rdv medecin', 'medecin', 'pediatre', 'dentiste',
  'orthodontiste', 'orthodontie', 'specialiste', 'ophtalmo', 'ordonnance',
  'renouveler ordonnance', 'analyse', 'prise de sang', 'controle medical', 'kine',
  // école / administratif daté
  'inscription', 'reinscription', 'date limite', 'dossier', 'papiers', 'attestation',
  'certificat', 'carte identite', 'passeport', 'impots', 'declaration', 'caf',
  'assurance', 'mutuelle', 'renouvellement', 'facture a payer', 'echeance', 'cheque',
  'autorisation', 'mot dans le carnet', 'carnet de liaison', 'cantine', 'periscolaire',
  // événements non rattrapables
  'anniversaire', 'fete', 'spectacle', 'kermesse', 'sortie scolaire', 'reunion parents',
  'photo de classe', 'remise des prix', 'competition', 'match', 'recital', 'gala',
  // réservations qui expirent
  'reserver', 'reservation', 'billet', 'billets', 'train', 'avion', 'hotel', 'colonie',
  'centre aere', 'cadeau a commander', 'commander le cadeau', 'stage',
]

const CONSEQUENCE_FAIBLE = [
  'ranger', 'trier', 'decorer', 'pinterest', 'idee cadeau', 'idee deco', 'inspiration',
  'un jour', 'plus tard', 'tester une recette', 'recette', 'faire le tri', 'reorganiser',
  'chercher des idees', 'feuilleter', 'liste de courses future', 'idee sortie',
]

export function detecterConsequence(texte) {
  if (contientUnDe(texte, CONSEQUENCE_FORTE)) return 3
  if (contientUnDe(texte, CONSEQUENCE_FAIBLE)) return 0
  return 1
}

// ─── PERSO — URGENCE (marqueurs temporels domestiques en plus) ───────────────

const URGENCE_PERSO_FORTE = [
  "avant l'ecole", 'avant l ecole', 'ce matin avant', 'pour demain matin', "pour l'ecole",
  'ce weekend', 'ce week-end', 'avant le gouter', 'avant la sortie', 'avant midi',
  'pour ce soir', 'a recuperer', 'a deposer', 'avant la cantine', 'pour lundi',
  'a l heure', 'ne pas rater', 'sinon trop tard',
]

export function detecterUrgencePerso(texte) {
  if (contientUnDe(texte, [...URGENCE_FORTE, ...URGENCE_PERSO_FORTE])) return 3
  if (contientUnDe(texte, URGENCE_FAIBLE)) return 0
  return 1
}

// ─── PERSO — EFFORT (micro-actions domestiques en plus) ──────────────────────

const EFFORT_PERSO_FAIBLE = [
  'signer', 'coller', 'passer prendre', 'recuperer', 'deposer', 'acheter le pain',
  'prendre du pain', 'commander', 'reserver en ligne', 'repondre a la maitresse',
  'remplir le mot', 'preparer le sac', 'sortir la poubelle', 'envoyer un mot',
  'prendre rdv', 'noter la date',
]

export function detecterEffortPerso(texte) {
  if (contientUnDe(texte, [...EFFORT_FAIBLE, ...EFFORT_PERSO_FAIBLE])) return 3
  if (contientUnDe(texte, EFFORT_FORT)) return 0
  const nbMots = texte.trim().split(/\s+/).length
  if (nbMots < 8) return 2
  return 1
}

// ─── S5 — CLARTÉ (commun aux deux profils) ───────────────────────────────────
// Retourne 0, 1 ou 2 (entiers — compatibilité Supabase smallint)

export function detecterClarte(texte) {
  const nbMots = texte.trim().split(/\s+/).filter(Boolean).length
  if (nbMots >= 3 && nbMots <= 12) return 2  // optimal
  if (nbMots >= 13 && nbMots <= 20) return 1 // correct
  return 0                                    // trop court ou trop long
}

// ─── ANALYSE COMPLÈTE (sphère-aware) ──────────────────────────────────────────
// Même shape de retour dans les deux profils. En perso, `validation_marche`
// porte la CONSÉQUENCE (pas l'impact marché) — même colonne, sens différent.

export function analyserPro(texte) {
  return {
    type: detecterType(texte),
    urgence: detecterUrgence(texte),
    validation_marche: detecterImpact(texte),
    ressources: detecterEffort(texte),
    clarte: detecterClarte(texte),
  }
}

export function analyserPerso(texte) {
  return {
    type: detecterType(texte),
    urgence: detecterUrgencePerso(texte),
    validation_marche: detecterConsequence(texte),
    ressources: detecterEffortPerso(texte),
    clarte: detecterClarte(texte),
  }
}

export function analyserTexte(texte, sphere = 'pro') {
  return sphere === 'perso' ? analyserPerso(texte) : analyserPro(texte)
}

export function analyserTacheProjet(texte, deadline = null, sphere = 'pro') {
  const impact = sphere === 'perso' ? detecterConsequence(texte) : detecterImpact(texte)
  const effort = sphere === 'perso' ? detecterEffortPerso(texte) : detecterEffort(texte)
  return {
    type: 'Tâche',
    urgence: detecterUrgenceCombinee(texte, deadline),
    validation_marche: impact,
    ressources: effort,
    clarte: detecterClarte(texte),
  }
}

// ─── CALCUL DU SCORE (sphère-aware) ──────────────────────────────────────────
// Pro   : urgence×2.0 + impact_marché×1.5 + facilité×1.0 + bonus_type + clarté/2  → max 16.5
// Perso : urgence×2.0 + conséquence×2.0   + facilité×1.0 + bonus_type + clarté/2  → max 18.0
//
// En perso, la conséquence-si-oublié devient co-dominante avec l'urgence :
// c'est toute la promesse « rien d'important ne sera oublié » qui vit là.
// En perso, une Préoccupation familiale EST actionnable et chargée → bonus relevé.

const POIDS = {
  pro: {
    urgence: 2.0, impact: 1.5, facilite: 1.0, max: 16.5,
    bonusType: { 'Tâche': 2.0, 'Idée': 1.0, 'Préoccupation': 0.0 },
  },
  perso: {
    urgence: 2.0, impact: 2.0, facilite: 1.0, max: 18.0,
    bonusType: { 'Tâche': 2.0, 'Idée': 0.5, 'Préoccupation': 1.5 },
  },
}

export function calculerScore(objet) {
  const p = POIDS[objet.sphere] ?? POIDS.pro
  const s1 = (parseFloat(objet.urgence) || 0) * p.urgence
  const s2 = (parseFloat(objet.validation_marche) || 0) * p.impact
  const s3 = (parseFloat(objet.ressources) || 0) * p.facilite
  const s4 = p.bonusType[objet.type] ?? 1.0
  const s5 = (parseFloat(objet.clarte) || 0) / 2
  return parseFloat((s1 + s2 + s3 + s4 + s5).toFixed(1))
}

export function scoreSur10(objet) {
  const p = POIDS[objet.sphere] ?? POIDS.pro
  const brut = calculerScore(objet)
  return parseFloat(((brut / p.max) * 10).toFixed(1))
}

// ─── UTILITAIRES ─────────────────────────────────────────────────────────────

export function trierParScore(idees) {
  return [...idees].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
}

export function extrairePriorites(idees, n = 3) {
  return trierParScore(idees).slice(0, n)
}