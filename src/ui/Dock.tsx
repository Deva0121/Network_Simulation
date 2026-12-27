import { useEffect, useRef, useState } from 'react'
import { isHost, short, SERVICE_PORTS, Trace } from '../engine/net'
import { ip2n, len2mask, n2ip } from '../engine/ip'
import { store, useStore } from '../store'
import { Icon, KIND_NAME } from './icons'

export function Terminal({ id }: { id: string }) {
  const st = useStore(), t = st.term(id), [text, setText] = useState(''), hist = useRef(-1), box = useRef<HTMLDivElement>(null), inp = useRef<HTMLInputElement>(null)
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight }, [st.v, id])
  useEffect(() => { setText(''); hist.current = -1 }, [id])
  const d = st.net.dev(id)
  if (!t.s.prompt) return <div className="term"><p className="note">{<>This stands for your internet provider. Port Gi0/0 uses {n2ip(d.ifs[0].ip ?? 0)}. Give your router the next address in that /{d.ifs[0].len} network, and use 8.8.8.8 to test.</>}</p></div>
  const key = (e: React.KeyboardEvent) => {
    const h = t.s.history
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); hist.current = Math.max(-1, Math.min(h.length - 1, hist.current + (e.key === 'ArrowUp' ? 1 : -1))); setText(hist.current < 0 ? '' : h[h.length - 1 - hist.current]) }
    else if (e.key === 'Tab' && !e.shiftKey && text) { e.preventDefault(); setText(t.s.complete(text)) }
    else if (e.key === '?' && t.s.isCli) { e.preventDefault(); t.lines.push({ t: 'in', s: `${t.s.prompt} ${text}?` }, { t: 'out', s: t.s.help(text) }); st.emit() }
    else if (e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); st.run(id, 'end'); setText('') }
    else if (e.ctrlKey && e.key.toLowerCase() === 'c' && !getSelection()?.toString()) { e.preventDefault(); if (text) { t.lines.push({ t: 'in', s: `${t.s.prompt} ${text}^C` }); setText('') } else if (t.s.mode !== 'user' && t.s.mode !== 'priv') st.run(id, 'end'); st.emit() }
    else if (e.ctrlKey && e.key.toLowerCase() === 'l') { e.preventDefault(); t.lines = []; st.emit() }
  }
  const paste = (e: React.ClipboardEvent) => { const s = e.clipboardData.getData('text'); if (!s.includes('\n')) return; e.preventDefault(); for (const l of (text + s).split('\n').map(x => x.trim()).filter(Boolean)) st.run(id, l); setText('') }
  return <div className="term" ref={box} onClick={() => { if (!getSelection()?.toString()) inp.current?.focus() }}>
    <p className="note">{t.s.isCli ? 'Training simulator, not vendor software. Type ? for help, Tab to complete a word.' : `${KIND_NAME[d.kind]} command line. Type ? for the list of commands.`}</p>
    <div role="log" aria-live="polite">{t.lines.map((l, i) => <pre key={i} className={l.t}>{l.s}</pre>)}</div>
    <form onSubmit={e => { e.preventDefault(); if (text.trim()) st.run(id, text); else { t.lines.push({ t: 'in', s: t.s.prompt }); st.emit() } setText(''); hist.current = -1 }}>
      <label htmlFor="cli">{t.s.prompt}</label><input id="cli" ref={inp} value={text} onChange={e => setText(e.target.value)} onKeyDown={key} onPaste={paste} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label={`Command for ${d.host}`} />
    </form>
  </div>
}

