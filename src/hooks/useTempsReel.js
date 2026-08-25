import { useEffect, useRef } from 'react'
import { supabase } from '../services/supabase/client.js'

const TABLES_PAR_DEFAUT = [
  'idees',
  'idees_projets',
  'projets',
  'etapes_projet',
  'evenements',
  'contextes_de_vie',
  'decisions',
  'top3_journalier',
]

export function useTempsReel(
  utilisateurId,
  surChangement,
  tables = TABLES_PAR_DEFAUT
) {
  const callbackRef = useRef(surChangement)

  useEffect(() => {
    callbackRef.current = surChangement
  }, [surChangement])

  const tablesKey = JSON.stringify(tables)

  useEffect(() => {
    if (!utilisateurId || !supabase) return undefined

    const tablesActives = JSON.parse(tablesKey)
    const timers = {}

    function regrouper(table) {
      window.clearTimeout(timers[table])

      timers[table] = window.setTimeout(() => {
        callbackRef.current?.(table)
      }, 250)
    }

    const canal = supabase.channel(`hbplus-${utilisateurId}-${Date.now()}`)

    tablesActives.forEach((table) => {
      // idees_projets ne contient pas forcément utilisateur_id.
      // On l'écoute globalement et on recharge les données utilisateur ensuite.
      const config = {
        event: '*',
        schema: 'public',
        table,
      }

      if (table !== 'idees_projets') {
        config.filter = `utilisateur_id=eq.${utilisateurId}`
      }

      canal.on(
        'postgres_changes',
        config,
        () => regrouper(table)
      )
    })

    canal.subscribe((statut) => {
      if (statut === 'CHANNEL_ERROR' || statut === 'TIMED_OUT') {
        console.warn('[HB+] Temps réel interrompu :', statut)
      }
    })

    return () => {
      Object.values(timers).forEach((timer) =>
        window.clearTimeout(timer)
      )

      supabase.removeChannel(canal)
    }
  }, [utilisateurId, tablesKey])
}
