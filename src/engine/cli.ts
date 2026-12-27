import { Acl, Device, Fhrp, Iface, Net, Pool, isSwitch } from './net'
import { cidr6, ip2n, len2mask, mask2len, n2ip, net6, netOf, parse6 } from './ip'
import { hostRun, pingText, runningConfig, show, traceText } from './show'

export type Mode = 'user' | 'priv' | 'config' | 'if' | 'vlan' | 'ospf' | 'acl' | 'dhcp' | 'line' | 'eigrp' | 'bgp' | 'ospf3' | 'sla' | 'mst' | 'ssid'
type Ctx = { n: Net; d: Device; s: Session; no: boolean; raw: string[] }
type H = (c: Ctx, a: any[]) => string | void
/** p is the grammar: words are keywords, {a|b} is a captured choice, <type> is a captured argument. */
export interface Cmd { m: Mode[]; p: string; h: H; d: string; no?: boolean; on?: (d: Device) => boolean }

const PORT_NAMES: Record<string, number> = { www: 80, http: 80, https: 443, ssh: 22, telnet: 23, domain: 53, dns: 53, ftp: 21, smtp: 25, rdp: 3389, syslog: 514, rtsp: 554 }
const IF_TYPES = ['GigabitEthernet', 'Vlan', 'Loopback', 'Port-channel', 'Serial', 'Tunnel']
export function parseIf(s: string): string | null {
  const m = /^([a-z-]+)\s*(\d[\d/.]*)$/i.exec(s); if (!m) return null
  const t = IF_TYPES.find(t => t.toLowerCase().startsWith(m[1].toLowerCase())); if (!t) return null
  return (t === 'GigabitEthernet' ? /^\d+\/\d+(\.\d+)?$/ : t === 'Serial' ? /^\d+\/\d+\/\d+$/ : /^\d+$/).test(m[2]) ? t + m[2] : null
}
const HELP: Record<string, string> = {
  configure: 'Enter configuration mode', terminal: 'Configure from the terminal', show: 'Show system information', ip: 'IP settings', interface: 'Select an interface', interfaces: 'Interface status', vlan: 'VLAN settings', switchport: 'Switching settings', access: 'Access port settings', trunk: 'Trunk port settings', mode: 'Set the mode', native: 'Untagged VLAN on a trunk', allowed: 'VLANs allowed on the trunk', add: 'Add to the current list', remove: 'Remove from the current list', shutdown: 'Turn the interface off', description: 'Describe this interface', address: 'IP address', route: 'Static routes', router: 'Routing protocols', ospf: 'OSPF routing', network: 'Networks to include', area: 'OSPF area', 'access-list': 'Access lists', 'access-group': 'Apply an access list', nat: 'Address translation', dhcp: 'DHCP settings', snooping: 'DHCP snooping', arp: 'ARP settings', inspection: 'ARP inspection', 'port-security': 'Limit devices per port', 'spanning-tree': 'Loop prevention', 'channel-group': 'Join an EtherChannel', permit: 'Allow matching traffic', deny: 'Block matching traffic', any: 'Any address', host: 'One address', eq: 'Match one port', hostname: 'Set the device name', line: 'Remote login lines', enable: 'Enter privileged mode', exit: 'Go back one level', end: 'Return to privileged mode', do: 'Run an exec command', no: 'Undo a command', ping: 'Test reachability', traceroute: 'List each hop', policy: 'Firewall policy', zone: 'Firewall zone', 'zone-member': 'Put this interface in a zone', write: 'Save the configuration', copy: 'Copy a configuration', username: 'Local user account', crypto: 'Encryption keys', transport: 'Allowed login protocols', login: 'Login method', 'running-config': 'Current configuration', brief: 'Short summary', established: 'Only replies to existing connections', log: 'Log matches', 'encapsulation': 'VLAN tagging', 'default-router': 'Gateway given to clients', 'dns-server': 'DNS server given to clients', range: 'Select several interfaces',
}
const ARG: Record<string, [string, string]> = {
  ip: ['A.B.C.D', 'IP address'], ip6: ['X:X::X', 'IPv6 address'], pfx6: ['X:X::X/<0-128>', 'IPv6 prefix'], mask: ['A.B.C.D', 'Subnet mask'], wild: ['A.B.C.D', 'Wildcard mask'], word: ['WORD', 'A name without spaces'], line: ['LINE', 'Text'], if: ['INTERFACE', 'For example gi0/1'], vlans: ['VLAN-LIST', 'For example 10,20-25'], port: ['PORT', 'Number, www, https, ssh, telnet or dns'], addr: ['ADDRESS', 'any, host A.B.C.D, or A.B.C.D and wildcard'], ifs: ['RANGE', 'For example gi0/1 - 4'],
}
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return '$sim$' + h.toString(16) }
const secret = (l: string) => (l.startsWith('9 ') ? l.slice(2) : hash(l.replace(/^0 /, '')))

type Spec = { t: 'kw' | 'pick' | 'arg'; w: string[]; lo?: number; hi?: number; a?: string }
const compile = (p: string): Spec[] => p.split(' ').map(x => {
  if (x[0] === '{') return { t: 'pick', w: x.slice(1, -1).split('|') }
  if (x[0] === '<') { const [a, r] = x.slice(1, -1).split(':'); const [lo, hi] = (r ?? '').split('-').map(Number); return { t: 'arg', w: [], a, lo, hi } }
  return { t: 'kw', w: [x] }
})
const parseVlans = (s: string): number[] | null => { const o: number[] = []; for (const p of s.split(',')) { const m = /^(\d+)(?:-(\d+))?$/.exec(p); if (!m) return null; const a = +m[1], b = +(m[2] ?? a); if (a < 1 || b > 4094 || a > b) return null; for (let i = a; i <= b; i++) o.push(i) } return o }
/** Returns the value and how many tokens were used, 'more' when input ends early, or null on a mismatch. */
function arg(s: Spec, k: string[], i: number): [any, number] | 'more' | null {
  const t = k[i]; if (t === undefined) return 'more'
  switch (s.a) {
    case 'ip': { const x = ip2n(t); return x < 0 ? null : [x, 1] }
    case 'ip6': { const x = parse6(t); return x ? [x, 1] : null }
    case 'pfx6': { const x = cidr6(t); return x ? [x, 1] : null }
    case 'mask': { const x = ip2n(t); return x < 0 || mask2len(x) < 0 ? null : [mask2len(x), 1] }
    case 'wild': { const x = ip2n(t); return x < 0 ? null : [x, 1] }
    case 'n': return /^\d+$/.test(t) && +t >= s.lo! && +t <= s.hi! ? [+t, 1] : null
    case 'word': return [t, 1]
    case 'line': case 'ifs': return [k.slice(i).join(' '), k.length - i]
    case 'vlans': { const v = parseVlans(t); return v ? [v, 1] : null }
    case 'port': return PORT_NAMES[t.toLowerCase()] ? [PORT_NAMES[t.toLowerCase()], 1] : /^\d+$/.test(t) && +t > 0 && +t < 65536 ? [+t, 1] : null
    case 'if': { const a = parseIf(t); if (a) return [a, 1]; if (/^[a-z-]+$/i.test(t) && IF_TYPES.some(x => x.toLowerCase().startsWith(t.toLowerCase()))) { if (k[i + 1] === undefined) return 'more'; const b = parseIf(t + k[i + 1]); return b ? [b, 2] : null } return null }
    case 'addr': {
      if (t.toLowerCase() === 'any') return [{ a: 0, w: 0xffffffff }, 1]
      if (t.length > 1 && 'host'.startsWith(t.toLowerCase())) { if (k[i + 1] === undefined) return 'more'; const x = ip2n(k[i + 1]); return x < 0 ? null : [{ a: x, w: 0 }, 2] }
      const a = ip2n(t); if (a < 0) return null; if (k[i + 1] === undefined) return 'more'; const w = ip2n(k[i + 1]); return w < 0 ? null : [{ a: (a & ~w) >>> 0, w }, 2]
    }
  }
  return null
}
type M = { cmd: Cmd; args: any[]; lits: (string | null)[]; st: 'ok' | 'more' | 'bad'; at: number; next?: Spec }
const cache = new WeakMap<Cmd, Spec[]>()
function match(cmd: Cmd, k: string[]): M {
  let sp = cache.get(cmd); if (!sp) cache.set(cmd, sp = compile(cmd.p))
  const args: any[] = [], lits: (string | null)[] = []; let i = 0
  for (const s of sp) {
    if (s.t === 'arg') { const r = arg(s, k, i); if (r === 'more') return { cmd, args, lits, st: 'more', at: i, next: s }; if (!r) return { cmd, args, lits, st: 'bad', at: i }; args.push(r[0]); for (let j = 0; j < r[1]; j++) lits.push(null); i += r[1]; continue }
    if (k[i] === undefined) return { cmd, args, lits, st: 'more', at: i, next: s }
    const t = k[i].toLowerCase(), w = s.w.find(w => w.toLowerCase() === t) ?? (s.w.filter(w => w.toLowerCase().startsWith(t)).length === 1 ? s.w.find(w => w.toLowerCase().startsWith(t)) : undefined)
    if (!w) return { cmd, args, lits, st: 'bad', at: i }
    if (s.t === 'pick') args.push(w); lits.push(w); i++
  }
  return i < k.length ? { cmd, args, lits, st: 'bad', at: i } : { cmd, args, lits, st: 'ok', at: i }
}

