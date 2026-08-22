// src/lib/access.js
// ──────────────────────────────────────────────────────────────
// Source de vérité UNIQUE pour le découpage gratuit / premium de HB+.
// Tout ce qui décide "qui a le droit d'aller où" passe par ici.
// ──────────────────────────────────────────────────────────────

// Offre gratuite = la décharge mentale + la banque à idées.
// (settings et premium restent accessibles à tout le monde.)
export const PAGES_GRATUITES = ['decharge', 'idees', 'premium', 'settings']

// Réservé aux abonnés · n'ouvre QU'À PARTIR de la date de lancement.
export const PAGES_PREMIUM = ['dashboard', 'projets', 'projet', 'planning', 'reseau', 'parcours']

// ──────────────────────────────────────────────────────────────
// 🔓 INTERRUPTEUR DEV · tout débloquer d'un seul coup.
//   true  = toutes les pages premium ouvertes,
//           en ignorant la date de lancement ET le statut abonné.
//   false = comportement normal (paywall + date de lancement du 7 sept).
//
//   ⚠️  Ce flag s'applique à TOUT LE MONDE, pas juste à toi.
//       Si tu déploies ce build avec le flag à true, HB+ devient
//       entièrement gratuit pour tous les utilisateurs.
//       → Repasse-le à false avant un déploiement prod si tu veux
//         continuer à facturer.
// ──────────────────────────────────────────────────────────────
export const TOUT_DEBLOQUE = true

// ── Date d'ouverture publique des modules premium. ──
// Avant cette date, RIEN n'est ouvert · même pour un abonné.
// (Mois en base 0 : 8 = septembre.)
export const DATE_OUVERTURE = new Date(2026, 8, 7, 0, 0, 0)

export function lancementOuvert(maintenant = new Date()) {
  if (TOUT_DEBLOQUE) return true
  return maintenant >= DATE_OUVERTURE
}

// Un utilisateur est premium quand le paiement a été confirmé.
// ⚠️ C'est ton webhook Stripe qui doit poser user_metadata.estPremium = true.
//    Tant que ce n'est pas branché, personne n'est premium (comportement sûr).
export function estPremium(user) {
  if (TOUT_DEBLOQUE) return true
  return user?.user_metadata?.estPremium === true
}

// Indique si l'utilisateur relève de l'offre gratuite.
// Conservé pour le futur découpage commercial.
export function estGratuit(user) {
  return !estPremium(user)
}

// Le Router s'en sert pour décider : laisser passer, ou renvoyer au paywall.
// Une page premium ne s'ouvre que si : le lancement a eu lieu ET l'utilisateur est abonné.
export function pageAutorisee(page, user) {
  if (PAGES_GRATUITES.includes(page)) return true
  return lancementOuvert() && estPremium(user)
}