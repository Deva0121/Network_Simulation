import { expect, it } from 'vitest'
import { B, grade, start } from '../src/content/build'
import { byId, ALL } from '../src/content'
import { COMMANDS, Session, apply } from '../src/engine/cli'
import { ip2n, len2mask, mask2len } from '../src/engine/ip'
import { Net } from '../src/engine/net'

const tri = () => new B().add('switch', 'A', 0, 0).add('switch', 'B', 0, 0).add('switch', 'C', 0, 0).add('pc', 'P', 0, 0).add('pc', 'Q', 0, 0).link('A:1', 'B:1').link('B:2', 'C:1').link('C:2', 'A:2').link('P', 'A:5').link('Q', 'C:5').ip('P', '10.0.0.1/24').ip('Q', '10.0.0.2/24')
const lacp = (x: string, y: string) => { const b = new B().add('switch', 'A', 0, 0).add('switch', 'B', 0, 0).link('A:1', 'B:1').link('A:2', 'B:2'); b.cli('A', `interface range gi0/1 - 2\nchannel-group 1 mode ${x}`).cli('B', `interface range gi0/1 - 2\nchannel-group 1 mode ${y}`); return b.n.bundled(b.n.dev('A'), b.n.dev('A').ifs[0]) }

it('converts masks and rejects non-contiguous ones', () => { for (let l = 0; l <= 32; l++) expect(mask2len(len2mask(l))).toBe(l); expect(mask2len(ip2n('255.0.255.0'))).toBe(-1); expect(ip2n('256.1.1.1')).toBe(-1) })
it('spanning tree blocks exactly one port in a triangle and recovers from any single failure', () => {
  expect(tri().n.stp(1).blocked.size).toBe(1); expect(tri().n.ping('P', 'Q')).toBe(true)
  for (let k = 0; k < 3; k++) { const n = tri().n; n.unlink(n.links[k].id); expect(n.stp(1).blocked.size).toBe(0); expect(n.ping('P', 'Q')).toBe(true) }
})
it('the default bridge priority is 32768 plus the VLAN ID, and the lowest MAC breaks ties', () => { const n = tri().n; expect(n.stp(1).root.id).toBe('A'); expect(new Session(n, n.dev('A')).exec('show spanning-tree vlan 1')).toContain('32769') })
it('any connected random switch graph has a loop-free tree that reaches everyone', () => {
  let s = 7; const r = (m: number) => (s = (s * 48271) % 2147483647) % m
  for (let t = 0; t < 60; t++) {
    const b = new B(), k = 3 + r(6), port: number[] = []; for (let i = 0; i < k; i++) { b.add('switch', 'S' + i, 0, 0).add('pc', 'P' + i, 0, 0).link('P' + i, `S${i}:24`).ip('P' + i, `10.0.0.${i + 1}/24`); port[i] = 1 }
    const cab = (x: number, y: number) => b.link(`S${x}:${port[x]++}`, `S${y}:${port[y]++}`)
    for (let i = 1; i < k; i++) cab(i, r(i)); for (let e = 0; e < r(6); e++) { const x = r(k), y = r(k); if (x !== y) cab(x, y) }
    const trunkLinks = b.n.links.filter(l => l.a[0] === 'S' && l.b[0] === 'S').length
    expect(trunkLinks - b.n.stp(1).blocked.size).toBe(k - 1)
    for (let i = 1; i < k; i++) expect(b.n.ping('P0', 'P' + i)).toBe(true)
  }
})
it('LACP mode pairs follow the standard', () => { expect(lacp('active', 'active')).toBe(true); expect(lacp('active', 'passive')).toBe(true); expect(lacp('passive', 'passive')).toBe(false); expect(lacp('on', 'active')).toBe(false); expect(lacp('on', 'on')).toBe(true); expect(lacp('desirable', 'auto')).toBe(true); expect(lacp('auto', 'auto')).toBe(false) })
it('longest prefix wins before administrative distance, then the lowest distance wins', () => {
  const b = new B().add('router', 'R', 0, 0).add('router', 'X', 0, 0).add('router', 'Y', 0, 0).link('R:0', 'X:0').link('R:1', 'Y:0')
  b.cli('X', 'int g0/0\nno shut').cli('Y', 'int g0/0\nno shut').cli('R', 'int g0/0\nip address 10.0.1.1 255.255.255.0\nno shut\nint g0/1\nip address 10.0.2.1 255.255.255.0\nno shut\nip route 172.16.0.0 255.255.0.0 10.0.1.2\nip route 172.16.5.0 255.255.255.0 10.0.2.2 250\nip route 192.168.0.0 255.255.255.0 10.0.1.2 200\nip route 192.168.0.0 255.255.255.0 10.0.2.2 20')
  const via = (ip: string) => b.n.lookup(b.n.dev('R'), ip2n(ip))?.via
  expect(via('172.16.5.9')).toBe(ip2n('10.0.2.2')); expect(via('172.16.6.9')).toBe(ip2n('10.0.1.2')); expect(via('192.168.0.1')).toBe(ip2n('10.0.2.2'))
  b.cli('R', 'int g0/1\nshutdown'); expect(via('192.168.0.1')).toBe(ip2n('10.0.1.2')); expect(via('172.16.5.9')).toBe(ip2n('10.0.1.2'))
})
it('OSPF prefers the lower cost and needs matching timers and masks', () => {
  const l = byId('ospf-single')!, n = start(l); for (const [d, s] of Object.entries(l.solution)) apply(n, d, s)
  expect(n.crosses('DEPOT1', 'DEPOT2', 'R3')).toBe(false); apply(n, 'R1', 'interface gi0/1\nip ospf cost 50'); expect(n.crosses('DEPOT1', 'DEPOT2', 'R3')).toBe(true)
  apply(n, 'R3', 'interface gi0/1\nip ospf hello-interval 5'); expect(n.crosses('DEPOT1', 'DEPOT2', 'R3')).toBe(false); expect(n.ping('DEPOT1', 'DEPOT2')).toBe(true)
  apply(n, 'R2', 'interface gi0/1\nno ip address\nip address 10.255.12.2 255.255.255.248'); expect(n.neighbors(n.dev('R1')).length).toBe(0)
})
it('access list order matters, and an implicit deny ends every list', () => {
  const l = byId('sec-guest')!, n = start(l); apply(n, 'R1', 'ip access-list extended GUEST-IN\npermit ip 10.30.0.0 0.0.0.255 any\ndeny ip 10.30.0.0 0.0.0.255 10.10.0.0 0.0.0.255\ninterface gi0/0.30\nip access-group GUEST-IN in'); expect(grade(l, n).ok).toBe(false)
  const m = start(l); apply(m, 'R1', 'ip access-list extended GUEST-IN\ndeny ip 10.30.0.0 0.0.0.255 10.10.0.0 0.0.0.255\ninterface gi0/0.30\nip access-group GUEST-IN in'); expect(grade(l, m).results).toEqual([true, false, true])
})
it('the firewall allows replies, but not the same packet without a session', () => {
  const l = byId('sec-dmz')!, n = start(l); apply(n, 'FW1', l.solution.FW1); expect(n.ping('STAFF', '8.8.8.8')).toBe(true); expect(n.ping('SHOP', 'STAFF')).toBe(false); expect(n.dev('FW1').logs.join()).toContain('FW-4-DENY')
})
it('BPDU guard shuts a port when a switch appears, and shutdown then no shutdown recovers it', () => {
  const b = new B().add('switch', 'A', 0, 0).add('switch', 'B', 0, 0).cli('A', 'int g0/1\nspanning-tree bpduguard enable').link('A:1', 'B:1'); const i = b.n.dev('A').ifs[0]
  expect(i.err).toBe('bpduguard'); b.n.unlink(b.n.links[0].id); b.cli('A', 'int g0/1\nshutdown\nno shutdown'); expect(i.err).toBeUndefined()
})
it('ARP inspection also drops a legitimate host with a fixed address, as real switches do', () => {
  const l = byId('sec-arp')!, n = start(l); apply(n, 'SW1', l.solution.SW1); n.setIp('FIN1', '10.0.10.77/24', '10.0.10.1'); expect(n.ping('FIN1', '8.8.8.8')).toBe(false)
})
it('native VLAN mismatch leaks traffic between VLANs', () => {
  const b = new B().add('switch', 'A', 0, 0).add('switch', 'B', 0, 0).add('pc', 'P', 0, 0).add('pc', 'Q', 0, 0).link('A:24', 'B:24').link('P', 'A:1').link('Q', 'B:1').ip('P', '10.0.0.1/24').ip('Q', '10.0.0.2/24')
  b.cli('A', 'vlan 10\nvlan 20\nint g0/1\nsw acc vlan 10\nint g0/24\nsw mode trunk\nsw trunk native vlan 10').cli('B', 'vlan 10\nvlan 20\nint g0/1\nsw acc vlan 20\nint g0/24\nsw mode trunk\nsw trunk native vlan 20'); expect(b.n.ping('P', 'Q')).toBe(true)
})
it('CLI handles abbreviations, ambiguity, incomplete and invalid input', () => {
  const n = new B().add('router', 'R1', 0, 0).n, s = new Session(n, n.dev('R1'))
  s.exec('en'); s.exec('conf t'); s.exec('int g0/1'); expect(s.prompt).toBe('R1(config-if)#'); expect(s.exec('ip add 10.0.0.1 255.255.255.0')).toBe(''); s.exec('no shut'); expect(n.dev('R1').ifs[1].shut).toBe(false)
  expect(s.exec('int gi 0/2')).toBe(''); expect(s.ifs[0].name).toBe('GigabitEthernet0/2')
  expect(s.exec('ip')).toContain('Incomplete'); expect(s.exec('ip address 10.0.0.300 255.255.255.0')).toMatch(/\^/); expect(s.exec('ip address 10.0.0.0 255.255.255.0')).toContain('network or broadcast')
  expect(s.exec('class-map WEB')).toContain('does not support'); expect(s.exec('do sh ip int br')).toContain('GigabitEthernet0/1'); s.exec('end'); expect(s.prompt).toBe('R1#')
  expect(s.exec('c')).toContain('mbiguous') ; expect(s.help('show ip ')).toContain('route'); expect(s.complete('sh')).toBe('show '); expect(s.exec('show run | include hostname')).toBe('hostname R1')
  const col = s.exec('show ip roote').indexOf('^'); expect(col).toBe('R1# show ip '.length)
})
it('survives nonsense input on every device without throwing', () => {
  let z = 11; const r = (m: number) => (z = (z * 48271) % 2147483647) % m, words = COMMANDS.flatMap(c => c.p.replace(/[{}]/g, '').split(/[ |]/)).map(w => w[0] === '<' ? ['1', '10.0.0.1', '255.255.255.0', 'gi0/1', 'x', '0.0.0.255', 'any', 'host', '20-30'][r(9)] : w)
  for (const l of ALL.slice(0, 40)) { const n = start(l); for (const d of n.devices) { const s = new Session(n, d); s.exec('enable'); s.exec('conf t'); for (let i = 0; i < 150; i++) { const line = Array.from({ length: 1 + r(6) }, () => words[r(words.length)]).join(' '); s.exec(line); s.help(line + ' '); s.complete(line) } } grade(l, n) }
})
it('saves and loads without losing anything, and rejects foreign files', () => { const n = start(byId('proj-floors')!); expect(JSON.stringify(Net.from(JSON.parse(JSON.stringify(n))))).toBe(JSON.stringify(n)); expect(() => Net.from({ a: 1 })).toThrow('not a LabWire'); expect(() => Net.from({ devices: [{ id: 'x', kind: 'toaster', ifs: [] }], links: [] })).toThrow() })
it('stays fast with 10 switches and 110 devices', () => {
  const b = new B().add('switch', 'CORE', 0, 0); for (let i = 1; i <= 9; i++) { b.add('switch', 'S' + i, 0, 0).link(`CORE:${i}`, `S${i}:24`); for (let k = 1; k <= 11; k++) b.add('pc', `P${i}x${k}`, 0, 0).link(`P${i}x${k}`, `S${i}:${k}`).ip(`P${i}x${k}`, `10.0.${i}.${k}/16`) }
  expect(b.n.devices.length).toBe(109); const s = new Session(b.n, b.n.dev('P1x1')); s.exec('ping 10.0.9.11'); const t = performance.now(); for (let i = 0; i < 20; i++) { b.n.touch(); expect(s.exec('ping 10.0.9.11')).toContain('5 of 5') } expect((performance.now() - t) / 20).toBeLessThan(50)
})