// ---------- command table ----------
const C: Cmd[] = []
const EX: Mode[] = ['user', 'priv'], P: Mode[] = ['priv'], G: Mode[] = ['config'], I: Mode[] = ['if']
const def = (m: Mode[], p: string, d: string, h: H, o: Partial<Cmd> = {}) => C.push({ m, p, d, h, ...o })
const N = { no: true }, SW = { on: isSwitch }, SWN = { ...SW, ...N }
const L3 = { on: (d: Device) => d.kind !== 'switch' }, L3N = { ...L3, ...N }
const FW = { on: (d: Device) => d.kind === 'firewall' }, FWN = { ...FW, ...N }
const RT = { on: (d: Device) => d.kind === 'router' || d.kind === 'l3switch' || d.kind === 'firewall' }, RTN = { ...RT, ...N }, AP = { on: (d: Device) => d.kind === 'ap' }, APN = { ...AP, ...N }, WIRED = { on: (d: Device) => d.kind !== 'ap' }, WIREDN = { ...WIRED, ...N }
const each = (f: (i: Iface, c: Ctx, a: any[]) => string | void): H => (c, a) => { for (const i of c.s.ifs) { const r = f(i, c, a); if (r) return r } }
/** Switching settings on a port-channel also apply to its members. */
const eachL2 = (f: (i: Iface, c: Ctx, a: any[]) => string | void): H => (c, a) => {
  for (const i of c.s.ifs) {
    if (!i.l2) return '% This is not a switching port.'
    const all = i.name.startsWith('Port-channel') ? [i, ...c.d.ifs.filter(x => x.channel?.id === +i.name.slice(12))] : [i]
    for (const x of all) { const r = f(x, c, a); if (r) return r }
  }
}

def(['user'], 'enable', 'Enter privileged mode', c => { c.s.mode = 'priv' })
def(P, 'disable', 'Return to user mode', c => { c.s.mode = 'user' })
def(P, 'configure terminal', 'Enter configuration mode', c => { c.s.mode = 'config'; return 'Enter configuration commands, one per line. End with "end".' })
def(EX, 'ping <ip>', 'Test reachability', (c, [t]) => pingText(c.n, c.d, t))
def(EX, 'ping <ip6>', 'Test IPv6 reachability', (c, [t]) => pingText(c.n, c.d, t))
def(EX, 'ping ipv6 <ip6>', 'Test IPv6 reachability', (c, [t]) => pingText(c.n, c.d, t))
def(EX, 'traceroute ipv6 <ip6>', 'List each router on an IPv6 path', (c, [t]) => traceText(c.n, c.d, t))
def(EX, 'traceroute <ip>', 'List each router on the way', (c, [t]) => traceText(c.n, c.d, t))
for (const p of ['write memory', 'copy running-config startup-config']) def(P, p, 'Save the configuration', c => { c.d.saved = runningConfig(c.n, c.d); return 'Building configuration...\n[OK]' })
const S = (p: string, d: string, f: (n: Net, dev: Device, a: any[], c: Ctx) => string, o: Partial<Cmd> = {}, m = EX) => def(m, 'show ' + p, d, (c, a) => f(c.n, c.d, a, c), o)
S('running-config', 'Current configuration', (n, d) => runningConfig(n, d), {}, P)
S('running-config interface <if>', 'Configuration of one interface', (n, d, [i]) => { const m = runningConfig(n, d).split('!\n').find(b => b.startsWith('interface ' + i + '\n')); return m?.trim() ?? '% No such interface.' }, {}, P)
S('startup-config', 'Saved configuration', (_n, d) => d.saved ?? 'No configuration has been saved.', {}, P)
S('version', 'Device and software', (_n, d) => `LabWire simulated ${d.kind}. This is a training simulator, not vendor software.\nHostname: ${d.host}\nInterfaces: ${d.ifs.length}`)
S('ip interface brief', 'Address and state of every interface', (n, d) => show.ipbrief(n, d))
S('interfaces', 'Interface details', (n, d) => show.interfaces(n, d))
S('interfaces <if>', 'Details of one interface', (n, d, [i]) => { const x = n.ifc(d, i); return x ? show.interfaces(n, d, x) : '% No such interface.' })
S('interfaces status', 'Port status table', (n, d) => show.status(n, d), SW)
S('interfaces trunk', 'Trunk ports', (n, d) => show.trunk(n, d), SW)
S('vlan brief', 'VLANs and their access ports', (n, d) => show.vlan(n, d), SW)
S('mac address-table', 'Learned MAC addresses', (n, d) => show.mac(n, d), SW)
S('spanning-tree', 'Spanning tree for every VLAN', (n, d) => show.stp(n, d), SW)
S('spanning-tree vlan <n:1-4094>', 'Spanning tree for one VLAN', (n, d, [v]) => show.stp(n, d, v), SW)
S('etherchannel summary', 'EtherChannel state', (n, d) => show.etherchannel(n, d), SW)
S('port-security', 'Port security summary', (_n, d) => show.psec(d), SW)
S('ip dhcp snooping', 'DHCP snooping state', (_n, d) => show.snoop(d), SW)
S('ip dhcp snooping binding', 'DHCP snooping bindings', (_n, d) => show.binds(d), SW)
S('ip arp inspection', 'ARP inspection state', (_n, d) => show.dai(d), SW)
S('ip route', 'Routing table', (n, d) => show.route(n, d))
S('ip ospf neighbor', 'OSPF neighbors', (n, d) => show.ospfn(n, d), L3)
S('access-lists', 'Access lists with hit counts', (_n, d) => show.acl(d))
S('ip nat translations', 'NAT table', (_n, d) => show.nat(d), L3)
S('ip dhcp binding', 'DHCP leases', (_n, d) => show.dhcp(d), L3)
S('arp', 'ARP table', (_n, d) => show.arp(d))
S('cdp neighbors', 'Directly connected network devices', (n, d) => show.cdp(n, d))
S('logging', 'Device log', (_n, d) => show.log(d))
S('ip interface <if>', 'Access lists, helper and NAT on one interface', (n, d, [i]) => { const x = n.ifc(d, i); return x ? show.ipif(n, d, x) : '% No such interface.' }, L3)
S('ip eigrp neighbors', 'EIGRP neighbors', (n, d) => show.eigrp(n, d), RT)
S('ip bgp', 'Every BGP path', (n, d) => show.bgp(n, d), RT)
S('ip bgp summary', 'BGP neighbors', (n, d) => show.bgpsum(n, d), RT)
S('standby brief', 'HSRP state', (n, d) => show.fhrp(n, d, 'hsrp'), RT)
S('vrrp brief', 'VRRP state', (n, d) => show.fhrp(n, d, 'vrrp'), RT)
S('ip sla statistics', 'Result of each probe', (n, d) => show.sla(n, d), RT)
S('track', 'Tracked objects', (n, d) => show.track(n, d), RT)
S('ntp status', 'Clock synchronization', (n, d) => show.ntp(n, d), WIRED)
S('snmp', 'SNMP settings', (_n, d) => show.snmp(d), WIRED)
S('lldp neighbors', 'Neighbors found with LLDP', (n, d) => show.lldp(n, d), WIRED)
S('cdp neighbors detail', 'Neighbors with their addresses', (n, d) => show.cdpd(n, d), WIRED)
S('ipv6 interface brief', 'IPv6 addresses on every interface', (n, d) => show.v6brief(n, d), RT)
S('ipv6 route', 'IPv6 routing table', (n, d) => show.route6(n, d), RT)
S('ipv6 ospf neighbor', 'OSPFv3 neighbors', (n, d) => show.ospf6(n, d), RT)
S('dot11 associations', 'Wi-Fi networks and clients', (n, d) => show.wifi(n, d), AP)
S('users accounts', 'Local accounts and privilege levels', (_n, d) => d.users.map(u => `${u.name.padEnd(18)}privilege ${u.priv}`).join('\n') || 'No local accounts.', WIRED)
S('ip ssh', 'SSH state', (_n, d) => show.ssh(d))
S('zones', 'Firewall zones', (_n, d) => show.zones(d), FW)
S('policy', 'Firewall policy with hit counts', (_n, d) => show.policy(d), FW)
S('sessions', 'Firewall sessions', (_n, d) => show.sessions(d), FW)

