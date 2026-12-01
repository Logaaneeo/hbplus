import { supabase } from './supabase/client.js'


export async function consommerDechargeDemoAnonyme() {
  const {
    data,
    error,
  } = await supabase.rpc(
    'consume_anonymous_demo_decharge'
  )

  if (error) {
    console.error(
      '[HB+] Compteur Décharge démo :',
      error
    )

    throw error
  }

  return data === true
}
