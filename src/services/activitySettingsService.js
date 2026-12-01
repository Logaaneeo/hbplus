import { supabase } from './supabase/client.js'


async function getActivityUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error) throw error

  if (!user?.id) {
    throw new Error(
      'Utilisateur non connecté'
    )
  }

  return user
}


export async function loadActivitySettings() {
  const user =
    await getActivityUser()

  const {
    data,
    error,
  } = await supabase
    .from('parametres_activite')
    .select('*')
    .eq(
      'utilisateur_id',
      user.id
    )
    .maybeSingle()

  if (error) throw error

  /*
   * Aucun doublon avec l'onboarding :
   * son nom_entreprise sert seulement
   * de valeur initiale tant que la vraie
   * fiche activité n'existe pas.
   */
  if (!data) {
    return {
      utilisateur_id:
        user.id,

      nom_commercial:
        user?.user_metadata
          ?.nom_entreprise ||
        '',

      raison_sociale: '',
      forme_juridique: '',
      siren: '',
      siret: '',

      adresse_ligne1: '',
      adresse_ligne2: '',
      code_postal: '',
      ville: '',
      pays: 'France',

      email:
        user.email || '',
      telephone: '',

      email_signature_enabled:
        false,

      email_signature:
        '',

      email_signature_image_path:
        null,

      email_signature_image_width:
        320,

      regime_tva:
        'franchise_base',

      numero_tva_intracommunautaire:
        '',

      tva_sur_debits:
        false,

      categorie_operation_defaut:
        'services',

      prefixe_devis:
        'DEV',

      prefixe_facture:
        'FAC',

      validite_devis_jours:
        30,

      delai_paiement_jours:
        30,

      conditions_paiement:
        '',

      mention_escompte:
        '',

      titulaire_compte:
        '',

      iban: '',
      bic: '',
    }
  }

  return data
}


export async function saveActivitySettings(
  values = {}
) {
  const user =
    await getActivityUser()

  const text = value =>
    String(value || '').trim()

  const payload = {
    utilisateur_id:
      user.id,

    nom_commercial:
      text(
        values.nom_commercial
      ),

    raison_sociale:
      text(
        values.raison_sociale
      ),

    forme_juridique:
      text(
        values.forme_juridique
      ),

    siren:
      text(values.siren),

    siret:
      text(values.siret),

    adresse_ligne1:
      text(
        values.adresse_ligne1
      ),

    adresse_ligne2:
      text(
        values.adresse_ligne2
      ),

    code_postal:
      text(
        values.code_postal
      ),

    ville:
      text(values.ville),

    pays:
      text(values.pays) ||
      'France',

    email:
      text(values.email),

    telephone:
      text(
        values.telephone
      ),

    email_signature_enabled:
      Boolean(
        values.email_signature_enabled
      ),

    email_signature:
      String(
        values.email_signature || ''
      ),

    email_signature_image_path:
      values.email_signature_image_path
        ? String(
            values.email_signature_image_path
          )
        : null,

    email_signature_image_width:
      Math.min(
        700,
        Math.max(
          80,
          Number(
            values.email_signature_image_width ||
              320
          )
        )
      ),

    regime_tva:
      values.regime_tva ||
      'franchise_base',

    numero_tva_intracommunautaire:
      text(
        values
          .numero_tva_intracommunautaire
      ),

    tva_sur_debits:
      Boolean(
        values.tva_sur_debits
      ),

    categorie_operation_defaut:
      values
        .categorie_operation_defaut ||
      'services',

    prefixe_devis:
      text(
        values.prefixe_devis
      ) || 'DEV',

    prefixe_facture:
      text(
        values.prefixe_facture
      ) || 'FAC',

    validite_devis_jours:
      Math.max(
        0,
        Number(
          values
            .validite_devis_jours ??
          30
        )
      ),

    delai_paiement_jours:
      Math.max(
        0,
        Number(
          values
            .delai_paiement_jours ??
          30
        )
      ),

    conditions_paiement:
      text(
        values
          .conditions_paiement
      ),

    mention_escompte:
      text(
        values
          .mention_escompte
      ),

    titulaire_compte:
      text(
        values
          .titulaire_compte
      ),

    iban:
      text(values.iban),

    bic:
      text(values.bic),

    updated_at:
      new Date()
        .toISOString(),
  }

  const {
    data,
    error,
  } = await supabase
    .from('parametres_activite')
    .upsert(
      payload,
      {
        onConflict:
          'utilisateur_id',
      }
    )
    .select()
    .single()

  if (error) throw error

  return data
}
