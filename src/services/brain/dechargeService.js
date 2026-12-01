import { supabase } from '../supabase/client.js'
import { dateLocaleKey } from '../../utils/dateLocal.js'
import { construireContexteCommercialDecharge } from '../commercialIntelligenceService.js'

function construireContexteTempsLocalDecharge() {
  const maintenant =
    new Date()

  const timezone =
    Intl.DateTimeFormat()
      .resolvedOptions()
      .timeZone || null

  const calendrier = []

  /*
   * Ce calendrier donne à Brain des repères locaux déterministes
   * pour résoudre "demain", "vendredi", etc.
   */
  for (let offset = 0; offset < 14; offset += 1) {
    const date =
      new Date(
        maintenant.getFullYear(),
        maintenant.getMonth(),
        maintenant.getDate() + offset
      )

    const yyyy =
      String(date.getFullYear())

    const mm =
      String(
        date.getMonth() + 1
      ).padStart(2, '0')

    const dd =
      String(
        date.getDate()
      ).padStart(2, '0')

    calendrier.push({
      date:
        `${yyyy}-${mm}-${dd}`,

      libelle:
        date.toLocaleDateString(
          'fr-FR',
          {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }
        ),
    })
  }

  return {
    timezone,

    maintenantLocal:
      maintenant.toLocaleString(
        'fr-FR',
        {
          dateStyle: 'full',
          timeStyle: 'long',
        }
      ),

    calendrier,
  }
}

export async function analyserDechargeAvecBrain({
  texte,
  sphereActive = 'pro',
  projets = [],
}) {
  if (!texte?.trim()) return null

  try {
    const contexteTemps =
      construireContexteTempsLocalDecharge()

    const contexteCommercial =
      sphereActive === 'perso'
        ? {
            contacts: [],
            relations: [],
            opportunites: [],
          }
        : await construireContexteCommercialDecharge()

    const { data, error } =
      await supabase.functions.invoke(
        'brain',
        {
          body: {
            mode: 'decharge',
            texte,
            contexte: {
              aujourdHui:
                dateLocaleKey(),

              aujourdhui:
                dateLocaleKey(),

              /*
               * Contrat temporel local transmis à Brain.
               *
               * Le fuseau provient du navigateur de l'utilisatrice :
               * il ne doit jamais être codé en dur.
               */
              timezone:
                contexteTemps.timezone,

              maintenantLocal:
                contexteTemps.maintenantLocal,

              calendrierLocal:
                contexteTemps.calendrier,

              sphereActive:
                sphereActive === 'perso'
                  ? 'perso'
                  : 'pro',

              /*
               * Projets actifs disponibles pour contextualiser
               * les pensées de la Décharge.
               *
               * Brain ne reçoit que les informations nécessaires
               * à une suggestion de rattachement.
               */
              projets:
                Array.isArray(projets)
                  ? projets
                  : [],

              /*
               * Contexte commercial compact.
               *
               * Brain peut reconnaître un contact ou une relation
               * existante mais ne crée et ne modifie rien ici.
               */
              commercial:
                contexteCommercial,
            },
          },
        }
      )

    if (error) {
      console.error(
        '[HB+] Brain Décharge indisponible :',
        error
      )

      try {
        if (error.context) {
          const details =
            await error.context.json()

          console.error(
            '[HB+] Réponse exacte Brain Décharge :',
            details
          )
        }
      } catch {
        /* Réponse d'erreur non lisible - on conserve le fallback prévu. */
      }

      return null
    }

    const resultat =
      data?.data || data

    if (
      !Array.isArray(resultat?.elements)
    ) {
      console.warn(
        '[HB+] Brain Décharge : format inattendu',
        resultat
      )

      return null
    }
    return resultat.elements

  } catch (error) {
    console.error(
      '[HB+] Brain Décharge erreur :',
      error
    )

    return null
  }
}
