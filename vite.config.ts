import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
const PREFIX = ['VITE_', 'NEXT_PUBLIC_SUPABASE_']
/** True for keys that give full access to the database. */
const secret = (v: string) => v.startsWith('sb_secret_') || /service_role/.test(Buffer.from(v.split('.')[1] ?? '', 'base64url').toString())
// One self-contained index.html: opens with a double-click and hosts anywhere.
export default defineConfig(({ mode }) => {
  // Tests must give the same result on every computer, so they never read .env.
  if (mode === 'test') return { envDir: 'tests', plugins: [react()] }
  const env = loadEnv(mode, process.cwd(), PREFIX), names = Object.keys(env)
  // The page is public, so a secret key must never be built into it.
  const bad = names.find(n => secret(env[n].trim()))
  if (bad) throw new Error(`${bad} holds a secret key. Use the publishable key instead, and replace the secret key in Supabase if it was shared.`)
  const on = names.some(n => /SUPABASE_URL$/.test(n) && env[n]) && names.some(n => /SUPABASE_(PUBLISHABLE_)?KEY$/.test(n) && env[n])
  console.log(on ? '\nAccounts: connected. People must sign in.\n' : '\nAccounts: NOT connected. No Supabase address and key were found in .env, next to package.json. See setup/README.md.\n')
  return { base: './', envPrefix: PREFIX, plugins: [react(), viteSingleFile()], build: { chunkSizeWarningLimit: 4000 } }
})