def(G, 'hostname <word>', 'Set the device name', (c, [w]) => { if (!/^[A-Za-z][\w-]{0,62}$/.test(w)) return '% A hostname starts with a letter and uses letters, digits and hyphens.'; c.d.host = w })
def(G, 'enable secret <line>', 'Set the privileged password', (c, [w]) => { const e = short_(c, w); if (e) return e; c.d.enable = secret(w) })
def(G, 'no enable secret', 'Remove the privileged password', c => { delete c.d.enable })
def(G, 'security passwords min-length <n:1-16>', 'Refuse short passwords', (c, [x]) => { c.d.minPw = x })
def(G, 'service password-encryption', 'Hide passwords in the configuration', c => { c.d.pwEnc = !c.no }, N)
const short_ = (c: Ctx, x: string) => c.d.minPw && !x.startsWith('9 ') && x.length < c.d.minPw ? `% Password is too short. This device needs at least ${c.d.minPw} characters.` : ''
def(G, 'username <word> privilege <n:0-15> secret <line>', 'Create a local user', (c, [u, p, x]) => { const e = short_(c, x); if (e) return e; c.d.users = c.d.users.filter(y => y.name !== u); c.d.users.push({ name: u, priv: p, secret: secret(x) }) })
def(G, 'username <word> secret <line>', 'Create a local user', (c, [u, x]) => { c.d.users = c.d.users.filter(y => y.name !== u); c.d.users.push({ name: u, priv: 1, secret: secret(x) }) })
def(G, 'no username <word>', 'Remove a local user', (c, [u]) => { c.d.users = c.d.users.filter(y => y.name !== u) })
def(G, 'ip domain-name <word>', 'Set the domain name', (c, [w]) => { c.d.domain = w })
const rsa = (c: Ctx, m: number) => { if (['Router', 'Switch'].includes(c.d.host)) return '% Set a hostname first.'; if (!c.d.domain) return '% Set a domain name first with "ip domain-name".'; c.d.rsa = m; return `Generated a ${m} bit RSA key. SSH is now enabled.` }
def(G, 'crypto key generate rsa', 'Create the SSH key', c => rsa(c, 2048))
def(G, 'crypto key generate rsa modulus <n:768-4096>', 'Create the SSH key', (c, [m]) => rsa(c, m))
def(G, 'ip ssh version 2', 'Allow only SSH version 2', c => { c.d.sshv2 = !c.no }, N)
def(G, 'ip http server', 'Web management on port 80', c => { c.d.httpServer = !c.no }, N)
def(G, 'banner motd <line>', 'Login banner', (c, [t]) => { c.d.banner = t.replace(/^(\S)(.*)\1$/, '$2') })
def(G, 'logging host <ip>', 'Send logs to a server', (c, [x]) => { c.d.logHost = c.no ? undefined : x }, N)
def(G, 'logging trap {emergencies|alerts|critical|errors|warnings|notifications|informational|debugging}', 'Least serious messages to send', (c, [x]) => { c.d.logTrap = x })
def(G, 'service timestamps log datetime', 'Add the time to each log message', c => { c.d.stamps = !c.no }, N)
const comm = (c: Ctx, name: string, m: string, acl?: string) => { c.d.snmp = (c.d.snmp ?? []).filter(x => x.name !== name); if (!c.no) c.d.snmp.push({ name, rw: m === 'rw', acl }) }
def(G, 'snmp-server community <word> {ro|rw}', 'Allow SNMP with this community', (c, [w, m]) => comm(c, w, m), N)
def(G, 'snmp-server community <word> {ro|rw} <word>', 'Allow SNMP from listed addresses', (c, [w, m, a]) => comm(c, w, m, a), N)
def(G, 'no snmp-server community <word>', 'Remove a community', (c, [w]) => { c.d.snmp = (c.d.snmp ?? []).filter(x => x.name !== w) })
def(G, 'snmp-server location <line>', 'Where this device is', (c, [x]) => { c.d.snmpLoc = x }); def(G, 'snmp-server contact <line>', 'Who looks after this device', (c, [x]) => { c.d.snmpContact = x })
def(G, 'cdp run', 'Announce this device with CDP', c => { c.d.noCdp = c.no }, WIREDN); def(G, 'lldp run', 'Announce this device with LLDP', c => { c.d.lldp = !c.no }, WIREDN)
def(I, 'cdp enable', 'Send CDP on this interface', each((i, c) => { i.noCdp = c.no }), N)
def(G, 'dot11 ssid <word>', 'Create a Wi-Fi network', (c, [w]) => { c.d.ssids ??= []; if (c.no) { c.d.ssids = c.d.ssids.filter(x => x.name !== w); return } if (!c.d.ssids.some(x => x.name === w)) c.d.ssids.push({ name: w }); c.s.ssid = w; c.s.mode = 'ssid' }, APN)
const ss = (c: Ctx) => c.d.ssids!.find(x => x.name === c.s.ssid)!
def(['ssid'], 'vlan <n:1-4094>', 'Put its clients in a VLAN', (c, [v]) => { ss(c).vlan = v }); def(['ssid'], 'wpa2-psk <line>', 'Require a WPA2 password', (c, [k]) => { if (k.length < 8 || k.length > 63) return '% A WPA2 password has 8 to 63 characters.'; ss(c).key = k }); def(['ssid'], 'no wpa2-psk', 'Remove the password', c => { delete ss(c).key })
def(G, 'ntp server <ip>', 'Set the time server', (c, [x]) => { c.d.ntp = c.no ? undefined : x }, N)
def(G, 'line {vty|console} <n:0-15>', 'Select login lines', (c, [k]) => { c.s.mode = 'line'; c.s.line = k })
def(G, 'line vty <n:0-15> <n:0-15>', 'Select login lines', c => { c.s.mode = 'line'; c.s.line = 'vty' })
const V = (f: (v: Device['vty'], a: any[], no: boolean) => void): H => (c, a) => { if (c.s.line === 'vty') f(c.d.vty, a, c.no) }
def(['line'], 'transport input {ssh|telnet|all|none}', 'Allowed login protocols', V((v, [t]) => { v.transport = t }))
def(['line'], 'login local', 'Use local user accounts', V((v, _a, no) => { v.login = no ? undefined : 'local' }), N)
def(['line'], 'login', 'Use the line password', V((v, _a, no) => { v.login = no ? undefined : 'password' }), N)
def(['line'], 'password <line>', 'Set the line password', V((v, [p]) => { v.password = p.replace(/^[07] /, '') }))
def(['line'], 'access-class <word> in', 'Limit who can log in', V((v, [a], no) => { v.acl = no ? undefined : a }), N)
def(['line'], 'exec-timeout <n:0-600>', 'Idle timeout in minutes', V((v, [t]) => { v.timeout = t }))

