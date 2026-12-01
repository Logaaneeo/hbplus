/**
 * Helpers communs aux documents HB+.
 *
 * IMPORTANT :
 * un snapshot est une copie figée des données connues
 * au moment de la création du document.
 */

export function cleanDocumentText(value) {
  return String(value || '').trim()
}


/**
 * Snapshot de l'activité émettrice.
 *
 * Une fois copié dans un document, ce contenu ne dépend
 * plus des modifications futures de "Mon activité".
 */
export function buildSellerSnapshot(settings = {}) {
  return {
    nom_commercial:
      cleanDocumentText(
        settings.nom_commercial
      ),

    raison_sociale:
      cleanDocumentText(
        settings.raison_sociale
      ),

    forme_juridique:
      cleanDocumentText(
        settings.forme_juridique
      ),

    siren:
      cleanDocumentText(
        settings.siren
      ),

    siret:
      cleanDocumentText(
        settings.siret
      ),

    adresse_ligne1:
      cleanDocumentText(
        settings.adresse_ligne1
      ),

    adresse_ligne2:
      cleanDocumentText(
        settings.adresse_ligne2
      ),

    code_postal:
      cleanDocumentText(
        settings.code_postal
      ),

    ville:
      cleanDocumentText(
        settings.ville
      ),

    pays:
      cleanDocumentText(
        settings.pays
      ) || 'France',

    email:
      cleanDocumentText(
        settings.email
      ),

    telephone:
      cleanDocumentText(
        settings.telephone
      ),

    regime_tva:
      settings.regime_tva ||
      null,

    numero_tva_intracommunautaire:
      cleanDocumentText(
        settings.numero_tva_intracommunautaire
      ),

    tva_sur_debits:
      Boolean(
        settings.tva_sur_debits
      ),

    titulaire_compte:
      cleanDocumentText(
        settings.titulaire_compte
      ),

    iban:
      cleanDocumentText(
        settings.iban
      ),

    bic:
      cleanDocumentText(
        settings.bic
      ),
  }
}


/**
 * Snapshot de la personne.
 *
 * On ne copie ici que les informations réellement
 * appartenant à contacts.
 *
 * Les informations commerciales comme entreprise ou ville
 * appartiennent à crm_relations et ne sont pas inventées ici.
 */
export function buildClientSnapshot(contact = {}) {
  return {
    contact_id:
      contact.id ?? null,

    prenom:
      cleanDocumentText(
        contact.prenom
      ),

    nom:
      cleanDocumentText(
        contact.nom
      ),

    email:
      cleanDocumentText(
        contact.email
      ),

    telephone:
      cleanDocumentText(
        contact.telephone
      ),

    categorie:
      cleanDocumentText(
        contact.categorie
      ),
  }
}
