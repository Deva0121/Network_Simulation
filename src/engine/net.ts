import { cidr, eui64, fmt6, in6, inNet, ip2n, len2mask, n2ip, net6, netOf, parse6, wildMatch } from './ip'

export type Kind = 'router' | 'l3switch' | 'switch' | 'firewall' | 'pc' | 'laptop' | 'server' | 'camera' | 'ap' | 'cloud'
export type Proto = 'icmp' | 'tcp' | 'udp'
export interface PortSec { on: boolean; max: number; sticky: boolean; violation: 'shutdown' | 'restrict' | 'protect'; macs: string[]; count: number }
export interface Iface {
  name: string; mac: string; shut: boolean; desc?: string
  ip?: number; len?: number; dhcp?: boolean
  l2?: boolean; mode?: 'access' | 'trunk'; vlan?: number; native?: number; allowed?: number[] | null
  portfast?: boolean; bpduguard?: boolean; channel?: { id: number; mode: string }
  psec?: PortSec; snoopTrust?: boolean; daiTrust?: boolean; err?: string
  encap?: number; encapNative?: boolean
  aclIn?: string; aclOut?: string; nat?: 'inside' | 'outside'; helper?: number[]; zone?: string
  ospfCost?: number; hello?: number
  speed?: number; duplex?: 'full' | 'half'; bw?: number; ser?: 'hdlc' | 'ppp'; clock?: number; noCdp?: boolean
  tsrc?: string; tdst?: number
  fhrp?: Fhrp[]
  v6?: { a: string; len: number }[]; v6on?: boolean; v6auto?: boolean; ll?: string; raOff?: boolean; ospf3?: { pid: number; area: number }
  ssid?: string; key?: string
}
export interface Fhrp { proto: 'hsrp' | 'vrrp'; grp: number; ip?: number; prio: number; preempt: boolean; track?: { id: number; dec: number } }
export interface Route6 { code: string; net: string; len: number; ad: number; metric: number; via?: string; ifc: string }
export interface Addr { a: number; w: number }
export interface AclRule { seq: number; act: 'permit' | 'deny'; proto: 'ip' | Proto; src: Addr; dst: Addr; dp?: number; est?: boolean; log?: boolean; hits: number }
export interface Acl { type: 'standard' | 'extended'; rules: AclRule[] }
export interface Policy { seq: number; from: string; to: string; act: 'permit' | 'deny'; proto: 'ip' | Proto; src: Addr; dst: Addr; dp?: number; hits: number }
export interface Pool { domain?: string; lease?: number; name: string; net?: number; len?: number; gw?: number; dns?: number }
export interface Lease { ip: number; mac: string; pool: string }
export interface Place { b: string; f: number }
export interface Device {
  id: string; host: string; kind: Kind; x: number; y: number; place: Place
  ifs: Iface[]; vlans: Record<number, string>; statics: { net: number; len: number; via: number; ad: number; track?: number }[]
  gw?: number; dns?: number; routing: boolean
  ospf?: { pid: number; rid?: number; nets: { a: number; w: number; area: number }[]; passive: string[]; defOrig?: boolean; redist?: boolean }
  acls: Record<string, Acl>; natList?: { acl: string; ifc: string }; natPools?: { name: string; from: number; to: number; len: number }[]; natDyn?: { acl: string; pool: string; over: boolean }
  natStatic: { proto?: Proto; il: number; lp?: number; ig: number; gp?: number }[]
  xlate: { proto: Proto; il: number; lp: number; ig: number; gp: number }[]
  pools: Pool[]; excluded: [number, number][]; leases: Lease[]
  stp: Record<number, number>
  snoop: { on: boolean; vlans: number[]; binds: { mac: string; ip: number; vlan: number; ifc: string }[] }; dai: number[]
  zones: string[]; policies: Policy[]; sessions: string[]
  users: { name: string; priv: number; secret: string }[]; enable?: string; domain?: string; rsa?: number; sshv2?: boolean
  vty: { transport: 'all' | 'ssh' | 'telnet' | 'none'; login?: 'local' | 'password'; password?: string; acl?: string; timeout?: number }
  eigrp?: { as: number; nets: { a: number; w: number }[]; passive: string[] }
  bgp?: { as: number; rid?: number; nbrs: { ip: number; as: number; src?: string; self?: boolean }[]; nets: { net: number; len: number }[] }
  v6routing?: boolean; statics6?: { net: string; len: number; via?: string; ifc?: string; ad: number }[]; gw6?: string; ospf3?: { pid: number; rid?: number; passive: string[] }
  sla?: { id: number; dst?: number; freq: number; on: boolean }[]; tracks?: { id: number; ifc?: string; sla?: number }[]
  snmp?: { name: string; rw: boolean; acl?: string }[]; snmpLoc?: string; snmpContact?: string; logTrap?: string; stamps?: boolean; minPw?: number
  stpMode?: 'pvst' | 'rapid-pvst' | 'mst'; mst?: { name: string; rev: number; map: Record<number, number[]>; prio: Record<number, number> }
  lldp?: boolean; noCdp?: boolean; ssids?: { name: string; vlan?: number; key?: string }[]
  logHost?: number; ntp?: number; banner?: string; pwEnc?: boolean; httpServer?: boolean
  services: string[]; names?: Record<string, number>; spoof?: number; vms?: boolean; beacon?: { to: number; port: number }
  mac: Record<string, { vlan: number; port: string }>; arp: Record<number, string>; logs: string[]; saved?: string
}
export interface Link { id: string; a: string; ap: string; b: string; bp: string; wifi?: boolean }
export interface Building { id: string; type: 'office' | 'tower' | 'datacenter'; floors: number }
export interface Pkt6 { src: string; dst: string; proto: Proto; sport: number; dport: number; ttl: number }
export interface Pkt { src: number; dst: number; proto: Proto; sport: number; dport: number; ttl: number; reply?: boolean }
export interface Hop { dev: string; note: string; ok: boolean; l3?: number; l6?: string }
export interface Seg { link: string; from: string }
export interface Trace { ok: boolean; hops: Hop[]; segs: Seg[]; reason: string; end?: string; at?: number; at6?: string }
export interface Result { ok: boolean; reason: string; fwd: Trace; back?: Trace }
export interface Route { code: string; net: number; len: number; ad: number; metric: number; via?: number; ifc?: string }
interface Nbr { rid: number; ip: number; ifc: string; dev: string; area: number }
interface Nbr6 { rid: number; ll: string; ifc: string; dev: string; area: number }
export interface BgpPath { net: number; len: number; path: number[]; nh: number; from: number; ibgp: boolean; best?: boolean }
interface Arrival { dev: Device; ifc: Iface; steps: { sw?: Device; inn?: Iface; out?: Iface; vlan?: number }[]; segs: Seg[] }

export const isSwitch = (d: Device) => d.kind === 'switch' || d.kind === 'l3switch'
export const isBridge = (d: Device) => isSwitch(d) || d.kind === 'ap'
export const isRouter = (d: Device) => d.kind === 'router' || d.kind === 'firewall' || d.kind === 'cloud'
export const isHost = (d: Device) => ['pc', 'laptop', 'server', 'camera'].includes(d.kind)
export const hasCli = (d: Device) => isRouter(d) ? d.kind !== 'cloud' : isSwitch(d) || d.kind === 'ap'
export const ANY: Addr = { a: 0, w: 0xffffffff }
export const SERVICE_PORTS: Record<string, [Proto, number]> = {
  http: ['tcp', 80], https: ['tcp', 443], dns: ['udp', 53], ssh: ['tcp', 22], rdp: ['tcp', 3389], syslog: ['udp', 514], sql: ['tcp', 3306], rtsp: ['tcp', 554], ntp: ['udp', 123], c2: ['tcp', 4444], app: ['tcp', 8080], smb: ['tcp', 445], smtp: ['tcp', 25], imaps: ['tcp', 993], ldap: ['tcp', 389], ldaps: ['tcp', 636], proxy: ['tcp', 3128], backup: ['tcp', 10000],
}

const PORTS: Record<Kind, string[]> = {
  router: [...seq('GigabitEthernet0/', 0, 3), 'Serial0/0/0', 'Serial0/0/1'], firewall: seq('GigabitEthernet0/', 0, 5), cloud: seq('GigabitEthernet0/', 0, 7),
  switch: seq('GigabitEthernet0/', 1, 24), l3switch: seq('GigabitEthernet0/', 1, 24),
  pc: ['Eth0'], laptop: ['Eth0'], server: ['Eth0'], camera: ['Eth0'], ap: ['Eth0', ...seq('Wlan', 0, 7)],
}
function seq(p: string, a: number, b: number) { return Array.from({ length: b - a + 1 }, (_, i) => p + (a + i)) }

export class Net {
  devices: Device[] = []
  links: Link[] = []
  buildings: Building[] = [{ id: 'HQ', type: 'office', floors: 2 }]
  /** The most recent packet test, for the packet inspector. Not saved. */
  last: { from: string; dst: number | string; proto: Proto; port: number; r: Result } | null = null
  private macN = 1
  private eph = 49152
  private linkN = 1
  private cStp: Record<number, { root: Device; blocked: Set<string>; roles: Record<string, string>; cost: Record<string, number> }> | null = null
  private cRib: Record<string, Route[]> | null = null
  private cIgp: Record<string, Route[]> | null = null
  private cBgp: { rib: Record<string, Route[]>; up: Record<string, number[]>; tab: Record<string, BgpPath[]> } | null = null
  private c6: { rib: Record<string, Route6[]>; auto: Record<string, { a: string; len: number; gw: string } | null>; nbr: Record<string, Nbr6[]> | null } | null = null
  private cNbr: Record<string, Nbr[]> | null = null