const enter = (c: Ctx, name: string) => {
  const d = c.d, no = '% No such interface on this device.'
  if (name.startsWith('Gig')) { const sub = name.split('.'); if (!c.n.ifc(d, sub[0])) return no; if (sub[1] && isSwitch(d)) return no } else if (name.startsWith('Serial')) { if (!c.n.ifc(d, name)) return no } else if (name.startsWith('Tunnel')) { if (d.kind !== 'router') return no }
  else if (name.startsWith('Vlan')) { if (!isSwitch(d)) return no } else if (name.startsWith('Port') && !isSwitch(d)) return no
  else if (name.startsWith('Loop') && d.kind === 'switch') return no
  c.s.ifs = [c.n.ensureIf(d, name)]; c.s.mode = 'if'
}
def(G, 'interface <if>', 'Select an interface', (c, [i]) => enter(c, i))
def(G, 'interface range <ifs>', 'Select several interfaces', (c, [s]) => {
  const out: Iface[] = []
  for (const part of (s as string).split(',')) {
    const m = /^\s*([a-z-]+)\s*(\d+\/)?(\d+)\s*(?:-\s*(?:\d+\/)?(\d+))?\s*$/i.exec(part); if (!m) return '% Write a range like gi0/1 - 4, gi0/8'
    for (let k = +m[3]; k <= +(m[4] ?? m[3]); k++) { const nm = parseIf(m[1] + (m[2] ?? '') + k), i = nm && c.n.ifc(c.d, nm); if (!i) return '% That range includes a port this device does not have.'; out.push(i) }
  }
  c.s.ifs = out; c.s.mode = 'if'
})
def(G, 'no interface <if>', 'Delete a virtual interface', (c, [i]) => { if (/^(Gig|Ser)[^.]*$/.test(i)) return '% A physical interface cannot be deleted.'; c.d.ifs = c.d.ifs.filter(x => x.name !== i) })
def(I, 'description <line>', 'Describe this interface', each((i, _c, [t]) => { i.desc = t })); def(I, 'no description', 'Clear the description', each(i => { delete i.desc }))
def(I, 'shutdown', 'Turn the interface off, or on with "no"', each((i, c) => { i.shut = !c.no; if (!c.no) { if (i.err) { delete i.err; if (i.psec) { if (!i.psec.sticky) i.psec.macs = []; i.psec.count = 0 } } } }), N)
def(I, 'ip address <ip> <mask>', 'Set the IP address', each((i, c, [ip, len]) => {
  if (i.l2) return '% This port is switching. Use a VLAN interface, or "no switchport" on a layer 3 switch.'
  if (i.name.includes('.') && !i.encap) return '% Set "encapsulation dot1q" on the subinterface first.'
  if (len < 31 && (ip === netOf(ip, len) || ip === ((netOf(ip, len) | ~len2mask(len)) >>> 0))) return `% ${n2ip(ip)} is the network or broadcast address of that subnet.`
  const o = c.d.ifs.find(x => x !== i && x.ip !== undefined && netOf(x.ip, Math.min(x.len!, len)) === netOf(ip, Math.min(x.len!, len))); if (o) return `% That subnet overlaps with ${o.name}.`
  i.ip = ip; i.len = len
}))
def(I, 'no ip address', 'Remove the IP address', each(i => { delete i.ip; delete i.len }))
def(I, 'encapsulation dot1q <n:1-4094>', 'Tag this subinterface with a VLAN', each((i, _c, [v]) => { if (!i.name.includes('.')) return '% Only a subinterface can be tagged.'; i.encap = v; i.encapNative = false }), L3)
def(I, 'encapsulation dot1q <n:1-4094> native', 'Untagged VLAN on this subinterface', each((i, _c, [v]) => { if (!i.name.includes('.')) return '% Only a subinterface can be tagged.'; i.encap = v; i.encapNative = true }), L3)
const SER = (i: Iface) => i.name.startsWith('Serial') ? '' : '% Only a serial interface has this setting.'
def(I, 'encapsulation {ppp|hdlc}', 'Framing on a serial link', each((i, _c, [x]) => { const e = SER(i); if (e) return e; i.ser = x === 'ppp' ? 'ppp' : undefined }), RT)
def(I, 'clock rate <n:1200-8000000>', 'Set the clock on the DCE end', each((i, _c, [x]) => { const e = SER(i); if (e) return e; i.clock = x }), RT)
def(I, 'bandwidth <n:1-10000000>', 'Speed in kbit/s that routing protocols use', each((i, _c, [x]) => { i.bw = x }), RT)
def(I, 'speed {10|100|1000|auto}', 'Set the port speed', each((i, _c, [x]) => { i.speed = x === 'auto' ? undefined : +x }), WIRED)
def(I, 'duplex {full|half|auto}', 'Set the duplex mode', each((i, _c, [x]) => { i.duplex = x === 'auto' ? undefined : x }), WIRED)
const TUN = (i: Iface) => i.name.startsWith('Tunnel') ? '' : '% Only a tunnel interface has this setting.'
def(I, 'tunnel source <if>', 'Interface the tunnel leaves from', each((i, _c, [x]) => { const e = TUN(i); if (e) return e; i.tsrc = x }), RT)
def(I, 'tunnel source <ip>', 'Address the tunnel leaves from', each((i, _c, [x]) => { const e = TUN(i); if (e) return e; i.tsrc = n2ip(x) }), RT)
def(I, 'tunnel destination <ip>', 'Public address of the far end', each((i, _c, [x]) => { const e = TUN(i); if (e) return e; i.tdst = x }), RT)
def(I, 'tunnel mode gre ip', 'Use GRE over IPv4', each(i => TUN(i)), RT)
for (const [w, proto] of [['standby', 'hsrp'], ['vrrp', 'vrrp']] as const) {
  const g = (i: Iface, n: number): Fhrp => { i.fhrp ??= []; let f = i.fhrp.find(f => f.proto === proto && f.grp === n); if (!f) i.fhrp.push(f = { proto, grp: n, prio: 100, preempt: proto === 'vrrp' }); return f }, nm = proto.toUpperCase()
  def(I, w + ' <n:0-255> ip <ip>', `Shared ${nm} gateway address`, each((i, _c, [n, ip]) => { if (i.ip === undefined || netOf(ip, i.len!) !== netOf(i.ip, i.len!)) return '% The shared address must be in the subnet of this interface.'; g(i, n).ip = ip }), RT)
  def(I, w + ' <n:0-255> priority <n:1-254>', 'Higher priority becomes the active router', each((i, _c, [n, p]) => { g(i, n).prio = p }), RT)
  def(I, w + ' <n:0-255> preempt', 'Take over again after recovery', each((i, c, [n]) => { g(i, n).preempt = !c.no }), RTN)
  def(I, w + ' <n:0-255> track <n:1-1000> decrement <n:1-255>', 'Lower the priority when a tracked object fails', each((i, _c, [n, t, dec]) => { g(i, n).track = { id: t, dec } }), RT)
  def(I, `no ${w} <n:0-255>`, `Remove the ${nm} group`, each((i, _c, [n]) => { i.fhrp = i.fhrp?.filter(f => !(f.proto === proto && f.grp === n)) }), RT)
}
def(G, 'track <n:1-1000> interface <if> line-protocol', 'Watch an interface', (c, [id, ifc]) => { c.d.tracks = [...(c.d.tracks ?? []).filter(t => t.id !== id), { id, ifc }] }, RT)
def(G, 'track <n:1-1000> ip sla <n:1-1000> reachability', 'Watch the result of a probe', (c, [id, sla]) => { c.d.tracks = [...(c.d.tracks ?? []).filter(t => t.id !== id), { id, sla }] }, RT)
def(G, 'ip sla <n:1-1000>', 'Create a probe', (c, [id]) => { c.d.sla ??= []; if (c.no) { c.d.sla = c.d.sla.filter(x => x.id !== id); return } if (!c.d.sla.some(x => x.id === id)) c.d.sla.push({ id, freq: 60, on: false }); c.s.slaId = id; c.s.mode = 'sla' }, RTN)
def(['sla'], 'icmp-echo <ip>', 'Ping this address', (c, [x]) => { c.d.sla!.find(s => s.id === c.s.slaId)!.dst = x })
def(['sla'], 'frequency <n:1-604800>', 'Seconds between probes', (c, [x]) => { c.d.sla!.find(s => s.id === c.s.slaId)!.freq = x })
def(G, 'ip sla schedule <n:1-1000> life forever start-time now', 'Start the probe', (c, [id]) => { const s = c.d.sla?.find(s => s.id === id); if (!s) return '% No such probe.'; if (s.dst === undefined) return '% Give the probe a target first.'; s.on = true }, RT)

def(G, 'ipv6 unicast-routing', 'Turn on IPv6 forwarding', c => { c.d.v6routing = !c.no }, RTN)
def(I, 'ipv6 enable', 'Link-local address only', each((i, c) => { i.v6on = !c.no }), RTN)
def(I, 'ipv6 address <pfx6>', 'Add an IPv6 address', each((i, c, [x]) => { if (i.l2) return '% This port is switching. Use a VLAN interface.'; if (x.len < 127 && net6(x.a, x.len) === x.a && !c.no) return '% That is the first address of the prefix. Give this interface its own host part, such as ::1.'; i.v6 = (i.v6 ?? []).filter(y => y.a !== x.a); if (!c.no) i.v6.push(x) }), RTN)
def(I, 'ipv6 address <ip6> link-local', 'Choose the link-local address', each((i, _c, [x]) => { if (!/^fe[89ab]/.test(x)) return '% A link-local address starts with fe80.'; i.ll = x; i.v6on = true }), RT)
def(I, 'ipv6 address autoconfig', 'Take an address from router advertisements', each((i, c) => { i.v6auto = !c.no }), RTN)
def(I, 'ipv6 nd ra suppress', 'Stop sending router advertisements', each((i, c) => { i.raOff = !c.no }), RTN)
def(I, 'ipv6 ospf <n:1-65535> area <n:0-4294967295>', 'Run OSPFv3 on this interface', each((i, c, [pid, area]) => { if (c.no) { delete i.ospf3; return } if (!c.d.v6routing) return '% Turn on IPv6 routing first with "ipv6 unicast-routing".'; i.ospf3 = { pid, area }; c.d.ospf3 ??= { pid, passive: [] } }), RTN)
def(G, 'ipv6 router ospf <n:1-65535>', 'Configure OSPFv3', (c, [pid]) => { if (c.no) { delete c.d.ospf3; return } if (!c.d.v6routing) return '% Turn on IPv6 routing first with "ipv6 unicast-routing".'; if (c.d.ospf3?.pid !== pid) c.d.ospf3 = { pid, passive: [] }; c.s.mode = 'ospf3' }, RTN)
def(['ospf3'], 'router-id <ip>', 'Set the router ID', (c, [x]) => { c.d.ospf3!.rid = x })
def(['ospf3'], 'passive-interface <if>', 'Advertise but form no neighbors here', (c, [i]) => { const o = c.d.ospf3!; o.passive = o.passive.filter(x => x !== i); if (!c.no) o.passive.push(i) }, N)
const r6 = (c: Ctx, x: { a: string; len: number }, via?: string, ifc?: string, ad = 1) => { if (net6(x.a, x.len) !== x.a) return '% The prefix has bits set beyond its length.'; if (via?.startsWith('fe80') && !ifc) return '% A link-local next hop needs the outgoing interface too.'; const same = (s: any) => s.net === x.a && s.len === x.len && s.via === via && s.ifc === ifc; c.d.statics6 = (c.d.statics6 ?? []).filter(s => !same(s)); if (!c.no) c.d.statics6.push({ net: x.a, len: x.len, via, ifc, ad }) }
def(G, 'ipv6 route <pfx6> <ip6>', 'Add an IPv6 static route', (c, [x, v]) => r6(c, x, v), RTN); def(G, 'ipv6 route <pfx6> <ip6> <n:1-254>', 'Add a backup IPv6 route', (c, [x, v, ad]) => r6(c, x, v, undefined, ad), RTN)
def(G, 'ipv6 route <pfx6> <if> <ip6>', 'Route through a link-local next hop', (c, [x, i, v]) => r6(c, x, v, i), RTN)

