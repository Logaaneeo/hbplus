import { supabase } from './supabase/client.js'


/**
 * Retourne les projets HB+ rattachés à une opportunité CRM.
 *
 * La RLS Supabase reste la première barrière d'isolation.
 * utilisateurId est également appliqué explicitement pour
 * préserver le contrat d'ownership au niveau applicatif.
 */
export async function getCRMOpportunityProjects(
  utilisateurId,
  opportunityId
) {
  if (!utilisateurId || opportunityId == null) {
    return []
  }

  const {
    data,
    error,
  } = await supabase
    .from('projets')
    .select('*')
    .eq('utilisateur_id', utilisateurId)
    .eq(
      'crm_opportunite_id',
      opportunityId
    )
    .order('created_at', {
      ascending: false,
    })

  if (error) {
    console.error(
      '[HB+] Chargement projets du dossier CRM :',
      error
    )

    throw error
  }

  return data || []
}


/**
 * Retourne les projets disponibles pour association à un dossier CRM.
 *
 * V1 :
 * - projets de l'utilisatrice ;
 * - non archivés ;
 * - sans opportunité CRM actuellement associée.
 */
export async function getAvailableProjectsForCRM(
  utilisateurId
) {
  if (!utilisateurId) {
    return []
  }

  const {
    data,
    error,
  } = await supabase
    .from('projets')
    .select('*')
    .eq('utilisateur_id', utilisateurId)
    .eq('archive', false)
    .is('crm_opportunite_id', null)
    .order('created_at', {
      ascending: false,
    })

  if (error) {
    console.error(
      '[HB+] Chargement projets disponibles pour CRM :',
      error
    )

    throw error
  }

  return data || []
}


/**
 * Lie un projet existant à une opportunité CRM.
 *
 * La FK composite PostgreSQL garantit en plus que le projet
 * et l'opportunité appartiennent à la même utilisatrice.
 */
export async function linkProjectToCRMOpportunity({
  utilisateurId,
  projectId,
  opportunityId,
}) {
  if (
    !utilisateurId ||
    projectId == null ||
    opportunityId == null
  ) {
    throw new Error(
      'Utilisateur, projet ou opportunité manquant.'
    )
  }

  const {
    data,
    error,
  } = await supabase.rpc(
    'link_crm_project_to_opportunity',
    {
      p_project_id: projectId,
      p_opportunity_id: opportunityId,
    }
  )

  if (error) {
    console.error(
      '[HB+] Liaison Projet ↔ CRM impossible :',
      error
    )

    throw error
  }

  if (!data) {
    throw new Error(
      'Aucune réponse reçue lors de l’association du projet.'
    )
  }

  /*
   * Replay / double clic :
   * la RPC répond already_linked sans recréer
   * d'événement d'historique.
   */
  if (
    data.applied === false &&
    data.reason !== 'already_linked'
  ) {
    throw new Error(
      'Le projet n’a pas pu être associé au dossier commercial.'
    )
  }

  if (!data.project?.id) {
    throw new Error(
      'Le projet associé n’a pas été retourné par le serveur.'
    )
  }

  return data.project
}


/**
 * Détache un projet d'une opportunité CRM.
 *
 * On vérifie explicitement :
 * - propriétaire ;
 * - projet ;
 * - opportunité actuelle.
 *
 * Cela évite de détacher un projet qui aurait entre-temps
 * été lié à un autre dossier.
 */
export async function unlinkProjectFromCRMOpportunity({
  utilisateurId,
  projectId,
  opportunityId,
}) {
  if (
    !utilisateurId ||
    projectId == null ||
    opportunityId == null
  ) {
    throw new Error(
      'Utilisateur, projet ou opportunité manquant.'
    )
  }

  const {
    data,
    error,
  } = await supabase.rpc(
    'unlink_crm_project_from_opportunity',
    {
      p_project_id: projectId,
      p_opportunity_id: opportunityId,
    }
  )

  if (error) {
    console.error(
      '[HB+] Détachement Projet ↔ CRM impossible :',
      error
    )

    throw error
  }

  if (!data) {
    throw new Error(
      'Aucune réponse reçue lors du détachement du projet.'
    )
  }

  /*
   * Replay :
   * already_unlinked est un résultat valide et
   * ne produit aucun faux historique.
   */
  if (
    data.applied === false &&
    data.reason !== 'already_unlinked'
  ) {
    throw new Error(
      'Le projet n’a pas pu être détaché du dossier commercial.'
    )
  }

  if (!data.project?.id) {
    throw new Error(
      'Le projet détaché n’a pas été retourné par le serveur.'
    )
  }

  return data.project
}


/**
 * Crée atomiquement un projet HB+ depuis une opportunité CRM.
 *
 * Le serveur :
 * - vérifie l'ownership ;
 * - évite les doublons ;
 * - crée directement crm_opportunite_id ;
 * - écrit l'historique CRM dans la même transaction.
 */
export async function createCRMClientProject({
  opportunityId,
}) {
  if (opportunityId == null) {
    throw new Error(
      'Opportunité manquante pour créer le projet client.'
    )
  }

  const {
    data,
    error,
  } = await supabase.rpc(
    'create_crm_client_project',
    {
      p_opportunity_id: opportunityId,
    }
  )

  if (error) {
    console.error(
      '[HB+] Création Projet client impossible :',
      error
    )

    throw error
  }

  if (!data?.project?.id) {
    throw new Error(
      'Le projet client créé n’a pas été retourné par le serveur.'
    )
  }

  return {
    project: data.project,
    applied: data.applied === true,
    reason: data.reason || null,
  }
}
