function clean(value) {
  return String(value ?? '').trim()
}

function joinNonEmpty(parts, separator = ' ') {
  return parts
    .map(clean)
    .filter(Boolean)
    .join(separator)
}

export const COMMERCIAL_DOCUMENT_VARIABLES = Object.freeze([
  'mon_nom_commercial',
  'ma_raison_sociale',
  'ma_forme_juridique',
  'mon_siren',
  'mon_siret',
  'mon_adresse',
  'mon_email',
  'mon_telephone',
  'mon_numero_tva',

  'cliente_prenom',
  'cliente_nom',
  'cliente_nom_complet',
  'cliente_email',
  'cliente_telephone',

  'cliente_entreprise',
  'cliente_ville',

  'prestation',
  'montant',

  'projet_nom',
  'projet_description',
  'projet_date_debut',
  'projet_deadline',
  'formation_souhaitee',
  'formation_objectifs',
  'beneficiaire_statut_professionnel',
  'beneficiaire_fonction',
  'beneficiaire_employeur',
  'formation_niveau_initial',
  'formation_prerequis',
  'formation_modalite',
  'formation_periode',
  'financement_type',
  'financement_organisme',
  'financement_statut',
  'session_formation',
  'session_reference',
  'session_date_debut',
  'session_date_fin',
  'session_lieu',
  'prospect_date_naissance',
  'prospect_adresse',
  'prospect_code_postal',
  'prospect_ville',
  'prospect_pays',
  'prospect_raison_sociale',
  'prospect_siret',
  'payeur_nom',
  'payeur_email',
  'payeur_adresse',
])

export function buildCommercialDocumentVariables({
  seller = {},
  client = {},
  commercial = {},
  project = null,
  ofProspect = {},
  ofSession = {},
} = {}) {
  const sellerAddress =
    joinNonEmpty(
      [
        seller.adresse_ligne1,
        seller.adresse_ligne2,
        joinNonEmpty(
          [
            seller.code_postal,
            seller.ville,
          ],
          ' '
        ),
        seller.pays,
      ],
      ', '
    )

  return {
    mon_nom_commercial:
      clean(
        seller.nom_commercial
      ),

    ma_raison_sociale:
      clean(
        seller.raison_sociale
      ),

    ma_forme_juridique:
      clean(
        seller.forme_juridique
      ),

    mon_siren:
      clean(
        seller.siren
      ),

    mon_siret:
      clean(
        seller.siret
      ),

    mon_adresse:
      sellerAddress,

    mon_email:
      clean(
        seller.email
      ),

    mon_telephone:
      clean(
        seller.telephone
      ),

    mon_numero_tva:
      clean(
        seller.numero_tva_intracommunautaire
      ),

    cliente_prenom:
      clean(
        client.prenom
      ),

    cliente_nom:
      clean(
        client.nom
      ),

    cliente_nom_complet:
      joinNonEmpty(
        [
          client.prenom,
          client.nom,
        ]
      ),

    cliente_email:
      clean(
        client.email
      ),

    cliente_telephone:
      clean(
        client.telephone
      ),

    cliente_entreprise:
      clean(
        commercial.entreprise
      ),

    cliente_ville:
      clean(
        commercial.ville
      ),

    prestation:
      clean(
        commercial.prestation
      ),

    montant:
      commercial.montant == null
        ? ''
        : String(
            commercial.montant
          ),

    projet_nom:
      clean(
        project?.nom
      ),

    projet_description:
      clean(
        project?.description
      ),

    projet_date_debut:
      clean(
        project?.date_debut
      ),

    projet_deadline:
      clean(
        project?.deadline
      ),

    formation_souhaitee: clean(ofProspect.formation_souhaitee),
    formation_objectifs: clean(ofProspect.objectifs),
    beneficiaire_statut_professionnel: clean(ofProspect.statut_professionnel),
    beneficiaire_fonction: clean(ofProspect.fonction),
    beneficiaire_employeur: clean(ofProspect.employeur),
    formation_niveau_initial: clean(ofProspect.niveau_initial),
    formation_prerequis: clean(ofProspect.prerequis_notes),
    formation_modalite: clean(ofProspect.modalite_souhaitee),
    formation_periode: clean(ofProspect.periode_souhaitee),
    financement_type: clean(ofProspect.financement_type),
    financement_organisme: clean(ofProspect.financeur),
    financement_statut: clean(ofProspect.financement_statut),
    session_formation: clean(ofSession.formation?.intitule || ofProspect.formation_souhaitee),
    session_reference: clean(ofSession.reference),
    session_date_debut: clean(ofSession.date_debut),
    session_date_fin: clean(ofSession.date_fin),
    session_lieu: clean(ofSession.lieu),
    prospect_date_naissance: clean(ofProspect.date_naissance),
    prospect_adresse: clean(ofProspect.adresse),
    prospect_code_postal: clean(ofProspect.code_postal),
    prospect_ville: clean(ofProspect.ville),
    prospect_pays: clean(ofProspect.pays),
    prospect_raison_sociale: clean(ofProspect.raison_sociale),
    prospect_siret: clean(ofProspect.siret),
    payeur_nom: clean(ofProspect.payeur_nom),
    payeur_email: clean(ofProspect.payeur_email),
    payeur_adresse: clean(ofProspect.payeur_adresse),
  }
}

export function renderCommercialDocumentTemplate(
  content,
  context = {}
) {
  const template =
    String(content ?? '')

  const variables =
    buildCommercialDocumentVariables(
      context
    )

  return template.replace(
    /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
    (fullMatch, key) => {
      if (
        Object.prototype.hasOwnProperty.call(
          variables,
          key
        )
      ) {
        return variables[key]
      }

      return fullMatch
    }
  )
}