const wn = (c: Ctx, a: number, w: number) => { const o = c.d.eigrp!; a = (a & ~w) >>> 0; o.nets = o.nets.filter(n => !(n.a === a && n.w === w)); if (!c.no) o.nets.push({ a, w }) }
def(G, 'router eigrp <n:1-65535>', 'Configure EIGRP', (c, [as]) => { if (c.no) { delete c.d.eigrp; return } if (c.d.eigrp?.as !== as) c.d.eigrp = { as, nets: [], passive: [] }; c.s.mode = 'eigrp' }, RTN)
def(['eigrp'], 'network <ip> <wild>', 'Run EIGRP on matching interfaces', (c, [a, w]) => wn(c, a, w), N)
def(['eigrp'], 'network <ip>', 'Run EIGRP on a whole classful network', (c, [a]) => { const o = a >>> 24; wn(c, a, o < 128 ? 0xffffff : o < 192 ? 0xffff : 0xff) }, N)
def(['eigrp'], 'passive-interface <if>', 'Advertise but form no neighbors here', (c, [i]) => { const o = c.d.eigrp!; o.passive = o.passive.filter(x => x !== i); if (!c.no) o.passive.push(i) }, N); def(['eigrp'], 'no auto-summary', 'Keep subnets separate', () => {})
def(G, 'router bgp <n:1-4294967295>', 'Configure BGP', (c, [as]) => { if (c.no) { delete c.d.bgp; return } if (c.d.bgp && c.d.bgp.as !== as) return `% BGP is already running with AS ${c.d.bgp.as}.`; c.d.bgp ??= { as, nbrs: [], nets: [] }; c.s.mode = 'bgp' }, RTN)
const nb = (c: Ctx, ip: number) => c.d.bgp!.nbrs.find(x => x.ip === ip), NB = '% Set remote-as for that neighbor first.'
def(['bgp'], 'bgp router-id <ip>', 'Set the router ID', (c, [x]) => { c.d.bgp!.rid = x })
def(['bgp'], 'neighbor <ip> remote-as <n:1-4294967295>', 'Define a neighbor', (c, [ip, as]) => { const x = nb(c, ip); if (x) x.as = as; else c.d.bgp!.nbrs.push({ ip, as }) })
def(['bgp'], 'neighbor <ip> update-source <if>', 'Interface that starts the session', (c, [ip, i]) => { const x = nb(c, ip); if (!x) return NB; x.src = i }); def(['bgp'], 'neighbor <ip> next-hop-self', 'Replace the next hop with this router', (c, [ip]) => { const x = nb(c, ip); if (!x) return NB; x.self = !c.no }, N)
def(['bgp'], 'no neighbor <ip>', 'Remove a neighbor', (c, [ip]) => { c.d.bgp!.nbrs = c.d.bgp!.nbrs.filter(x => x.ip !== ip) })
def(['bgp'], 'network <ip> mask <mask>', 'Announce a network in the routing table', (c, [net, len]) => { if (netOf(net, len) !== net) return '% The address does not match the mask.'; c.d.bgp!.nets = c.d.bgp!.nets.filter(x => !(x.net === net && x.len === len)); if (!c.no) c.d.bgp!.nets.push({ net, len }) }, N)
def(I, 'ip helper-address <ip>', 'Forward DHCP requests to a server', each((i, c, [h]) => { i.helper = (i.helper ?? []).filter(x => x !== h); if (!c.no) i.helper.push(h) }), L3N)
def(I, 'ip access-group <word> {in|out}', 'Filter traffic with an access list', each((i, c, [a, dir]) => { const v = c.no ? undefined : a; if (dir === 'in') i.aclIn = v; else i.aclOut = v }), L3N)
def(I, 'ip nat {inside|outside}', 'Mark the NAT side', each((i, c, [s]) => { i.nat = c.no ? undefined : s }), L3N)
def(I, 'ip ospf cost <n:1-65535>', 'Set the OSPF cost', each((i, _c, [x]) => { i.ospfCost = x }), L3)
def(I, 'ip ospf hello-interval <n:1-65535>', 'Set the OSPF hello timer', each((i, _c, [x]) => { i.hello = x === 10 ? undefined : x }), L3)
def(I, 'zone-member <word>', 'Put this interface in a zone', each((i, c, [z]) => { if (c.no) { delete i.zone; return } if (!c.d.zones.includes(z)) return `% Zone ${z} does not exist. Create it with "zone ${z}".`; i.zone = z }), FWN)
def(I, 'switchport', 'Switch between layer 2 and routed', each((i, c) => { if (!c.n.isPhys(i) && !i.name.startsWith('Port-channel')) return '% Not available here.'; if (!c.no) { delete i.ip; delete i.len } i.l2 = !c.no }), { no: true, on: d => d.kind === 'l3switch' })
def(I, 'switchport mode {access|trunk}', 'Access or trunk', eachL2((i, _c, [m]) => { i.mode = m }), SW)
def(I, 'switchport access vlan <n:1-4094>', 'VLAN for an access port', eachL2((i, c, [v]) => { i.vlan = v; c.d.vlans[v] ??= 'VLAN' + String(v).padStart(4, '0') }), SW)
def(I, 'no switchport access vlan', 'Return to VLAN 1', eachL2(i => { i.vlan = 1 }), SW)
def(I, 'switchport trunk native vlan <n:1-4094>', 'Untagged VLAN on the trunk', eachL2((i, _c, [v]) => { i.native = v }), SW)
def(I, 'switchport trunk allowed vlan <vlans>', 'Replace the allowed VLAN list', eachL2((i, _c, [v]) => { i.allowed = v }), SW)
def(I, 'switchport trunk allowed vlan {all|none}', 'Allow all or no VLANs', eachL2((i, _c, [v]) => { i.allowed = v === 'all' ? null : [] }), SW)
def(I, 'switchport trunk allowed vlan {add|remove} <vlans>', 'Change the allowed VLAN list', eachL2((i, _c, [k, v]) => { const cur = i.allowed ?? Array.from({ length: 4094 }, (_, x) => x + 1); i.allowed = k === 'add' ? [...new Set([...cur, ...v])].sort((a: number, b: number) => a - b) : cur.filter(x => !v.includes(x)); if (i.allowed.length === 4094) i.allowed = null }), SW)
const ps = (i: Iface) => (i.psec ??= { on: false, max: 1, sticky: false, violation: 'shutdown', macs: [], count: 0 })
def(I, 'switchport port-security', 'Turn on port security', eachL2((i, c) => { if (i.mode === 'trunk' && !c.no) return '% Port security needs an access port.'; ps(i).on = !c.no; if (c.no) i.psec!.macs = [] }), SWN)
def(I, 'switchport port-security maximum <n:1-132>', 'How many devices are allowed', eachL2((i, _c, [x]) => { ps(i).max = x }), SW)
def(I, 'switchport port-security violation {shutdown|restrict|protect}', 'What to do on a violation', eachL2((i, _c, [x]) => { ps(i).violation = x }), SW)
def(I, 'switchport port-security mac-address sticky', 'Remember learned devices', eachL2((i, c) => { ps(i).sticky = !c.no }), SWN)
def(I, 'spanning-tree portfast', 'Skip the wait on host ports', eachL2((i, c) => { i.portfast = !c.no }), SWN)
def(I, 'spanning-tree bpduguard enable', 'Shut the port if a switch appears', eachL2((i, c) => { i.bpduguard = !c.no }), SWN)
def(I, 'ip dhcp snooping trust', 'Allow DHCP server replies here', eachL2((i, c) => { i.snoopTrust = !c.no }), SWN)
def(I, 'ip arp inspection trust', 'Skip ARP inspection here', eachL2((i, c) => { i.daiTrust = !c.no }), SWN)
def(I, 'channel-group <n:1-48> mode {active|passive|on|desirable|auto}', 'Join an EtherChannel', each((i, c, [id, mode]) => { if (!c.n.isPhys(i)) return '% Only a physical port can join.'; if (i.ip !== undefined) return '% Remove the IP address first. It belongs on the port-channel.'; i.channel = { id, mode }; const po = c.n.ifc(c.d, 'Port-channel' + id); if (!po) { const x = c.n.ensureIf(c.d, 'Port-channel' + id); Object.assign(x, { l2: i.l2, mode: i.mode, vlan: i.vlan, native: i.native, allowed: i.allowed }) } }), SW)
def(I, 'no channel-group', 'Leave the EtherChannel', each(i => { delete i.channel }), SW)

