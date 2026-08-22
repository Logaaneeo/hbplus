// ⚠️ Fichier hérité · conservé uniquement pour compatibilité d'import.
// Il ré-exporte le client unique pour éviter d'avoir DEUX instances GoTrue
// qui se battent pour le refresh token (cause du retour intempestif au morning).
export { supabase } from './supabase/client.js'