  toJSON() { return { devices: this.devices, links: this.links, buildings: this.buildings, macN: this.macN, eph: this.eph, linkN: this.linkN } }
  static from(o: any): Net {
    const n = new Net(), c = JSON.parse(JSON.stringify(o))
    if (!Array.isArray(c.devices) || !Array.isArray(c.links)) throw new Error('This file is not a LabWire network.')
    for (const d of c.devices) if (typeof d.id !== 'string' || !(d.kind in PORTS) || !Array.isArray(d.ifs)) throw new Error('This file is not a LabWire network.')
    Object.assign(n, { devices: c.devices, links: c.links, buildings: c.buildings ?? n.buildings, macN: c.macN ?? 1, eph: c.eph ?? 49152, linkN: c.linkN ?? 1 })
    return n
  }
  clone() { return Net.from(this) }

  // ---- building ----
  add(kind: Kind, id: string, x = 0, y = 0, place: Place = { b: this.buildings[0].id, f: 0 }): Device {
    const mk = (name: string): Iface => {
      const i: Iface = { name, mac: this.newMac(), shut: kind === 'router' || kind === 'firewall' }
      if (kind === 'switch' || kind === 'l3switch' || kind === 'ap') Object.assign(i, { l2: true, mode: 'access', vlan: 1, native: 1, allowed: null })
      return i
    }
    const d: Device = {
      id, host: id, kind, x, y, place, ifs: PORTS[kind].map(mk), vlans: { 1: 'default' }, statics: [], routing: kind === 'router' || kind === 'firewall' || kind === 'cloud',
      acls: {}, natStatic: [], xlate: [], pools: [], excluded: [], leases: [], stp: {}, snoop: { on: false, vlans: [], binds: [] }, dai: [],
      zones: [], policies: [], sessions: [], users: [], vty: { transport: 'all' }, services: kind === 'camera' ? ['rtsp'] : [], mac: {}, arp: {}, logs: [],
    }
    this.devices.push(d); this.touch(); return d
  }
  private newMac() { const n = this.macN++; return '024c.57' + (n >> 16 & 255).toString(16).padStart(2, '0') + '.' + (n & 65535).toString(16).padStart(4, '0') }
  dev(id: string): Device { const d = this.devices.find(d => d.id === id); if (!d) throw new Error('No device ' + id); return d }
  ifc(d: Device, name: string) { return d.ifs.find(i => i.name === name) }
  ensureIf(d: Device, name: string): Iface {
    let i = this.ifc(d, name)
    if (!i) {
      i = { name, mac: d.ifs[0].mac, shut: false }
      const sub = /^(.*)\.(\d+)$/.exec(name)
      if (!sub && name.startsWith('Port-channel')) Object.assign(i, { l2: true, mode: 'access', vlan: 1, native: 1, allowed: null })
      d.ifs.push(i)
    }
    return i
  }
  freePort(d: Device, wifi = false) { return d.ifs.find(i => this.isPhys(i) && (d.kind !== 'ap' || i.name.startsWith('Wlan') === wifi) && !this.linkAt(d.id, i.name))?.name }
  isPhys(i: Iface) { return /^(GigabitEthernet|Serial|Eth|Wlan)/.test(i.name) && !i.name.includes('.') }
  connect(a: string, ap: string, b: string, bp: string): Link {
    if (a === b) throw new Error('Pick two different devices.')
    if (ap.startsWith('Serial') !== bp.startsWith('Serial')) throw new Error('A serial port only connects to another serial port.')
    if (ap.startsWith('Wlan') !== bp.startsWith('Wlan') && (ap.startsWith('Wlan') ? this.dev(b) : this.dev(a)).kind !== 'laptop') throw new Error('Only a laptop can join Wi-Fi.')
    if (this.linkAt(a, ap) || this.linkAt(b, bp)) throw new Error('That port already has a cable in it.')
    const l: Link = { id: 'L' + this.linkN++, a, ap, b, bp }
    if (ap.startsWith('Wlan') || bp.startsWith('Wlan')) l.wifi = true
    this.links.push(l); this.touch(); return l
  }
  unlink(id: string) { this.links = this.links.filter(l => l.id !== id); this.touch() }
  remove(id: string) { this.links = this.links.filter(l => l.a !== id && l.b !== id); this.devices = this.devices.filter(d => d.id !== id); this.touch() }
  linkAt(dev: string, port: string) { return this.links.find(l => (l.a === dev && l.ap === port) || (l.b === dev && l.bp === port)) }
  peer(dev: string, port: string): [Device, Iface, Link] | null {
    const l = this.linkAt(dev, port); if (!l) return null
    const [pd, pp] = l.a === dev && l.ap === port ? [l.b, l.bp] : [l.a, l.ap]
    const d = this.dev(pd); return [d, this.ifc(d, pp)!, l]
  }
  /** Call after any change to config or cabling. */
  touch() {
    this.cStp = null; this.cRib = null; this.cNbr = null; this.cIgp = null; this.cBgp = null; this.c6 = null
    for (const d of this.devices) if (d.kind === 'ap' && d.ssids?.length) { // Wi-Fi clients land in the VLAN of the network they joined
      for (const i of d.ifs) if (i.name.startsWith('Wlan')) { const v = d.ssids.find(s => s.name === this.peer(d.id, i.name)?.[1].ssid)?.vlan ?? 1; i.vlan = v; d.vlans[v] ??= 'WLAN' + v }
      d.ifs[0].mode = d.ssids.some(s => s.vlan) ? 'trunk' : 'access'
    }
    for (const d of this.devices) for (const i of d.ifs) if (i.duplex && this.isPhys(i) && this.duplexClash(d, i)) this.log(d, `%CDP-4-DUPLEX_MISMATCH: duplex mismatch discovered on ${short(i.name)}`)
    for (const d of this.devices) for (const i of d.ifs)
      if (i.bpduguard && !i.err && this.isPhys(i) && this.up(d, i)) {
        const p = this.peer(d.id, i.name)
        if (p && isSwitch(p[0])) { i.err = 'bpduguard'; this.log(d, `%PM-4-ERR_DISABLE: bpduguard error detected on ${short(i.name)}, putting ${short(i.name)} in err-disable state`) }
      }
  }
  log(d: Device, m: string) { if (d.logs[d.logs.length - 1] !== m) d.logs.push(m); if (d.logs.length > 200) d.logs.shift() }

  // ---- interface state ----
  up(d: Device, i: Iface): boolean {
    if (i.shut || i.err) return false
    if (i.name.startsWith('Loopback')) return true
    if (i.name.startsWith('Vlan')) { const v = +i.name.slice(4); return !!d.vlans[v] && d.ifs.some(p => p.l2 && this.isPhys(p) && this.up(d, p) && this.carries(p, v)) }
    if (i.name.startsWith('Port-channel')) return d.ifs.some(p => p.channel?.id === +i.name.slice(12) && this.bundled(d, p))
    if (i.name.includes('.')) return this.up(d, this.ifc(d, i.name.split('.')[0])!)
    if (i.name.startsWith('Tunnel')) { const s = this.tunSrc(d, i); return s !== undefined && i.tdst !== undefined }
    return this.carrier(d, i) && !this.lineFault(d, i)
  }
  /** Signal on the cable, before the two ends have agreed on how to use it. */
  carrier(d: Device, i: Iface) { if (i.shut || i.err) return false; const p = this.peer(d.id, i.name); return !!p && !p[1].shut && !p[1].err }
  lineFault(d: Device, i: Iface): string {
    const p = this.peer(d.id, i.name); if (!p) return ''
    if (i.name.startsWith('Serial')) return (i.ser ?? 'hdlc') !== (p[1].ser ?? 'hdlc') ? `encapsulation is ${i.ser ?? 'hdlc'} here and ${p[1].ser ?? 'hdlc'} at the other end` : ''
    if (p[2].wifi) { const [ap, lap] = d.kind === 'ap' ? [d, p[1]] : [p[0], i]; if (!ap.ssids?.length) return ''; const s = ap.ssids.find(s => s.name === lap.ssid); return !s ? 'not joined to a network this access point offers' : (s.key ?? '') !== (lap.key ?? '') ? 'the Wi-Fi password does not match' : '' }
    return i.speed && p[1].speed && i.speed !== p[1].speed ? `speed is ${i.speed} here and ${p[1].speed} at the other end` : ''
  }
  /** Effective duplex. A port left on auto falls back to half when the other end is set by hand (IEEE 802.3 parallel detection). */
  duplexOf(d: Device, i: Iface): 'full' | 'half' { if (i.duplex) return i.duplex; const p = this.peer(d.id, i.name); return p?.[1].duplex && (p[1].speed ?? 1000) < 1000 ? 'half' : 'full' }
  duplexClash(d: Device, i: Iface) { const p = this.peer(d.id, i.name); return !!p && this.up(d, i) && this.duplexOf(d, i) !== this.duplexOf(p[0], p[1]) }
  bwOf(i: Iface) { return i.bw ?? (i.name.startsWith('Serial') ? 1544 : i.name.startsWith('Tunnel') ? 100 : i.name.startsWith('Loop') ? 8000000 : i.speed ? i.speed * 1000 : 1000000) }
  private delayOf(i: Iface) { return i.name.startsWith('Serial') ? 2000 : i.name.startsWith('Tunnel') ? 5000 : i.name.startsWith('Loop') ? 500 : (i.speed ?? 1000) >= 1000 ? 1 : 10 }
  private tunSrc(d: Device, i: Iface): number | undefined { if (!i.tsrc) return; const n = ip2n(i.tsrc); if (n >= 0) return this.l3real(d).some(x => x.ip === n) ? n : undefined; const x = this.ifc(d, i.tsrc); return x && x.ip !== undefined && !x.name.startsWith('Tunnel') && this.up(d, x) ? x.ip : undefined }
  private l3real(d: Device) { return d.ifs.filter(i => i.ip !== undefined && !i.name.startsWith('Tunnel') && this.up(d, i)) }
  carries(i: Iface, v: number) { return i.mode === 'trunk' ? !i.allowed || i.allowed.includes(v) : i.vlan === v }
  /** P bundled, I stand-alone, s suspended, D down */
  bundleState(d: Device, i: Iface): 'P' | 'I' | 's' | 'D' {
    if (!i.channel || !this.up(d, i)) return 'D'
    const p = this.peer(d.id, i.name)!, m = i.channel.mode, o = p[1].channel?.mode
    if (!isSwitch(p[0])) return m === 'on' ? 's' : 'I'
    if (!o) return m === 'on' ? 's' : 'I'
    const ok = (m === 'on' && o === 'on') || (m === 'active' && (o === 'active' || o === 'passive')) || (m === 'passive' && o === 'active') ||
      (m === 'desirable' && (o === 'desirable' || o === 'auto')) || (m === 'auto' && o === 'desirable')
    return ok ? 'P' : m === 'on' || o === 'on' ? 's' : 'I'
  }
  bundled(d: Device, i: Iface) { return this.bundleState(d, i) === 'P' }
  private lead(d: Device, i: Iface) { return this.bundled(d, i) ? d.ifs.find(p => p.channel?.id === i.channel!.id && this.bundled(d, p))! : i }
  l2up(d: Device, i: Iface) { return this.up(d, i) && !(i.channel && this.bundleState(d, i) === 's') }

