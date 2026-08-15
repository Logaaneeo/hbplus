import { supabase } from './services/supabase/client.js'

// ─── IDÉES ───────────────────────────────────────────────────────────────────

export async function sauvegarderIdee(idee) {
  const { data, error } = await supabase.from('idees').insert([idee]).select()
  if (error) console.error('Erreur sauvegarde idée:', error)
  return data
}

export async function getIdees(utilisateur_id) {
  const { data, error } = await supabase
    .from('idees')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .eq('archive', false)
    .order('score', { ascending: false })
  if (error) console.error('Erreur récupération idées:', error)
  return data || []
}

export async function getTop3(utilisateur_id) {
  const { data, error } = await supabase
    .from('idees')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .eq('est_top3', true)
    .order('score', { ascending: false })
    .limit(3)
  if (error) console.error('Erreur récupération Top 3:', error)
  return data || []
}

export async function setTop3(utilisateur_id, ideeIds = []) {
  const ids = [...new Set((ideeIds || []).filter(Boolean))].slice(0, 3)

  const { error: resetError } = await supabase
    .from('idees')
    .update({ est_top3: false })
    .eq('utilisateur_id', utilisateur_id)
    .eq('est_top3', true)

  if (resetError) {
    console.error('Erreur réinitialisation Top 3:', resetError)
    return false
  }

  if (ids.length === 0) return true

  const { error } = await supabase
    .from('idees')
    .update({ est_top3: true })
    .eq('utilisateur_id', utilisateur_id)
    .in('id', ids)

  if (error) {
    console.error('Erreur mise à jour Top 3:', error)
    return false
  }

  return true
}

export async function ajouterAuTop3(utilisateur_id, idee_id) {
  const actuel = await getTop3(utilisateur_id)
  if (actuel.some((i) => i.id === idee_id)) return actuel
  if (actuel.length >= 3) return null

  const ids = [...actuel.map((i) => i.id), idee_id]
  const ok = await setTop3(utilisateur_id, ids)
  return ok ? getTop3(utilisateur_id) : null
}

export async function retirerDuTop3(utilisateur_id, idee_id) {
  const actuel = await getTop3(utilisateur_id)
  const ids = actuel.filter((i) => i.id !== idee_id).map((i) => i.id)
  const ok = await setTop3(utilisateur_id, ids)
  return ok ? getTop3(utilisateur_id) : null
}

export async function mettreAJourIdee(id, modifications) {
  const { data, error } = await supabase
    .from('idees')
    .update(modifications)
    .eq('id', id)
    .select()
  if (error) console.error('Erreur mise à jour idée:', error)
  return data
}

export async function supprimerIdee(id) {
  const { error } = await supabase.from('idees').delete().eq('id', id)
  if (error) console.error('Erreur suppression idée:', error)
}

export async function verifierDechargeAujourdhui(utilisateur_id) {
  const today = new Date().toISOString().slice(0, 10)
  const { data, error } = await supabase
    .from('idees')
    .select('id')
    .eq('utilisateur_id', utilisateur_id)
    .eq('date_creation', today)
    .limit(1)
  if (error) return false
  return data && data.length > 0
}

// ─── UTILISATEURS ────────────────────────────────────────────────────────────

export async function getProfil(utilisateur_id) {
  const { data, error } = await supabase
    .from('utilisateurs')
    .select('*')
    .eq('id', utilisateur_id)
    .single()
  if (error) console.error('Erreur récupération profil:', error)
  return data
}

// ─── PROJETS ─────────────────────────────────────────────────────────────────

export async function creerProjet(projet) {
  const { data, error } = await supabase.from('projets').insert([projet]).select()
  if (error) console.error('Erreur création projet:', error)
  return data
}

export async function getProjets(utilisateur_id) {
  const { data, error } = await supabase
    .from('projets')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .order('created_at', { ascending: false })
  if (error) console.error('Erreur récupération projets:', error)
  return data || []
}

export async function mettreAJourProjet(id, modifications) {
  const { data, error } = await supabase
    .from('projets')
    .update(modifications)
    .eq('id', id)
    .select()
  if (error) console.error('Erreur mise à jour projet:', error)
  return data
}

export async function supprimerProjet(id) {
  const { error } = await supabase.from('projets').delete().eq('id', id)
  if (error) console.error('Erreur suppression projet:', error)
}

