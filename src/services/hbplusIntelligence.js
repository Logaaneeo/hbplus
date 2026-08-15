import { supabase } from './supabase/client.js'

export async function creerDecision({
  utilisateurId,
  question,
  sphere = 'pro',
  importance = 2,
  projetId = null,
}) {
  const { data, error } = await supabase
    .from('decisions')
    .insert({
      utilisateur_id: utilisateurId,
      question,
      sphere,
      importance,
      projet_id: projetId,
      statut: 'ouverte',
    })
    .select()
    .single()

  if (error) {
    console.error('[HB+] Erreur création décision :', error)
    return null
  }

  return data
}

export async function getDecisionsOuvertes(utilisateurId) {
  const { data, error } = await supabase
    .from('decisions')
    .select('*')
    .eq('utilisateur_id', utilisateurId)
    .in('statut', ['ouverte', 'reportee'])
    .order('importance', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    console.error('[HB+] Erreur récupération décisions :', error)
    return []
  }

  return data || []
}

export async function cloreDecision({
  utilisateurId,
  decision,
  actions = [],
  projetId = null,
}) {
  const { error: decisionError } = await supabase
    .from('decisions')
    .update({
      statut: 'decidee',
      projet_id: projetId || decision.projet_id || null,
      decided_at: new Date().toISOString(),
    })
    .eq('id', decision.id)
    .eq('utilisateur_id', utilisateurId)

  if (decisionError) {
    console.error('[HB+] Erreur clôture décision :', decisionError)
    return false
  }

  const idees = actions
    .map((texte) => String(texte).trim())
    .filter(Boolean)
    .map((texte) => ({
      utilisateur_id: utilisateurId,
      texte,
      type: 'Tâche',
      sphere: decision.sphere || 'pro',
      statut: 'Active',
      archive: false,
      traite: false,
    }))

  if (idees.length) {
    const { data: creees, error: ideesError } = await supabase
      .from('idees')
      .insert(idees)
      .select('id')

    if (ideesError) {
      console.error('[HB+] Erreur création actions décision :', ideesError)
    } else if (projetId && creees?.length) {
      const liens = creees.map(({ id }) => ({
        idee_id: id,
        projet_id: projetId,
      }))

      const { error: liensError } = await supabase
        .from('idees_projets')
        .insert(liens)

      if (liensError) {
        console.error('[HB+] Erreur rattachement actions/projet :', liensError)
      }
    }
  }

  return true
}

export async function creerEvenementDepuisCapture({
  utilisateurId,
  titre,
  date,
  heure = null,
  sphere = 'pro',
}) {
  if (!date) return null

  const payload = {
    utilisateur_id: utilisateurId,
    titre,
    date,
    heure,
    sphere,
  }

  const { data, error } = await supabase
    .from('evenements')
    .insert(payload)
    .select()
    .single()

  if (error) {
    console.error('[HB+] Erreur création événement :', error)
    return null
  }

  return data
}