  // ---- spanning tree ----
  stp(v: number) {
    this.cStp ??= {}
    if (this.cStp[v]) return this.cStp[v]
    const sws = this.devices.filter(d => isSwitch(d) && d.vlans[v])
    const inst = (d: Device) => d.stpMode === 'mst' ? +(Object.entries(d.mst?.map ?? {}).find(([, vs]) => vs.includes(v))?.[0] ?? 0) : v, bid = (d: Device) => d.stpMode === 'mst' ? (d.mst?.prio[inst(d)] ?? 32768) + inst(d) : (d.stp[v] ?? 32768) + v
    const cmp = (a: Device, b: Device) => bid(a) - bid(b) || (a.ifs[0].mac < b.ifs[0].mac ? -1 : a === b ? 0 : 1)
    type E = { a: Device; ai: Iface; b: Device; bi: Iface; c: number }
    const es: E[] = []
    for (const l of this.links) {
      const a = this.dev(l.a), b = this.dev(l.b); if (!sws.includes(a) || !sws.includes(b)) continue
      const ai = this.ifc(a, l.ap)!, bi = this.ifc(b, l.bp)!
      if (!ai.l2 || !bi.l2 || !this.l2up(a, ai) || !this.l2up(b, bi) || !this.carries(ai, v) || !this.carries(bi, v)) continue
      if (this.lead(a, ai) !== ai) continue
      es.push({ a, ai, b, bi, c: this.bundled(a, ai) ? 3 : 4 })
    }
    const blocked = new Set<string>(), roles: Record<string, string> = {}, cost: Record<string, number> = {}
    const seen = new Set<Device>(); let top: Device | undefined
    for (const r of [...sws].sort(cmp)) {
      if (seen.has(r)) continue
      top ??= r
      const dist = new Map<Device, number>([[r, 0]]), rootPort = new Map<Device, E>()
      const todo = new Set<Device>([r]), done = new Set<Device>()
      while (todo.size) {
        const u = [...todo].sort((x, y) => dist.get(x)! - dist.get(y)! || cmp(x, y))[0]; todo.delete(u); done.add(u)
        for (const e of es) {
          const w = e.a === u ? e.b : e.b === u ? e.a : null; if (!w || done.has(w)) continue
          const nd = dist.get(u)! + e.c
          if (!dist.has(w) || nd < dist.get(w)!) { dist.set(w, nd); rootPort.set(w, e) } // ties keep the lower bridge ID, then lower port
          todo.add(w)
        }
      }
      for (const d of done) { seen.add(d); cost[d.id] = dist.get(d)! }
      for (const e of es) if (done.has(e.a)) {
        const aFirst = dist.get(e.a)! - dist.get(e.b)! || cmp(e.a, e.b)
        const [des, di, oth, oi] = aFirst < 0 ? [e.a, e.ai, e.b, e.bi] : [e.b, e.bi, e.a, e.ai]
        roles[des.id + '|' + di.name] = 'Desg'
        if (rootPort.get(oth) === e) roles[oth.id + '|' + oi.name] = 'Root'
        else { roles[oth.id + '|' + oi.name] = 'Altn'; blocked.add(oth.id + '|' + oi.name) }
      }
    }
    return (this.cStp[v] = { root: top!, blocked, roles, cost })
  }
  isBlocked(d: Device, i: Iface, v: number) { return isSwitch(d) && this.stp(v).blocked.has(d.id + '|' + this.lead(d, i).name) }

