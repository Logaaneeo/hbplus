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


// ─── HISTORIQUE QUOTIDIEN DU TOP 3 ──────────────────────────────────────────
//
// `idees.est_top3` reste la source de vérité du TOP 3 COURANT.
//
// `top3_journalier` mémorise ce qui s'est réellement passé :
// - entrée dans le TOP 3,
// - priorité terminée,
// - sortie,
// - éventuelle nouvelle entrée.
//
// Ainsi une priorité terminée ne disparaît jamais de l'histoire de la journée.

const initialisationsTop3EnCours = new Map()

function dateTop3Locale(date = new Date()) {
  const annee = date.getFullYear()
  const mois = String(date.getMonth() + 1).padStart(2, '0')
  const jour = String(date.getDate()).padStart(2, '0')

  return `${annee}-${mois}-${jour}`
}


export async function getHistoriqueTop3Jour(
  utilisateur_id,
  date = dateTop3Locale()
) {
  if (!utilisateur_id) return []

  const { data, error } = await supabase
    .from('top3_journalier')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .eq('date', date)
    .order('entree_at', {
      ascending: true,
    })

  if (error) {
    console.error(
      'Erreur récupération historique TOP 3 :',
      error
    )

    return []
  }

  return data || []
}


const entreesTop3EnCours = new Map()

async function enregistrerEntreeTop3Interne({
  utilisateur_id,
  idee_id,
  ordre = null,
  date = dateTop3Locale(),
  origine = 'utilisatrice',
  raison_entree = null,
}) {
  if (
    !utilisateur_id ||
    idee_id == null
  ) {
    return null
  }

  const ideeId =
    String(idee_id)

  /*
   * On vérifie qu'une présence active n'existe
   * pas déjà pour cette idée aujourd'hui.
   */
  const { data: existant, error: rechercheError } =
    await supabase
      .from('top3_journalier')
      .select('*')
      .eq(
        'utilisateur_id',
        utilisateur_id
      )
      .eq(
        'date',
        date
      )
      .eq(
        'idee_id',
        ideeId
      )
      .is(
        'sortie_at',
        null
      )
      .maybeSingle()

  if (rechercheError) {
    console.error(
      'Erreur recherche entrée TOP 3 :',
      rechercheError
    )

    return null
  }

  if (existant) {
    /*
     * Si la ligne existe déjà, on peut mettre à jour
     * son ordre sans créer de doublon.
     */
    const { data, error } =
      await supabase
        .from('top3_journalier')
        .update({
          ordre:
            ordre == null
              ? existant.ordre
              : Number(ordre),

          updated_at:
            new Date().toISOString(),
        })
        .eq(
          'id',
          existant.id
        )
        .select()
        .single()

    if (error) {
      console.error(
        'Erreur mise à jour entrée TOP 3 :',
        error
      )

      return existant
    }

    return data
  }

  const payload = {
    utilisateur_id,

    date,

    idee_id:
      ideeId,

    ordre:
      ordre == null
        ? null
        : Number(ordre),

    statut:
      'active',

    origine:
      origine || 'utilisatrice',

    raison_entree:
      raison_entree || null,

    entree_at:
      new Date().toISOString(),

    sortie_at:
      null,

    terminee_at:
      null,

    updated_at:
      new Date().toISOString(),
  }

  const { data, error } =
    await supabase
      .from('top3_journalier')
      .insert(payload)
      .select()
      .single()

  if (error) {
    /*
     * Deux appels peuvent arriver quasiment simultanément :
     *
     * 1. les deux vérifient qu'aucune présence active n'existe ;
     * 2. le premier INSERT réussit ;
     * 3. le second rencontre l'index unique
     *    (utilisateur_id, date, idee_id) WHERE sortie_at IS NULL.
     *
     * Dans ce cas, ce n'est pas une erreur métier :
     * la présence demandée existe déjà.
     */
    if (error.code === '23505') {
      const {
        data: dejaPresent,
        error: lectureError,
      } = await supabase
        .from('top3_journalier')
        .select('*')
        .eq('utilisateur_id', utilisateur_id)
        .eq('date', date)
        .eq('idee_id', ideeId)
        .is('sortie_at', null)
        .maybeSingle()

      if (lectureError) {
        console.error(
          'Erreur récupération entrée TOP 3 après conflit :',
          lectureError
        )

        return null
      }

      if (dejaPresent) {
        /*
         * On resynchronise éventuellement son ordre.
         * On ne crée jamais une deuxième présence active.
         */
        const {
          data: synchronisee,
          error: synchroError,
        } = await supabase
          .from('top3_journalier')
          .update({
            ordre:
              ordre == null
                ? dejaPresent.ordre
                : Number(ordre),

            updated_at:
              new Date().toISOString(),
          })
          .eq('id', dejaPresent.id)
          .select()
          .single()

        if (synchroError) {
          console.error(
            'Erreur resynchronisation entrée TOP 3 :',
            synchroError
          )

          return dejaPresent
        }

        return synchronisee
      }
    }

    console.error(
      'Erreur enregistrement entrée TOP 3 :',
      error
    )

    return null
  }

  return data
}