def(G, 'vlan <n:1-4094>', 'Create or edit a VLAN', (c, [v]) => { c.d.vlans[v] ??= 'VLAN' + String(v).padStart(4, '0'); c.s.vlan = v; c.s.mode = 'vlan' }, SW)
def(G, 'no vlan <n:2-4094>', 'Delete a VLAN', (c, [v]) => { delete c.d.vlans[v] }, SW)
def(['vlan'], 'name <word>', 'Name the VLAN', (c, [w]) => { if (c.s.vlan === 1) return '% VLAN 1 keeps its default name.'; c.d.vlans[c.s.vlan] = w })
def(G, 'spanning-tree mode {pvst|rapid-pvst|mst}', 'Choose the spanning tree version', (c, [m]) => { c.d.stpMode = m }, SW)
const mst = (c: Ctx) => (c.d.mst ??= { name: '', rev: 0, map: {}, prio: {} })
def(G, 'spanning-tree mst configuration', 'Map VLANs to instances', c => { mst(c); c.s.mode = 'mst' }, SW)
def(['mst'], 'name <word>', 'Region name', (c, [w]) => { mst(c).name = w }); def(['mst'], 'revision <n:0-65535>', 'Region revision', (c, [x]) => { mst(c).rev = x }); def(['mst'], 'instance <n:1-15> vlan <vlans>', 'Put VLANs in an instance', (c, [k, v]) => { const m = mst(c).map; for (const j in m) m[j] = m[j].filter(x => !v.includes(x)); m[k] = [...new Set([...(m[k] ?? []), ...v])] as number[] })
def(G, 'spanning-tree mst <n:0-15> priority <n:0-61440>', 'Set the priority for an instance', (c, [k, p]) => { if (p % 4096) return '% Priority must be a multiple of 4096.'; mst(c).prio[k] = p }, SW)
def(G, 'spanning-tree mst <n:0-15> root {primary|secondary}', 'Make this switch the root for an instance', (c, [k, x]) => { mst(c).prio[k] = x === 'primary' ? 24576 : 28672 }, SW)
def(G, 'spanning-tree vlan <n:1-4094> priority <n:0-61440>', 'Set the bridge priority', (c, [v, p]) => { if (p % 4096) return '% Priority must be a multiple of 4096.'; c.d.stp[v] = p }, SW)
def(G, 'spanning-tree vlan <n:1-4094> root {primary|secondary}', 'Make this switch the root or backup', (c, [v, k]) => { c.d.stp[v] = k === 'primary' ? 24576 : 28672 }, SW)
def(G, 'no spanning-tree vlan <n:1-4094> priority', 'Return to the default priority', (c, [v]) => { delete c.d.stp[v] }, SW)
def(G, 'ip default-gateway <ip>', 'Gateway for managing this switch', (c, [g]) => { c.d.gw = c.no ? undefined : g }, SWN)
def(G, 'ip routing', 'Turn on layer 3 forwarding', c => { c.d.routing = !c.no }, { no: true, on: d => d.kind === 'l3switch' })
def(G, 'ip dhcp snooping', 'Turn on DHCP snooping', c => { c.d.snoop.on = !c.no }, SWN)
const vl = (cur: number[], v: number[], no: boolean) => no ? cur.filter(x => !v.includes(x)) : [...new Set([...cur, ...v])]
def(G, 'ip dhcp snooping vlan <vlans>', 'VLANs to protect', (c, [v]) => { c.d.snoop.vlans = vl(c.d.snoop.vlans, v, c.no) }, SWN)
def(G, 'ip arp inspection vlan <vlans>', 'VLANs to inspect', (c, [v]) => { c.d.dai = vl(c.d.dai, v, c.no) }, SWN)

const rt = (c: Ctx, [net, len, via, ad]: any[]) => { if (netOf(net, len) !== net) return '% The address does not match the mask.'; const same = (s: Device['statics'][0]) => s.net === net && s.len === len && s.via === via; if (c.no && !c.d.statics.some(same)) return '% No such route.'; c.d.statics = c.d.statics.filter(s => !same(s)); if (!c.no) c.d.statics.push({ net, len, via, ad: ad ?? 1 }) }
def(G, 'ip route <ip> <mask> <ip>', 'Add a static route', rt, L3N); def(G, 'ip route <ip> <mask> <ip> <n:1-255>', 'Add a backup static route', rt, L3N)
def(G, 'ip route <ip> <mask> <ip> track <n:1-1000>', 'Use this route only while a tracked object is up', (c, [net, len, via, track]) => { if (netOf(net, len) !== net) return '% The address does not match the mask.'; c.d.statics = c.d.statics.filter(s => !(s.net === net && s.len === len && s.via === via)); if (!c.no) c.d.statics.push({ net, len, via, ad: 1, track }) }, L3N)
def(['ospf'], 'redistribute static subnets', 'Share static routes', c => { c.d.ospf!.redist = !c.no }, N)
def(G, 'router ospf <n:1-65535>', 'Configure OSPF', (c, [p]) => { if (c.no) { delete c.d.ospf; return } c.d.ospf ??= { pid: p, nets: [], passive: [] }; c.s.mode = 'ospf' }, L3N)
def(['ospf'], 'router-id <ip>', 'Set the router ID', (c, [x]) => { c.d.ospf!.rid = x })
def(['ospf'], 'network <ip> <wild> area <n:0-4294967295>', 'Run OSPF on matching interfaces', (c, [a, w, area]) => { const o = c.d.ospf!; a = (a & ~w) >>> 0; o.nets = o.nets.filter(n => !(n.a === a && n.w === w)); if (!c.no) { o.nets.push({ a, w, area }); o.nets.sort((x, y) => x.w - y.w) } }, N)
def(['ospf'], 'passive-interface <if>', 'Advertise but form no neighbors here', (c, [i]) => { const o = c.d.ospf!; if (!c.n.ifc(c.d, i)) return '% No such interface.'; o.passive = o.passive.filter(x => x !== i); if (!c.no) o.passive.push(i) }, N)
def(['ospf'], 'default-information originate', 'Share the default route', c => { c.d.ospf!.defOrig = !c.no }, N)

def(G, 'ip dhcp excluded-address <ip>', 'Keep an address out of DHCP', (c, [a]) => { c.d.excluded = c.d.excluded.filter(e => e[0] !== a || e[1] !== a); if (!c.no) c.d.excluded.push([a, a]) }, L3N)
def(G, 'ip dhcp excluded-address <ip> <ip>', 'Keep a range out of DHCP', (c, [a, b]) => { if (b < a) return '% The end address is lower than the start.'; c.d.excluded = c.d.excluded.filter(e => e[0] !== a || e[1] !== b); if (!c.no) c.d.excluded.push([a, b]) }, L3N)
def(G, 'ip dhcp pool <word>', 'Create a DHCP pool', (c, [w]) => { if (c.no) { c.d.pools = c.d.pools.filter(p => p.name !== w); return } let p = c.d.pools.find(p => p.name === w); if (!p) c.d.pools.push(p = { name: w }); c.s.pool = p; c.s.mode = 'dhcp' }, L3N)
def(['dhcp'], 'network <ip> <mask>', 'Subnet to hand out', (c, [a, l]) => { if (netOf(a, l) !== a) return '% The address does not match the mask.'; c.s.pool!.net = a; c.s.pool!.len = l })
def(['dhcp'], 'default-router <ip>', 'Gateway for clients', (c, [a]) => { c.s.pool!.gw = a }); def(['dhcp'], 'domain-name <word>', 'Domain name for clients', (c, [a]) => { c.s.pool!.domain = a }); def(['dhcp'], 'lease <n:0-365>', 'Days before a lease must be renewed', (c, [a]) => { c.s.pool!.lease = a }); def(['dhcp'], 'dns-server <ip>', 'DNS server for clients', (c, [a]) => { c.s.pool!.dns = a })

