import { Building, Kind, Net } from '../engine/net'
import { apply } from '../engine/cli'
import { ip2n } from '../engine/ip'

export type Topic = 'Switching' | 'Routing' | 'Access lists' | 'Services' | 'IPv6' | 'Troubleshooting' | 'Security' | 'Projects'
/** A check returns true when it passes. A string says what is still missing. */
export type Check = (n: Net) => boolean | string
export interface Objective { text: string; check?: Check; fail: string; phase?: string; ask?: { prompt: string; answer: string[]; } }
export interface Lab {
  id: string; title: string; topic: Topic; level: 'Beginner' | 'Intermediate' | 'Advanced'; mins: number
  situation: string; concept: string[]; steps: { on?: string; do: string; hint: string; title?: string; req?: number[] }[]
  objectives: Objective[]; build: (b: B) => void; solution: Record<string, string>; review?: string
  /** Projects that begin with an empty canvas. plan lists the equipment, make lays out the reference design. */
  /** Cable moves that belong to the reference solution. */
  recable?: (n: Net) => void
  blank?: { plan: string[]; make: (b: B) => void }; area?: string; skills?: string[]
}
/** Short helper used by lab files to lay out a starting network. */
export class B {
  n = new Net()
  buildings(...b: Building[]) { this.n.buildings = b; return this }
  add(kind: Kind, id: string, x: number, y: number, f = 0, b = this.n.buildings[0].id) { this.n.add(kind, id, x, y, { b, f }); return this }
  private port(s: string) { const [d, p] = s.split(':'), dev = this.n.dev(d); return [d, p === undefined ? 'Eth0' : p === 'w' ? this.n.freePort(dev, true)! : p[0] === 's' ? 'Serial0/0/' + p.slice(1) : 'GigabitEthernet0/' + p] as const }
  link(a: string, b: string) { const x = this.port(a), y = this.port(b); this.n.connect(x[0], x[1], y[0], y[1]); return this }
  ip(id: string, cidr: string, gw?: string, dns?: string) { this.n.setIp(id, cidr, gw); if (dns) this.n.dev(id).dns = ip2n(dns); return this }
  dhcp(...ids: string[]) { for (const i of ids) this.n.dev(i).ifs[0].dhcp = true; return this }
  /** Sets an address on another port of the simulated internet. */
  wan(port: number, c: string) { const [a, l] = c.split('/'), i = this.n.ifc(this.n.dev('Internet'), 'GigabitEthernet0/' + port)!; i.ip = ip2n(a); i.len = +l; this.n.touch(); return this }
  svc(id: string, ...s: string[]) { this.n.dev(id).services.push(...s); return this }
  cli(id: string, script: string) { const e = apply(this.n, id, script); if (e.length) throw new Error(e.join('\n')); return this }
  /** The simulated internet: a router that also answers as 8.8.8.8 and will not route private addresses. */
  internet(x: number, y: number, ip = '203.0.113.1/30', port = 0) {
    this.add('cloud', 'Internet', x, y, 0, 'WAN')
    const d = this.n.dev('Internet'), [a, l] = ip.split('/'), i = this.n.ifc(d, 'GigabitEthernet0/' + port)!
    i.ip = ip2n(a); i.len = +l
    const lo = this.n.ensureIf(d, 'Loopback0'); lo.ip = ip2n('8.8.8.8'); lo.len = 32
    d.services.push('http', 'https', 'dns'); d.names = { 'example.com': ip2n('8.8.8.8') }; this.n.touch(); return this
  }
}
export function start(l: Lab): Net { const b = new B(); l.build(b); b.n.renewAll(); return b.n }
type Step = [on: string, does: string, cmds: string]
/** Compact lab definition. The reference solution is built from the steps, so hints are always tested. A device name starting with ? marks a step that only looks. */
export const mk = (topic: Topic) => (id: string, title: string, level: Lab['level'], mins: number, situation: string, concept: string[], build: (b: B) => void, steps: Step[], obj: [string, Check | Objective['ask'], string][], review?: string): Lab => {
  const solution: Record<string, string> = {}
  for (const [on, , c] of steps) if (on[0] !== '?') solution[on] = (solution[on] ? solution[on] + '\n' : '') + c
  return { id, title, topic, level, mins, situation, concept, build, review, solution, steps: steps.map(([on, d, hint]) => ({ on: on.replace('?', ''), do: d, hint })), objectives: obj.map(([text, c, fail]) => (typeof c === 'function' ? { text, check: c, fail } : { text, ask: c, fail })) }
}
/** The starting network with the reference solution applied. */
export function solve(l: Lab): { n: Net; errors: string[] } {
  const b = new B(); if (l.blank) l.blank.make(b); else l.build(b)
  const n = b.n; n.renewAll(); l.recable?.(n)
  const errors = Object.entries(l.solution).flatMap(([d, s]) => apply(n, d, s)); n.renewAll(); return { n, errors }
}
export interface Grade { ok: boolean; results: boolean[]; todo: string[] }
/** Grades a copy, so checking never changes the learner's network. */
export function grade(l: Lab, net: Net, answers: Record<number, string> = {}): Grade {
  const base = net.clone(); base.renewAll(); const todo: string[] = []
  const results = l.objectives.map((o, i) => {
    if (o.ask) return o.ask.answer.includes((answers[i] ?? '').trim().toLowerCase())
    try { const r = o.check!(base.clone()); if (typeof r === 'string') todo[i] = r; return r === true } catch { return false }
  })
  return { ok: results.every(Boolean), results, todo }
}