export async function enregistrerEntreeTop3({
  utilisateur_id,
  idee_id,
  ordre = null,
  date = dateTop3Locale(),
  origine = 'utilisatrice',
  raison_entree = null,
}) {
  if (!utilisateur_id || idee_id == null) {
    return null
  }

  const cle =
    `${utilisateur_id}:${date}:${String(idee_id)}`

  const existante =
    entreesTop3EnCours.get(cle)

  if (existante) {
    return existante
  }

  const travail =
    enregistrerEntreeTop3Interne({
      utilisateur_id,
      idee_id,
      ordre,
      date,
      origine,
      raison_entree,
    })

  entreesTop3EnCours.set(cle, travail)

  try {
    return await travail
  } finally {
    entreesTop3EnCours.delete(cle)
  }
}



export async function enregistrerSortieTop3(
  utilisateur_id,
  idee_id,
  {
    date = dateTop3Locale(),
    raison_sortie = 'remplacement',
  } = {}
) {
  if (
    !utilisateur_id ||
    idee_id == null
  ) {
    return null
  }

  const maintenant =
    new Date().toISOString()

  const { data, error } =
    await supabase
      .from('top3_journalier')
      .update({
        /*
         * Une priorité terminée reste historiquement
         * "terminee", même lorsqu'elle quitte ensuite
         * le TOP 3 courant.
         *
         * `sortie_at` indique simplement la fin de sa
         * présence dans le TOP 3.
         */
        sortie_at:
          maintenant,

        raison_sortie:
          raison_sortie || null,

        updated_at:
          maintenant,
      })
      .eq(
        'utilisateur_id',
        utilisateur_id
      )
      .eq(
        'date',
        date
      )
      .eq(
        'idee_id',
        String(idee_id)
      )
      .is(
        'sortie_at',
        null
      )
      .select()

  if (error) {
    console.error(
      'Erreur sortie historique TOP 3 :',
      error
    )

    return null
  }

  return data || []
}


export async function marquerTop3Termine(
  utilisateur_id,
  idee_id,
  date = dateTop3Locale()
) {
  if (
    !utilisateur_id ||
    idee_id == null
  ) {
    return null
  }

  const maintenant =
    new Date().toISOString()

  const { data, error } =
    await supabase
      .from('top3_journalier')
      .update({
        statut:
          'terminee',

        terminee_at:
          maintenant,

        updated_at:
          maintenant,
      })
      .eq(
        'utilisateur_id',
        utilisateur_id
      )
      .eq(
        'date',
        date
      )
      .eq(
        'idee_id',
        String(idee_id)
      )
      .is(
        'sortie_at',
        null
      )
      .select()

  if (error) {
    console.error(
      'Erreur priorité terminée historique TOP 3 :',
      error
    )

    return null
  }

  return data || []
}


export async function rouvrirTop3Termine(
  utilisateur_id,
  idee_id,
  date = dateTop3Locale()
) {
  if (
    !utilisateur_id ||
    idee_id == null
  ) {
    return null
  }

  const { data, error } =
    await supabase
      .from('top3_journalier')
      .update({
        statut:
          'active',

        terminee_at:
          null,

        updated_at:
          new Date().toISOString(),
      })
      .eq(
        'utilisateur_id',
        utilisateur_id
      )
      .eq(
        'date',
        date
      )
      .eq(
        'idee_id',
        String(idee_id)
      )
      .is(
        'sortie_at',
        null
      )
      .select()

  if (error) {
    console.error(
      'Erreur réouverture historique TOP 3 :',
      error
    )

    return null
  }

  return data || []
}