  // ---- layer 2 walk: everywhere a broadcast from this interface arrives ----
  private walk(d: Device, i: Iface, quiet = false, drops?: string[]): Arrival[] {
    const out: Arrival[] = [], seen = new Set<string>(), mac = i.mac
    type Q = { d: Device; i: Iface; tag: number | null; steps: Arrival['steps']; segs: Seg[] }
    const q: Q[] = []
    const flood = (sw: Device, v: number, inn: Iface | undefined, steps: Arrival['steps'], segs: Seg[]) => {
      if (seen.has(sw.id + '|' + v)) return
      seen.add(sw.id + '|' + v)
      if (inn && !quiet) sw.mac[mac] = { vlan: v, port: inn.channel && this.bundled(sw, inn) ? 'Port-channel' + inn.channel.id : inn.name }
      const svi = this.ifc(sw, 'Vlan' + v)
      if (inn && svi && svi.ip !== undefined && this.up(sw, svi)) out.push({ dev: sw, ifc: svi, steps: [...steps, { sw, inn, vlan: v }], segs })
      for (const p of sw.ifs) {
        if (!p.l2 || !this.isPhys(p) || p === inn || !this.l2up(sw, p) || !this.carries(p, v) || this.isBlocked(sw, p, v)) continue
        if (this.lead(sw, p) !== p || (inn && this.lead(sw, inn) === p)) continue
        q.push({ d: sw, i: p, tag: p.mode === 'trunk' && p.native !== v ? v : null, steps: [...steps, { sw, inn, out: p, vlan: v }], segs })
      }
    }
    if (i.name.startsWith('Vlan')) flood(d, +i.name.slice(4), undefined, [], [])
    else if (i.name.startsWith('Tunnel')) {
      const src = this.tunSrc(d, i); if (src === undefined || i.tdst === undefined) return out
      const h = this.hopReach(d, i.tdst), far = h && this.dev(h.end), t = far && far.ifs.find(x => x.name.startsWith('Tunnel') && this.up(far, x) && this.tunSrc(far, x) === i.tdst && x.tdst === src)
      if (t && this.hopReach(far!, src)) out.push({ dev: far!, ifc: t, steps: [], segs: h!.segs }); else drops?.push('The far end of the tunnel is not reachable, or its source and destination do not mirror this end')
      return out
    } else if (i.name.startsWith('Port-channel')) { const m = d.ifs.find(p => p.channel?.id === +i.name.slice(12) && this.bundled(d, p)); if (m) q.push({ d, i: m, tag: null, steps: [], segs: [] }) }
    else {
      const phys = i.name.includes('.') ? this.ifc(d, i.name.split('.')[0])! : i
      q.push({ d, i: phys, tag: i.encap && !i.encapNative ? i.encap : null, steps: [], segs: [] })
    }
    while (q.length) {
      const c = q.shift()!
      if (!this.up(c.d, c.i)) continue
      const [p, pi, l] = this.peer(c.d.id, c.i.name)!, segs = [...c.segs, { link: l.id, from: c.d.id }]
      if (isBridge(p) && pi.l2) {
        const v = pi.mode === 'trunk' ? c.tag ?? pi.native! : c.tag === null || c.tag === pi.vlan ? pi.vlan! : -1
        if (v < 0 || !this.carries(pi, v)) { drops?.push(`${p.host} dropped the frame: VLAN ${c.tag ?? v} is not carried on ${short(pi.name)}`); continue }
        if (!p.vlans[v]) { drops?.push(`${p.host} dropped the frame: VLAN ${v} does not exist on this switch`); continue }
        if (!this.l2up(p, pi) || this.isBlocked(p, pi, v)) continue
        if (!quiet && !this.psec(p, pi, mac)) { drops?.push(`${p.host} dropped the frame: port security on ${short(pi.name)}`); continue }
        flood(p, v, pi, c.steps, segs)
      } else {
        const po = pi.channel && this.bundled(p, pi) ? this.ifc(p, 'Port-channel' + pi.channel.id) : undefined, t = po ?? (c.tag === null ? p.ifs.find(s => s.encapNative && s.name.startsWith(pi.name + '.')) ?? pi : p.ifs.find(s => s.name.startsWith(pi.name + '.') && s.encap === c.tag && !s.encapNative))
        if (t && this.up(p, t)) out.push({ dev: p, ifc: t, steps: c.steps, segs })
      }
    }
    return out
  }
  /** Follows connected and untracked static routes only. Used where a routing protocol must not depend on its own result. */
  hopReach(d: Device, ip: number, segs: Seg[] = [], n = 0): { end: string; segs: Seg[] } | null {
    if (this.l3real(d).some(i => i.ip === ip)) return { end: d.id, segs }
    if (n > 20) return null
    const c = this.l3real(d).map(i => ({ net: i.ip!, len: i.len!, via: undefined as number | undefined, i })), st = (d.routing ? d.statics.filter(s => s.track === undefined).sort((a, b) => a.ad - b.ad) : d.gw !== undefined ? [{ net: 0, len: 0, via: d.gw }] : []).flatMap(s => { const x = c.find(c => inNet(s.via, c.net, c.len)); return x ? [{ net: s.net, len: s.len, via: s.via as number | undefined, i: x.i }] : [] })
    const r = [...c, ...st].filter(r => inNet(ip, r.net, r.len)).sort((a, b) => b.len - a.len)[0]; if (!r) return null
    const a = this.walk(d, r.i, true).find(a => a.ifc.ip === (r.via ?? ip)); if (!a || (!a.dev.routing && a.ifc.ip !== ip)) return null
    return this.hopReach(a.dev, ip, [...segs, ...a.segs], n + 1)
  }
  trackUp(d: Device, id: number): boolean {
    const t = d.tracks?.find(t => t.id === id); if (!t) return false
    if (t.ifc) { const i = this.ifc(d, t.ifc); return !!i && this.up(d, i) }
    const s = d.sla?.find(s => s.id === t.sla); if (!s?.on || s.dst === undefined) return false
    const h = this.hopReach(d, s.dst); return !!h && (h.end === d.id || this.l3real(d).some(i => !!this.hopReach(this.dev(h.end), i.ip!)))
  }
  fhrpPrio(d: Device, f: Fhrp) { return f.prio - (f.track && !this.trackUp(d, f.track.id) ? f.track.dec : 0) }
  /** The router that answers for a shared gateway: highest priority, then highest address. */
  fhrpActive(d: Device, i: Iface, f: Fhrp): boolean {
    if (f.ip === undefined || !this.up(d, i) || i.ip === undefined) return false
    const me = this.fhrpPrio(d, f)
    return !this.walk(d, i, true).some(a => a.dev !== d && a.ifc.ip !== undefined && a.ifc.fhrp?.some(g => g.proto === f.proto && g.grp === f.grp && g.ip === f.ip && (this.fhrpPrio(a.dev, g) > me || (this.fhrpPrio(a.dev, g) === me && a.ifc.ip! > i.ip!))))
  }
  private vip(d: Device, i: Iface, ip: number) { return !!i.fhrp?.some(f => f.ip === ip && this.fhrpActive(d, i, f)) }
  owns(d: Device, ip: number) { return this.l3ifs(d).some(i => i.ip === ip || this.vip(d, i, ip)) }
  private psec(d: Device, i: Iface, mac: string) {
    const s = i.psec; if (!s?.on || s.macs.includes(mac)) return true
    if (s.macs.length < s.max) { s.macs.push(mac); return true }
    s.count++
    if (s.violation !== 'protect') this.log(d, `%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${mac} on port ${short(i.name)}.`)
    if (s.violation === 'shutdown') { i.err = 'psecure-violation'; this.log(d, `%PM-4-ERR_DISABLE: psecure-violation error detected on ${short(i.name)}, putting ${short(i.name)} in err-disable state`); this.touch() }
    return false
  }

  // ---- ARP, including dynamic ARP inspection ----
  private daiOk(steps: Arrival['steps'], from: 'src' | 'dst', ip: number, mac: string) {
    for (const s of steps) {
      if (!s.sw || !s.sw.dai.includes(s.vlan!)) continue
      const port = from === 'src' ? s.inn : s.out; if (!port || port.daiTrust) continue
      if (!s.sw.snoop.binds.some(b => b.ip === ip && b.mac === mac && b.vlan === s.vlan)) {
        this.log(s.sw, `%SW_DAI-4-DHCP_SNOOPING_DENY: Invalid ARP on ${short(port.name)}, vlan ${s.vlan}. ([${mac}/${n2ip(ip)}])`)
        return false
      }
    }
    return true
  }
  private resolve(d: Device, i: Iface, ip: number, ignoreSpoof = false): { a?: Arrival; spoof?: boolean; why: string } {
    const drops: string[] = [], all = this.walk(d, i, false, drops)
    const cand = all.filter(a => a.dev !== d && ((a.ifc.ip === ip) || this.vip(a.dev, a.ifc, ip) || (!ignoreSpoof && a.dev.spoof === ip && a.ifc.ip !== undefined) ||
      (a.ifc.nat === 'outside' && (a.dev.natStatic.some(s => s.ig === ip) || a.dev.xlate.some(x => x.ig === ip)))))
      .sort((x, y) => +(y.dev.spoof === ip) - +(x.dev.spoof === ip))
    let blocked = false
    for (const a of cand) {
      if (i.ip !== undefined && !this.daiOk(a.steps, 'src', i.ip, i.mac)) { blocked = true; continue }
      if (!this.daiOk(a.steps, 'dst', ip, a.ifc.mac)) { blocked = true; continue }
      this.learnBack(a); d.arp[ip] = a.ifc.mac
      if (i.ip !== undefined) a.dev.arp[i.ip] = i.mac
      return { a, spoof: a.dev.spoof === ip, why: '' }
    }
    return { why: blocked ? 'ARP was dropped by dynamic ARP inspection' : `No ARP reply from ${n2ip(ip)}` + (drops.length ? `. ${drops[0]}` : '') }
  }
  private learnBack(a: Arrival) { for (const s of a.steps) if (s.sw && s.out && this.psec(s.sw, s.out, a.ifc.mac)) s.sw.mac[a.ifc.mac] = { vlan: s.vlan!, port: s.out.channel && this.bundled(s.sw, s.out) ? 'Port-channel' + s.out.channel.id : s.out.name } }