// Nombre d'idées liées à chaque projet (table de liaison idees_projets),
// utilisé pour le classement "Là où ton énergie compte le plus".
export async function getIdeesLieesProjets(projetIds) {
  if (!projetIds || projetIds.length === 0) return {}
  const { data, error } = await supabase
    .from('idees_projets')
    .select('projet_id')
    .in('projet_id', projetIds)
  if (error) {
    console.error('Erreur récupération idées liées:', error)
    return {}
  }
  const compteurs = {}
  for (const { projet_id } of data || []) {
    compteurs[projet_id] = (compteurs[projet_id] || 0) + 1
  }
  return compteurs
}


// ─── ÉLÉMENTS CENTRAUX LIÉS AUX PROJETS ─────────────────────────────────────
// V1 HB+ : une tâche/idée reste un objet de la table `idees`.
// `idees_projets` ne crée pas de copie : il ne fait que rattacher cet objet
// central à un projet. Ainsi Banque, Projet, TOP 3, Briefing et Dashboard
// manipulent toujours le même id.
export async function getElementsProjet(projet_id) {
  if (!projet_id) return []

  const { data: liens, error: liensError } = await supabase
    .from('idees_projets')
    .select('idee_id')
    .eq('projet_id', projet_id)

  if (liensError) {
    console.error('Erreur récupération liens projet:', liensError)
    return []
  }

  const ids = (liens || []).map((l) => l.idee_id).filter(Boolean)
  if (ids.length === 0) return []

  const { data, error } = await supabase
    .from('idees')
    .select('*')
    .in('id', ids)
    .eq('archive', false)

  if (error) {
    console.error('Erreur récupération éléments projet:', error)
    return []
  }

  return (data || []).map((item) => ({
    ...item,
    projet_id,
    statut_projet: item.statut || 'À faire',
  }))
}

export async function lierElementAProjet(idee_id, projet_id) {
  if (!idee_id || !projet_id) return null

  const { data: existant, error: rechercheError } = await supabase
    .from('idees_projets')
    .select('*')
    .eq('idee_id', idee_id)
    .eq('projet_id', projet_id)
    .maybeSingle()

  if (rechercheError) {
    console.error('Erreur recherche rattachement élément/projet:', rechercheError)
    return null
  }

  if (existant) return existant

  const { data, error } = await supabase
    .from('idees_projets')
    .insert({ idee_id, projet_id })
    .select()
    .single()

  if (error) {
    console.error('Erreur rattachement élément/projet:', error)
    return null
  }

  return data
}

// ─── TÂCHES ──────────────────────────────────────────────────────────────────

export async function ajouterTache(tache) {
  const { data, error } = await supabase.from('taches_projet').insert([tache]).select()
  if (error) console.error('Erreur ajout tâche:', error)
  return data
}

export async function getTaches(projet_id) {
  const { data, error } = await supabase
    .from('taches_projet')
    .select('*')
    .eq('projet_id', projet_id)
    .order('created_at', { ascending: true })
  if (error) console.error('Erreur récupération tâches:', error)
  return data || []
}

export async function mettreAJourTache(id, modifications) {
  const { data, error } = await supabase
    .from('taches_projet')
    .update(modifications)
    .eq('id', id)
    .select()
  if (error) console.error('Erreur mise à jour tâche:', error)
  return data
}

export async function toggleTache(id, completee) {
  const { data, error } = await supabase
    .from('taches_projet')
    .update({ completee })
    .eq('id', id)
    .select()
  if (error) console.error('Erreur toggle tâche:', error)
  return data
}

export async function supprimerTache(id) {
  const { error } = await supabase.from('taches_projet').delete().eq('id', id)
  if (error) console.error('Erreur suppression tâche:', error)
}

// ─── ÉVÉNEMENTS ──────────────────────────────────────────────────────────────

export async function creerEvenement(evenement) {
  const { data, error } = await supabase.from('evenements').insert([evenement]).select()
  if (error) console.error('Erreur création événement:', error)
  return data
}

export async function getEvenements(utilisateur_id) {
  const { data, error } = await supabase
    .from('evenements')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .order('date', { ascending: true })
  if (error) console.error('Erreur récupération événements:', error)
  return data || []
}

export async function mettreAJourEvenement(id, modifications) {
  const { data, error } = await supabase
    .from('evenements')
    .update(modifications)
    .eq('id', id)
    .select()
  if (error) console.error('Erreur mise à jour événement:', error)
  return data
}

