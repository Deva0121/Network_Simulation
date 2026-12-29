import { useEffect, useId, useRef, useState } from 'react'
import { Profile, Status, auth, connected, useAuth } from '../auth'

const MIN = 10
/** The port from the lab panels. Its light shows the state of the account. */
function Port({ state }: { state: 'off' | 'wait' | 'no' }) { return <svg className={'bigport ' + state} viewBox="0 0 64 56" aria-hidden="true"><rect x="1" y="1" width="62" height="54" rx="3" className="frame" /><path d="M14 10h36v26h-8v7H22v-7h-8z" className="hole" />{state === 'wait' ? <><path d="M18 14h28v18h-7v7H25v-7h-7z" className="plug" /><path d="M32 39v17" className="cable" /></> : <path d="M20 12v7M24 12v7M28 12v7M32 12v7M36 12v7M40 12v7M44 12v7" className="pins" />}<circle cx="56" cy="8" r="3" className="led" /></svg> }
function Shell({ children }: { children: React.ReactNode }) {
  return <div className="gate"><section className="gatehead"><p className="brand"><svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true"><path d="M5 5h22v15h-5v6H10v-6H5z" /><path d="M10 5v7M14 5v7M18 5v7M22 5v7" /></svg>LabWire</p><h1>Learn networking by building networks.</h1><p>121 labs, 12 projects and 8 security scenarios in a network you can type into, cable and walk through. It costs nothing. New accounts are approved by hand.</p></section><main className="gateform">{children}</main></div>
}
/** Runs one request at a time and shows what went wrong. */
function useTask() { const [busy, setB] = useState(false), [err, setE] = useState(''), live = useRef(true); useEffect(() => { live.current = true; return () => { live.current = false } }, []); return { busy, err, setE, run: async (f: () => Promise<void>) => { if (busy) return; setB(true); setE(''); try { await f() } catch (e) { if (live.current) setE((e as Error).message) } finally { if (live.current) setB(false) } } } }
function Password({ label, value, set, fresh }: { label: string; value: string; set: (s: string) => void; fresh?: boolean }) {
  const [show, setShow] = useState(false), id = useId()
  return <div className="field"><label htmlFor={id}>{label}</label><span className="pw"><input id={id} aria-describedby={fresh ? id + 'h' : undefined} type={show ? 'text' : 'password'} required minLength={fresh ? MIN : undefined} maxLength={72} autoComplete={fresh ? 'new-password' : 'current-password'} value={value} onChange={e => set(e.target.value)} /><button type="button" aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button></span>{fresh && <small id={id + 'h'}>At least {MIN} characters. A few random words work well.</small>}</div>
}
const Err = ({ t }: { t: string }) => <p role="alert" className="formerr">{t}</p>

