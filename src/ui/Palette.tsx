import { useState } from 'react'
import type { Kind } from '../engine/net'
import { ROLES } from '../roles'
import { store, useStore } from '../store'
import { Icon } from './icons'

const ITEMS: { kind: Kind; name: string; about: string; group: string; role?: string }[] = [
  { kind: 'router', name: 'Router', about: '4 Ethernet and 2 serial ports', group: 'Network' },
  { kind: 'switch', name: 'Switch', about: '24 ports, layer 2', group: 'Network' },
  { kind: 'l3switch', name: 'Layer 3 switch', about: '24 ports, routes between VLANs', group: 'Network' },
  { kind: 'firewall', name: 'Firewall', about: '6 ports, zones and policies', group: 'Network' },
  { kind: 'ap', name: 'Access point', about: 'Wi-Fi with several networks', group: 'Network' },
  { kind: 'cloud', name: 'Internet', about: 'Provider side, answers as 8.8.8.8', group: 'Network' },
  { kind: 'pc', name: 'Computer', about: 'Wired', group: 'End devices' },
  { kind: 'laptop', name: 'Laptop', about: 'Wired or Wi-Fi', group: 'End devices' },
  { kind: 'camera', name: 'Security camera', about: 'Video on port 554', group: 'End devices' },
  ...ROLES.map(r => ({ kind: 'server' as Kind, name: r.name + ' server', about: r.about, group: 'Servers', role: r.id })),
]
export function Palette({ close }: { close: () => void }) {
  const st = useStore(), n = st.net, [q, setQ] = useState(''), [g, setG] = useState('All'), [place, setPlace] = useState({ b: '', f: 0 }), [last, setLast] = useState('')
  const bl = n.buildings.find(b => b.id === place.b) ?? n.buildings[0], f = Math.min(place.f, bl.floors - 1)
  const list = ITEMS.filter(i => (g === 'All' || i.group === g) && (i.name + ' ' + i.about + ' ' + i.group).toLowerCase().includes(q.trim().toLowerCase()))
  const add = (i: typeof ITEMS[0]) => { st.addDevice(i.kind, bl.id, f, i.role); setLast(store.net.dev(store.sel).host) }
  return <div className="palette" role="dialog" aria-label="Add a device" onKeyDown={e => { if (e.key === 'Escape') close() }}><header><h2>Add a device</h2><button onClick={close}>Close</button></header>
    <input type="search" autoFocus aria-label="Search devices" placeholder="Search devices, servers or ports" value={q} onChange={e => setQ(e.target.value)} />
    <div className="chips" role="group" aria-label="Type">{['All', 'Network', 'Servers', 'End devices'].map(x => <button key={x} aria-pressed={g === x} onClick={() => setG(x)}>{x}</button>)}</div>
    <div className="where"><label>Place in<select value={bl.id} onChange={e => setPlace({ b: e.target.value, f: 0 })}>{n.buildings.map(b => <option key={b.id}>{b.id}</option>)}</select></label>{bl.floors > 1 && <select aria-label="Floor" value={f} onChange={e => setPlace({ b: bl.id, f: +e.target.value })}>{Array.from({ length: bl.floors }, (_, k) => <option key={k} value={k}>{k ? 'Floor ' + k : 'Ground floor'}</option>)}</select>}</div>
    <ul>{list.map(i => <li key={i.name}><button onClick={() => add(i)}><Icon kind={i.kind} size={22} /><span><b>{i.name}</b><small>{i.about}</small></span></button></li>)}{!list.length && <li><p>Nothing matches. Try a port number, such as 443.</p></li>}</ul>
    <p role="status">{last && `${last} added.`}</p></div>
}
