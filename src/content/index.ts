import { LABS as FIRST } from './labs'
import { L2, L3 } from './labs-l2l3'
import { ACL, SVC, TS, V6 } from './labs-services'
import { SECURITY } from './security'
import { PROJECTS as READY } from './projects'
import { BLANK } from './projects-blank'
import type { Lab, Topic } from './build'
export const MODULES: { topic: Topic; name: string; about: string }[] = [
  { topic: 'Switching', name: 'Layer 2 switching', about: 'VLANs, trunks, spanning tree and link bundles' },
  { topic: 'Routing', name: 'IP routing', about: 'Static routes, OSPF, EIGRP, BGP, serial links and tunnels' },
  { topic: 'Access lists', name: 'Security and access lists', about: 'Filters, SSH, accounts, port security and Wi-Fi' },
  { topic: 'Services', name: 'NAT and DHCP services', about: 'Addresses, translation, shared gateways and monitoring' },
  { topic: 'IPv6', name: 'IPv6', about: 'Addressing, autoconfiguration, routing and OSPFv3' },
  { topic: 'Troubleshooting', name: 'Troubleshooting', about: 'Tickets that describe a symptom and nothing else' },
]
const LV = { Beginner: 0, Intermediate: 1, Advanced: 2 }
/** Module order, then difficulty. Labs keep their written order within a level. */
const sort = (l: Lab[]) => MODULES.flatMap(m => l.filter(x => x.topic === m.topic).map((x, i) => [x, i] as const).sort(([a, i], [b, j]) => LV[a.level] - LV[b.level] || i - j).map(([x]) => x))
export const LABS = sort([...FIRST, ...L2, ...L3, ...ACL, ...SVC, ...V6, ...TS])
const AREA: Record<string, [string, string[]]> = { 'proj-office': ['Campus and LAN', ['VLANs', 'DHCP', 'NAT', 'Access lists']], 'proj-floors': ['Campus and LAN', ['Layer 3 switching', 'Spanning tree', 'DHCP']], 'proj-cameras': ['Security', ['VLANs', 'Access lists', 'IP cameras']], 'proj-datacenter': ['Security', ['Firewall zones', 'OSPF', 'NAT']] }
export const PROJECTS: Lab[] = [...BLANK, ...READY.map(p => ({ ...p, area: AREA[p.id][0], skills: AREA[p.id][1] }))].sort((a, b) => LV[a.level] - LV[b.level] || a.mins - b.mins)
export { SECURITY }
export const ALL = [...LABS, ...SECURITY, ...PROJECTS]
export const byId = (id: string) => ALL.find(l => l.id === id)