export async function supprimerEvenement(id) {
  const { error } = await supabase.from('evenements').delete().eq('id', id)
  if (error) console.error('Erreur suppression événement:', error)
}

// ─── CONTACTS ────────────────────────────────────────────────────────────────

export async function ajouterContact(contact) {
  const { data, error } = await supabase.from('contacts').insert([contact]).select()
  if (error) console.error('Erreur ajout contact:', error)
  return data
}

export async function getContacts(utilisateur_id) {
  const { data, error } = await supabase
    .from('contacts')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .order('nom', { ascending: true })
  if (error) console.error('Erreur récupération contacts:', error)
  return data || []
}

export async function mettreAJourContact(id, modifications) {
  const { data, error } = await supabase
    .from('contacts')
    .update(modifications)
    .eq('id', id)
    .select()
  if (error) console.error('Erreur mise à jour contact:', error)
  return data
}

export async function supprimerContact(id) {
  const { error } = await supabase.from('contacts').delete().eq('id', id)
  if (error) console.error('Erreur suppression contact:', error)
}

// ─── STREAKS ─────────────────────────────────────────────────────────────────

export async function getOrUpdateStreak(utilisateur_id) {
  const now = new Date()
  const today = now.toISOString().slice(0, 10)
  const nowIso = now.toISOString()

  const { data: existing } = await supabase
    .from('streaks')
    .select('*')
    .eq('user_id', utilisateur_id)
    .maybeSingle()

  if (!existing) {
    const { data } = await supabase
      .from('streaks')
      .insert({
        user_id: utilisateur_id,
        current_streak: 1,
        last_active_date: today,
        last_connexion_at: nowIso,
        record_streak: 1,
      })
      .select()
      .single()
    return data?.current_streak || 1
  }

  if (existing.last_active_date === today) {
    await supabase
      .from('streaks')
      .update({ last_connexion_at: nowIso })
      .eq('user_id', utilisateur_id)
    return existing.current_streak
  }

  const derniere = existing.last_connexion_at
    ? new Date(existing.last_connexion_at)
    : new Date(existing.last_active_date + 'T09:00:00')
  const heuresEcoulees = (now - derniere) / (1000 * 60 * 60)
  const nouveauStreak = heuresEcoulees <= 25 ? existing.current_streak + 1 : 1
  const nouveauRecord = Math.max(nouveauStreak, existing.record_streak || 0)

  const { data } = await supabase
    .from('streaks')
    .update({
      current_streak: nouveauStreak,
      last_active_date: today,
      last_connexion_at: nowIso,
      record_streak: nouveauRecord,
    })
    .eq('user_id', utilisateur_id)
    .select()
    .single()

  return data?.current_streak || nouveauStreak
}

export async function getStreakInfo(utilisateur_id) {
  const { data } = await supabase
    .from('streaks')
    .select('*')
    .eq('user_id', utilisateur_id)
    .maybeSingle()
  return data || { current_streak: 0, record_streak: 0 }
}

// ─── HISTORIQUE ──────────────────────────────────────────────────────────────

export async function getHistoriqueGlobal(utilisateur_id, limit = 50) {
  const { data, error } = await supabase
    .from('historique_global')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) console.error('Erreur récupération historique:', error)
  return data || []
}

// ─── RESSOURCES PROJET (atelier) ─────────────────────────────────────────────

// ── Documents & liens (table documents_projet + bucket Storage) ──
const BUCKET_DOCS = 'documents-projets'

export async function getDocumentsProjet(projet_id) {
  const { data, error } = await supabase
    .from('documents_projet')
    .select('*')
    .eq('projet_id', projet_id)
    .order('created_at', { ascending: false })
  if (error) console.error('Erreur récupération documents:', error)
  return data || []
}

// Upload d'un vrai fichier dans le bucket, puis enregistrement de sa ligne.
export async function uploadDocumentProjet(projet_id, utilisateur_id, file) {
  const chemin = `${utilisateur_id}/${projet_id}/${Date.now()}-${file.name}`

  const { error: upErr } = await supabase.storage
    .from(BUCKET_DOCS)
    .upload(chemin, file, { cacheControl: '3600', upsert: false })
  if (upErr) { console.error('Erreur upload fichier:', upErr); return null }

  const { data: pub } = supabase.storage.from(BUCKET_DOCS).getPublicUrl(chemin)

  const { data, error } = await supabase
    .from('documents_projet')
    .insert([{
      projet_id,
      utilisateur_id,
      nom_fichier: file.name,
      url: pub.publicUrl,
      type_fichier: file.type || 'fichier',
      taille: file.size,
    }])
    .select()
  if (error) { console.error('Erreur enregistrement document:', error); return null }
  return data?.[0] || null
}

