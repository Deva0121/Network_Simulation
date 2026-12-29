import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
// One self-contained index.html: opens with a double-click and hosts anywhere.
export default defineConfig(({ mode }) => {
  // The page is public, so a secret key must never be built into it.
  const key = loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_KEY ?? ''
  if (key.startsWith('sb_secret_') || /service_role/.test(atob((key.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/')))) throw new Error('VITE_SUPABASE_KEY holds a secret key. Use the publishable key instead, and replace the secret key in Supabase if it was shared.')
  return { base: './', plugins: [react(), viteSingleFile()], build: { chunkSizeWarningLimit: 4000 } }
})
