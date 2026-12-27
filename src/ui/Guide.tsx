import { useEffect, useMemo, useRef, useState } from 'react'
import { ALL, LABS, MODULES } from '../content'
import type { Lab } from '../content/build'
import { reference } from '../content/explain'
import { mem, useStore } from '../store'

export function Copy({ text }: { text: string }) {
  const [ok, setOk] = useState('')
  const go = async () => { try { await navigator.clipboard.writeText(text); setOk('Copied') } catch { const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); setOk(document.execCommand('copy') ? 'Copied' : 'Select and copy by hand'); t.remove() } setTimeout(() => setOk(''), 1600) }
  return <button className="copy" onClick={go} aria-label={`Copy ${text.split('\n')[0]}`}>{ok || 'Copy'}</button>
}
function Reference({ lab }: { lab: Lab }) {
  const refs = useMemo(() => reference(lab), [lab])
  return <><p className="muted">Every command used here, and why. Copy one, then paste it into the terminal.</p><ul className="refs">{refs.map(r => <li key={r.cmd}><div><code>{r.cmd}</code><Copy text={r.cmd} /></div><p>{r.what}{r.what && '. '}{r.why}</p><small>Typed at {r.prompt}</small></li>)}</ul></>
}
const Notes = ({ id }: { id: string }) => { const [t, setT] = useState(() => mem.get('note:' + id, '')); return <label>Your notes, saved in this browser<textarea rows={14} value={t} onChange={e => { setT(e.target.value); mem.set('note:' + id, e.target.value) }} /></label> }
export function Meter({ done, of, what = 'objectives met' }: { done: number; of: number; what?: string }) { return <div className="meter"><span>{done} of {of} {what}</span><div role="progressbar" aria-valuemin={0} aria-valuemax={of} aria-valuenow={done} aria-label={what}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < done ? 'on' : ''} />)}</div></div> }
function Solution({ lab }: { lab: Lab }) {
  const [show, set] = useState(false)
  return <><button onClick={() => set(!show)} aria-expanded={show}>{show ? 'Hide the solution' : 'Show the full solution'}</button>{show && <div className="sol"><p className="muted">One way to do it. Network devices start from configuration mode.</p>{lab.blank && <p>Your device names and ports may differ.</p>}{Object.entries(lab.solution).map(([d, s]) => <div key={d}><b>{d}</b> <Copy text={s} /><pre>{s}</pre></div>)}</div>}</>
}
type Tab = 'task' | 'why' | 'ref' | 'notes'
export function Guide({ lab }: { lab: Lab }) {
  const st = useStore(), [tab, setTab] = useState<Tab>('task'), [solo, setSolo] = useState(false), r = st.result, met = (r ?? st.live)?.results.filter(Boolean).length ?? 0, next = ALL[ALL.indexOf(lab) + 1], top = useRef<HTMLDivElement>(null), refs = useMemo(() => reference(lab).length, [lab])
  useEffect(() => { if (r?.ok) top.current?.scrollTo({ top: 0 }) }, [r])
  const win = lab.blank ? st.live?.ok : r?.ok
  return <aside className="guide" aria-label="Instructions"><div className="scroll" ref={top}><h1>{lab.title}</h1><p className="muted">{lab.level}, about {lab.mins} minutes</p><Meter done={met} of={lab.objectives.length} />
    <div className="docktabs" role="tablist">{([['task', lab.blank ? 'Build' : 'Instructions'], ['why', 'Concept and purpose'], ['ref', `Reference (${refs})`], ['notes', 'Notes']] as [Tab, string][]).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
    {win && tab === 'task' && <div className="win" role="status"><b>The network works. {lab.topic === 'Projects' ? 'Project' : 'Lab'} complete.</b>{lab.review && <p>{lab.review}</p>}{next && <a className="btn primary" href={'#/lab/' + next.id}>Next: {next.title}</a>}</div>}
    {tab === 'task' && (lab.blank ? <Build lab={lab} /> : <Task lab={lab} solo={solo} setSolo={setSolo} />)}
    {tab === 'why' && <div className="why">{lab.concept.map(c => <p key={c}>{c}</p>)}</div>}{tab === 'ref' && <Reference lab={lab} />}{tab === 'notes' && <Notes id={lab.id} />}
  </div>{!lab.blank && <div className="verify"><button className="primary" onClick={() => { setTab('task'); st.verify() }}>Check my work</button></div>}</aside>
}
function Task({ lab, solo, setSolo }: { lab: Lab; solo: boolean; setSolo: (b: boolean) => void }) {
  const st = useStore(), r = st.result; let phase = ''
  return <><h2>The situation</h2><p>{lab.situation}</p>{r && !r.ok && <p role="status" className="part">{r.results.filter(Boolean).length} of {r.results.length} objectives met. The notes below say what to look at.</p>}
    <h2>Objectives</h2><ul className="objs">{lab.objectives.map((o, i) => { const head = o.phase && o.phase !== phase ? (phase = o.phase) : '', s = r ? (r.results[i] ? 'ok' : 'bad') : ''; return <li key={i} className={s}>{head && <h3>{head}</h3>}<div><i aria-hidden="true">{s === 'ok' ? '✓' : s === 'bad' ? '×' : ''}</i><span>{o.text}{s && <em className="sr">{s === 'ok' ? ' Met.' : ' Not met yet.'}</em>}{o.ask && <input aria-label={o.text} placeholder={o.ask.prompt} value={st.answers[i] ?? ''} onChange={e => st.answer(i, e.target.value)} />}{s === 'bad' && <small>{o.fail}</small>}</span></div></li> })}</ul>
    <label className="solo"><input type="checkbox" checked={solo} onChange={() => setSolo(!solo)} />Hide the steps and work alone</label>
    {!solo && <><h2>Steps</h2><ol className="steps">{lab.steps.map((s, i) => <li key={i}>{s.on && <button className="on" onClick={() => st.select(s.on!)}>{s.on}</button>}{s.do}<details><summary>Show commands</summary><pre>{s.hint}</pre></details></li>)}</ol><Solution lab={lab} /></>}</>
}
/** A project that starts from an empty canvas. Requirements update while you work. */
function Build({ lab }: { lab: Lab }) {
  const st = useStore(), l = st.live, ok = (i: number) => !!l?.results[i], doneStep = (s: Lab['steps'][0]) => s.req!.every(ok), first = lab.steps.findIndex(s => !doneStep(s)), [pick, setPick] = useState(-1), cur = pick >= 0 ? pick : first < 0 ? lab.steps.length - 1 : first, s = lab.steps[cur]
  return <><details className="brief" key={+!!l?.results.some(Boolean)} open={!l?.results.some(Boolean)}><summary>The brief</summary><p>{lab.situation}</p><h3>Equipment</h3><ul>{lab.blank!.plan.map(p => <li key={p}>{p}</li>)}</ul></details>
    <ol className="seq">{lab.steps.map((x, i) => <li key={i}><button aria-current={i === cur ? 'step' : undefined} className={doneStep(x) ? 'done' : ''} onClick={() => setPick(i)}><i aria-hidden="true">{doneStep(x) ? '✓' : i + 1}</i>{x.title}{doneStep(x) && <em className="sr"> Done.</em>}</button></li>)}</ol>
    <section className="now"><h2>{s.title}</h2><p>{s.do}</p><ul className="objs">{s.req!.map(i => { const o = lab.objectives[i]; return <li key={i} className={ok(i) ? 'ok' : ''}><div><i aria-hidden="true">{ok(i) ? '✓' : ''}</i><span>{o.text}{ok(i) ? <em className="sr"> Met.</em> : <small className="todo"><b>Still to do:</b> {l?.todo[i] ?? o.fail}</small>}</span></div>{!ok(i) && <details><summary>Hint</summary><p>{o.fail}</p></details>}</li> })}</ul>
      {s.hint && <details><summary>Show example commands</summary><pre>{s.hint}</pre></details>}{doneStep(s) && cur < lab.steps.length - 1 && <button className="primary" onClick={() => setPick(cur + 1)}>Go to step {cur + 2}</button>}</section>
    <Solution lab={lab} /></>
}

/** The list of labs, grouped into modules. */
export function LabNav({ cur, close }: { cur: Lab; close: () => void }) {
  const { done } = useStore(), [q, setQ] = useState(''), w = q.toLowerCase().split(/\s+/).filter(Boolean), hit = (l: Lab) => w.every(k => (l.title + ' ' + l.situation + ' ' + l.topic + ' ' + Object.values(l.solution).join(' ')).toLowerCase().includes(k))
  const here = useRef<HTMLAnchorElement>(null); useEffect(() => { here.current?.scrollIntoView({ block: 'center' }) }, [cur.id])
  return <nav className="labnav" aria-label="Labs"><div className="find"><input type="search" aria-label="Search labs" placeholder="Search labs, commands, topics" value={q} onChange={e => setQ(e.target.value)} /><button onClick={close}>Hide</button></div>
    <div className="scroll">{MODULES.map(m => { const all = LABS.filter(l => l.topic === m.topic), l = all.filter(hit); if (!l.length) return null; return <details key={m.topic + (w.length ? 'q' : '')} open={!!w.length || m.topic === cur.topic}><summary><b>{m.name}</b><span>{all.filter(x => done[x.id]).length}/{all.length}</span></summary><ol>{l.map(x => <li key={x.id}><a ref={x.id === cur.id ? here : undefined} href={'#/lab/' + x.id} aria-current={x.id === cur.id ? 'page' : undefined} className={done[x.id] ? 'done' : ''}><i aria-hidden="true" />{x.title}{done[x.id] && <em className="sr"> Done.</em>}</a></li>)}</ol></details> })}{!LABS.some(hit) && <p>No lab matches. Try one word, such as trunk.</p>}</div></nav>
}
