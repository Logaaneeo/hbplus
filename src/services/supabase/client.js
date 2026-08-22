import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('HB+ : variables Supabase manquantes · vérifie ton .env.local')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
