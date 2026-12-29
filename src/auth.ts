import { useSyncExternalStore } from 'react'
import { mem } from './store'

/** Accounts and approval, over Supabase's web API. The database decides who is approved. This file only asks. */
/** Supabase shows different names for each framework, so accept the usual ones. */
export function settings(e: Record<string, unknown>) {
  const pick = (...names: string[]) => names.map(n => String(e[n] ?? '').trim()).find(Boolean) ?? ''
  return { url: pick('VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/(rest|auth)\/v1\/?$/, '').replace(/\/+$/, ''), key: pick('VITE_SUPABASE_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY') }
}
const { url: URL_, key: KEY } = settings(import.meta.env)
export const connected = /^https?:\/\//.test(URL_) && KEY.length > 0
export type Status = 'pending' | 'approved' | 'rejected'
export interface Profile { id: string; email: string; full_name: string; reason: string; status: Status; is_admin: boolean; created_at: string; decided_at: string | null }
interface Tokens { access: string; refresh: string; exp: number }
/** boot: checking. out: signed out. in: signed in, see profile. reset: choosing a new password. down: service not reachable. */
export type Phase = 'boot' | 'out' | 'in' | 'reset' | 'down'

export class AuthError extends Error { constructor(m: string, public code = '', public status = 0) { super(m) } }
const SAY: Record<string, string> = {
  invalid_credentials: 'The email address or password is not right.', email_not_confirmed: 'Confirm your email address first. Look for our message in your inbox.', user_already_exists: 'There is already an account with this address. Sign in instead.', email_exists: 'There is already an account with this address. Sign in instead.',
  weak_password: 'Choose a stronger password. Longer is better than complicated.', same_password: 'Choose a password you have not used here before.', signup_disabled: 'New registrations are closed.', email_address_invalid: 'That email address was not accepted. Check it for typing errors.', email_address_not_authorized: 'The confirmation email could not be sent. Ask the person who runs this site to check its email settings.',
  over_email_send_rate_limit: 'Too many emails were sent in the last hour. Try again later.', over_request_rate_limit: 'Too many attempts. Wait a few minutes and try again.', user_banned: 'This account is blocked.', otp_expired: 'That link has expired or was already used. Ask for a new one.', session_expired: 'Your session has ended. Sign in again.',
}
export function explain(status: number, body: any): AuthError {
  const code = String(body?.error_code ?? body?.code ?? body?.error ?? '')
  return new AuthError(SAY[code] ?? (status === 429 ? SAY.over_request_rate_limit : status >= 500 ? 'The account service has a problem. Try again in a few minutes.' : body?.msg ?? body?.message ?? body?.error_description ?? 'Something went wrong. Try again.'), code, status)
}
/** Reads what an email link put after the # and nothing else. */
export function parseLink(hash: string): { tokens?: Tokens; type?: string; error?: string } | null {
  const q = new URLSearchParams(hash.replace(/^#/, '')), a = q.get('access_token'), r = q.get('refresh_token')
  if (a && r) return { tokens: { access: a, refresh: r, exp: Date.now() + (Number(q.get('expires_in')) || 3600) * 1000 }, type: q.get('type') ?? '' }
  return q.has('error') || q.has('error_code') ? { error: SAY[q.get('error_code') ?? ''] ?? 'That link did not work. Ask for a new one.' } : null
}

class Auth {
  phase: Phase = 'boot'; profile: Profile | null = null; note = ''; waiting = 0; v = 0
  /** Lets this copy open without accounts. Only possible while no account service is connected. */
  preview: boolean = !connected && mem.get<boolean>('preview', false)
  private t: Tokens | null = null; private subs = new Set<() => void>(); private busy: Promise<void> | null = null
  sub = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  private set(p: Partial<Auth>) { Object.assign(this, p); this.v++; this.subs.forEach(f => f()) }
  get allowed() { return this.preview || (this.phase === 'in' && this.profile?.status === 'approved') }

  private async call(path: string, o: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<any> {
    if (o.auth) await this.fresh()
    let r: Response
    try { r = await fetch(URL_ + path, { method: o.method ?? 'GET', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(o.auth && this.t ? { Authorization: 'Bearer ' + this.t.access } : {}) }, body: o.body === undefined ? undefined : JSON.stringify(o.body), signal: AbortSignal.timeout(15000) }) }
    catch { throw new AuthError('The account service cannot be reached. Check your internet connection.', 'offline') }
    const text = await r.text(); let j: any = null; try { j = text ? JSON.parse(text) : null } catch { /* not JSON */ }
    if (!r.ok) throw explain(r.status, j); return j
  }
  private keep(t: Tokens | null) { this.t = t; if (t) mem.set('session', t); else mem.del('session') }
  private take(j: any) { this.keep({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 }) }
  /** Renews the session shortly before it ends. Requests that arrive together share one renewal. */
  private async fresh() {
    if (!this.t) throw new AuthError(SAY.session_expired, 'session_expired', 401)
    if (this.t.exp - Date.now() > 60000) return
    this.busy ??= (async () => { const other = mem.get<Tokens | null>('session', null); if (other && other.exp - Date.now() > 60000) { this.t = other; return } this.take(await this.call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: this.t!.refresh } })) })().finally(() => { this.busy = null })
    await this.busy
  }

  async start() {
    if (!connected) return this.set({ phase: 'out' })
    const link = parseLink(location.hash)
    if (link) { history.replaceState(null, '', location.pathname + location.search + '#/'); if (link.error) this.note = link.error; if (link.tokens) { this.keep(link.tokens); if (link.type === 'recovery') return this.set({ phase: 'reset' }) } }
    else this.t = mem.get<Tokens | null>('session', null)
    if (!this.t) return this.set({ phase: 'out' })
    await this.check()
  }
  /** Asks the database for the current status. A lost connection never signs anyone out. */
  async check() {
    try {
      const me = JSON.parse(atob(this.t!.access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub as string
      const rows = await this.call(`/rest/v1/profiles?select=*&id=eq.${encodeURIComponent(me)}`, { auth: true }) as Profile[]
      if (!rows.length) throw new AuthError('This account no longer exists.', 'gone', 401)
      this.set({ phase: 'in', profile: rows[0] }); if (rows[0].is_admin && rows[0].status === 'approved') void this.people('pending').then(p => this.set({ waiting: p.length })).catch(() => {})
    } catch (e) {
      const x = e instanceof AuthError ? e : new AuthError(SAY.session_expired, 'session_expired', 401)
      if (x.code === 'offline' || x.status >= 500 || x.status === 429) { if (this.phase !== 'in') this.set({ phase: 'down', note: x.message }); return }
      if (x.status === 404) return this.set({ phase: 'down', note: 'The accounts database is not set up yet. Run setup/1-database.sql in Supabase.' })
      this.keep(null); this.set({ phase: 'out', profile: null, note: x.code === 'gone' ? x.message : SAY.session_expired })
    }
  }
  /** Web address that email links return to. A file opened from disk has none, so Supabase uses its Site URL. */
  private back() { return location.protocol.startsWith('http') ? '?redirect_to=' + encodeURIComponent(location.origin + location.pathname) : '' }
  async signIn(email: string, password: string) { this.take(await this.call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })); this.note = ''; await this.check() }
  /** Returns true when the person must confirm their address by email first. */
  async register(full_name: string, email: string, password: string, reason: string): Promise<boolean> {
    const j = await this.call('/auth/v1/signup' + this.back(), { method: 'POST', body: { email, password, data: { full_name, reason } } })
    if (!j?.access_token) return true
    this.take(j); this.note = ''; await this.check(); return false
  }
  async forgot(email: string) { await this.call('/auth/v1/recover' + this.back(), { method: 'POST', body: { email } }) }
  async newPassword(password: string) { await this.call('/auth/v1/user', { method: 'PUT', body: { password }, auth: true }); await this.check() }
  async signOut() { const t = this.t; try { if (t) await this.call('/auth/v1/logout?scope=local', { method: 'POST', auth: true }) } catch { /* the local session ends anyway */ } this.keep(null); this.set({ phase: 'out', profile: null, waiting: 0, note: '' }) }
  people(status: Status): Promise<Profile[]> { return this.call(`/rest/v1/profiles?select=*&status=eq.${status}&order=created_at.${status === 'pending' ? 'asc' : 'desc'}`, { auth: true }) }
  async decide(id: string, status: Status) { await this.call('/rest/v1/rpc/decide_access', { method: 'POST', body: { p_user: id, p_status: status }, auth: true }); const p = await this.people('pending'); this.set({ waiting: p.length }) }
  openPreview() { if (connected) return; mem.set('preview', true); this.set({ preview: true }) }
  closePreview() { mem.del('preview'); this.set({ preview: false }) }
}
export const auth = new Auth()
export const useAuth = () => { useSyncExternalStore(auth.sub, () => auth.v); return auth }
