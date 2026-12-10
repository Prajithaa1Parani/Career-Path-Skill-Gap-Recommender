import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // NEXT_PUBLIC_ is the prefix the Vercel Supabase integration uses for
  // its public (browser-safe) values, so they are picked up automatically
  envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
})
