import { supabase } from './supabase/client.js'

export async function getContactUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error) throw error
  if (!user?.id) {
    throw new Error('Utilisateur non connecté')
  }

  return user
}

/**
 * Crée une personne dans la source de vérité centrale HB+ :
 * contacts.
 *
 * Cette fonction ne crée volontairement aucune relation CRM.
 * L'identité et la relation commerciale restent deux domaines
 * distincts.
 */
export async function creerContact({
  prenom,
  nom = '',
  categorie = 'Professionnel',
  email = '',
  telephone = '',
  notes = '',
} = {}) {
  const user = await getContactUser()

  const prenomNettoye =
    String(prenom || '').trim()

  if (!prenomNettoye) {
    throw new Error(
      'Le prénom du contact est obligatoire'
    )
  }

  const payload = {
    utilisateur_id: user.id,
    prenom: prenomNettoye,
    nom: String(nom || '').trim(),
    categorie:
      categorie || 'Professionnel',
    email: String(email || '').trim(),
    telephone:
      String(telephone || '').trim(),
    notes: String(notes || '').trim(),
  }

  const {
    data,
    error,
  } = await supabase
    .from('contacts')
    .insert(payload)
    .select()
    .single()

  if (error) throw error

  if (
    typeof window !== 'undefined'
  ) {
    window.dispatchEvent(
      new CustomEvent(
        'hb:contacts-updated',
        {
          detail: {
            type: 'created',
            contactId: data.id,
          },
        }
      )
    )
  }

  return data
}