export async function initialiserHistoriqueTop3Jour(
  utilisateur_id,
  top3Fourni = null,
  date = dateTop3Locale()
) {
  if (!utilisateur_id) {
    return []
  }

  const cle =
    `${utilisateur_id}:${date}`

  /*
   * React peut déclencher deux chargements initiaux
   * très proches en développement.
   *
   * Une seule initialisation de l'historique TOP 3
   * est autorisée à la fois pour un utilisateur/jour.
   */
  const dejaEnCours =
    initialisationsTop3EnCours.get(cle)

  if (dejaEnCours) {
    return dejaEnCours
  }

  const travail = (async () => {


  /*
   * On peut fournir le TOP 3 déjà chargé pour éviter
   * une requête inutile.
   *
   * Sinon on récupère la source de vérité courante.
   */
  const top3 =
    Array.isArray(top3Fourni)
      ? top3Fourni
      : await getTop3(
          utilisateur_id
        )

  if (!top3?.length) {
    return []
  }

  const resultats = []

  for (
    let index = 0;
    index < top3.length;
    index += 1
  ) {
    const idee =
      top3[index]

    const entree =
      await enregistrerEntreeTop3({
        utilisateur_id,

        idee_id:
          idee.id,

        ordre:
          index + 1,

        date,

        origine:
          'initial',

        raison_entree:
          'Présente dans le TOP 3 au début du suivi quotidien.',
      })

    if (entree) {
      /*
       * Si l'idée était déjà terminée avant
       * l'initialisation de l'historique,
       * on respecte son état réel.
       */
      const terminee =
        Boolean(
          idee.traite ||
          idee.completee ||
          ['terminée', 'terminé'].includes(
            String(
              idee.statut || ''
            ).toLowerCase()
          )
        )

      if (
        terminee &&
        entree.statut !== 'terminee'
      ) {
        await marquerTop3Termine(
          utilisateur_id,
          idee.id,
          date
        )
      }

      resultats.push(entree)
    }
  }

  return resultats

  })()

  initialisationsTop3EnCours.set(
    cle,
    travail
  )

  try {
    return await travail
  } finally {
    initialisationsTop3EnCours.delete(
      cle
    )
  }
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

export async function getProfil() {
  /*
   * La table `utilisateurs` utilise un id bigint interne
   * et ne possède pas encore de colonne auth_user_id UUID.
   *
   * On récupère donc l'utilisateur Supabase Auth connecté
   * puis son profil HB+ via son email.
   */
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    console.error(
      'Erreur récupération utilisateur Auth:',
      authError
    )
    return null
  }

  if (!user.email) {
    console.error(
      'Impossible de récupérer le profil : email Auth absent'
    )
    return null
  }

  const { data, error } = await supabase
    .from('utilisateurs')
    .select('*')
    .eq('email', user.email)
    .maybeSingle()

  if (error) {
    console.error(
      'Erreur récupération profil:',
      error
    )
    return null
  }

  return data || null
}


// ─── CLÔTURE QUOTIDIENNE ─────────────────────────────────────────────────────
//
// La clôture ne duplique pas l'historique opérationnel.
// `top3_journalier` mémorise ce qui s'est réellement passé.
// `clotures_journalieres` mémorise la fermeture consciente de la journée.

function dateClotureLocale(date = new Date()) {
  const annee = date.getFullYear()
  const mois = String(date.getMonth() + 1).padStart(2, '0')
  const jour = String(date.getDate()).padStart(2, '0')

  return `${annee}-${mois}-${jour}`
}


export async function getClotureJour(
  utilisateur_id,
  date = dateClotureLocale()
) {
  if (!utilisateur_id) return null

  const { data, error } = await supabase
    .from('clotures_journalieres')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .eq('date', date)
    .maybeSingle()

  if (error) {
    console.error(
      'Erreur récupération clôture quotidienne :',
      error
    )
    return null
  }

  return data || null
}


