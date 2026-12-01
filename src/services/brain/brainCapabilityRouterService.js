import { supabase } from '../supabase/client.js'

import {
  listBrainReadCapabilities,
} from './brainCapabilityRegistry.js'


function requiresCommercialContactContext(
  question = ''
) {
  const value =
    String(question || '')
      .trim()
      .toLocaleLowerCase('fr-FR')

  if (!value) return false

  const contactFieldSignals = [
    /(?:adresse\s+)?e-?mail/,
    /(?:numéro\s+de\s+)?téléphone/,
    /(?:numero\s+de\s+)?telephone/,
    /\bportable\b/,
    /\bprénom\b/,
    /\bprenom\b/,
    /\bnom\b/,
    /\bnotes?\b/,
  ]

  return contactFieldSignals.some(
    pattern => pattern.test(value)
  )
}


export async function routerBrainCapabilities({
  question,
  historique = [],
} = {}) {
  const texte =
    String(question || '').trim()

  if (!texte) {
    return []
  }

  const allowed =
    new Set(
      listBrainReadCapabilities()
    )

  try {
    const {
      data,
      error,
    } =
      await supabase.functions.invoke(
        'brain',
        {
          body: {
            mode: 'capabilities',
            question: texte,

            historique:
              (historique || [])
                .slice(-6)
                .map(item => ({
                  role:
                    item.role === 'brain'
                      ? 'assistant'
                      : 'user',

                  texte:
                    String(
                      item.texte || ''
                    ).slice(0, 1200),
                })),
          },
        }
      )

    if (error) {
      console.error(
        '[HB+] Routeur capacités Brain indisponible :',
        error
      )

      return null
    }

    const resultat =
      data?.data || data

    if (
      !resultat ||
      !Array.isArray(resultat.domains)
    ) {
      console.warn(
        '[HB+] Réponse routeur capacités invalide :',
        resultat
      )

      return null
    }

    const domains =
      [...new Set(
        resultat.domains
          .map(domain =>
            String(domain || '').trim()
          )
          .filter(domain =>
            allowed.has(domain)
          )
      )]

    if (
      requiresCommercialContactContext(texte) &&
      allowed.has('commercial') &&
      !domains.includes('commercial')
    ) {
      domains.push('commercial')

      console.info(
        '[HB+] Safety net capability : commercial ajouté pour une donnée de contact CRM.'
      )
    }

    return domains
  } catch (error) {
    console.error(
      '[HB+] Erreur routeur capacités Brain :',
      error
    )

    return null
  }
}