const openAcl = (c: Ctx, type: Acl['type'], name: string): Acl | null => { const a = (c.d.acls[name] ??= { type, rules: [] }); return a.type === type ? a : null }
const addRule = (a: Acl, r: any, seq?: number) => { r.seq = seq ?? (a.rules.length ? Math.max(...a.rules.map(x => x.seq)) + 10 : 10); r.hits = 0; if (a.rules.some(x => x.seq === r.seq)) return `% Line ${r.seq} already exists. Remove it first.`; a.rules.push(r); a.rules.sort((x, y) => x.seq - y.seq) }
def(G, 'ip access-list {standard|extended} <word>', 'Create or edit a named access list', (c, [t, w]) => { if (c.no) { delete c.d.acls[w]; return } if (!openAcl(c, t, w)) return '% That list exists with a different type.'; c.s.acl = w; c.s.mode = 'acl' }, N)
def(G, 'no access-list <word>', 'Delete an access list', (c, [w]) => { delete c.d.acls[w] })
def(G, 'access-list <n:1-99> {permit|deny} <addr>', 'Add a standard rule', (c, [n, act, src]) => addRule(openAcl(c, 'standard', '' + n)!, { act, proto: 'ip', src, dst: { a: 0, w: 0xffffffff } }))
def(G, 'access-list <n:1-99> {permit|deny} <ip>', 'Add a standard rule for one address', (c, [n, act, a]) => addRule(openAcl(c, 'standard', '' + n)!, { act, proto: 'ip', src: { a, w: 0 }, dst: { a: 0, w: 0xffffffff } }))
const xl = (f: (a: any[]) => any): H => (c, a) => { const l = openAcl(c, 'extended', '' + a[0]); return l ? addRule(l, f(a.slice(1))) : '% That list exists with a different type.' }
def(G, 'access-list <n:100-199> {permit|deny} {ip|icmp|tcp|udp} <addr> <addr>', 'Add an extended rule', xl(([act, proto, src, dst]) => ({ act, proto, src, dst })), WIRED)
def(G, 'access-list <n:100-199> {permit|deny} {tcp|udp} <addr> <addr> eq <port>', 'Add an extended rule for one port', xl(([act, proto, src, dst, dp]) => ({ act, proto, src, dst, dp })), WIRED)
for (const seq of [false, true]) {
  const q = seq ? '<n:1-99999> ' : '', cut = (a: any[]) => seq ? [a[0], a.slice(1)] as const : [undefined, a] as const
  const std: Partial<Cmd> = {}, add = (type: Acl['type'], f: (a: any[]) => any): H => (c, a) => { const l = c.d.acls[c.s.acl]; if (l.type !== type) return type === 'extended' ? '% This is a standard list. It matches source addresses only.' : '% This is an extended list. Give a protocol, source and destination.'; const [s, r] = cut(a); return addRule(l, f(r), s) }
  const d = seq ? 'Add a rule at a line number' : 'Add a rule'
  def(['acl'], q + '{permit|deny} <addr>', d, add('standard', ([act, src]) => ({ act, proto: 'ip', src, dst: { a: 0, w: 0xffffffff } })), std)
  for (const lg of ['', ' log']) {
    const log = !!lg || undefined
    def(['acl'], q + '{permit|deny} {ip|icmp|tcp|udp} <addr> <addr>' + lg, d, add('extended', ([act, proto, src, dst]) => ({ act, proto, src, dst, log })), std)
    def(['acl'], q + '{permit|deny} {tcp|udp} <addr> <addr> eq <port>' + lg, d, add('extended', ([act, proto, src, dst, dp]) => ({ act, proto, src, dst, dp, log })), std)
  }
  def(['acl'], q + '{permit|deny} tcp <addr> <addr> established', d, add('extended', ([act, src, dst]) => ({ act, proto: 'tcp', src, dst, est: true })), std)
}
def(['acl'], 'no <n:1-99999>', 'Remove a rule by line number', (c, [s]) => { const l = c.d.acls[c.s.acl]; if (!l.rules.some(r => r.seq === s)) return '% No rule with that number.'; l.rules = l.rules.filter(r => r.seq !== s) })
def(G, 'ip nat inside source list <word> interface <if> overload', 'Share one public address (PAT)', (c, [acl, ifc]) => { if (!c.n.ifc(c.d, ifc)) return '% No such interface.'; c.d.natList = c.no ? undefined : { acl, ifc }; c.d.xlate = [] }, L3N)
def(G, 'ip nat pool <word> <ip> <ip> netmask <mask>', 'Public addresses to lend out', (c, [name, from, to, len]) => { if (to < from) return '% The end address is lower than the start.'; c.d.natPools = [...(c.d.natPools ?? []).filter(p => p.name !== name), { name, from, to, len }] }, L3)
def(G, 'ip nat inside source list <word> pool <word>', 'Lend each host its own public address', (c, [acl, pool]) => { c.d.natDyn = c.no ? undefined : { acl, pool, over: false }; c.d.xlate = [] }, L3N)
def(G, 'ip nat inside source list <word> pool <word> overload', 'Share the pool between many hosts', (c, [acl, pool]) => { c.d.natDyn = c.no ? undefined : { acl, pool, over: true }; c.d.xlate = [] }, L3N)
def(G, 'ip nat inside source static <ip> <ip>', 'Map one address to a public address', (c, [il, ig]) => { c.d.natStatic = c.d.natStatic.filter(s => !(s.il === il && s.ig === ig)); if (!c.no) c.d.natStatic.push({ il, ig }) }, L3N)
def(G, 'ip nat inside source static {tcp|udp} <ip> <port> <ip> <port>', 'Forward one public port', (c, [proto, il, lp, ig, gp]) => { c.d.natStatic = c.d.natStatic.filter(s => !(s.proto === proto && s.ig === ig && s.gp === gp)); if (!c.no) c.d.natStatic.push({ proto, il, lp, ig, gp }) }, L3N)

def(G, 'zone <word>', 'Create a firewall zone', (c, [z]) => { c.d.zones = c.d.zones.filter(x => x !== z); if (!c.no) c.d.zones.push(z); else for (const i of c.d.ifs) if (i.zone === z) delete i.zone }, FWN)
const pol = (f: (a: any[]) => any): H => (c, a) => { const [seq, from, to, act] = a; for (const z of [from, to]) if (z !== 'any' && !c.d.zones.includes(z)) return `% Zone ${z} does not exist.`; c.d.policies = c.d.policies.filter(p => p.seq !== seq); c.d.policies.push({ seq, from, to, act, hits: 0, ...f(a.slice(4)) }); c.d.sessions = [] }
def(G, 'policy <n:1-9999> from <word> to <word> {permit|deny} {ip|icmp|tcp|udp} <addr> <addr>', 'Add or replace a policy', pol(([proto, src, dst]) => ({ proto, src, dst })), FW)
def(G, 'policy <n:1-9999> from <word> to <word> {permit|deny} {tcp|udp} <addr> <addr> eq <port>', 'Add or replace a policy', pol(([proto, src, dst, dp]) => ({ proto, src, dst, dp })), FW)
def(G, 'no policy <n:1-9999>', 'Remove a policy', (c, [s]) => { c.d.policies = c.d.policies.filter(p => p.seq !== s); c.d.sessions = [] }, FW)

export const COMMANDS: readonly Cmd[] = C
const PROMPT: Record<Mode, string> = { user: '>', priv: '#', config: '(config)#', if: '(config-if)#', vlan: '(config-vlan)#', ospf: '(config-router)#', acl: '(config-acl)#', dhcp: '(dhcp-config)#', line: '(config-line)#', eigrp: '(config-router)#', bgp: '(config-router)#', ospf3: '(config-rtr)#', sla: '(config-ip-sla)#', mst: '(config-mst)#', ssid: '(config-ssid)#' }
const NOT_MODELED = ['aaa', 'archive', 'class-map', 'debug', 'key', 'mls', 'monitor', 'policy-map', 'privilege', 'radius', 'reload', 'route-map', 'tacacs', 'udld', 'vtp', 'vrf']

const AP_OK = /^(enable$|disable$|configure terminal|hostname|dot11|vlan <|(no )?wpa2|write|copy|show (running-config$|startup|version|dot11|logging|ip interface brief))/
export class Session {
  mode: Mode = 'user'; ifs: Iface[] = []; vlan = 1; pool?: Pool; acl = ''; line = 'vty'; slaId = 0; ssid = ''; history: string[] = []
  constructor(public n: Net, public d: Device) {}
  get isCli() { return ['router', 'firewall', 'switch', 'l3switch', 'ap'].includes(this.d.kind) }
  get prompt() { return this.isCli ? this.d.host + PROMPT[this.mode] : this.d.kind === 'cloud' ? '' : this.d.host + '>' }
  private cands(mode = this.mode) { return C.filter(c => c.m.includes(mode) && (this.d.kind !== 'ap' || !c.on || c.on === AP.on) && (this.d.kind !== 'ap' || AP_OK.test(c.p)) && (!c.on || c.on(this.d))) }