  // ---- routing ----
  l3ifs(d: Device) { return d.ifs.filter(i => i.ip !== undefined && this.up(d, i)) }
  private ospfIfs(d: Device) {
    if (!d.ospf || !d.routing) return []
    return this.l3ifs(d).flatMap(i => { const n = d.ospf!.nets.find(n => wildMatch(i.ip!, n.a, n.w)); return n ? [{ i, area: n.area, cost: i.ospfCost ?? Math.max(1, Math.floor(1e5 / this.bwOf(i))) }] : [] })
  }
  rid(d: Device) {
    if (d.ospf?.rid !== undefined) return d.ospf.rid
    const l = this.l3ifs(d), lo = l.filter(i => i.name.startsWith('Loop'))
    return Math.max(0, ...(lo.length ? lo : l).map(i => i.ip!))
  }
  neighbors(d: Device) { this.ospfCompute(); return this.cNbr![d.id] ?? [] }
  private ospfCompute() {
    if (this.cNbr) return
    const nb: Record<string, Nbr[]> = {}; this.cNbr = nb
    for (const d of this.devices) {
      const mine = this.ospfIfs(d); if (!mine.length) continue
      nb[d.id] = []
      for (const { i, area } of mine) {
        if (d.ospf!.passive.includes(i.name) || i.name.startsWith('Loop')) continue
        for (const a of this.walk(d, i, true)) {
          if (a.dev === d) continue
          const o = this.ospfIfs(a.dev).find(x => x.i === a.ifc)
          if (!o || o.area !== area || a.ifc.len !== i.len || !inNet(a.ifc.ip!, i.ip!, i.len!) || a.dev.ospf!.passive.includes(a.ifc.name)) continue
          if ((a.ifc.hello ?? 10) !== (i.hello ?? 10) || this.rid(a.dev) === this.rid(d)) continue
          nb[d.id].push({ rid: this.rid(a.dev), ip: a.ifc.ip!, ifc: i.name, dev: a.dev.id, area })
        }
      }
    }
  }
  routes(d: Device): Route[] {
    this.cRib ??= {}; if (this.cRib[d.id]) return this.cRib[d.id]
    return (this.cRib[d.id] = d.bgp && d.routing ? this.best([...this.igp(d), ...(this.bgpCompute().rib[d.id] ?? [])]) : this.igp(d))
  }
  private best(all: Route[]) {
    const best = new Map<string, Route>()
    for (const r of all) { const k = r.net + '/' + r.len, b = best.get(k); if (!b || r.ad < b.ad || (r.ad === b.ad && r.metric < b.metric)) best.set(k, r) }
    return [...best.values()].sort((a, b) => a.net - b.net || a.len - b.len)
  }
  private igp(d: Device): Route[] {
    this.cIgp ??= {}
    if (this.cIgp[d.id]) return this.cIgp[d.id]
    const all: Route[] = this.l3ifs(d).map(i => ({ code: 'C', net: netOf(i.ip!, i.len!), len: i.len!, ad: 0, metric: 0, ifc: i.name }))
    const conn = [...all]
    if (d.routing) {
      for (const s of d.statics) { if (s.track !== undefined && !this.trackUp(d, s.track)) continue; const c = conn.find(c => inNet(s.via, c.net, c.len)); if (c) all.push({ code: s.len === 0 ? 'S*' : 'S', net: s.net, len: s.len, ad: s.ad, metric: 0, via: s.via, ifc: c.ifc }) }
      if (d.ospf) this.ospfRoutes(d, all)
      if (d.eigrp) this.eigrpRoutes(d, all)
    } else if (d.gw !== undefined) { const c = conn.find(c => inNet(d.gw!, c.net, c.len)); if (c) all.push({ code: 'S*', net: 0, len: 0, ad: 1, metric: 0, via: d.gw, ifc: c.ifc }) }
    return (this.cIgp[d.id] = this.best(all))
  }
  private ospfRoutes(d: Device, all: Route[]) {
    this.ospfCompute()
    const costOf = (x: Device, ifc: string) => this.ospfIfs(x).find(o => o.i.name === ifc)?.cost ?? 1
    const dist: Record<string, number> = { [d.id]: 0 }, hop: Record<string, { via: number; ifc: string }> = {}, done = new Set<string>()
    for (;;) {
      const u = Object.keys(dist).filter(k => !done.has(k)).sort((a, b) => dist[a] - dist[b])[0]; if (!u) break
      done.add(u)
      for (const n of this.cNbr![u] ?? []) {
        const c = dist[u] + costOf(this.dev(u), n.ifc)
        if (dist[n.dev] === undefined || c < dist[n.dev]) { dist[n.dev] = c; hop[n.dev] = u === d.id ? { via: n.ip, ifc: n.ifc } : hop[u] }
      }
    }
    const areas = new Set(this.ospfIfs(d).map(o => o.area))
    for (const id of done) {
      if (id === d.id) continue
      const o = this.dev(id)
      for (const x of this.ospfIfs(o)) { const len = x.i.name.startsWith('Loop') ? 32 : x.i.len!; all.push({ code: areas.has(x.area) ? 'O' : 'O IA', net: netOf(x.i.ip!, len), len, ad: 110, metric: dist[id] + x.cost, ...hop[id] }) }
      if (o.ospf!.redist) for (const x of o.statics) if (x.len && this.l3ifs(o).some(i => inNet(x.via, i.ip!, i.len!))) all.push({ code: 'O E2', net: x.net, len: x.len, ad: 110, metric: 20 + dist[id] / 1e4, ...hop[id] })
      if (o.ospf!.defOrig && this.staticDefault(o)) all.push({ code: 'O*E2', net: 0, len: 0, ad: 110, metric: 1 + dist[id] / 1e4, ...hop[id] })
    }
  }
  // ---- EIGRP: classic metric, 256 * (10^7 / lowest bandwidth + total delay) ----
  private eigrpIfs(d: Device) { return d.eigrp && d.routing ? this.l3ifs(d).filter(i => d.eigrp!.nets.some(n => wildMatch(i.ip!, n.a, n.w))) : [] }
  eigrpNbrs(d: Device) {
    return this.eigrpIfs(d).filter(i => !d.eigrp!.passive.includes(i.name) && !i.name.startsWith('Loop')).flatMap(i => this.walk(d, i, true).filter(a => a.dev !== d && a.dev.eigrp?.as === d.eigrp!.as && !a.dev.eigrp!.passive.includes(a.ifc.name) && this.eigrpIfs(a.dev).includes(a.ifc) && inNet(a.ifc.ip!, i.ip!, i.len!)).map(a => ({ dev: a.dev.id, ip: a.ifc.ip!, ifc: i.name })))
  }
  private eigrpRoutes(d: Device, all: Route[]) {
    type P = { bw: number; dl: number; via: number; ifc: string }; const m = (p: { bw: number; dl: number }) => 256 * (Math.floor(1e7 / p.bw) + p.dl)
    const got = new Map<string, P>([[d.id, { bw: 1e9, dl: 0, via: 0, ifc: '' }]]), q = [d.id]
    while (q.length) { const u = q.shift()!, c = got.get(u)!, U = this.dev(u); for (const n of this.eigrpNbrs(U)) { const i = this.ifc(U, n.ifc)!, p: P = { bw: Math.min(c.bw, this.bwOf(i)), dl: c.dl + this.delayOf(i), via: u === d.id ? n.ip : c.via, ifc: u === d.id ? n.ifc : c.ifc }, old = got.get(n.dev); if (n.dev !== d.id && (!old || m(p) < m(old))) { got.set(n.dev, p); q.push(n.dev) } } }
    for (const [id, p] of got) if (id !== d.id) for (const i of this.eigrpIfs(this.dev(id))) all.push({ code: 'D', net: netOf(i.ip!, i.len!), len: i.len!, ad: 90, metric: m({ bw: Math.min(p.bw, this.bwOf(i)), dl: p.dl + this.delayOf(i) }), via: p.via, ifc: p.ifc })
  }
  // ---- BGP: shortest AS path, then external over internal, then lowest neighbor address ----
  bgpCompute() {
    if (this.cBgp) return this.cBgp
    const rs = this.devices.filter(d => d.bgp && d.routing), look = (d: Device, ip: number) => this.igp(d).filter(r => inNet(ip, r.net, r.len)).sort((a, b) => b.len - a.len)[0]
    const src = (d: Device, ip: number, s?: string) => { if (s) return this.l3ifs(d).find(i => i.name === s)?.ip; const r = look(d, ip); return r && this.ifc(d, r.ifc!)?.ip }
    const up: Record<string, number[]> = {}, tab: Record<string, BgpPath[]> = {}, rib: Record<string, Route[]> = {}, ses: { d: Device; o: Device; ip: number; me: number; ibgp: boolean; self?: boolean }[] = []
    for (const d of rs) { up[d.id] = []; tab[d.id] = []
      for (const n of d.bgp!.nbrs) { const o = rs.find(o => o !== d && this.l3ifs(o).some(i => i.ip === n.ip)), me = src(d, n.ip, n.src), ibgp = n.as === d.bgp!.as; if (!o || me === undefined || o.bgp!.as !== n.as) continue
        const m = o.bgp!.nbrs.find(x => x.ip === me && x.as === d.bgp!.as); if (!m || src(o, me, m.src) !== n.ip || (!ibgp && look(d, n.ip)?.code !== 'C')) continue
        if (!this.aclPath(d, o, me, n.ip)) continue
        up[d.id].push(n.ip); ses.push({ d, o, ip: n.ip, me, ibgp, self: m.self }) } }
    const cmp = (a: BgpPath, b: BgpPath) => a.path.length - b.path.length || +a.ibgp - +b.ibgp || a.from - b.from, bestOf = (id: string) => { const m = new Map<string, BgpPath>(); for (const p of [...tab[id]].sort(cmp)) if (!m.has(p.net + '/' + p.len)) m.set(p.net + '/' + p.len, p); return [...m.values()] }
    const own = (d: Device): BgpPath[] => d.bgp!.nets.filter(n => this.igp(d).some(r => r.net === n.net && r.len === n.len)).map(n => ({ ...n, path: [], nh: 0, from: 0, ibgp: false }))
    for (const d of rs) tab[d.id] = own(d)
    for (let k = 0; k < rs.length + 2; k++) { const next: typeof tab = {}; for (const d of rs) next[d.id] = own(d)
      for (const s of ses) for (const p of bestOf(s.o.id)) { if (s.ibgp && p.ibgp) continue; const path = s.ibgp ? p.path : [s.o.bgp!.as, ...p.path]; if (!s.ibgp && path.includes(s.d.bgp!.as)) continue; const nh = s.ibgp && p.nh && !s.self ? p.nh : s.ip; if (!look(s.d, nh)) continue; next[s.d.id].push({ net: p.net, len: p.len, path, nh, from: s.ip, ibgp: s.ibgp }) }
      Object.assign(tab, next) }
    for (const d of rs) { rib[d.id] = []; for (const p of bestOf(d.id)) { p.best = true; if (!p.nh) continue; const r = look(d, p.nh)!; rib[d.id].push({ code: 'B', net: p.net, len: p.len, ad: p.ibgp ? 200 : 20, metric: 0, via: r.via ?? p.nh, ifc: r.ifc }) } }
    return (this.cBgp = { rib, up, tab })
  }
  private aclPath(a: Device, b: Device, x: number, y: number) { const f = (d: Device, s: number, t: number) => { const i = this.l3ifs(d).find(i => inNet(s, i.ip!, i.len!) && i.ip === t); if (!i?.aclIn) return true; const l = d.acls[i.aclIn]; if (!l) return true; const r = l.rules.find(r => (r.proto === 'ip' || (r.proto === 'tcp' && (r.dp === undefined || r.dp === 179))) && wildMatch(s, r.src.a, r.src.w) && wildMatch(t, r.dst.a, r.dst.w)); return r?.act === 'permit' }; return f(a, y, x) && f(b, x, y) }