export async function getDerniereCloture(
  utilisateur_id
) {
  if (!utilisateur_id) return null

  const { data, error } = await supabase
    .from('clotures_journalieres')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .eq('statut', 'cloturee')
    .order('date', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    console.error(
      'Erreur récupération dernière clôture :',
      error
    )
    return null
  }

  return data || null
}


export async function sauvegarderClotureJour(
  utilisateur_id,
  modifications = {},
  date = dateClotureLocale()
) {
  if (!utilisateur_id) return null

  /*
   * On ne permet pas à cette fonction générique
   * de modifier l'identité de la clôture.
   */
  const {
    id: _id,
    utilisateur_id: _utilisateurId,
    date: _date,
    created_at: _createdAt,
    ...donnees
  } = modifications || {}

  const maintenant =
    new Date().toISOString()

  const payload = {
    utilisateur_id,
    date,
    ...donnees,
    updated_at: maintenant,
  }

  const { data, error } = await supabase
    .from('clotures_journalieres')
    .upsert(
      payload,
      {
        onConflict: 'utilisateur_id,date',
      }
    )
    .select()
    .single()

  if (error) {
    console.error(
      'Erreur sauvegarde clôture quotidienne :',
      error
    )
    return null
  }

  return data
}


export async function cloturerJournee(
  utilisateur_id,
  {
    decharge_soir = null,
    synthese_brain = null,
    passage_relais = null,
    energie_fin = null,
    charge_fin = null,
  } = {},
  date = dateClotureLocale()
) {
  if (!utilisateur_id) return null

  const normaliserEchelle = (valeur) => {
    if (valeur == null || valeur === '') {
      return null
    }

    const nombre = Number(valeur)

    if (
      !Number.isInteger(nombre) ||
      nombre < 1 ||
      nombre > 5
    ) {
      return null
    }

    return nombre
  }

  return sauvegarderClotureJour(
    utilisateur_id,
    {
      decharge_soir:
        decharge_soir || null,

      synthese_brain:
        synthese_brain || null,

      passage_relais:
        passage_relais || null,

      energie_fin:
        normaliserEchelle(energie_fin),

      charge_fin:
        normaliserEchelle(charge_fin),

      statut:
        'cloturee',

      cloturee_at:
        new Date().toISOString(),
    },
    date
  )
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
export async function getElementsProjets(projetIds = []) {
  const idsProjets = [...new Set(
    (projetIds || [])
      .filter(Boolean)
      .map((id) => String(id))
  )]

  if (idsProjets.length === 0) return {}

  /*
   * Lecture BULK pour Brain :
   *
   * 1 requête pour toutes les liaisons
   * 1 requête pour toutes les idées concernées
   *
   * On évite volontairement un getElementsProjet()
   * répété pour chaque projet.
   */
  const { data: liens, error: liensError } =
    await supabase
      .from('idees_projets')
      .select('projet_id, idee_id')
      .in('projet_id', idsProjets)

  if (liensError) {
    console.error(
      'Erreur récupération liens projets :',
      liensError
    )
    return {}
  }

  const ideeIds = [...new Set(
    (liens || [])
      .map((lien) => lien.idee_id)
      .filter(Boolean)
  )]

  if (ideeIds.length === 0) {
    return Object.fromEntries(
      idsProjets.map((id) => [id, []])
    )
  }

  const { data: idees, error: ideesError } =
    await supabase
      .from('idees')
      .select('*')
      .in('id', ideeIds)
      .eq('archive', false)

  if (ideesError) {
    console.error(
      'Erreur récupération éléments des projets :',
      ideesError
    )
    return {}
  }

  const ideesParId = new Map(
    (idees || []).map((idee) => [
      String(idee.id),
      idee,
    ])
  )

  const resultat = Object.fromEntries(
    idsProjets.map((id) => [id, []])
  )

  for (const lien of liens || []) {
    const projetId = String(lien.projet_id)
    const idee = ideesParId.get(
      String(lien.idee_id)
    )

    if (!idee) continue

    if (!resultat[projetId]) {
      resultat[projetId] = []
    }

    resultat[projetId].push({
      ...idee,
      projet_id: lien.projet_id,
    })
  }

  return resultat
}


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

// ─── ÉVÉNEMENTS ──────────────────────────────────────────────────────────────

export async function creerEvenement(evenement) {
  const liste =
    Array.isArray(evenement)
      ? evenement
      : [evenement]

  const payload = liste.map((item) => ({
    ...item,
    duree_minutes:
      Number(item.duree_minutes || 60),
    tag:
      item.tag ||
      (item.sphere === 'perso' ? 'Perso' : 'HB+'),
    source:
      item.source || 'hbplus',
  }))

  const { data, error } = await supabase
    .from('evenements')
    .insert(payload)
    .select()

  if (error) {
    console.error(
      'Erreur création événement:',
      error
    )
    return null
  }

  return Array.isArray(evenement)
    ? data
    : data?.[0] || null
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
  const nomSecurise = String(file?.name || 'fichier')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

  const chemin = `${utilisateur_id}/${projet_id}/${Date.now()}-${nomSecurise || 'fichier'}`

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

// ─── ÉTATS QUOTIDIENS ────────────────────────────────────────────────────────
// Check-in quotidien déclaré par l'utilisatrice.
// 1 ligne maximum par utilisatrice et par date.
// Échelles : 1 = très faible/lourd, 5 = très élevé/léger selon la dimension.

function dateLocaleISO(date = new Date()) {
  const annee = date.getFullYear()
  const mois = String(date.getMonth() + 1).padStart(2, '0')
  const jour = String(date.getDate()).padStart(2, '0')
  return `${annee}-${mois}-${jour}`
}

export async function getEtatQuotidien(
  utilisateur_id,
  date = dateLocaleISO()
) {
  if (!utilisateur_id) return null

  const { data, error } = await supabase
    .from('etats_quotidiens')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .eq('date', date)
    .maybeSingle()

  if (error) {
    console.error('Erreur récupération état quotidien:', error)
    return null
  }

  return data || null
}

export async function sauvegarderEtatQuotidien({
  utilisateur_id,
  date = dateLocaleISO(),
  energie,
  humeur,
  charge_mentale,
}) {
  if (!utilisateur_id) return null

  const payload = {
    utilisateur_id,
    date,
    energie: Number(energie),
    humeur: Number(humeur),
    charge_mentale: Number(charge_mentale),
    updated_at: new Date().toISOString(),
  }

  const { data, error } = await supabase
    .from('etats_quotidiens')
    .upsert(payload, {
      onConflict: 'utilisateur_id,date',
    })
    .select()
    .single()

  if (error) {
    console.error('Erreur sauvegarde état quotidien:', error)
    return null
  }

  return data
}

export async function getHistoriqueEtatsQuotidiens(
  utilisateur_id,
  limite = 30
) {
  if (!utilisateur_id) return []

  const { data, error } = await supabase
    .from('etats_quotidiens')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .order('date', { ascending: false })
    .limit(limite)

  if (error) {
    console.error('Erreur historique états quotidiens:', error)
    return []
  }

  return data || []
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
// ─── OBJECTIFS ENTREPRISE ───────────────────────────────────────────────────

export async function getObjectifsEntreprise(utilisateur_id) {
  const { data, error } = await supabase
    .from('objectifs_entreprise')
    .select('*')
    .eq('utilisateur_id', utilisateur_id)
    .neq('statut', 'archive')
    .order('principal', { ascending: false })
    .order('ordre', { ascending: true })
    .order('created_at', { ascending: true })

  if (error) {
    console.error(
      'Erreur récupération objectifs entreprise:',
      error
    )
    return []
  }

  return data || []
}

export async function creerObjectifEntreprise(objectif) {
  const { data, error } = await supabase
    .from('objectifs_entreprise')
    .insert([objectif])
    .select()
    .single()

  if (error) {
    console.error(
      'Erreur création objectif entreprise:',
      error
    )
    return null
  }

  return data || null
}

export async function mettreAJourObjectifEntreprise(
  id,
  modifications
) {
  const { data, error } = await supabase
    .from('objectifs_entreprise')
    .update({
      ...modifications,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    console.error(
      'Erreur mise à jour objectif entreprise:',
      error
    )
    return null
  }

  return data || null
}

export async function supprimerObjectifEntreprise(id) {
  const { error } = await supabase
    .from('objectifs_entreprise')
    .delete()
    .eq('id', id)

  if (error) {
    console.error(
      'Erreur suppression objectif entreprise:',
      error
    )
    return false
  }

  return true
}

