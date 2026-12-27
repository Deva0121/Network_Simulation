import { useMemo, useState } from 'react'
import { PROJECTS } from '../content'
import { Lab, solve } from '../content/build'
import { linkLook, mem, useStore } from '../store'
import { Glyph } from './icons'
import { Meter } from './Guide'

/** A small drawing of the finished network, made from the project itself. */
function Sketch({ lab }: { lab: Lab }) {
  const n = useMemo(() => solve(lab).n, [lab]), xs = n.devices.map(d => d.x), ys = n.devices.map(d => d.y), x = Math.min(...xs) - 50, y = Math.min(...ys) - 40
  return <svg viewBox={`${x} ${y} ${Math.max(...xs) - x + 50} ${Math.max(...ys) - y + 40}`} aria-hidden="true">{n.links.map(l => { const a = n.dev(l.a), b = n.dev(l.b); return <line key={l.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={linkLook(n, l.id).color} strokeWidth="6" /> })}{n.devices.map(d => <g key={d.id} transform={`translate(${d.x} ${d.y}) scale(1.35)`}><rect x="-27" y="-21" width="54" height="42" rx="4" /><g transform="translate(-24 -18)"><Glyph kind={d.kind} /></g></g>)}</svg>
}
export interface Mine { id: string; name: string; brief: string; tasks: { t: string; done: boolean }[] }
export const getMine = () => mem.get<Mine[]>('mine', [])
export const setMine = (m: Mine[]) => mem.set('mine', m)
export function Projects() {
  const { done } = useStore(), [q, setQ] = useState(''), [area, setArea] = useState('All'), [lv, setLv] = useState('All'), [mine, set] = useState(getMine), [make, setMake] = useState(false), [f, setF] = useState({ name: '', brief: '' }), [gone, setGone] = useState('')
  const list = PROJECTS.filter(p => (area === 'All' || p.area === area) && (lv === 'All' || p.level === lv) && (p.title + ' ' + p.situation + ' ' + p.skills!.join(' ')).toLowerCase().includes(q.trim().toLowerCase()))
  const create = (e: React.FormEvent) => { e.preventDefault(); const name = f.name.trim(); if (!name) return; const id = Date.now().toString(36), m = [...mine, { id, name, brief: f.brief.trim(), tasks: [] }]; setMine(m); set(m); location.hash = '#/my/' + id }
  return <main className="page wide"><h1>Projects</h1><p className="lead">Build a whole network from a short brief. Most start with an empty canvas: you choose the equipment, cable it, and configure it. Requirements tick themselves off as you go.</p>
    <section className="mine"><header><h2>Your own projects</h2><button className="primary" onClick={() => setMake(!make)} aria-expanded={make}>Create a project</button></header>
      {make && <form onSubmit={create}><label>Name<input autoFocus required maxLength={60} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="Home network upgrade" /></label><label>What should it do?<textarea rows={3} maxLength={600} value={f.brief} onChange={e => setF({ ...f, brief: e.target.value })} placeholder="Separate the children's devices from my work computer." /></label><button className="primary">Create and open</button></form>}
      {mine.length ? <ul>{mine.map(m => <li key={m.id}><a href={'#/my/' + m.id}><b>{m.name}</b></a><span>{m.brief || 'No description'}</span>{gone === m.id ? <span className="row"><button className="danger" onClick={() => { const x = mine.filter(y => y.id !== m.id); setMine(x); set(x); mem.del('net:my:' + m.id); setGone('') }}>Delete for good</button><button onClick={() => setGone('')}>Keep</button></span> : <button onClick={() => setGone(m.id)}>Delete</button>}</li>)}</ul> : !make && <p className="muted">Plan your home, your office or an exam topic. You write the brief and your own checklist.</p>}</section>
    <div className="filters"><label>Search<input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="HSRP, firewall, clinic" /></label><label>Category<select value={area} onChange={e => setArea(e.target.value)}>{['All', ...new Set(PROJECTS.map(p => p.area!))].map(x => <option key={x}>{x}</option>)}</select></label><label>Level<select value={lv} onChange={e => setLv(e.target.value)}>{['All', 'Beginner', 'Intermediate', 'Advanced'].map(x => <option key={x}>{x}</option>)}</select></label><p role="status" className="muted">{list.length} of {PROJECTS.length} projects</p></div>
    <ul className="projects">{list.map(p => <li key={p.id}><a href={'#/lab/' + p.id}><Sketch lab={p} /><div><h2>{p.title}</h2><p className="muted">{p.level}, about {p.mins} min. {p.blank ? 'Starts empty.' : 'Equipment is in place.'}{done[p.id] && <b className="ok"> Done.</b>}</p><p>{p.situation}</p><p className="skills">{p.skills!.map(s => <span key={s}>{s}</span>)}</p></div></a></li>)}</ul>{!list.length && <p>No project matches these filters.</p>}</main>
}
/** Brief and checklist for a project the learner wrote. */
export function MyGuide({ id }: { id: string }) {
  const [m, setM] = useState(() => getMine().find(x => x.id === id)!), [t, setT] = useState('')
  const save = (x: Mine) => { setM(x); setMine(getMine().map(y => (y.id === id ? x : y))) }
  return <aside className="guide" aria-label="Project brief"><div className="scroll"><h1>{m.name}</h1>{m.tasks.length > 0 && <Meter done={m.tasks.filter(x => x.done).length} of={m.tasks.length} what="items done" />}<label>Brief<textarea rows={5} value={m.brief} onChange={e => save({ ...m, brief: e.target.value })} /></label>
    <h2>Checklist</h2><ul className="mytasks">{m.tasks.map((x, i) => <li key={i}><label><input type="checkbox" checked={x.done} onChange={() => save({ ...m, tasks: m.tasks.map((y, j) => (j === i ? { ...y, done: !y.done } : y)) })} />{x.t}</label><button aria-label={`Remove ${x.t}`} onClick={() => save({ ...m, tasks: m.tasks.filter((_, j) => j !== i) })}>Remove</button></li>)}</ul>
    <form onSubmit={e => { e.preventDefault(); if (t.trim()) { save({ ...m, tasks: [...m.tasks, { t: t.trim(), done: false }] }); setT('') } }}><label>New item<input value={t} onChange={e => setT(e.target.value)} placeholder="Guests cannot reach the server" /></label><button>Add item</button></form>
    <p className="muted">You tick these off yourself. Use the Test tool to prove each one. The network saves as you work. File, then Save to a file, makes a copy you can share.</p></div></aside>
}