  // ---- IPv6 ----
  linkLocal(i: Iface) { return i.ll ?? 'fe80' + '0'.repeat(12) + eui64(i.mac) }
  has6(i: Iface) { return !!(i.v6?.length || i.v6on || i.v6auto) }
  private x6() { return (this.c6 ??= { rib: {}, auto: {}, nbr: null }) }
  /** Address formed from a router advertisement (SLAAC, RFC 4862). */
  auto6(d: Device, i: Iface) {
    const c = this.x6(), k = d.id + '|' + i.name; if (k in c.auto) return c.auto[k]; c.auto[k] = null
    if (!i.v6auto || !this.up(d, i)) return null
    for (const a of this.walk(d, i, true)) { const g = a.ifc.v6?.find(x => x.len === 64); if (a.dev.v6routing && g && !a.ifc.raOff) return (c.auto[k] = { a: net6(g.a, 64).slice(0, 16) + eui64(i.mac), len: 64, gw: this.linkLocal(a.ifc) }) }
    return null
  }
  addrs6(d: Device, i: Iface) { const a = this.auto6(d, i); return [...(i.v6 ?? []), ...(a ? [a] : [])] }
  private owns6(d: Device, h: string) { return d.ifs.some(i => this.has6(i) && this.up(d, i) && (this.linkLocal(i) === h || this.addrs6(d, i).some(x => x.a === h))) }
  private ospf3Ifs(d: Device) { return d.ospf3 && d.v6routing && this.rid3(d) ? d.ifs.filter(i => i.ospf3?.pid === d.ospf3!.pid && this.has6(i) && this.up(d, i)) : [] }
  rid3(d: Device) { return d.ospf3?.rid ?? this.rid(d) }
  nbrs6(d: Device): Nbr6[] {
    const c = this.x6(); if (!c.nbr) { c.nbr = {}; for (const x of this.devices) c.nbr[x.id] = this.ospf3Ifs(x).filter(i => !i.name.startsWith('Loop') && !x.ospf3!.passive.includes(i.name)).flatMap(i => this.walk(x, i, true).filter(a => a.dev !== x && this.ospf3Ifs(a.dev).includes(a.ifc) && !a.dev.ospf3!.passive.includes(a.ifc.name) && a.ifc.ospf3!.area === i.ospf3!.area && this.rid3(a.dev) !== this.rid3(x)).map(a => ({ rid: this.rid3(a.dev), ll: this.linkLocal(a.ifc), ifc: i.name, dev: a.dev.id, area: i.ospf3!.area }))) }
    return c.nbr[d.id] ?? []
  }
  routes6(d: Device): Route6[] {
    const c = this.x6(); if (c.rib[d.id]) return c.rib[d.id]
    const ifs = d.ifs.filter(i => this.up(d, i)), all: Route6[] = ifs.flatMap(i => this.addrs6(d, i).map(x => ({ code: 'C', net: net6(x.a, x.len), len: x.len, ad: 0, metric: 0, ifc: i.name }))), conn = [...all]
    for (const s of d.statics6 ?? []) { const out = s.ifc ? ifs.find(i => i.name === s.ifc && this.has6(i))?.name : conn.find(c => in6(s.via!, c.net, c.len))?.ifc; if (out) all.push({ code: 'S', net: s.net, len: s.len, ad: s.ad, metric: 0, via: s.via, ifc: out }) }
    if (!d.v6routing) for (const i of ifs) { const a = this.auto6(d, i), gw = d.gw6 ?? a?.gw; if (gw) all.push({ code: 'S', net: '0'.repeat(32), len: 0, ad: 1, metric: 0, via: gw, ifc: i.name }) }
    if (this.ospf3Ifs(d).length) {
      const cost = (i: Iface) => i.ospfCost ?? Math.max(1, Math.floor(1e5 / this.bwOf(i))), dist: Record<string, number> = { [d.id]: 0 }, hop: Record<string, { via: string; ifc: string }> = {}, done = new Set<string>()
      for (;;) { const u = Object.keys(dist).filter(k => !done.has(k)).sort((a, b) => dist[a] - dist[b])[0]; if (!u) break; done.add(u); for (const n of this.nbrs6(this.dev(u))) { const w = dist[u] + cost(this.ifc(this.dev(u), n.ifc)!); if (dist[n.dev] === undefined || w < dist[n.dev]) { dist[n.dev] = w; hop[n.dev] = u === d.id ? { via: n.ll, ifc: n.ifc } : hop[u] } } }
      const mine = new Set(this.ospf3Ifs(d).map(i => i.ospf3!.area)); for (const id of done) if (id !== d.id) for (const i of this.ospf3Ifs(this.dev(id))) for (const x of i.v6 ?? []) { const len = i.name.startsWith('Loop') ? 128 : x.len; all.push({ code: mine.has(i.ospf3!.area) ? 'O' : 'OI', net: net6(x.a, len), len, ad: 110, metric: dist[id] + cost(i), ...hop[id] }) }
    }
    const best = new Map<string, Route6>(); for (const r of all) { const k = r.net + r.len, b = best.get(k); if (!b || r.ad < b.ad || (r.ad === b.ad && r.metric < b.metric)) best.set(k, r) }
    return (c.rib[d.id] = [...best.values()].sort((a, b) => a.net < b.net ? -1 : a.net > b.net ? 1 : a.len - b.len))
  }
  lookup6(d: Device, h: string) { return this.routes6(d).filter(r => in6(h, r.net, r.len)).sort((a, b) => b.len - a.len)[0] }
  private forward6(d: Device, p: Pkt6, inn: Iface | null, t: Trace): void {
    const fail = (note: string) => { t.hops.push({ dev: d.id, note, ok: false }); t.reason = `${d.host}: ${note}`; t.ok = false }
    if (inn) {
      if (this.owns6(d, p.dst)) { t.ok = true; t.end = d.id; t.hops.push({ dev: d.id, note: 'Delivered', ok: true, l6: this.addrs6(d, inn)[0]?.a }); return }
      if (!d.v6routing) return fail(isHost(d) ? 'Not my address, and hosts do not route' : 'This device does not forward IPv6. Turn on "ipv6 unicast-routing"')
      if (d.kind === 'firewall') return fail('The simulated firewall does not filter IPv6, so it drops it')
      if (--p.ttl <= 0) { t.at6 = this.addrs6(d, inn)[0]?.a ?? this.linkLocal(inn); return fail('Hop limit expired in transit') }
    }
    let r = this.lookup6(d, p.dst); if (!r && !inn && p.dst.startsWith('fe80')) { const i = d.ifs.find(i => this.has6(i) && this.up(d, i)); if (i) r = { code: 'L', net: p.dst, len: 128, ad: 0, metric: 0, ifc: i.name } }
    if (!r) return fail(`No route to ${fmt6(p.dst)}` + (isHost(d) && !d.gw6 ? ': no IPv6 gateway is known' : ''))
    const out = this.ifc(d, r.ifc)!; if (!p.src) p.src = p.dst.startsWith('fe80') ? this.linkLocal(out) : this.addrs6(d, out)[0]?.a ?? d.ifs.flatMap(i => this.up(d, i) ? this.addrs6(d, i) : [])[0]?.a ?? this.linkLocal(out)
    const nh = r.via ?? p.dst, a = this.walk(d, out).find(a => a.dev !== d && this.has6(a.ifc) && (this.linkLocal(a.ifc) === nh || this.addrs6(a.dev, a.ifc).some(x => x.a === nh)))
    if (!a) return fail(`No neighbor answered for ${fmt6(nh)}`)
    this.learnBack(a); t.hops.push({ dev: d.id, note: `Out ${short(out.name)}, ${r.via ? 'next hop ' + fmt6(r.via) : fmt6(p.dst) + ' is directly connected'}`, ok: true, l6: inn ? this.addrs6(d, inn)[0]?.a : undefined }); t.segs.push(...a.segs)
    if (t.hops.length > 60) return fail('Too many hops')
    this.forward6(a.dev, p, a.ifc, t)
  }
  private trip6(from: string, dst: string, proto: Proto, port: number, ttl: number): Result {
    const d = this.dev(from), T = (): Trace => ({ ok: false, hops: [], segs: [], reason: '' }), fwd = T(); if (this.owns6(d, dst)) { fwd.ok = true; return { ok: true, reason: '', fwd } }
    const p: Pkt6 = { src: '', dst, proto, sport: 50000, dport: port, ttl }; this.forward6(d, p, null, fwd); if (!fwd.ok) return { ok: false, reason: fwd.reason, fwd }
    const e = this.dev(fwd.end!), w = proto === 'icmp' ? null : this.serviceRefusal(e, proto, port, { src: 0, dst: 0, proto, sport: 0, dport: port, ttl: 1 }); if (w) { fwd.ok = false; return { ok: false, reason: `${e.host}: ${w}`, fwd } }
    const back = T(); this.forward6(e, { src: dst, dst: p.src, proto, sport: port, dport: 50000, ttl: 64 }, null, back); return { ok: back.ok, reason: back.ok ? '' : 'The request arrived, but the reply was lost. ' + back.reason, fwd, back }
  }
  ping6(a: string, addr: string) { const h = parse6(addr); return !!h && this.exchange(a, h).ok }
  private staticDefault(o: Device) { return o.statics.some(s => s.len === 0 && this.l3ifs(o).some(i => inNet(s.via, i.ip!, i.len!))) }
  lookup(d: Device, ip: number): Route | undefined { return this.routes(d).filter(r => inNet(ip, r.net, r.len)).sort((a, b) => b.len - a.len)[0] }