// Ajout d'un lien externe (rangé dans documents_projet, type 'lien').
export async function ajouterLienProjet(projet_id, utilisateur_id, nom, url) {
  const { data, error } = await supabase
    .from('documents_projet')
    .insert([{ projet_id, utilisateur_id, nom_fichier: nom, url, type_fichier: 'lien', taille: 0 }])
    .select()
  if (error) { console.error('Erreur ajout lien:', error); return null }
  return data?.[0] || null
}

export async function supprimerDocumentProjet(id) {
  const { error } = await supabase.from('documents_projet').delete().eq('id', id)
  if (error) console.error('Erreur suppression document:', error)
}

// ── Notes horodatées (table notes_projet) ──
export async function getNotesProjet(projet_id) {
  const { data, error } = await supabase
    .from('notes_projet')
    .select('*')
    .eq('projet_id', projet_id)
    .order('created_at', { ascending: false })
  if (error) console.error('Erreur récupération notes:', error)
  return data || []
}

export async function ajouterNoteProjet(projet_id, utilisateur_id, contenu, auteur_nom) {
  const { data, error } = await supabase
    .from('notes_projet')
    .insert([{ projet_id, utilisateur_id, contenu, auteur_nom }])
    .select()
  if (error) { console.error('Erreur ajout note:', error); return null }
  return data?.[0] || null
}

export async function supprimerNoteProjet(id) {
  const { error } = await supabase.from('notes_projet').delete().eq('id', id)
  if (error) console.error('Erreur suppression note:', error)
}

// ── Contacts liés au projet (projets.contacts_lies = IDs séparés par virgule) ──
export async function getContactsProjet(projet, utilisateur_id) {
  const ids = (projet?.contacts_lies || '')
    .split(',').map((s) => s.trim()).filter(Boolean)
  if (ids.length === 0) return []

  const { data, error } = await supabase
    .from('contacts')
    .select('*')
    .in('id', ids)
    .eq('utilisateur_id', utilisateur_id)
  if (error) console.error('Erreur récupération contacts projet:', error)
  return data || []
}

export async function setContactsProjet(projet_id, ids) {
  const valeur = ids.join(',')
  const { data, error } = await supabase
    .from('projets')
    .update({ contacts_lies: valeur })
    .eq('id', projet_id)
    .select()
  if (error) { console.error('Erreur liaison contacts:', error); return null }
  return data?.[0] || null
}

// ── Objectifs (colonne projets.objectifs) ──
export async function setObjectifsProjet(projet_id, objectifs) {
  const { data, error } = await supabase
    .from('projets')
    .update({ objectifs })
    .eq('id', projet_id)
    .select()
  if (error) { console.error('Erreur objectifs:', error); return null }
  return data?.[0] || null
}
// ─── CONTEXTES DE VIE (blocs de la journée) ──────────────────────────────────

export async function getContextesDeVie(utilisateur_id, regime = 'scolaire') {
  const { data, error } = await supabase
    .from('contextes_de_vie')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .eq('regime', regime)
    .order('jour', { ascending: true })
    .order('debut_min', { ascending: true })
  if (error) console.error('Erreur récupération contextes de vie:', error)
  return data || []
}

export async function creerContextesDeVie(blocs) {
  const { data, error } = await supabase.from('contextes_de_vie').insert(blocs).select()
  if (error) console.error('Erreur création contextes de vie:', error)
  return data
}
export async function remplacerContextesDeVie(utilisateur_id, blocs) {
  const { error: deleteError } = await supabase
    .from('contextes_de_vie')
    .delete()
    .eq('utilisateur_id', utilisateur_id)

  if (deleteError) {
    console.error('Erreur suppression anciens contextes de vie:', deleteError)
    return []
  }

  if (!blocs || blocs.length === 0) return []

  const payload = blocs.map((bloc) => ({
    ...bloc,
    utilisateur_id,
  }))

  const { data, error } = await supabase
    .from('contextes_de_vie')
    .insert(payload)
    .select()

  if (error) {
    console.error('Erreur remplacement contextes de vie:', error)
    return []
  }

  return data || []
}