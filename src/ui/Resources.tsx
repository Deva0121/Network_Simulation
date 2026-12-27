import { useMemo, useState } from 'react'
import { COMMANDS, Mode } from '../engine/cli'
import { ip2n, len2mask, mask2len, n2ip, netOf } from '../engine/ip'
import { GUIDES, LIMITS, PORTS } from '../content/resources'

const MODES: Record<Mode, string> = { user: 'Any mode', priv: 'Privileged', config: 'Configuration', if: 'Interface', vlan: 'VLAN', ospf: 'OSPF', acl: 'Access list', dhcp: 'DHCP pool', line: 'Login lines', eigrp: 'EIGRP', bgp: 'BGP', ospf3: 'OSPFv3', sla: 'IP SLA', mst: 'MST', ssid: 'Wi-Fi network' }
const nice = (p: string) => p.replace(/\{([^}]+)\}/g, (_, x) => x.split('|').join(' | ')).replace(/<n:([\d-]+)>/g, '<$1>').replace('<if>', '<interface>').replace('<addr>', '<source>').replace('<addr>', '<destination>').replace('<ifs>', '<ports>').replace('<wild>', '<wildcard>')
function Commands() {
  const [q, setQ] = useState(''), all = useMemo(() => { const s = new Map<string, { c: string; m: string; d: string }>(); for (const c of COMMANDS) { if (c.p.startsWith('<n:1-99999>')) continue; s.set(c.m[0] + c.p, { c: nice(c.p), m: MODES[c.m[0]], d: c.d }) } return [...s.values()] }, [])
  const w = q.toLowerCase().split(/\s+/).filter(Boolean), r = all.filter(x => w.every(k => (x.c + ' ' + x.d + ' ' + x.m).toLowerCase().includes(k)))
  return <><label className="search">Search commands<input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="vlan, nat, ospf" /></label><p className="muted" role="status">{r.length} commands</p>
    <div className="tw"><table className="cmds"><thead><tr><th>Command</th><th>Where</th><th>What it does</th></tr></thead><tbody>{r.map(x => <tr key={x.m + x.c}><td><code>{x.c}</code></td><td>{x.m}</td><td>{x.d}</td></tr>)}</tbody></table></div></>
}
export function subnet(text: string) {
  const m = /^\s*([\d.]+)\s*(?:\/\s*(\d{1,2})|\s+([\d.]+))\s*$/.exec(text); if (!m) return null
  const ip = ip2n(m[1]), len = m[2] !== undefined ? +m[2] : mask2len(ip2n(m[3])); if (ip < 0 || len < 0 || len > 32) return null
  const net = netOf(ip, len), last = (net | ~len2mask(len)) >>> 0, size = 2 ** (32 - len)
  return { net: `${n2ip(net)}/${len}`, mask: n2ip(len2mask(len)), wild: n2ip(~len2mask(len) >>> 0), first: n2ip(len > 30 ? net : net + 1), last: n2ip(len > 30 ? last : last - 1), bcast: len > 30 ? 'none' : n2ip(last), hosts: len > 30 ? size : size - 2 }
}
function Subnets() {
  const [t, setT] = useState('192.168.10.77/26'), r = subnet(t), make = () => { const len = 17 + Math.floor(Math.random() * 13), ip = (ip2n('10.0.0.0') + Math.floor(Math.random() * 2 ** 24)) >>> 0; return `${n2ip(ip)}/${len}` }
  const [q, setQ] = useState(make), [a, setA] = useState({ n: '', b: '' }), [res, setRes] = useState<boolean | null>(null), [score, setScore] = useState([0, 0]), k = subnet(q)!
  const check = (e: React.FormEvent) => { e.preventDefault(); if (res !== null) { setQ(make()); setA({ n: '', b: '' }); setRes(null); return } const ok = a.n.trim().split('/')[0] === k.net.split('/')[0] && a.b.trim() === k.bcast; setRes(ok); setScore([score[0] + +ok, score[1] + 1]) }
  return <div className="two"><section><h2>Calculator</h2><label>Address with a prefix or mask<input value={t} onChange={e => setT(e.target.value)} aria-invalid={!r} /></label>
    {r ? <dl><dt>Network</dt><dd>{r.net}</dd><dt>Subnet mask</dt><dd>{r.mask}</dd><dt>Wildcard mask</dt><dd>{r.wild}</dd><dt>First host</dt><dd>{r.first}</dd><dt>Last host</dt><dd>{r.last}</dd><dt>Broadcast</dt><dd>{r.bcast}</dd><dt>Usable hosts</dt><dd>{r.hosts.toLocaleString('en-US')}</dd></dl> : <p className="bad">Write it like 10.0.5.20/22 or 10.0.5.20 255.255.252.0.</p>}</section>
    <section><h2>Practice</h2><p>Find the network and broadcast addresses of <code>{q}</code>.</p><form onSubmit={check}><label>Network address<input value={a.n} readOnly={res !== null} onChange={e => setA({ ...a, n: e.target.value })} /></label><label>Broadcast address<input value={a.b} readOnly={res !== null} onChange={e => setA({ ...a, b: e.target.value })} /></label><button className="primary">{res === null ? 'Check answer' : 'Next question'}</button></form>
      <div role="status">{res !== null && <p className={res ? 'ok' : 'bad'}>{res ? 'Correct.' : 'Not quite.'} The network is {k.net.split('/')[0]} and the broadcast address is {k.bcast}. Each /{q.split('/')[1]} network holds {(2 ** (32 - +q.split('/')[1])).toLocaleString('en-US')} addresses.</p>}{score[1] > 0 && <p className="muted">{score[0]} of {score[1]} correct</p>}</div></section></div>
}
export function Resources({ tab }: { tab: string }) {
  const T: [string, string][] = [['guides', 'Guides'], ['commands', 'Commands'], ['subnets', 'Subnets'], ['ports', 'Port numbers'], ['limits', 'What is simulated']], cur = T.some(([k]) => k === tab) ? tab : 'guides'
  return <main className="page"><h1>Resources</h1><nav className="subnav" aria-label="Resources">{T.map(([k, l]) => <a key={k} href={'#/resources/' + k} aria-current={k === cur ? 'page' : undefined}>{l}</a>)}</nav>
    {cur === 'guides' && <div className="guides">{GUIDES.map((g, i) => <details key={g.id} open={i === 0}><summary>{g.title}</summary>{g.body.map(p => <p key={p}>{p}</p>)}</details>)}</div>}
    {cur === 'commands' && <Commands />}{cur === 'subnets' && <Subnets />}
    {cur === 'ports' && <div className="tw"><table className="cmds"><thead><tr><th>Port</th><th>Protocol</th><th>Used for</th></tr></thead><tbody>{PORTS.map(p => <tr key={p[0]}><td><code>{p[0]}</code></td><td>{p[1]}</td><td>{p[2]}</td></tr>)}</tbody></table></div>}
    {cur === 'limits' && <><p className="lead">LabWire teaches real ideas with a simplified model. Know where it differs from real equipment.</p><ul className="limits">{LIMITS.map(l => <li key={l}>{l}</li>)}</ul></>}
  </main>
}