  // ---- filters ----
  aclCheck(d: Device, name: string, p: Pkt): { ok: boolean; why: string } {
    const a = d.acls[name]; if (!a || !a.rules.length) return { ok: true, why: '' }
    for (const r of a.rules) {
      if (r.proto !== 'ip' && r.proto !== p.proto) continue
      if (!wildMatch(p.src, r.src.a, r.src.w) || !wildMatch(p.dst, r.dst.a, r.dst.w)) continue
      if (r.dp !== undefined && r.dp !== p.dport) continue
      if (r.est && !p.reply) continue
      r.hits++
      if (r.log) this.log(d, `%SEC-6-IPACCESSLOG: list ${name} ${r.act === 'deny' ? 'denied' : 'permitted'} ${p.proto} ${n2ip(p.src)} -> ${n2ip(p.dst)}${p.proto === 'icmp' ? '' : '(' + p.dport + ')'}`)
      return { ok: r.act === 'permit', why: `ACL ${name}, line ${r.seq}` }
    }
    return { ok: false, why: `ACL ${name}, implicit deny at the end` }
  }
  private fw(d: Device, inn: Iface, out: Iface, p: Pkt): { ok: boolean; why: string } {
    const key = (s: number, sp: number, t: number, tp: number) => `${p.proto} ${n2ip(s)}:${sp} ${n2ip(t)}:${tp}`
    if (d.sessions.includes(key(p.dst, p.dport, p.src, p.sport))) return { ok: true, why: 'matches an existing session' }
    if (inn.zone && inn.zone === out.zone) return { ok: true, why: `stays inside zone ${inn.zone}` }
    const deny = (why: string) => { this.log(d, `%FW-4-DENY: ${p.proto} ${n2ip(p.src)} -> ${n2ip(p.dst)}${p.proto === 'icmp' ? '' : ':' + p.dport} ${inn.zone ?? 'no zone'} to ${out.zone ?? 'no zone'} (${why})`); return { ok: false, why } }
    if (!inn.zone || !out.zone) return deny('interface has no zone')
    for (const r of [...d.policies].sort((a, b) => a.seq - b.seq)) {
      if ((r.from !== 'any' && r.from !== inn.zone) || (r.to !== 'any' && r.to !== out.zone)) continue
      if (r.proto !== 'ip' && r.proto !== p.proto) continue
      if (!wildMatch(p.src, r.src.a, r.src.w) || !wildMatch(p.dst, r.dst.a, r.dst.w) || (r.dp !== undefined && r.dp !== p.dport)) continue
      r.hits++
      if (r.act === 'deny') return deny(`policy ${r.seq}`)
      d.sessions.push(key(p.src, p.sport, p.dst, p.dport)); if (d.sessions.length > 100) d.sessions.shift()
      return { ok: true, why: `policy ${r.seq}` }
    }
    return deny('no policy matched, so the default is deny')
  }

  // ---- packet forwarding ----
  private forward(d: Device, p: Pkt, inn: Iface | null, t: Trace): void {
    const fail = (note: string) => { t.hops.push({ dev: d.id, note, ok: false }); t.reason = `${d.host}: ${note}`; t.ok = false }
    if (t.hops.length > 60) return fail('Too many hops')
    if (inn) {
      if (inn.aclIn) { const r = this.aclCheck(d, inn.aclIn, p); if (!r.ok) return fail(`Dropped entering ${short(inn.name)} by ${r.why}`) }
      if (inn.nat === 'outside') {
        const x = d.xlate.find(x => x.proto === p.proto && x.ig === p.dst && x.gp === p.dport)
        const s = d.natStatic.find(s => s.ig === p.dst && (!s.proto || (s.proto === p.proto && s.gp === p.dport)))
        if (x) { p.dst = x.il; p.dport = x.lp } else if (s) { p.dst = s.il; if (s.lp !== undefined) p.dport = s.lp }
      }
      if (this.owns(d, p.dst)) { t.ok = true; t.end = d.id; t.hops.push({ dev: d.id, note: 'Delivered', ok: true, l3: inn.ip }); return }
      if (d.spoof !== undefined && !d.routing) { // man in the middle: relays to the real owner
        const r = this.resolve(d, inn, d.spoof, true)
        t.hops.push({ dev: d.id, note: `Intercepted: this device answered ARP for ${n2ip(d.spoof)}`, ok: false })
        if (!r.a) return fail(r.why)
        t.segs.push(...r.a.segs); return this.forward(r.a.dev, p, r.a.ifc, t)
      }
      if (!d.routing) return fail(isHost(d) ? 'Not my address, and hosts do not route' : 'This switch is not routing. Turn on "ip routing"')
      if (--p.ttl <= 0) { t.at = inn.ip; return fail('TTL expired in transit') }
    }
    const r = this.lookup(d, p.dst)
    if (!r) return fail(isHost(d) && d.gw === undefined ? `No route to ${n2ip(p.dst)}: no default gateway is set` : `No route to ${n2ip(p.dst)}`)
    const out = this.ifc(d, r.ifc!)!
    if (!inn && p.src === 0) p.src = out.ip!
    let via = r.via === undefined ? `${n2ip(p.dst)} is directly connected` : `next hop ${n2ip(r.via)}`
    if (inn) {
      if (d.kind === 'firewall') { const f = this.fw(d, inn, out, p); if (!f.ok) return fail(`Blocked by firewall: ${f.why}`); via += `, allowed: ${f.why}` }
      if (inn.nat === 'inside' && out.nat === 'outside') {
        const s = d.natStatic.find(s => s.il === p.src && (!s.proto || (s.proto === p.proto && s.lp === p.sport)))
        if (s) { p.src = s.ig; if (s.gp !== undefined) p.sport = s.gp; via += `, source translated to ${n2ip(p.src)}` }
        else if (d.natList && d.natList.ifc === out.name && this.aclQuiet(d, d.natList.acl, p)) {
          let x = d.xlate.find(x => x.proto === p.proto && x.il === p.src && x.lp === p.sport)
          if (!x) { x = { proto: p.proto, il: p.src, lp: p.sport, ig: out.ip!, gp: p.sport }; d.xlate.push(x); if (d.xlate.length > 100) d.xlate.shift() }
          p.src = x.ig; p.sport = x.gp; via += `, source translated to ${n2ip(p.src)}`
        } else if (d.natDyn && this.aclQuiet(d, d.natDyn.acl, p)) {
          const pool = d.natPools?.find(x => x.name === d.natDyn!.pool); if (!pool) return fail(`NAT pool ${d.natDyn.pool} does not exist`)
          let x = d.xlate.find(x => x.il === p.src && (!d.natDyn!.over || (x.proto === p.proto && x.lp === p.sport)))
          let ig = x?.ig; if (ig === undefined) for (let a = pool.from; a <= pool.to; a++) if (d.natDyn.over || !d.xlate.some(x => x.ig === a)) { ig = a; break }
          if (ig === undefined) return fail(`NAT pool ${pool.name} has no free addresses`)
          if (!x || x.proto !== p.proto || x.lp !== p.sport) { d.xlate.push({ proto: p.proto, il: p.src, lp: p.sport, ig, gp: p.sport }); if (d.xlate.length > 200) d.xlate.shift() }
          p.src = ig; via += `, source translated to ${n2ip(ig)}`
        }
      }
      if (out.aclOut) { const a = this.aclCheck(d, out.aclOut, p); if (!a.ok) return fail(`Dropped leaving ${short(out.name)} by ${a.why}`) }
    }
    if (d.kind === 'cloud' && private_(p.dst) && r.len === 0) return fail(`The internet does not route private address ${n2ip(p.dst)}`)
    const nh = r.via ?? p.dst, a = this.resolve(d, out, nh)
    if (!a.a) return fail(a.why)
    t.hops.push({ dev: d.id, note: `Out ${short(out.name)}, ${via}`, ok: true, l3: inn?.ip })
    t.segs.push(...a.a.segs)
    this.forward(a.a.dev, p, a.a.ifc, t)
  }
  private aclQuiet(d: Device, name: string, p: Pkt) { const a = d.acls[name]; if (!a) return false; const r = a.rules.find(r => wildMatch(p.src, r.src.a, r.src.w) && wildMatch(p.dst, r.dst.a, r.dst.w)); return r?.act === 'permit' }

