import {
  supabase } from './supabase/client.js'
import {
  creerEvenement,
  sauvegarderIdee,
} from '../db.js'


import {
  lierIdeeEtSynchroniserProjet,
} from './projectProgressService.js'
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
  const finalProjetId =
    projetId ||
    decision.projet_id ||
    null

  const { error: decisionError } = await supabase
    .from('decisions')
    .update({
      statut: 'decidee',
      projet_id: finalProjetId,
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
    const creees = []

    for (const idee of idees) {
      const resultat =
        await sauvegarderIdee(idee)

      const creee =
        Array.isArray(resultat)
          ? resultat[0]
          : resultat

      if (!creee?.id) {
        console.error(
          '[HB+] Erreur création action décision.'
        )
        continue
      }

      creees.push(creee)
    }

    if (finalProjetId && creees.length) {
      for (const creee of creees) {
        const lien =
          await lierIdeeEtSynchroniserProjet(
            creee.id,
            finalProjetId
          )

        if (!lien) {
          console.error(
            '[HB+] Erreur rattachement action/projet :',
            creee.id
          )
        }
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
  if (!date || !titre?.trim()) return null

  return creerEvenement({
    utilisateur_id: utilisateurId,
    titre: titre.trim(),
    date,
    heure: heure || null,
    duree_minutes: 60,
    tag: sphere === 'perso'
      ? 'Perso'
      : 'HB+',
    source: 'hbplus',
    sphere,
    recurrence: 'none',
  })
}
