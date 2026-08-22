// src/services/waitlist.js
import { supabase } from './supabase/client.js'

// L'utilisateur est déjà connecté sur la page Premium : on inscrit son compte.
// (Voir la migration SQL liste_attente.sql · RLS + GRANT obligatoires.)
export async function estInscrit(user) {
  if (!user?.id) return false
  const { data, error } = await supabase
    .from('liste_attente')
    .select('id')
    .eq('user_id', user.id)
    .maybeSingle()
  if (error) { console.error('Liste attente (lecture) :', error); return false }
  return !!data
}

export async function rejoindreListeAttente(user) {
  if (!user?.id) throw new Error('Utilisateur non connecté')
  const { error } = await supabase
    .from('liste_attente')
    .insert({ user_id: user.id, email: user.email })
  // 23505 = violation d'unicité = déjà inscrit → on considère que c'est OK.
  if (error && error.code !== '23505') throw error
}