  exchange(from: string, dst: number | string, proto: Proto = 'icmp', port = 0, ttl = 64): Result { const r = typeof dst === 'string' ? this.trip6(from, dst, proto, port, ttl) : this.trip(from, dst, proto, port, ttl); if (ttl === 64) this.last = { from, dst, proto, port, r }; return r }
  private trip(from: string, dst: number, proto: Proto, port: number, ttl: number): Result {
    const d = this.dev(from), fwd: Trace = { ok: false, hops: [], segs: [], reason: '' }
    if (!this.l3ifs(d).length) { fwd.reason = `${d.host}: No working interface with an IP address`; fwd.hops.push({ dev: from, note: 'No working interface with an IP address', ok: false }); return { ok: false, reason: fwd.reason, fwd } }
    if (this.owns(d, dst)) { fwd.ok = true; return { ok: true, reason: '', fwd } }
    const sp = this.eph++; if (this.eph > 65000) this.eph = 49152
    const p: Pkt = { src: 0, dst, proto, sport: sp, dport: proto === 'icmp' ? sp : port, ttl }
    this.forward(d, p, null, fwd)
    if (!fwd.ok) return { ok: false, reason: fwd.reason, fwd }
    const e = this.dev(fwd.end!)
    if (proto !== 'icmp') { const w = this.serviceRefusal(e, proto, port === p.dport ? port : p.dport, p); if (w) { fwd.ok = false; fwd.reason = `${e.host}: ${w}`; fwd.hops[fwd.hops.length - 1] = { dev: e.id, note: w, ok: false }; return { ok: false, reason: fwd.reason, fwd } } }
    const back: Trace = { ok: false, hops: [], segs: [], reason: '' }
    this.forward(e, { src: p.dst, dst: p.src, proto, sport: p.dport, dport: p.sport, ttl: 64, reply: true }, null, back)
    if (back.ok && back.end !== from) { back.ok = false; back.reason = 'The reply went to a different device' }
    return { ok: back.ok, reason: back.ok ? '' : 'The request arrived, but the reply was lost. ' + back.reason, fwd, back }
  }
  private serviceRefusal(e: Device, proto: Proto, port: number, p: Pkt): string | null {
    if (hasCli(e)) {
      const v = e.vty
      if (proto === 'tcp' && (port === 22 || port === 23)) {
        if (v.acl) { const r = this.aclCheck(e, v.acl, p); if (!r.ok) return `Refused by the VTY access class (${r.why})` }
        if (port === 22) {
          if (!e.rsa) return 'Refused: SSH has no RSA key'
          if (v.transport !== 'ssh' && v.transport !== 'all') return 'Refused: the VTY lines do not accept SSH'
          return v.login === 'local' && e.users.length ? null : 'Refused: no local login is set up'
        }
        if (v.transport !== 'telnet' && v.transport !== 'all') return 'Refused: the VTY lines do not accept Telnet'
        return (v.login === 'local' && e.users.length) || (v.login === 'password' && v.password) ? null : 'Refused: a password is required but none is set'
      }
      if (proto === 'tcp' && port === 80 && e.httpServer) return null
      if (proto === 'udp' && port === 161 && e.snmp?.length) return null
      if (proto === 'udp' && port === 123 && e.ntp !== undefined) return null
      return `Connection refused on port ${port}`
    }
    return e.services.some(s => SERVICE_PORTS[s]?.[0] === proto && SERVICE_PORTS[s][1] === port) ? null : `Connection refused on port ${port}`
  }

  // ---- DHCP ----
  renew(id: string): string {
    const d = this.dev(id), i = d.ifs[0]
    i.dhcp = true; delete i.ip; delete i.len; delete d.gw; delete d.dns; this.touch()
    if (!this.up(d, i)) return 'The network cable is unplugged or the port is down.'
    const drops: string[] = []
    type Offer = { srv: Device; pool: Pool; ip: number; a: Arrival }
    const offers: Offer[] = []
    for (const a of this.walk(d, i, false, drops).sort((x, y) => x.segs.length - y.segs.length)) {
      if (a.ifc.ip === undefined) continue
      let o = this.offer(a.dev, a.ifc.ip, i.mac), srv = a.dev
      if (!o) for (const h of a.ifc.helper ?? []) {
        const t: Trace = { ok: false, hops: [], segs: [], reason: '' }
        this.forward(a.dev, { src: a.ifc.ip, dst: h, proto: 'udp', sport: 67, dport: 67, ttl: 64 }, null, t)
        if (t.ok) { const s = this.dev(t.end!), b: Trace = { ok: false, hops: [], segs: [], reason: '' }; o = this.offer(s, a.ifc.ip, i.mac); this.forward(s, { src: h, dst: a.ifc.ip, proto: 'udp', sport: 67, dport: 67, ttl: 64, reply: true }, null, b); if (!b.ok) o = null; srv = s } else drops.push(t.reason)
        if (o) break
      }
      if (!o) continue
      const bad = a.steps.find(s => s.sw && s.sw.snoop.on && s.sw.snoop.vlans.includes(s.vlan!) && s.out && !s.out.snoopTrust)
      if (bad) { this.log(bad.sw!, `%DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT: DHCPOFFER dropped on untrusted port ${short(bad.out!.name)}, vlan ${bad.vlan}`); drops.push(`${bad.sw!.host} dropped a DHCP offer on untrusted port ${short(bad.out!.name)}`); continue }
      offers.push({ srv, pool: o.pool, ip: o.ip, a })
    }
    const w = offers[0]
    if (!w) { i.ip = (0xa9fe0000 | (parseInt(i.mac.slice(-4), 16) & 0xffff)) >>> 0; i.len = 16; this.touch(); return `No DHCP server answered. ${drops[0] ?? ''}`.trim() }
    i.ip = w.ip; i.len = w.pool.len; d.gw = w.pool.gw; d.dns = w.pool.dns
    if (!w.srv.leases.some(l => l.mac === i.mac)) w.srv.leases.push({ ip: w.ip, mac: i.mac, pool: w.pool.name })
    for (const s of w.a.steps) if (s.sw?.snoop.on && s.sw.snoop.vlans.includes(s.vlan!) && s.inn && !s.inn.snoopTrust) {
      s.sw.snoop.binds = s.sw.snoop.binds.filter(b => b.mac !== i.mac); s.sw.snoop.binds.push({ mac: i.mac, ip: w.ip, vlan: s.vlan!, ifc: s.inn.name })
    }
    this.touch(); return ''
  }
  private offer(s: Device, relay: number, mac: string): { pool: Pool; ip: number } | null {
    const pool = s.pools.find(p => p.net !== undefined && inNet(relay, p.net, p.len!)); if (!pool) return null
    const had = s.leases.find(l => l.mac === mac && l.pool === pool.name); if (had && inNet(had.ip, pool.net!, pool.len!) && !this.excl(s, had.ip)) return { pool, ip: had.ip }
    s.leases = s.leases.filter(l => l.mac !== mac)
    const end = (pool.net! | ~len2mask(pool.len!)) >>> 0
    for (let ip = pool.net! + 1; ip < end; ip++)
      if (!this.excl(s, ip) && !s.leases.some(l => l.ip === ip) && ip !== pool.gw && !this.devices.some(d => d.ifs.some(i => i.ip === ip))) return { pool, ip }
    return null
  }
  private excl(s: Device, ip: number) { return s.excluded.some(([a, b]) => ip >= a && ip <= b) }
  renewAll() { for (const d of this.devices) if (isHost(d) && d.ifs[0].dhcp) this.renew(d.id) }

  // ---- probes used by labs ----
  addr(t: string): number { const n = ip2n(t); if (n >= 0) return n; const d = this.dev(t), i = d.ifs.find(i => i.ip !== undefined); return i?.ip ?? 0 }
  ping(a: string, b: string) { const t = this.addr(b); return t > 0 && this.exchange(a, t).ok }
  tcp(a: string, b: string, port: number) { return this.exchange(a, this.addr(b), 'tcp', port).ok }
  /** True when a packet from a to b passes through the named device. */
  crosses(a: string, b: string, mid: string) { const r = this.exchange(a, this.addr(b)); return r.fwd.segs.some(s => s.from === mid) || r.fwd.hops.some(h => h.dev === mid) }
  /** An SNMP request. Writing needs a read-write community. */
  snmp(from: string, ip: number, comm: string, write = false): string {
    const r = this.exchange(from, ip, 'udp', 161); if (!r.ok) return r.reason; const e = this.dev(r.fwd.end!), c = e.snmp!.find(c => c.name === comm); if (!c) return 'Timed out: the community name was not accepted'
    if (c.acl && !this.aclCheck(e, c.acl, { src: this.addr(from), dst: ip, proto: 'udp', sport: 0, dport: 161, ttl: 1 }).ok) return 'Timed out: this address may not use that community'
    return write && !c.rw ? 'Refused: the community is read-only' : ''
  }
  setIp(id: string, c: string, gw?: string) { const d = this.dev(id), i = d.ifs[0], { ip, len } = cidr(c); i.ip = ip; i.len = len; i.dhcp = false; d.gw = gw ? ip2n(gw) : undefined; this.touch() }
  nslookup(from: string, name: string): { ip?: number; why: string } {
    const d = this.dev(from); if (d.dns === undefined) return { why: 'No DNS server is set on this device.' }
    const r = this.exchange(from, d.dns, 'udp', 53); if (!r.ok) return { why: `DNS server ${n2ip(d.dns)} did not answer. ${r.reason}` }
    const ip = this.dev(r.fwd.end!).names?.[name.toLowerCase()]; return ip === undefined ? { why: `${name} was not found.` } : { ip, why: '' }
  }
}
export const private_ = (n: number) => inNet(n, ip2n('10.0.0.0'), 8) || inNet(n, ip2n('172.16.0.0'), 12) || inNet(n, ip2n('192.168.0.0'), 16)
export const short = (n: string) => n.replace('GigabitEthernet', 'Gi').replace('Port-channel', 'Po').replace('Loopback', 'Lo').replace('Serial', 'Se').replace('Tunnel', 'Tu')