function HostForm({ id }: { id: string }) {
  const st = useStore(), d = st.net.dev(id), i = d.ifs[0], sig = `${i.ip}/${i.len}/${d.gw}/${d.dns}/${i.dhcp}`
  const init = () => ({ ip: i.ip === undefined ? '' : `${n2ip(i.ip)}/${i.len}`, gw: d.gw === undefined ? '' : n2ip(d.gw), dns: d.dns === undefined ? '' : n2ip(d.dns) })
  const [f, setF] = useState(init), [msg, setMsg] = useState('')
  useEffect(() => { setF(init()) }, [sig, id]) // eslint-disable-line
  const save = (e: React.FormEvent) => {
    e.preventDefault(); const m = /^([\d.]+)\/(\d{1,2})$/.exec(f.ip.trim())
    if (!m || ip2n(m[1]) < 0 || +m[2] > 32) return setMsg('Write the address like 192.168.1.10/24.')
    if (f.gw && ip2n(f.gw) < 0) return setMsg('The gateway is not a valid address.'); if (f.dns && ip2n(f.dns) < 0) return setMsg('The DNS server is not a valid address.')
    st.edit(() => { st.net.setIp(id, f.ip.trim(), f.gw || undefined); d.dns = f.dns ? ip2n(f.dns) : undefined }); setMsg('Address saved.')
  }
  return <form className="hostform" onSubmit={save}>
    <h3>IP settings</h3>
    <label>Address and length<input value={f.ip} placeholder="192.168.1.10/24" onChange={e => setF({ ...f, ip: e.target.value })} /></label>
    <label>Gateway<input value={f.gw} placeholder="192.168.1.1" onChange={e => setF({ ...f, gw: e.target.value })} /></label>
    <label>DNS server<input value={f.dns} placeholder="8.8.8.8" onChange={e => setF({ ...f, dns: e.target.value })} /></label>
    <div className="row"><button>Save address</button><button type="button" onClick={() => { let r = ''; st.edit(() => { r = st.net.renew(id) }); setMsg(r || 'Got an address from DHCP.') }}>Get one from DHCP</button></div>
    <p role="status">{msg}</p>
  </form>
}
function Pools({ id }: { id: string }) {
  const st = useStore(), d = st.net.dev(id), [f, setF] = useState({ net: '', gw: '', dns: '' }), [m, setM] = useState('')
  const add = (e: React.FormEvent) => { e.preventDefault(); const x = /^([\d.]+)\/(\d{1,2})$/.exec(f.net.trim()), net = x ? ip2n(x[1]) : -1, len = x ? +x[2] : 0, gw = ip2n(f.gw); if (net < 0 || len < 8 || len > 30) return setM('Write the network like 192.168.1.0/24.'); if (gw < 0) return setM('Give the gateway for these clients.'); if (f.dns && ip2n(f.dns) < 0) return setM('The DNS server is not a valid address.')
    st.edit(() => { d.pools = [...d.pools.filter(p => p.net !== net), { name: f.net.trim(), net: (net & len2mask(len)) >>> 0, len, gw, dns: f.dns ? ip2n(f.dns) : undefined }]; const lo = (net & len2mask(len)) >>> 0; d.excluded.push([lo, lo + 10]) }); setF({ net: '', gw: '', dns: '' }); setM('Pool added. The first 10 addresses stay reserved.') }
  return <section><h3>DHCP pools</h3>{d.pools.map(p => <p key={p.name}>{n2ip(p.net!)}/{p.len}, gateway {n2ip(p.gw ?? 0)} <button onClick={() => st.edit(() => { d.pools = d.pools.filter(q => q !== p) })}>Remove</button></p>)}<form className="hostform" onSubmit={add}><label>Network<input value={f.net} placeholder="192.168.1.0/24" onChange={e => setF({ ...f, net: e.target.value })} /></label><label>Gateway for clients<input value={f.gw} placeholder="192.168.1.1" onChange={e => setF({ ...f, gw: e.target.value })} /></label><label>DNS for clients<input value={f.dns} placeholder="8.8.8.8" onChange={e => setF({ ...f, dns: e.target.value })} /></label><button>Add pool</button><p role="status">{m}</p></form></section>
}
function Names({ id }: { id: string }) {
  const st = useStore(), d = st.net.dev(id), [f, setF] = useState({ n: '', a: '' }), [m, setM] = useState('')
  return <section><h3>DNS records</h3>{Object.entries(d.names ?? {}).map(([k, v]) => <p key={k}>{k} is {n2ip(v)} <button onClick={() => st.edit(() => { delete d.names![k] })}>Remove</button></p>)}<form className="hostform" onSubmit={e => { e.preventDefault(); const nm = f.n.trim().toLowerCase(), a = ip2n(f.a.trim()); if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(nm) || a < 0) return setM('Give a name and an IPv4 address.'); st.edit(() => { d.names = { ...d.names, [nm]: a } }); setF({ n: '', a: '' }); setM('Record added.') }}><label>Name<input value={f.n} placeholder="www.example.net" onChange={e => setF({ ...f, n: e.target.value })} /></label><label>Address<input value={f.a} placeholder="192.168.1.80" onChange={e => setF({ ...f, a: e.target.value })} /></label><button>Add record</button><p role="status">{m}</p></form></section>
}
export function Settings({ id }: { id: string }) {
  const st = useStore(), n = st.net, d = n.dev(id), sb = st.free, phys = d.ifs.filter(i => n.isPhys(i)), used = phys.filter(i => n.linkAt(id, i.name))
  const b = n.buildings.find(b => b.id === d.place.b)
  return <div className="settings">
    <section><h3>Ports in use</h3>
      {used.length ? <table><thead><tr><th>Port</th><th>State</th><th>Connected to</th><th></th></tr></thead><tbody>{used.map(i => { const [pd, pi, l] = n.peer(id, i.name)!; return <tr key={i.name}><td>{short(i.name)}</td><td title={n.lineFault(d, i)}>{i.err ? 'Shut by ' + i.err : i.shut ? 'Turned off' : n.up(d, i) ? 'Up' : 'Down'}</td><td>{pd.host} {short(pi.name)}</td><td><button onClick={() => st.edit(() => n.unlink(l.id))}>Unplug</button></td></tr> })}</tbody></table> : <p>Nothing is plugged in. Use the Cable tool to connect this device.</p>}
      <p className="muted">{phys.length - used.length} of {phys.length} ports are free.</p></section>
    {isHost(d) && <HostForm key={id} id={id} />}
    {isHost(d) && <section><h3>Open services</h3>{sb ? <div className="checks">{Object.entries(SERVICE_PORTS).filter(([s]) => s !== 'c2').map(([s, [p, port]]) => <label key={s}><input type="checkbox" checked={d.services.includes(s)} onChange={() => st.edit(() => { d.services = d.services.includes(s) ? d.services.filter(x => x !== s) : [...d.services, s] })} />{s} ({p} {port})</label>)}{d.kind === 'server' && <label><input type="checkbox" checked={!!d.vms} onChange={() => st.edit(() => { d.vms = !d.vms })} />Records security cameras</label>}</div> : <p>{d.services.map(s => `${s} (${SERVICE_PORTS[s][1]})`).join(', ') || 'None.'}</p>}</section>}
    {sb && d.kind === 'server' && <Pools key={'p' + id} id={id} />}
    {sb && d.kind === 'server' && d.services.includes('dns') && <Names key={'n' + id} id={id} />}
    {sb && d.kind !== 'cloud' && <section><h3>Location</h3><label>Building<select value={d.place.b} onChange={e => st.edit(() => { d.place = { b: e.target.value, f: 0 } })}>{n.buildings.map(b => <option key={b.id}>{b.id}</option>)}</select></label>
      <label>Floor<select value={d.place.f} onChange={e => st.edit(() => { d.place = { ...d.place, f: +e.target.value } })}>{Array.from({ length: b?.floors ?? 1 }, (_, f) => <option key={f} value={f}>{f ? 'Floor ' + f : 'Ground floor'}</option>)}</select></label>
      <button className="danger" onClick={() => st.edit(() => { n.remove(id); st.terms.delete(id); st.sel = n.devices[0]?.id ?? '' })}>Remove {d.host}</button></section>}
    {sb && d.kind === 'cloud' && <section><h3>Provider addresses</h3><p>{phys.slice(0, 4).map(i => `${short(i.name)} ${n2ip(i.ip!)} ${n2ip(len2mask(i.len!))}`).join('; ')}</p><button className="danger" onClick={() => st.edit(() => { n.remove(id); st.sel = n.devices[0]?.id ?? '' })}>Remove {d.host}</button></section>}
  </div>
}
function Path({ t, title }: { t: Trace; title: string }) {
  const n = store.net
  const via = t.segs.flatMap((s, i) => { const l = n.links.find(l => l.id === s.link); return l ? [...(i ? [] : [s.from]), l.a === s.from ? l.b : l.a] : [] }).map(d => n.devices.find(x => x.id === d)?.host ?? d)
  return <section><h3>{title}</h3>{via.length > 1 && <p className="muted">Cables crossed: {via.join(', ')}</p>}<ol>{t.hops.map((h, i) => <li key={i} className={h.ok ? '' : 'bad'}><b>{n.devices.find(d => d.id === h.dev)?.host ?? h.dev}</b><span>{h.note}</span></li>)}</ol></section>
}
export function Inspector() {
  const p = useStore().probe
  if (!p) return <div className="settings"><p>Send a ping from a terminal, or use the Test tool. The path of the packet appears here, with the decision made at each device.</p></div>
  return <div className="settings inspector"><p className={p.r.ok ? 'verdict ok' : 'verdict bad'}><b>{p.r.ok ? 'Delivered' : 'Failed'}</b> {p.label}{!p.r.ok && <><br />{p.r.reason}</>}</p><Path t={p.r.fwd} title="Request" />{p.r.back && <Path t={p.r.back} title="Reply" />}</div>
}
export function Logs() {
  const st = useStore(), rows = st.net.devices.flatMap(d => d.logs.map(l => [d.host, l]))
  return <div className="settings logs">{rows.length ? <table><thead><tr><th>Device</th><th>Message</th></tr></thead><tbody>{rows.slice(-150).map(([h, l], i) => <tr key={i}><td>{h}</td><td>{l}</td></tr>)}</tbody></table> : <p>No device has logged anything yet.</p>}</div>
}
export function Dock() {
  const st = useStore(), [tab, setTab] = useState<'term' | 'set' | 'path' | 'log'>('term'), d = st.dev
  const logs = st.net.devices.reduce((s, d) => s + d.logs.length, 0)
  const T = (k: typeof tab, l: string) => <button role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>
  return <section className="dock" aria-label="Device console">
    <div className="devtabs" role="group" aria-label="Devices">{st.net.devices.map(x => <button key={x.id} aria-pressed={x.id === st.sel} onClick={() => st.select(x.id)}><Icon kind={x.kind} size={14} />{x.host}</button>)}</div>
    <div className="docktabs" role="tablist">{T('term', 'Terminal')}{T('set', 'Ports and settings')}{T('path', 'Packet path')}{T('log', `Logs${logs ? ` (${logs})` : ''}`)}</div>
    {tab === 'path' ? <Inspector /> : tab === 'log' ? <Logs /> : !d ? <div className="settings"><p>Select a device to open it.</p></div> : tab === 'term' ? <Terminal id={d.id} /> : <Settings id={d.id} />}
  </section>
}
