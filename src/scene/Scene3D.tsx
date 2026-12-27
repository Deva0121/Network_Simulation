import { useEffect, useRef, useState } from 'react'
import { short } from '../engine/net'
import { useStore, vlanColor } from '../store'
import { Label, View, World } from './World'

export function Scene3D({ demo }: { demo?: boolean }) {
  const st = useStore(), host = useRef<HTMLDivElement>(null), w = useRef<World | null>(null)
  const [err, setErr] = useState(false), [labels, setLabels] = useState<Label[]>([]), [view, setView] = useState<View>('building'), [b, setB] = useState(''), [f, setF] = useState(0), [night, setNight] = useState(false), [port, setPort] = useState(''), [cams, setCams] = useState(false)
  const go = (v: View, nb = b, nf = f) => { setView(v); setB(nb); setF(nf); w.current?.go(v, nb, nf) }
  useEffect(() => {
    let x: World; try { x = new World(host.current!) } catch { setErr(true); return }
    w.current = x; (window as any).__world = x; x.onLabels = setLabels; x.onPick = id => st.select(id); x.onBuilding = id => { setView('building'); setB(id); setF(0); x.go('building', id, 0) }
    const d = st.dev, bid = st.net.buildings.some(q => q.id === d?.place.b) ? d!.place.b : st.net.buildings[0]?.id ?? ''; x.bld = bid; x.floor = demo ? 0 : d && d.place.b === bid ? d.place.f : 0; setB(bid); setF(x.floor); x.update(st.net, st.sel)
    document.fonts?.ready.then(() => { if (w.current === x) { (x as any).sig = ''; x.update(st.net, st.sel); x.go(x.view, x.bld, x.floor, true) } })
    return () => { w.current = null; x.dispose() }
  }, []) // eslint-disable-line
  useEffect(() => { w.current?.update(st.net, st.sel) }, [st.v])
  useEffect(() => { if (st.probe) w.current?.play(st.probe.r.fwd.segs, st.probe.r.back?.segs ?? []) }, [st.probe?.id]) // eslint-disable-line
  useEffect(() => { w.current?.setPort(port) }, [port])
  const portRef = useRef(''); portRef.current = port
  useEffect(() => { if (w.current) w.current.onPort = (d, p) => {
    st.select(d); if (demo) return; const k = d + '|' + p, a = portRef.current, l = st.net.linkAt(d, p)
    if (!a || a === k) { setPort(a === k ? '' : k); return }
    if (l) { setPort(k); return }
    const [ad, ap] = a.split('|'); if (st.net.linkAt(ad, ap)) { setPort(k); return }
    st.edit(() => { st.net.connect(ad, ap, d, p) }); setPort('')
  } })
  const bl = st.net.buildings.find(x => x.id === b) ?? st.net.buildings[0], [pd, pp] = port.split('|'), pl = port ? st.net.linkAt(pd, pp) : undefined, cs = st.net.devices.filter(d => d.kind === 'camera')
  if (err) return <div className="scene nogl"><p>This browser cannot show 3D graphics. Everything also works in the 2D view.</p></div>
  const V = (v: View, l: string) => <button aria-pressed={view === v} onClick={() => go(v)}>{l}</button>
  return <div className="scene" ref={host}>
    {labels.filter(l => l.show).map(l => <button key={l.kind + l.id} className={'lbl ' + l.kind + (l.id === st.sel ? ' on' : '')} style={{ transform: `translate(${l.x}px, ${l.y}px) translate(-50%, -50%)` }} onClick={() => l.kind === 'bld' ? go('building', l.id, 0) : st.select(l.id)}>{l.text}</button>)}
    <div className="scenebar"><div className="seg" role="group" aria-label="3D view">{V('site', 'Site')}{V('building', 'Building')}{V('top', 'Top')}{V('rack', 'Rack')}{V('walk', 'Walk')}</div>
      {st.net.buildings.length > 1 && view !== 'site' && <select aria-label="Building" value={bl?.id} onChange={e => go(view, e.target.value, 0)}>{st.net.buildings.map(x => <option key={x.id}>{x.id}</option>)}</select>}
      {bl && bl.floors > 1 && view !== 'site' && <select aria-label="Floor" value={f} onChange={e => go(view, bl.id, +e.target.value)}>{Array.from({ length: bl.floors }, (_, i) => <option key={i} value={i}>{i ? 'Floor ' + i : 'Ground floor'}</option>)}</select>}
      <button aria-pressed={night} onClick={() => { w.current?.setNight(!night); setNight(!night) }}>Night</button>
      {cs.length > 0 && <button aria-pressed={cams} onClick={() => setCams(!cams)}>Cameras</button>}</div>
    {view === 'rack' && !demo && <div className="porttip" role="status">{!port ? 'Click two empty ports to connect them. Click a port in use to see its cable.' : pl ? <>{short(pp)} on {st.net.dev(pd).host} goes to {(() => { const q = st.net.peer(pd, pp)!; return `${q[0].host} ${short(q[1].name)}` })()}. <button onClick={() => { st.edit(() => st.net.unlink(pl.id)); setPort('') }}>Unplug</button></> : <>{w.current?.portName(port)} selected. Now click the other port. <button onClick={() => setPort('')}>Cancel</button></>}</div>}
    {view === 'walk' && <div className="walkpad"><p>Drag to look around. Walk with W, A, S and D.</p>{[['w', 'Forward'], ['a', 'Left'], ['s', 'Back'], ['d', 'Right']].map(([k, l]) => <button key={k} onPointerDown={() => w.current?.nudge(k, true)} onPointerUp={() => w.current?.nudge(k, false)} onPointerLeave={() => w.current?.nudge(k, false)}>{l}</button>)}</div>}
    {cams && <Feeds world={w} />}
    {!demo && !cams && view !== 'walk' && <Running />}
    {!demo && view !== 'walk' && <p className="legend">{[['Trunk', '#E0AE00'], ['VLAN 10', vlanColor(10)], ['VLAN 20', vlanColor(20)], ['Routed', '#7C9189'], ['Serial', '#A0703C'], ['Down', '#D8483C']].map(([t, c]) => <span key={t}><i style={{ background: c }} />{t}</span>)}</p>}
  </div>
}
/** What is running on the network in view, read from live state. */
function Running() {
  const n = useStore().net, name = (f: (d: (typeof n.devices)[0]) => boolean) => n.devices.filter(f).map(d => d.host)
  const rows: [string, string[]][] = [['Spanning tree', name(d => d.kind === 'switch' || d.kind === 'l3switch')], ['OSPF', name(d => n.neighbors(d).length > 0)], ['OSPFv3', name(d => n.nbrs6(d).length > 0)], ['EIGRP', name(d => !!d.eigrp && n.eigrpNbrs(d).length > 0)], ['BGP', name(d => !!d.bgp && !!n.bgpCompute().up[d.id]?.length)], ['HSRP or VRRP', name(d => d.ifs.some(i => i.fhrp?.some(f => f.ip !== undefined)))], ['DHCP server', name(d => d.pools.length > 0)], ['NAT', name(d => !!d.natList || !!d.natDyn || d.natStatic.length > 0)], ['EtherChannel', name(d => d.ifs.some(i => i.channel && n.bundled(d, i)))]]
  const on = rows.filter(r => r[1].length)
  return <details className="running"><summary>Running now ({on.length})</summary>{on.length ? <dl>{on.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v.join(', ')}</dd></div>)}</dl> : <p>Nothing yet. Configure a protocol and it appears here.</p>}</details>
}
/** The recording server. A picture appears only when VMS can open the camera's video stream. */
function Feeds({ world }: { world: React.RefObject<World | null> }) {
  const st = useStore(), box = useRef<HTMLDivElement>(null), vms = st.net.devices.find(d => d.vms), cams = st.net.devices.filter(d => d.kind === 'camera')
  const on = cams.map(c => !!vms && st.net.clone().tcp(vms.id, c.id, 554)), key = on.join()
  useEffect(() => { const f = () => cams.forEach((c, i) => { const cv = box.current?.querySelector<HTMLCanvasElement>(`[data-cam="${CSS.escape(c.id)}"]`); if (cv && on[i]) world.current?.feed(c.id, cv) }); const t = setTimeout(f, 60); return () => clearTimeout(t) }, [key, cams.length, st.v]) // eslint-disable-line
  return <div className="feeds" ref={box}><h3>{vms ? vms.host : 'No recording server'}</h3>{!vms && <p>Add a server and tick “Records security cameras” in its settings.</p>}<div>{cams.map((c, i) => <figure key={c.id}>{on[i] ? <canvas data-cam={c.id} width="256" height="144" /> : <div className="nosig">No signal</div>}<figcaption>{c.host}<b className={on[i] ? 'ok' : 'bad'}>{on[i] ? 'Online' : 'Offline'}</b></figcaption></figure>)}</div></div>
}
