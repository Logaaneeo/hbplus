import { useEffect } from 'react'

export const HB_LEGAL_VERSION = '2026-08-26'

const Identite = () => (
  <p>
    <strong>Logane OUITRE – Entrepreneur individuel (EI)</strong><br />
    Nom commercial : STRAT+<br />
    4 rue des Hortensias<br />
    82700 Montech – France<br />
    SIREN : 848 943 445<br />
    SIRET : 848 943 445 00033<br />
    TVA intracommunautaire : FR93 848943445<br />
    E-mail : contact@stratplus.fr<br />
    Téléphone : 06 58 05 84 85
  </p>
)

const LEGAL_CONTENT = {
  mentions: {
    title: 'Mentions légales',
    content: (
      <>
        <p><strong>Version du 26 août 2026</strong></p>

        <h3>Éditeur</h3>
        <Identite />

        <h3>Direction de la publication</h3>
        <p>Directrice de la publication : Logane OUITRE.</p>

        <h3>Hébergement</h3>
        <p>
          <strong>IONOS SARL</strong><br />
          7 place de la Gare<br />
          BP 70109<br />
          57200 Sarreguemines Cedex<br />
          France
        </p>

        <p>
          Certaines fonctions techniques et données de HB+ reposent également
          sur des services cloud tiers, notamment Supabase.
        </p>

        <h3>Propriété intellectuelle</h3>
        <p>
          HB+, son architecture, son identité visuelle, ses interfaces,
          fonctionnalités, textes, éléments graphiques et composants logiciels
          sont protégés par les règles applicables en matière de propriété
          intellectuelle.
        </p>

        <p>
          Toute reproduction, adaptation, diffusion ou exploitation non autorisée,
          totale ou partielle, est interdite sauf disposition légale contraire.
        </p>

        <h3>Contact</h3>
        <p>contact@stratplus.fr</p>
      </>
    ),
  },

  cgu: {
    title: 'Conditions générales d’utilisation',
    content: (
      <>
        <p><strong>Version du 26 août 2026</strong></p>

        <h3>Objet</h3>
        <p>
          Les présentes CGU encadrent l’accès et l’utilisation du logiciel HB+,
          édité par STRAT+.
        </p>

        <h3>Fonction de HB+</h3>
        <p>
          HB+ est un outil d’organisation, de structuration des idées et projets,
          de planification, de priorisation et d’aide à la décision.
        </p>

        <h3>Compte utilisateur</h3>
        <p>
          L’utilisateur fournit des informations exactes et conserve la
          confidentialité de ses identifiants. Son compte est personnel.
        </p>

        <h3>Utilisation autorisée</h3>
        <p>
          Toute utilisation frauduleuse, tentative d’accès non autorisé,
          contournement des dispositifs de sécurité ou atteinte aux droits
          d’un tiers est interdite.
        </p>

        <h3>Intelligence artificielle</h3>
        <p>
          Certaines fonctions de HB+ peuvent utiliser des traitements automatisés
          ou des systèmes d’intelligence artificielle afin de classer, analyser,
          reformuler ou suggérer des informations.
        </p>

        <p>
          Ces résultats constituent une assistance à l’organisation et à la
          décision et ne remplacent pas un avis médical, psychologique, juridique,
          fiscal, comptable ou financier.
        </p>

        <h3>Données et contenus</h3>
        <p>
          L’utilisateur reste titulaire des droits qu’il possède sur les contenus
          et données qu’il introduit dans HB+. STRAT+ ne dispose que des droits
          techniques nécessaires à la fourniture du service.
        </p>

        <h3>Disponibilité</h3>
        <p>
          HB+ peut être temporairement indisponible pour maintenance, mise à jour,
          sécurité ou incident technique.
        </p>

        <h3>Responsabilité</h3>
        <p>
          HB+ ne garantit pas l’atteinte d’un résultat commercial, professionnel,
          financier ou personnel déterminé. L’utilisateur reste responsable de
          ses décisions.
        </p>

        <h3>Droit applicable</h3>
        <p>Les présentes CGU sont soumises au droit français.</p>
      </>
    ),
  },

  cgv: {
    title: 'Conditions générales de vente',
    content: (
      <>
        <p><strong>Version du 26 août 2026</strong></p>

        <h3>Vendeur</h3>
        <Identite />

        <h3>Champ d’application</h3>
        <p>
          Les présentes CGV s’appliquent aux abonnements HB+ souscrits par des
          professionnels ou des consommateurs.
        </p>

        <h3>HB+ Premium</h3>
        <p>
          HB+ Premium est proposé au prix de
          <strong> 12 € TTC par mois</strong>, sans engagement de durée minimale.
        </p>

        <h3>Essai gratuit</h3>
        <p>
          HB+ propose <strong>7 jours d’essai gratuit sans carte bancaire</strong>.
          À l’issue de cette période, l’accès aux fonctionnalités Premium est
          suspendu tant que l’utilisateur n’a pas choisi de souscrire à
          l’abonnement payant.
        </p>

        <p>
          L’essai gratuit commercial est distinct du droit légal de rétractation
          applicable, le cas échéant, aux consommateurs.
        </p>

        <h3>Commande</h3>
        <p>
          Avant la souscription, l’utilisateur doit consulter et accepter
          expressément les présentes CGV. HB+ conserve la version et la date
          d’acceptation.
        </p>

        <h3>Paiement</h3>
        <p>
          Les paiements et abonnements sont traités par Stripe.
          Aucun moyen de paiement n’est demandé pour démarrer l’essai gratuit.
          Le premier prélèvement intervient uniquement lorsque l’utilisateur
          choisit de souscrire à l’abonnement payant.
        </p>

        <h3>Renouvellement</h3>
        <p>
          L’abonnement est renouvelé automatiquement chaque mois jusqu’à sa
          résiliation.
        </p>

        <h3>Résiliation</h3>
        <p>
          L’utilisateur peut arrêter le renouvellement de son abonnement depuis
          son espace HB+.
        </p>

        <p>
          Lorsqu’une période payée est en cours, l’accès Premium est conservé
          jusqu’à la fin de cette période. La résiliation empêche le renouvellement
          suivant.
        </p>

        <p>
          Sauf disposition légale contraire, la résiliation ordinaire ne donne
          pas lieu au remboursement prorata temporis d’une période déjà payée.
        </p>

        <h3>Droit de rétractation B2C</h3>
        <p>
          Le consommateur qui conclut un contrat à distance dispose en principe
          d’un délai légal de 14 jours pour exercer son droit de rétractation,
          sous réserve des dispositions et exceptions légales applicables.
        </p>

        <p>
          La demande peut être adressée à :
          <strong> contact@stratplus.fr</strong>.
        </p>

        <h3>Médiation de la consommation</h3>
        <p>
          Après une réclamation écrite préalable auprès de STRAT+, le consommateur
          pourra saisir le médiateur de la consommation dont relève STRAT+.
        </p>

        <p>
          <strong>
            Médiateur : à compléter avant ouverture commerciale B2C.
          </strong>
        </p>

        <h3>Données personnelles</h3>
        <p>
          Les traitements sont détaillés dans la Politique de confidentialité.
          Pour certains usages professionnels, l’annexe RGPD B2B s’applique.
        </p>

        <h3>Droit applicable</h3>
        <p>
          Les présentes CGV sont soumises au droit français, sans préjudice des
          droits impératifs des consommateurs.
        </p>
      </>
    ),
  },

  confidentialite: {
    title: 'Politique de confidentialité',
    content: (
      <>
        <p><strong>Version du 26 août 2026</strong></p>

        <h3>Responsable du traitement</h3>
        <Identite />

        <h3>Données traitées</h3>
        <p>
          Selon l’utilisation de HB+, STRAT+ peut traiter notamment les données
          de compte, e-mail, informations d’onboarding, idées, projets, tâches,
          préoccupations, notes, événements, contextes de vie, contacts,
          interactions avec Brain et données relatives à l’abonnement.
        </p>

        <h3>Finalités</h3>
        <p>
          Ces données servent notamment à fournir HB+, sécuriser le compte,
          synchroniser les informations, personnaliser l’expérience, fournir
          les fonctions Brain, gérer les paiements, assurer le support et
          respecter les obligations légales.
        </p>

        <h3>Bases juridiques</h3>
        <p>
          Selon les traitements : exécution du contrat, mesures précontractuelles,
          obligations légales, intérêt légitime ou consentement lorsqu’il est requis.
        </p>

        <h3>Prestataires principaux</h3>
        <ul>
          <li><strong>Supabase</strong> : authentification, base de données, stockage et fonctions serveur.</li>
          <li><strong>Stripe</strong> : paiement et gestion des abonnements.</li>
          <li><strong>Anthropic</strong> : certaines fonctionnalités d’intelligence artificielle.</li>
          <li><strong>IONOS</strong> : hébergement web relevant de l’infrastructure STRAT+.</li>
        </ul>

        <h3>Intelligence artificielle</h3>
        <p>
          Lorsque certaines fonctions Brain sont utilisées, les informations
          nécessaires à la requête peuvent être transmises au prestataire IA
          pour générer la réponse demandée.
        </p>

        <h3>Conservation</h3>
        <p>
          Les données sont conservées pendant la durée nécessaire à la fourniture
          du service, à la relation contractuelle et aux obligations légales.
        </p>

        <h3>Sécurité</h3>
        <p>
          STRAT+ met en œuvre des mesures techniques et organisationnelles
          raisonnables pour protéger les données contre les accès non autorisés,
          pertes, altérations ou divulgations.
        </p>

        <h3>Transferts internationaux</h3>
        <p>
          Certains prestataires peuvent traiter des données hors de l’Espace
          économique européen. Lorsque nécessaire, les transferts sont encadrés
          par les mécanismes prévus par le RGPD.
        </p>

        <h3>Droits</h3>
        <p>
          Tu peux exercer tes droits d’accès, rectification, effacement,
          limitation, opposition ou portabilité selon les conditions légales.
        </p>

        <p>
          Contact : <strong>contact@stratplus.fr</strong>.
          Tu peux également introduire une réclamation auprès de la CNIL.
        </p>

        <h3>Export et suppression</h3>
        <p>
          HB+ permet depuis Réglages de télécharger une copie des données
          du compte et de demander la suppression du compte.
        </p>
      </>
    ),
  },

  cookies: {
    title: 'Cookies et stockage local',
    content: (
      <>
        <p><strong>Version du 26 août 2026</strong></p>

        <h3>Stockage fonctionnel</h3>
        <p>
          HB+ utilise notamment localStorage afin de mémoriser certaines
          informations nécessaires ou utiles à la continuité de l’expérience :
          préférences, navigation, brouillons et états temporaires d’interface.
        </p>

        <h3>Authentification</h3>
        <p>
          Supabase utilise des mécanismes techniques nécessaires au maintien
          et à la sécurisation de la session utilisateur.
        </p>

        <h3>Paiement</h3>
        <p>
          Stripe peut utiliser ses propres cookies et mécanismes de stockage
          lorsque l’utilisateur accède à son parcours de paiement.
        </p>

        <h3>Mesure d’audience</h3>
        <p>
          Dans la configuration actuellement examinée de HB+, PostHog n’est pas
          activé. Si un outil de mesure d’audience ou des traceurs facultatifs
          sont activés ultérieurement, un mécanisme de consentement sera mis en
          place lorsque la réglementation l’exige.
        </p>
      </>
    ),
  },

  dpa: {
    title: 'Annexe RGPD. clients professionnels',
    content: (
      <>
        <p><strong>Version du 26 août 2026</strong></p>

        <p>
          Cette annexe s’applique lorsque STRAT+ traite via HB+ des données
          personnelles pour le compte d’un client professionnel agissant comme
          responsable du traitement.
        </p>

        <h3>Objet et durée</h3>
        <p>
          Les traitements sont réalisés pendant la durée nécessaire à la
          fourniture de HB+ et à la relation contractuelle.
        </p>

        <h3>Nature et finalités</h3>
        <p>
          Les opérations peuvent comprendre le stockage, l’organisation,
          l’affichage, la synchronisation, la sauvegarde, la transmission
          technique et les traitements automatisés demandés par le client.
        </p>

        <h3>Personnes concernées</h3>
        <p>
          Les données peuvent notamment concerner le client, ses collaborateurs,
          clients, prospects, partenaires ou contacts.
        </p>

        <h3>Instructions</h3>
        <p>
          STRAT+ traite les données sur la base des instructions résultant du
          contrat et de l’utilisation des fonctionnalités HB+.
        </p>

        <h3>Confidentialité et sécurité</h3>
        <p>
          STRAT+ met en œuvre des mesures de sécurité adaptées et veille à la
          confidentialité des personnes autorisées à traiter les données.
        </p>

        <h3>Sous-traitants ultérieurs</h3>
        <p>
          Le client autorise le recours aux prestataires nécessaires au service,
          notamment Supabase, Stripe, Anthropic et les prestataires
          d’hébergement applicables.
        </p>

        <h3>Droits des personnes</h3>
        <p>
          STRAT+ assiste raisonnablement le client dans le traitement des demandes
          relatives aux droits des personnes concernées.
        </p>

        <h3>Violations de données</h3>
        <p>
          STRAT+ informe le client dans les meilleurs délais raisonnables lorsqu’il
          prend connaissance d’une violation affectant les traitements réalisés
          pour son compte, lorsque la réglementation impose cette information.
        </p>

        <h3>Fin de prestation</h3>
        <p>
          Les données sont supprimées ou restituées selon les fonctionnalités
          disponibles et les obligations légales applicables.
        </p>
      </>
    ),
  },
}

export default function LegalModal({ type, onClose }) {
  const legal = type ? LEGAL_CONTENT[type] : null

  useEffect(() => {
    if (!legal) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose?.()
    }

    document.addEventListener('keydown', handleKeyDown)
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [legal, onClose])

  if (!legal) return null

  return (
    <div
      className="hb-legal-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <section
        className="hb-legal-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hb-legal-title"
      >
        <header className="hb-legal-header">
          <div>
            <span className="hb-legal-kicker">HB+</span>
            <h2 id="hb-legal-title">{legal.title}</h2>
          </div>

          <button
            className="hb-legal-close"
            type="button"
            onClick={onClose}
            aria-label="Fermer"
          >
            ×
          </button>
        </header>

        <div className="hb-legal-content">
          {legal.content}
        </div>
      </section>
    </div>
  )
}
