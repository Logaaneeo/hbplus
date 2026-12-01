import { supabase } from './supabase/client.js'


export async function consommerDechargeEssai() {
  const {
    data,
    error,
  } =
    await supabase.rpc(
      'consume_trial_decharge'
    )

  if (error) {
    console.error(
      '[HB+] Limite Décharge essai :',
      error
    )

    return false
  }

  return data === true
}