  exec(line: string): string {
    const raw = line.trim(); if (!raw || raw.startsWith('!')) return ''
    this.history.push(raw)
    if (!this.isCli) return this.prompt ? hostRun(this.n, this.d, raw) : 'This device has no command line.'
    const [cmdText, ...pipe] = raw.split(/\s+\|\s+/)
    let out = this.run(cmdText.split(/\s+/))
    if (pipe.length) {
      const m = /^(i\w*|e\w*|b\w*|s\w*)\s+(.+)$/i.exec(pipe[0]); if (!m) return '% Use | include, exclude, begin or section, then some text.'
      const has = (l: string) => l.toLowerCase().includes(m[2].toLowerCase()), ls = out.split('\n'), k = m[1][0].toLowerCase()
      if (k === 'i') out = ls.filter(has).join('\n'); else if (k === 'e') out = ls.filter(l => !has(l)).join('\n')
      else if (k === 'b') { const i = ls.findIndex(has); out = i < 0 ? '' : ls.slice(i).join('\n') }
      else { let on = false; out = ls.filter(l => { if (!l.startsWith(' ')) on = has(l); return on }).join('\n') }
    }
    return out
  }
  private run(k: string[]): string {
    const conf = !['user', 'priv'].includes(this.mode), w = k[0].toLowerCase()
    if (k.length === 1 && w === 'exit') { this.mode = !conf || this.mode === 'config' ? (this.mode === 'config' ? 'priv' : 'user') : 'config'; return '' }
    if (k.length === 1 && w === 'end' && conf) { this.mode = 'priv'; return '' }
    if (w === 'do' && conf) { if (k.length === 1) return '% Incomplete command.'; const m = this.mode; this.mode = 'priv'; const r = this.run(k.slice(1)); this.mode = m; return r }
    let best = this.tryMode(this.mode, k)
    if (best.err && conf && this.mode !== 'config') { const g = this.tryMode('config', k); if (!g.err || g.at > best.at) best = g }
    if (best.err) return best.err
    const { cmd, args } = best.m!, c: Ctx = { n: this.n, d: this.d, s: this, no: best.no!, raw: k }
    const r = cmd.h(c, args) ?? ''
    if (!cmd.p.startsWith('show')) this.n.touch()
    return r
  }
  private tryMode(mode: Mode, k: string[]): { err?: string; at: number; m?: M; no?: boolean } {
    let rs = this.cands(mode).map(c => ({ ...match(c, k), no: false, off: 0 }))
    if (k[0].toLowerCase() === 'no') rs = rs.concat(this.cands(mode).filter(c => c.no).map(c => ({ ...match(c, k.slice(1)), no: true, off: 1 })))
    let ok = rs.filter(r => r.st === 'ok')
    for (let i = 0; ok.length > 1 && i < k.length; i++) {
      const at = (r: typeof ok[0]) => r.lits[i - r.off]
      const exact = ok.filter(r => at(r)?.toLowerCase() === k[i].toLowerCase()); if (exact.length) { ok = exact; continue }
      const lit = ok.filter(at); if (!lit.length) continue
      if (new Set(lit.map(at)).size > 1) return { err: `% Ambiguous command: "${k.join(' ')}"`, at: i }
      ok = lit
    }
    if (ok.length) return { m: ok[0], at: k.length, no: ok[0].no }
    const more = rs.filter(r => r.st === 'more' && r.at + r.off === k.length)
    for (let i = 0; i < k.length; i++) { const w = new Set(more.map(r => r.lits[i - r.off]).filter(Boolean) as string[]); if (w.size > 1 && ![...w].some(x => x.toLowerCase() === k[i].toLowerCase())) return { err: `% Ambiguous command: "${k.join(' ')}"`, at: i } }
    if (rs.some(r => r.st === 'more')) return { err: '% Incomplete command.', at: k.length }
    const at = Math.max(0, ...rs.map(r => r.at + r.off)), word = k.slice(0, at + 1).map(x => x.toLowerCase()).find(x => NOT_MODELED.includes(x))
    if (word) return { err: `% "${word}" is a real command, but this simulator does not support it here.`, at }
    const col = this.prompt.length + 1 + k.slice(0, at).join(' ').length + (at ? 1 : 0)
    return { err: ' '.repeat(col) + '^\n% Invalid input detected at the marker.', at }
  }
  /** The grammar entry that a line matches in the current mode. */
  which(line: string): Cmd | undefined { const k = line.split(/\s+\|\s+/)[0].split(/\s+/); const a = this.tryMode(this.mode, k); return a.m?.cmd ?? (this.mode !== 'config' && this.mode !== 'priv' ? this.tryMode('config', k).m?.cmd : undefined) }
  /** Words that can come next. partial is the word being typed, or '' after a space. */
  options(text: string): { word: string; help: string }[] {
    if (!this.isCli) return ['ipconfig', 'ip', 'dns', 'ping', 'tracert', 'arp', 'nslookup', 'connect', 'ssh', 'telnet', 'ip6', 'wifi', 'snmpget', 'snmpset'].filter(w => w.startsWith(text.trim())).map(word => ({ word, help: '' }))
    let k = text.split(/\s+/).filter(Boolean), partial = /\s$/.test(text) || !k.length ? '' : k.pop()!.toLowerCase()
    let mode = this.mode, neg = false; const conf = !['user', 'priv'].includes(mode), out = new Map<string, string>()
    if (conf && k[0]?.toLowerCase() === 'do') { mode = 'priv'; k = k.slice(1) } else if (!k.length) for (const w of conf ? ['do', 'end', 'exit', 'no'] : ['exit']) if (w.startsWith(partial)) out.set(w, HELP[w])
    if (k[0]?.toLowerCase() === 'no') { neg = true; k = k.slice(1) }
    for (const md of conf && mode !== 'config' && mode !== 'priv' && k.length ? [mode, 'config' as Mode] : [mode]) for (const c of this.cands(md)) {
      let r: M
      if (neg) { if (c.no) r = match(c, k); else if (c.p.startsWith('no ')) r = match(c, ['no', ...k]); else continue }
      else { if (c.p.startsWith('no ')) continue; r = match(c, k) }
      if (r.st === 'ok' && !partial) out.set('<cr>', c.d)
      if (r.st !== 'more') continue
      if (r.next!.t === 'arg') { if (r.at < k.length) { out.set('A.B.C.D or number', ''); continue } if (partial) continue; const a = r.next!.a!; const [x, h] = a === 'n' ? [`<${r.next!.lo}-${r.next!.hi}>`, 'Number'] : ARG[a]; out.set(x, h) }
      else for (const w of r.next!.w) if (w.toLowerCase().startsWith(partial)) out.set(w, HELP[w] ?? (c.p.split(' ').length === r.at + 1 ? c.d : ''))
      if (md !== mode && out.size) break
    }
    return [...out].map(([word, help]) => ({ word, help })).sort((a, b) => a.word < b.word ? -1 : 1)
  }
  help(text: string): string { const o = this.isCli ? this.options(text) : []; if (!this.isCli) return hostRun(this.n, this.d, '?'); return o.length ? o.map(x => '  ' + x.word.padEnd(24) + x.help).join('\n') : '% No matching commands.' }
  complete(text: string): string { if (/\s$/.test(text) || !text) return text; const o = this.options(text).filter(x => /^[a-z0-9-]+$/i.test(x.word)); return o.length === 1 ? text.replace(/\S+$/, o[0].word) + ' ' : text }
}
/** Runs a config script from global configuration mode. Used by labs and tests. */
export function apply(n: Net, id: string, script: string): string[] {
  const s = new Session(n, n.dev(id)), errs: string[] = []
  if (s.isCli) s.mode = 'config'
  for (const l of script.split('\n')) { const t = l.trim(); if (!t || t === '!' ) continue; if (t === 'end' ) { s.mode = 'config'; continue } const r = s.exec(t); if (/^\s*(\^|%)/.test(r) || /^Usage|is not a command/.test(r)) errs.push(`${id}: ${t} => ${r.trim()}`) }
  return errs
}

/** Walks a script and reports what each command is and where it is typed. Feeds the Reference tab. */
export function describe(n: Net, id: string, script: string): { mode: Mode | 'host'; prompt: string; cmd: string; p: string; d: string }[] {
  const s = new Session(n, n.dev(id)), out: ReturnType<typeof describe> = []; if (s.isCli) s.mode = 'config'
  for (const l of script.split('\n').map(x => x.trim()).filter(Boolean)) {
    if (!s.isCli) { out.push({ mode: 'host', prompt: s.prompt, cmd: l, p: l.split(' ').slice(0, l.startsWith('ip6 auto') ? 2 : 1).join(' '), d: '' }); s.exec(l); continue }
    if (/^(show|ping|traceroute|write)\b/.test(l) && s.mode !== 'priv') s.mode = 'priv'
    const prompt = s.prompt, mode = s.mode, w = s.which(l); s.exec(l); if (w) out.push({ mode, prompt, cmd: l, p: w.p, d: w.d })
  }
  return out
}
