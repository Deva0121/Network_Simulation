import { Component, useEffect, useRef, useState } from 'react'
import { ALL, LABS, MODULES, PROJECTS, SECURITY, byId } from '../content'
import { Lab, solve } from '../content/build'
import { Building, Net, Proto, SERVICE_PORTS, short } from '../engine/net'
import { mem, store, useStore } from '../store'
import { Scene3D } from '../scene/Scene3D'
import { Canvas2D, Tool } from './Canvas2D'
import { Dock } from './Dock'
import { Guide, LabNav } from './Guide'
import { Palette } from './Palette'
import { MyGuide, Projects, getMine } from './Projects'
import { Resources } from './Resources'
import { AccountMenu, Approvals } from './Auth'

const useHash = () => { const [h, s] = useState(location.hash); useEffect(() => { const f = () => s(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, []); return h.replace(/^#\/?/, '').split('/') }
const solved = (l: Lab) => { const { n } = solve(l); for (const d of n.devices) d.logs = []; return n }
class Guard extends Component<{ children: React.ReactNode }, { e: Error | null }> { state = { e: null as Error | null }; static getDerivedStateFromError(e: Error) { return { e } } render() { return this.state.e ? <main className="page"><h1>Something broke on this page</h1><p>{this.state.e.message}</p><p>Your progress is saved. If this lab keeps failing, reset it.</p><p><button onClick={() => { store.reset(); this.setState({ e: null }) }}>Reset this network</button> <button onClick={() => location.reload()}>Reload the page</button></p></main> : this.props.children } }

/** Labs are shown as a patch panel. A finished lab has a cable plugged into its port. */
const BOOT: Record<string, string> = { Switching: '#3B82C4', Routing: '#D9822B', 'Access lists': '#C2506A', IPv6: '#8A6FD1', Services: '#2A9D8F', Troubleshooting: '#B0579F', Security: '#D8483C', Projects: '#F4C20D' }
function Panel({ name, labs, first = 1, about, all = labs }: { name: string; labs: Lab[]; first?: number; about?: string; all?: Lab[] }) {
  const { done } = useStore(), n = all.filter(l => done[l.id]).length
  return <section className="panel" aria-label={name}><header><h2>{name}</h2><p>{n} of {all.length} done{about && `. ${about}`}</p></header><ol start={first}>{labs.map((l, i) => <li key={l.id}><a href={'#/lab/' + l.id} className={done[l.id] ? 'done' : ''} style={{ '--boot': BOOT[l.topic] } as React.CSSProperties}>
    <svg viewBox="0 0 64 56" aria-hidden="true"><rect x="1" y="1" width="62" height="54" rx="3" className="frame" /><path d="M14 10h36v26h-8v7H22v-7h-8z" className="hole" />{done[l.id] ? <><path d="M18 14h28v18h-7v7H25v-7h-7z" className="plug" /><path d="M32 39v17" className="cable" /></> : <path d="M20 12v7M24 12v7M28 12v7M32 12v7M36 12v7M40 12v7M44 12v7" className="pins" />}<circle cx="56" cy="8" r="3" className="led" /></svg>
    <span className="num">{first + i}</span><b>{l.title}</b><small>{l.level}, {l.mins} min{done[l.id] ? ', done' : ''}</small></a></li>)}</ol></section>
}
function Home() {
  const { done } = useStore(), [ready, setReady] = useState(false), next = ALL.find(l => !done[l.id])
  useEffect(() => { store.flush(); store.lab = null; const n = solved(byId('proj-cameras')!); (store as any).demo = true; store.net = n; store.terms.clear(); store.sel = 'VMS'; store.probe = null; store.emit(); setReady(true) }, [])
  const count = Object.keys(done).filter(k => ALL.some(l => l.id === k)).length
  return <main className="home"><div className="hero"><div><h1>Wire a building. Configure it. Break it. Fix it.</h1><p>LabWire is a free place to practise networking and network security. Type real-style commands, cable equipment in 3D, and get checked on whether the network works.</p>
    <p className="cta"><a className="btn primary" href={'#/lab/' + (next?.id ?? 'first-ping')}>{count ? 'Continue: ' + (next?.title ?? 'start again') : 'Start the first lab'}</a><a className="btn" href="#/sandbox">Open the sandbox</a></p><p className="muted">Free to use. Your progress stays in this browser.</p></div>
    <div className="herostage">{ready && <Scene3D demo />}</div></div>
    <div className="panels"><Panel name={MODULES[0].name} labs={LABS.filter(l => l.topic === 'Switching').slice(0, 14)} all={LABS.filter(l => l.topic === 'Switching')} /><Panel name="Projects" labs={PROJECTS} /></div>
    <nav className="more" aria-label="All sections"><a href="#/labs"><b>All {LABS.length} labs</b><span>Six modules, from your first ping to BGP and IPv6</span></a><a href="#/security"><b>{SECURITY.length} security scenarios</b><span>Rogue servers, spoofing, firewalls and an infected computer</span></a><a href="#/resources"><b>Resources</b><span>Guides, command reference and a subnet trainer</span></a></nav></main>
}
function Catalog({ kind }: { kind: 'labs' | 'security' }) {
  const [q, setQ] = useState(''), w = q.toLowerCase().split(/\s+/).filter(Boolean), hit = (l: Lab) => w.every(k => (l.title + ' ' + l.situation + ' ' + l.level + ' ' + Object.values(l.solution).join(' ')).toLowerCase().includes(k))
  if (kind === 'security') return <main className="page wide"><h1>Security</h1><p className="lead">Protect a network, notice when something is wrong, and contain it. All attacks are simulated inside your browser. For single skills, such as access lists and SSH, see the Security and access lists module under Labs.</p><div className="panels"><Panel name="Scenarios" labs={SECURITY} /></div></main>
  const show = MODULES.map(m => [m, LABS.filter(l => l.topic === m.topic)] as const).filter(([, l]) => l.some(hit))
  return <main className="page wide"><h1>Labs</h1><p className="lead">{LABS.length} short exercises in six modules. Each one starts a live network, explains the idea, and checks the result.</p><label className="search">Search labs<input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="trunk, OSPF, ip nat" /></label>
    <div className="panels">{show.map(([m, l]) => <Panel key={m.topic} name={m.name} labs={l.filter(hit)} first={w.length ? 1 : LABS.indexOf(l[0]) + 1} about={m.about} />)}{!show.length && <p>No lab matches. Try one word.</p>}</div><Progress /></main>
}
function Progress() {
  const st = useStore(), f = useRef<HTMLInputElement>(null), [m, setM] = useState('')
  const save = () => dl('labwire-progress.json', JSON.stringify({ labwireProgress: 1, done: st.done }))
  const load = async (e: React.ChangeEvent<HTMLInputElement>) => { const x = e.target.files?.[0]; e.target.value = ''; if (!x) return; try { const o = JSON.parse(await x.text()); if (o.labwireProgress !== 1 || typeof o.done !== 'object') throw 0; for (const k of Object.keys(o.done)) if (ALL.some(l => l.id === k) && typeof o.done[k] === 'string') st.done[k] = o.done[k]; mem.set('done', st.done); st.emit(); setM('Progress loaded.') } catch { setM('That is not a LabWire progress file.') } }
  return <section className="progress"><h2>Your progress</h2><p>Progress is saved in this browser only. Download it to move to another computer.</p><button onClick={save}>Download progress</button> <button onClick={() => f.current!.click()}>Load progress</button><input ref={f} type="file" accept=".json" hidden onChange={load} /><p role="status">{m}</p></section>
}
const dl = (name: string, text: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }

function CableDialog({ pair, close }: { pair: [string, string]; close: () => void }) {
  const st = useStore(), n = st.net, ref = useRef<HTMLDialogElement>(null), [A, B] = pair.map(id => n.dev(id)), wifi = (A.kind === 'ap' && B.kind === 'laptop') || (B.kind === 'ap' && A.kind === 'laptop')
  const free = (d: typeof A) => d.ifs.filter(i => n.isPhys(i) && !n.linkAt(d.id, i.name) && (d.kind !== 'ap' || i.name.startsWith('Wlan') === wifi) && (!i.name.startsWith('Serial') || (A.kind === 'router' && B.kind === 'router'))), fa = free(A), fb = free(B), [a, setA] = useState(fa[0]?.name ?? ''), [b, setB] = useState(fb[0]?.name ?? '')
  useEffect(() => { ref.current!.showModal() }, [])
  return <dialog ref={ref} onClose={close}><form method="dialog" onSubmit={() => { if (a && b) st.edit(() => n.connect(A.id, a, B.id, b)) }}><h2>{wifi ? 'Join Wi-Fi' : 'Connect a cable'}</h2>
    {[[A, fa, a, setA] as const, [B, fb, b, setB] as const].map(([d, f, v, set], i) => <label key={i}>Port on {d.host}{f.length ? <select value={v} onChange={e => set(e.target.value)}>{f.map(x => <option key={x.name} value={x.name}>{short(x.name)}</option>)}</select> : <span className="bad">No free port. Unplug something first.</span>}</label>)}
    <div className="row"><button className="primary" disabled={!a || !b}>{wifi ? 'Join' : 'Connect'}</button><button type="button" onClick={() => ref.current!.close()}>Cancel</button></div></form></dialog>
}
function Confirm({ text, act, yes, no }: { text: string; act: string; yes: () => void; no: () => void }) { const r = useRef<HTMLDialogElement>(null); useEffect(() => { r.current!.showModal() }, []); return <dialog ref={r} onClose={no}><p>{text}</p><div className="row"><button className="primary" onClick={() => { yes(); r.current?.close() }}>{act}</button><button onClick={() => r.current!.close()}>Cancel</button></div></dialog> }

function Stage() {
  const st = useStore(), sb = st.free, own = !st.lab, [pal, setPal] = useState(false), [dim, setDim] = useState<'2d' | '3d'>(() => mem.get('dim', '2d')), [tool, setTool] = useState<Tool>('select'), [pair, setPair] = useState<[string, string] | null>(null), [svc, setSvc] = useState('ping'), [ask, setAsk] = useState<null | 'reset' | string>(null), file = useRef<HTMLInputElement>(null)
  const pick = (d: '2d' | '3d') => { setDim(d); mem.set('dim', d) }, n = st.net
  const on = (a: string, b: string) => { if (tool === 'cable') setPair([a, b]); else { const [p, port] = svc === 'ping' ? ['icmp', 0] : SERVICE_PORTS[svc]; st.test(a, b, p as Proto, port as number) } }
  const imp = async (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { const x = Net.from(JSON.parse(await f.text())); x.touch(); st.load(x); st.changed() } catch (x) { st.msg = x instanceof SyntaxError ? 'That file is not valid JSON.' : (x as Error).message; st.emit() } }
  const addB = (type: Building['type']) => st.edit(() => { let i = 1; const nm = { office: 'Office', tower: 'Tower', datacenter: 'DataCenter' }[type]; while (n.buildings.some(b => b.id === nm + i)) i++; n.buildings.push({ id: nm + i, type, floors: { office: 3, tower: 12, datacenter: 1 }[type] }) })
  const p = st.probe
  return <section className="stage" aria-label="Network">
    <div className="toolbar"><div className="seg" role="group" aria-label="View"><button aria-pressed={dim === '2d'} onClick={() => pick('2d')}>2D</button><button aria-pressed={dim === '3d'} onClick={() => pick('3d')}>3D</button></div>
      {dim === '2d' && <><div className="seg" role="group" aria-label="Tool">{([['select', 'Select'], ['cable', 'Cable'], ['packet', 'Test']] as [Tool, string][]).map(([k, l]) => <button key={k} aria-pressed={tool === k} onClick={() => setTool(k)}>{l}</button>)}</div>
        {tool === 'packet' && <select aria-label="What to send" value={svc} onChange={e => setSvc(e.target.value)}><option value="ping">Ping</option>{Object.entries(SERVICE_PORTS).filter(([k]) => k !== 'c2').map(([k, v]) => <option key={k} value={k}>{k} ({v[1]})</option>)}</select>}</>}
      {sb && <><button aria-expanded={pal} aria-pressed={pal} onClick={() => setPal(!pal)}>Add device</button>
        <details className="menu"><summary>Buildings</summary><div>{n.buildings.map(b => <p key={b.id} className="bl"><b>{b.id}</b><label>Floors<input type="number" min={1} max={b.type === 'datacenter' ? 1 : 40} value={b.floors} onChange={e => { const v = Math.max(1, Math.min(b.type === 'datacenter' ? 1 : 40, +e.target.value || 1)); st.edit(() => { b.floors = v; n.devices.forEach(d => { if (d.place.b === b.id && d.place.f >= v) d.place.f = v - 1 }) }) }} /></label>{n.buildings.length > 1 && !n.devices.some(d => d.place.b === b.id) && <button onClick={() => st.edit(() => { n.buildings = n.buildings.filter(x => x !== b) })}>Remove</button>}</p>)}<button onClick={() => addB('office')}>Add an office</button><button onClick={() => addB('tower')}>Add a tower</button><button onClick={() => addB('datacenter')}>Add a data center</button></div></details>
        <details className="menu once"><summary>File</summary><div><button onClick={() => dl('labwire-network.json', JSON.stringify(n, null, 1))}>Save to a file</button><button onClick={() => file.current!.click()}>Open a file</button>{own && <><p>Load a finished example</p>{PROJECTS.map(l => <button key={l.id} onClick={() => setAsk(l.id)}>{l.title}</button>)}</>}</div></details><input ref={file} type="file" accept=".json" hidden onChange={imp} /></>}
      <span className="gap" /><button disabled={!st.undoStack.length} onClick={() => st.undo()}>Undo</button><button disabled={!st.redoStack.length} onClick={() => st.redo()}>Redo</button><button onClick={() => setAsk('reset')}>{own ? 'Clear' : 'Reset'}</button></div>
    {st.msg && <p className="msg" role="alert">{st.msg} <button onClick={() => { st.msg = ''; st.emit() }}>Dismiss</button></p>}
    <div className="view">{pal && sb && <Palette close={() => setPal(false)} />}{dim === '2d' ? <Canvas2D tool={tool} onPair={on} /> : <Scene3D key={st.key} />}
      {p && <div className={'toast ' + (p.r.ok ? 'ok' : 'bad')} role="status" key={p.id}><b>{p.r.ok ? 'Delivered' : 'Failed'}</b><span>{p.r.ok ? p.label : p.r.reason}</span><button onClick={() => { st.probe = { ...p, id: p.id + 0.001 }; st.emit() }}>Replay</button><button onClick={() => { st.probe = null; st.emit() }}>Close</button></div>}</div>
    {pair && <CableDialog pair={pair} close={() => setPair(null)} />}
    {ask && <Confirm text={ask === 'reset' ? (own ? 'Remove every device and start with an empty canvas?' : 'Go back to the starting state? Your configuration will be lost.') : 'Replace what is on the canvas with this example?'} act={ask === 'reset' ? (own ? 'Clear the canvas' : 'Reset') : 'Load the example'} no={() => setAsk(null)} yes={() => { if (ask === 'reset') st.reset(); else { st.load(solved(ALL.find(l => l.id === ask)!)); st.changed() } }} />}
  </section>
}
function Workspace({ id, my }: { id: string | null; my?: string }) {
  const st = useStore(), [open, setOpen] = useState(''), [pane, setPane] = useState<'guide' | 'net'>('guide'), [list, setList] = useState(() => mem.get('labnav', innerWidth > 1240)), lab = id ? byId(id) : null, mine = my ? getMine().find(m => m.id === my) : undefined, k = my ? 'my' + my : id ?? 'sandbox'
  useEffect(() => { st.open(id, mine ?? null); setOpen(k) }, [k]) // eslint-disable-line
  if ((id && !lab) || (my && !mine)) return <main className="page"><h1>{my ? 'That project is not in this browser' : 'There is no lab with that name'}</h1><p><a href={my ? '#/projects' : '#/labs'}>{my ? 'See all projects' : 'See all labs'}</a></p></main>
  if (open !== k) return null
  const side = lab || mine, nav = lab && LABS.includes(lab), show = (v: boolean) => { setList(v); mem.set('labnav', v) }
  return <main className={'work ' + (side ? 'side show-' + pane : '') + (nav && list ? ' withnav' : '')}>{side && <div className="panes seg" role="group" aria-label="Show"><button aria-pressed={pane === 'guide'} onClick={() => setPane('guide')}>Instructions</button><button aria-pressed={pane === 'net'} onClick={() => setPane('net')}>Network</button></div>}
    {nav && list && <LabNav cur={lab} close={() => show(false)} />}<div className="bench">{nav && !list && <button className="shownav" onClick={() => show(true)}>Show lab list</button>}<Stage key={k} /><Dock /></div>{lab ? <Guide key={lab.id} lab={lab} /> : mine ? <MyGuide key={mine.id} id={mine.id} /> : null}</main>
}
export function App() {
  const [p, a] = useHash(), [theme, setTheme] = useState<string>(() => mem.get('theme', '')), dark = theme ? theme === 'dark' : true
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
  useEffect(() => { const f = (e: Event) => { const t = e.target as HTMLElement; document.querySelectorAll('details.menu[open]').forEach(m => { if (!m.contains(t) || (e.type === 'click' && t.closest('.once button'))) m.removeAttribute('open') }) }; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') document.querySelectorAll('details.menu[open]').forEach(m => m.removeAttribute('open')) }; document.addEventListener('pointerdown', f, true); document.addEventListener('click', f); document.addEventListener('keydown', k); return () => { document.removeEventListener('pointerdown', f, true); document.removeEventListener('click', f); document.removeEventListener('keydown', k) } }, [])
  const lab = p === 'lab' ? ALL.find(l => l.id === a) : null
  useEffect(() => { document.title = (lab?.title ?? ({ labs: 'Labs', security: 'Security', projects: 'Projects', sandbox: 'Sandbox', resources: 'Resources', approvals: 'Approvals' } as Record<string, string>)[p] ?? 'Free network practice labs') + ' | LabWire'; if (!lab) scrollTo(0, 0) }, [p, a]) // eslint-disable-line
  const cur = lab ? (lab.topic === 'Security' ? 'security' : lab.topic === 'Projects' ? 'projects' : 'labs') : p === 'my' ? 'projects' : p
  return <><a className="skip" href="#root" onClick={e => { e.preventDefault(); document.querySelector<HTMLElement>('main')?.querySelector<HTMLElement>('a,button,input')?.focus() }}>Skip to content</a><header className="bar"><a className="brand" href="#/"><svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><path d="M5 5h22v15h-5v6H10v-6H5z" /><path d="M10 5v7M14 5v7M18 5v7M22 5v7" /></svg>LabWire</a>
    <nav aria-label="Main">{[['labs', 'Labs'], ['projects', 'Projects'], ['security', 'Security'], ['sandbox', 'Sandbox'], ['resources', 'Resources']].map(([k, l]) => <a key={k} href={'#/' + k} aria-current={cur === k ? 'page' : undefined}>{l}</a>)}</nav>
    <button onClick={() => { const t = dark ? 'light' : 'dark'; setTheme(t); mem.set('theme', t) }}>{dark ? 'Light' : 'Dark'}</button><AccountMenu /></header>
    <Guard key={p + a}>{p === 'labs' || p === 'security' ? <Catalog kind={p} /> : p === 'approvals' ? <Approvals /> : p === 'projects' ? <Projects /> : p === 'my' ? <Workspace id={null} my={a ?? ''} /> : p === 'sandbox' ? <Workspace id={null} /> : p === 'lab' ? <Workspace id={a ?? ''} /> : p === 'resources' ? <Resources tab={a ?? 'guides'} /> : <Home />}</Guard></>
}
