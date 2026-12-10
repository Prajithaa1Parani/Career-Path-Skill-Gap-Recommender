import { createClient } from '@supabase/supabase-js'

// SUPABASE CONNECTION
// The Vercel Supabase integration adds NEXT_PUBLIC_SUPABASE_* variables;
// vite.config.js exposes that prefix too, so no values are copied by hand.
// These two values are public by design: Row Level Security in the
// database (supabase/schema.sql) is what keeps each user's data private.
const url =
  import.meta.env.VITE_SUPABASE_URL ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_URL

const key =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

// When Supabase is not set up the app still works, just without login
export const supabase = url && key ? createClient(url, key) : null

export const RESUME_BUCKET = 'resumes'