type Page = 'in' | 'up' | 'forgot' | 'sent' | 'mail'
function Out() {
  const a = useAuth(), [page, setPage] = useState<Page>(() => (/register/.test(location.hash) ? 'up' : 'in')), [f, setF] = useState({ name: '', email: '', pw: '', why: '' }), t = useTask(), head = useRef<HTMLHeadingElement>(null)
  const go = (p: Page) => { setPage(p); t.setE(''); auth.note = ''; setTimeout(() => head.current?.focus()) }, set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v }), email = f.email.trim().toLowerCase()
  const sub = (fn: () => Promise<void>) => (e: React.FormEvent) => { e.preventDefault(); if (!connected) return t.setE('This copy is not connected to an account service yet.'); void t.run(fn) }
  const mail = <label>Email address<input type="email" required maxLength={254} autoComplete="email" value={f.email} onChange={e => set('email')(e.target.value)} /></label>
  const title = (s: string) => <h2 ref={head} tabIndex={-1}>{s}</h2>
  return <Shell>
    {!connected && <div className="notice"><b>Accounts are not connected yet</b><p>Follow <code>setup/README.md</code> to connect them. Until then, nobody can register or sign in on this copy.</p><button onClick={() => auth.openPreview()}>Open LabWire without an account</button></div>}
    {a.note && page === 'in' && <p role="status" className="notice">{a.note}</p>}
    {page === 'in' && <form onSubmit={sub(() => auth.signIn(email, f.pw))}>{title('Sign in')}{mail}<Password label="Password" value={f.pw} set={set('pw')} />{t.err && <Err t={t.err} />}<button className="primary" disabled={t.busy}>{t.busy ? 'Signing in…' : 'Sign in'}</button><p className="alt"><button type="button" onClick={() => go('forgot')}>Forgot password</button><button type="button" onClick={() => go('up')}>Register</button></p></form>}
    {page === 'up' && <form onSubmit={sub(async () => { if (await auth.register(f.name.trim(), email, f.pw, f.why.trim())) go('mail') })}>{title('Register')}<p>An administrator looks at each request. You can use the labs once yours is approved.</p><label>Your name<input required maxLength={80} autoComplete="name" value={f.name} onChange={e => set('name')(e.target.value)} /></label>{mail}<Password label="Password" value={f.pw} set={set('pw')} fresh /><label>Why would you like access? (optional)<textarea rows={3} maxLength={300} value={f.why} onChange={e => set('why')(e.target.value)} /></label>{t.err && <Err t={t.err} />}<button className="primary" disabled={t.busy}>{t.busy ? 'Sending request…' : 'Request access'}</button><p className="alt"><button type="button" onClick={() => go('in')}>I already have an account</button></p></form>}
    {page === 'forgot' && <form onSubmit={sub(async () => { await auth.forgot(email); go('sent') })}>{title('Reset your password')}<p>We send a link to your email address.</p>{mail}{t.err && <Err t={t.err} />}<button className="primary" disabled={t.busy}>{t.busy ? 'Sending…' : 'Send link'}</button><p className="alt"><button type="button" onClick={() => go('in')}>Back to sign in</button></p></form>}
    {(page === 'sent' || page === 'mail') && <div>{title('Check your email')}<p>{page === 'sent' ? `If ${email} has an account, a link to choose a new password is on its way.` : `We sent a message to ${email}. Open the link in it to confirm your address, then sign in here. If you already have an account, you will not get a message.`}</p><button className="primary" onClick={() => go('in')}>Go to sign in</button></div>}
  </Shell>
}
function Waiting({ p }: { p: Profile }) {
  const t = useTask(), no = p.status === 'rejected'
  useEffect(() => { const i = setInterval(() => { if (!document.hidden) void auth.check() }, 30000); return () => clearInterval(i) }, [])
  return <Shell><div className="waiting"><Port state={no ? 'no' : 'wait'} /><h2>{no ? 'Your request was not approved' : 'Waiting for approval'}</h2><p>{no ? 'An administrator turned this request down, or ended your access. If you think that is a mistake, contact the person who told you about LabWire.' : `Thanks, ${p.full_name || p.email}. An administrator will look at your request. This page opens LabWire by itself once you are approved, or you can come back and sign in later.`}</p><p className="muted">Signed in as {p.email}</p><div className="row">{!no && <button className="primary" disabled={t.busy} onClick={() => t.run(() => auth.check())}>{t.busy ? 'Checking…' : 'Check again'}</button>}<button onClick={() => auth.signOut()}>Sign out</button></div></div></Shell>
}
function NewPassword() { const [pw, set] = useState(''), t = useTask(); return <Shell><form onSubmit={e => { e.preventDefault(); void t.run(() => auth.newPassword(pw)) }}><h2>Choose a new password</h2><Password label="New password" value={pw} set={set} fresh />{t.err && <Err t={t.err} />}<button className="primary" disabled={t.busy}>{t.busy ? 'Saving…' : 'Save password'}</button><p className="alt"><button type="button" onClick={() => auth.signOut()}>Cancel</button></p></form></Shell> }
/** Shows the app only to approved people. */
export function Gate({ children }: { children: React.ReactNode }) {
  const a = useAuth(), t = useTask()
  useEffect(() => { void auth.start(); const f = () => { if (!document.hidden && auth.phase === 'in') void auth.check() }; document.addEventListener('visibilitychange', f); const i = setInterval(f, 600000); return () => { document.removeEventListener('visibilitychange', f); clearInterval(i) } }, [])
  if (a.allowed) return children
  if (a.phase === 'boot') return <Shell><p role="status">Checking your account…</p></Shell>
  if (a.phase === 'reset') return <NewPassword />
  if (a.phase === 'down') return <Shell><h2>Your account could not be checked</h2><p role="status">{a.note}</p><div className="row"><button className="primary" disabled={t.busy} onClick={() => t.run(() => auth.check())}>{t.busy ? 'Trying…' : 'Try again'}</button><button onClick={() => auth.signOut()}>Sign out</button></div></Shell>
  return a.phase === 'in' && a.profile ? <Waiting p={a.profile} /> : <Out />
}
export function AccountMenu() {
  const a = useAuth()
  if (a.preview) return <button onClick={() => auth.closePreview()}>Sign-in page</button>
  if (!a.profile) return null
  return <>{a.profile.is_admin && <a className="appr" href="#/approvals" aria-current={location.hash === '#/approvals' ? 'page' : undefined}>Approvals{a.waiting > 0 && <b>{a.waiting}<span className="sr"> waiting</span></b>}</a>}<details className="menu once acct"><summary>{a.profile.full_name || a.profile.email}</summary><div><p>{a.profile.email}</p><button onClick={() => auth.signOut()}>Sign out</button></div></details></>
}
const day = (s: string) => new Date(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
export function Approvals() {
  const a = useAuth(), [tab, setTab] = useState<Status>('pending'), [list, setList] = useState<Profile[] | null>(null), [q, setQ] = useState(''), [said, setSaid] = useState(''), t = useTask(), want = useRef(tab)
  const load = async (s: Status) => { want.current = s; const p = await auth.people(s); if (want.current === s) setList(p) }
  useEffect(() => { setList(null); void t.run(() => load(tab)) }, [tab]) // eslint-disable-line
  if (!a.profile?.is_admin) return <main className="page"><h1>Approvals</h1><p>Only an administrator can see this page.</p></main>
  const act = (p: Profile, s: Status, word: string) => t.run(async () => { setSaid(''); await auth.decide(p.id, s); setSaid(`${p.full_name || p.email} ${word}.`); await load(tab) })
  const show = (list ?? []).filter(p => (p.full_name + ' ' + p.email + ' ' + p.reason).toLowerCase().includes(q.trim().toLowerCase()))
  return <main className="page wide"><h1>Approvals</h1><p className="lead">Decide who can use LabWire. A change takes effect the next time that person's page checks in, within 10 minutes.</p>
    <nav className="subnav" aria-label="Requests">{([['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Turned down']] as [Status, string][]).map(([k, l]) => <button key={k} aria-current={k === tab ? 'page' : undefined} onClick={() => { setSaid(''); setTab(k) }}>{l}{k === 'pending' && a.waiting > 0 ? ` (${a.waiting})` : ''}</button>)}</nav>
    <div className="filters"><label>Search<input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Name or email" /></label><button disabled={t.busy} onClick={() => t.run(() => load(tab))}>Refresh</button></div>
    <p role="status">{said}</p>{t.err && <Err t={t.err} />}
    {list === null ? !t.err && <p>Loading…</p> : show.length ? <ul className="people">{show.map(p => <li key={p.id}><div><b>{p.full_name || 'No name given'}</b><span>{p.email}</span><small>{tab === 'pending' ? `Asked on ${day(p.created_at)}` : p.decided_at ? `Decided on ${day(p.decided_at)}` : ''}</small>{p.reason && <p>{p.reason}</p>}</div>
      {p.is_admin ? <em>Administrator</em> : <div className="row">{tab !== 'approved' && <button className="primary" disabled={t.busy} onClick={() => act(p, 'approved', 'can now use LabWire')} aria-label={`Approve ${p.email}`}>Approve</button>}{tab !== 'rejected' && <button className="danger" disabled={t.busy} onClick={() => act(p, 'rejected', tab === 'approved' ? 'no longer has access' : 'was turned down')} aria-label={`${tab === 'approved' ? 'End access for' : 'Turn down'} ${p.email}`}>{tab === 'approved' ? 'End access' : 'Turn down'}</button>}</div>}</li>)}</ul> : <p>{q ? 'Nobody matches this search.' : tab === 'pending' ? 'Nobody is waiting.' : tab === 'approved' ? 'Nobody is approved yet.' : 'Nobody was turned down.'}</p>}</main>
}
