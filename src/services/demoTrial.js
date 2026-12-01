import {
  sauvegarderIdee,
  modifierTop3AvecHistorique,
} from '../db.js'

export const DEMO_STORAGE_KEY =
  'hbplus_demo_result_v1'

let importEnCours = null

export function lireDemoLocal() {
  try {
    const raw =
      localStorage.getItem(
        DEMO_STORAGE_KEY
      )

    if (!raw) return null

    const data =
      JSON.parse(raw)

    if (
      !data ||
      !Array.isArray(data.idees)
    ) {
      return null
    }

    return data
  } catch (error) {
    console.error(
      '[HB+] Lecture démo locale :',
      error
    )

    return null
  }
}

export function sauvegarderDemoLocal({
  texte,
  idees,
  selectedIds,
}) {
  const payload = {
    version: 1,

    texte:
      String(texte || ''),

    idees:
      Array.isArray(idees)
        ? idees
        : [],

    selectedIds:
      Array.isArray(selectedIds)
        ? selectedIds
        : [],

    createdAt:
      new Date().toISOString(),
  }

  localStorage.setItem(
    DEMO_STORAGE_KEY,
    JSON.stringify(payload)
  )

  return payload
}

export async function importerDemoVersCompte(
  utilisateurId
) {
  if (!utilisateurId) {
    return null
  }

  if (importEnCours) {
    return importEnCours
  }

  importEnCours =
    (async () => {
      const demo =
        lireDemoLocal()

      if (!demo) {
        return null
      }

      const ids =
        new Map()

      for (
        const idea
        of demo.idees
      ) {
        if (
          !idea ||
          idea.keep === false ||
          !String(
            idea.texte || ''
          ).trim()
        ) {
          continue
        }

        const creee =
          await sauvegarderIdee({
            utilisateur_id:
              utilisateurId,

            texte:
              String(
                idea.texte || ''
              ).trim(),

            type:
              idea.type || 'Idée',

            sphere:
              idea.sphere || 'pro',

            clarte:
              Number(
                idea.clarte ?? 1
              ),

            validation_marche:
              Number(
                idea.validation_marche ??
                1
              ),

            ressources:
              Number(
                idea.ressources ?? 1
              ),

            plan_action:
              Number(
                idea.plan_action ?? 1
              ),

            urgence:
              Number(
                idea.urgence ?? 1
              ),

            score:
              Number(
                idea.score ?? 0
              ),

            est_top3: false,

            deadline:
              idea._brainDeadline ||
              idea._brainDate ||
              idea.deadline ||
              null,

            statut:
              'Active',

            traite:
              false,

            archive:
              false,

            date_creation:
              new Date()
                .toISOString()
                .slice(0, 10),
          })

        const ligne =
          Array.isArray(creee)
            ? creee[0]
            : creee

        if (
          ligne?.id != null &&
          idea?.id != null
        ) {
          ids.set(
            String(idea.id),
            ligne.id
          )
        }
      }

      const top3Ids =
        demo.selectedIds
          .map((id) =>
            ids.get(
              String(id)
            )
          )
          .filter(Boolean)
          .slice(0, 3)

      if (top3Ids.length) {
        await modifierTop3AvecHistorique(
          utilisateurId,
          top3Ids,
          {
            origine:
              'demo_anonyme',

            raison_entree:
              'Priorité conservée depuis la démo HB+.',

            raison_sortie:
              'Import de la démo HB+.',
          }
        )

        window.dispatchEvent(
          new CustomEvent(
            'hb:top3-updated'
          )
        )
      }

      localStorage.removeItem(
        DEMO_STORAGE_KEY
      )

      localStorage.removeItem(
        'hbplus_decharge_session'
      )

      return {
        imported: true,
        count: ids.size,
      }
    })()

  try {
    return await importEnCours
  } finally {
    importEnCours = null
  }
}
