import { B } from './build'
import { Net } from '../engine/net'
import { cidr, ip2n, len2mask, n2ip } from '../engine/ip'
import { runningConfig } from '../engine/show'
/** Interface settings in one line: ifc('gi0/0', '10.0.0.1/24', 'ip nat inside') */
export const ifc = (name: string | number, addr: string, extra = '') => { const { ip, len } = cidr(addr); return `interface ${typeof name === 'number' ? 'gi0/' + name : name}\nip address ${n2ip(ip)} ${n2ip(len2mask(len))}\n${extra ? extra + '\n' : ''}no shutdown\n` }
export const I = (n: Net, d: string, p: number | string) => n.ifc(n.dev(d), typeof p === 'number' ? 'GigabitEthernet0/' + p : p)!
export const has = (n: Net, d: string, re: RegExp) => re.test(runningConfig(n, n.dev(d)))
export const ip = (n: Net, d: string, p: number | string) => { const i = I(n, d, p); return i?.ip === undefined ? '' : `${n2ip(i.ip)}/${i.len}` }
export const via = (n: Net, d: string, t: string) => { const r = n.lookup(n.dev(d), ip2n(t)); return r ? { code: r.code, via: r.via === undefined ? '' : n2ip(r.via), len: r.len } : { code: '', via: '', len: -1 } }
export const cut = (n: Net, a: string, b: string) => { const l = n.links.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a)); if (l) n.unlink(l.id); return n }
/** Two sites: PC1 on R1 (10.1.0.0/24), PC2 on R2 (10.2.0.0/24), joined by 10.255.0.0/30. */
export const pair = (r1 = '', r2 = '') => (b: B) => { b.add('router', 'R1', 340, 180).add('router', 'R2', 660, 180).add('pc', 'PC1', 220, 400).add('pc', 'PC2', 780, 400).link('R1:0', 'PC1').link('R2:0', 'PC2').link('R1:1', 'R2:1').ip('PC1', '10.1.0.10/24', '10.1.0.1').ip('PC2', '10.2.0.10/24', '10.2.0.1').cli('R1', ifc(0, '10.1.0.1/24') + ifc(1, '10.255.0.1/30') + r1).cli('R2', ifc(0, '10.2.0.1/24') + ifc(1, '10.255.0.2/30') + r2) }
/** An office behind R1. LAN 192.168.1.0/24 on Gi0/1, provider link 203.0.113.0/29 on Gi0/0 with .1 at the provider. */
export const edge = (r1 = '', more?: (b: B) => void) => (b: B) => { b.internet(500, 60, '203.0.113.1/29').add('router', 'R1', 500, 190).add('switch', 'SW1', 500, 320).add('pc', 'PC1', 340, 470).add('pc', 'PC2', 660, 470).link('Internet:0', 'R1:0').link('R1:1', 'SW1:24').link('PC1', 'SW1:1').link('PC2', 'SW1:2').ip('PC1', '192.168.1.10/24', '192.168.1.1', '8.8.8.8').ip('PC2', '192.168.1.11/24', '192.168.1.1', '8.8.8.8').cli('R1', ifc(0, '203.0.113.2/29') + ifc(1, '192.168.1.1/24') + 'ip route 0.0.0.0 0.0.0.0 203.0.113.1\n' + r1); more?.(b) }
export const NAT = 'access-list 1 permit 192.168.1.0 0.0.0.255\nip nat inside source list 1 interface gi0/0 overload\ninterface gi0/0\nip nat outside\ninterface gi0/1\nip nat inside\n'
/** Two switches joined on port 24, with PC1 and PC3 on SW1, PC2 and PC4 on SW2. */
export const twoSw = (cfg = '', c2 = cfg) => (b: B) => { b.add('switch', 'SW1', 320, 190).add('switch', 'SW2', 680, 190, 1); [['PC1', 220, 'SW1:1'], ['PC3', 400, 'SW1:2'], ['PC2', 600, 'SW2:1'], ['PC4', 780, 'SW2:2']].forEach(([p, x, s], i) => b.add('pc', p as string, x as number, 420, +(i > 1)).link(p as string, s as string).ip(p as string, `10.0.0.${(p as string)[2]}/24`)); b.link('SW1:24', 'SW2:24').cli('SW1', cfg).cli('SW2', c2) }
/** Three switches in a triangle. */
export const triSw = (names: string[], cfg = '') => (b: B) => { const [a, c, d] = names; b.add('switch', a, 260, 150).add('switch', c, 740, 150).add('switch', d, 500, 320).add('pc', 'PC1', 400, 480).add('pc', 'PC2', 740, 330).link(`${a}:24`, `${c}:24`).link(`${a}:23`, `${d}:23`).link(`${c}:23`, `${d}:24`).link('PC1', d + ':1').link('PC2', c + ':1').ip('PC1', '10.0.0.1/24').ip('PC2', '10.0.0.2/24'); for (const s of names) b.cli(s, cfg) }
/** A staff network, a guest network and a server network around one router. */
export const zones3 = (r1 = '') => (b: B) => { b.add('router', 'R1', 500, 200).add('pc', 'STAFF', 260, 400).add('laptop', 'GUEST', 500, 420).add('server', 'SERVER', 740, 400).link('R1:0', 'STAFF').link('R1:1', 'GUEST').link('R1:2', 'SERVER').ip('STAFF', '10.0.10.10/24', '10.0.10.1').ip('GUEST', '10.0.20.10/24', '10.0.20.1').ip('SERVER', '10.0.30.10/24', '10.0.30.1').svc('SERVER', 'http', 'https', 'ssh').cli('R1', ifc(0, '10.0.10.1/24') + ifc(1, '10.0.20.1/24') + ifc(2, '10.0.30.1/24') + r1) }
