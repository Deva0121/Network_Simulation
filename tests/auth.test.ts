import { expect, it } from 'vitest'
import { auth, connected, explain, parseLink, settings } from '../src/auth'

it('explains errors in plain words', () => {
  expect(explain(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }).message).toMatch(/not right/)
  expect(explain(422, { error_code: 'user_already_exists' }).message).toMatch(/already an account/)
  expect(explain(429, null).message).toMatch(/Too many/)
  expect(explain(503, null).message).toMatch(/account service/)
  expect(explain(400, null).message).toMatch(/went wrong/)
})
it('reads email links and leaves page addresses alone', () => {
  const l = parseLink('#access_token=a&refresh_token=b&expires_in=60&type=recovery')
  expect(l?.tokens?.access).toBe('a'); expect(l?.type).toBe('recovery')
  expect(parseLink('#error=access_denied&error_code=otp_expired')?.error).toMatch(/expired/)
  expect(parseLink('#/lab/trunk')).toBeNull(); expect(parseLink('#access_token=a')).toBeNull(); expect(parseLink('')).toBeNull()
})
it('accepts the names Supabase shows for each framework', () => {
  const want = { url: 'https://x.supabase.co', key: 'k' }
  expect(settings({ VITE_SUPABASE_URL: 'https://x.supabase.co/', VITE_SUPABASE_KEY: ' k ' })).toEqual(want)
  expect(settings({ VITE_SUPABASE_URL: 'https://x.supabase.co/rest/v1/', VITE_SUPABASE_PUBLISHABLE_KEY: 'k' })).toEqual(want)
  expect(settings({ NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k' })).toEqual(want)
  expect(settings({})).toEqual({ url: '', key: '' })
})
it('starts locked', () => { expect(connected).toBe(false); expect(auth.allowed).toBe(false) })
it('lets in only approved accounts', () => {
  for (const [status, ok] of [['pending', false], ['rejected', false], ['approved', true]] as const) { auth.phase = 'in'; auth.profile = { id: '1', email: 'a@example.com', full_name: '', reason: '', status, is_admin: true, created_at: '', decided_at: null }; expect(auth.allowed).toBe(ok) }
  auth.phase = 'down'; expect(auth.allowed).toBe(false); auth.phase = 'reset'; expect(auth.allowed).toBe(false)
})
