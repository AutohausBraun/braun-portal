import { createClient } from '@supabase/supabase-js'

// Supabase wird im Browser nur für die Anmeldung benutzt. Alle Daten kommen über /api.
export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY)
