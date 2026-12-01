import { supabase } from './client.js'

export async function connecter(email, motDePasse) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: motDePasse,
  })
  if (error) throw error
  return data.user
}

export async function inscrire(email, motDePasse, prenom, nom) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password: motDePasse,
    options: { data: { prenom, nom } },
  })
  if (error) throw error
  return data.user
}

export async function deconnecter() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

export async function getUtilisateur() {
  const { data: { user } } = await supabase.auth.getUser()
  return user
}
// Pose le flag "onboarding vu" dans le user_metadata Supabase.
// Suit l'utilisateur sur tous ses appareils (contrairement à localStorage).
export async function marquerOnboardingVu() {
  const { data, error } = await supabase.auth.updateUser({
    data: { onboarding_vu: true },
  })
  if (error) console.error('Erreur flag onboarding:', error)
  return data?.user ?? null
}
export function ecouterAuth(callback) {
  // On retourne la subscription pour que le Router puisse se désabonner
  // (sinon, fuite + double listener en StrictMode).
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback(session?.user ?? null, event)
  })
  return data
}
// Enregistre les données structurantes collectées pendant l'onboarding.
// On les garde dans user_metadata pour qu'elles suivent la session et puissent
// nourrir ensuite le contexte envoyé à l'IA sans imposer une migration SQL.
export async function enregistrerProfilOnboarding(metadata) {
  const { data, error } = await supabase.auth.updateUser({ data: metadata })
  if (error) {
    console.error('Erreur profil onboarding:', error)
    return null
  }
  return data?.user ?? null
}



export async function connecterAnonymement() {
  const {
    data,
    error,
  } =
    await supabase.auth
      .signInAnonymously({
        options: {
          data: {
            hb_demo: true,
          },
        },
      })

  if (error) {
    throw error
  }

  return data.user
}


export async function commencerConversionDemo({
  email,
  prenom,
  nom,
}) {
  const {
    data,
    error,
  } =
    await supabase.auth.updateUser({
      email,

      data: {
        prenom,
        nom,
        demo_conversion_pending: true,
      },
    })

  if (error) {
    throw error
  }

  return data?.user ?? null
}


export async function finaliserConversionDemo(
  password
) {
  const {
    data,
    error,
  } =
    await supabase.auth.updateUser({
      password,

      data: {
        demo_conversion_pending: false,
      },
    })

  if (error) {
    throw error
  }

  return data?.user ?? null
}
