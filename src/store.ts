import { useSyncExternalStore } from 'react'
import { Device, Kind, Net, Proto, Result, hasCli, isSwitch } from './engine/net'
import { Session } from './engine/cli'
import { ip2n } from './engine/ip'
import { Grade, Lab, grade, start } from './content/build'
import { byId } from './content'
import { roleOf } from './roles'

export const mem = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem('labwire:' + k); return v ? JSON.parse(v) : d } catch { return d } },
  set(k: string, v: unknown) { try { localStorage.setItem('labwire:' + k, JSON.stringify(v)); return true } catch { return false } },
  del(k: string) { try { localStorage.removeItem('labwire:' + k) } catch { /* storage is off */ } },
}
export interface Line { t: 'in' | 'out' | 'err'; s: string }
export interface Probe { from: string; label: string; r: Result; id: number }
interface Term { s: Session; lines: Line[] }

class Store {
  v = 0; private subs = new Set<() => void>()
  lab: Lab | null = null; net = new Net(); sel = ''; terms = new Map<string, Term>()
  probe: Probe | null = null; result: Grade | null = null; answers: Record<number, string> = {}
  undoStack: string[] = []; redoStack: string[] = []; msg = ''
  live: Grade | null = null; mine: { id: string; name: string } | null = null
  done: Record<string, string> = mem.get('done', {})
  private timer = 0; private n = 0
  sub = (f: () => void) => { this.subs.add(f); return () => this.subs.delete(f) }
  emit() { this.v++; this.subs.forEach(f => f()) }
  get key() { return this.mine ? 'net:my:' + this.mine.id : this.lab ? 'net:' + this.lab.id : 'net:sandbox' }

  /** True where the learner may add and remove equipment. */
  get free() { return !this.lab || !!this.lab.blank }
  open(id: string | null, mine: { id: string; name: string } | null = null) {
    this.flush(); this.mine = mine; this.live = null
    this.lab = id ? byId(id) ?? null : null; this.result = null; this.msg = ''
    this.answers = id ? mem.get('ans:' + id, {}) : {}
    const saved = mem.get<any>(this.key, null)
    let net: Net | null = null; if (saved) try { net = Net.from(saved) } catch { /* start fresh */ }
    this.load(net ?? (this.lab ? start(this.lab) : this.blank()))
  }
  blank() { const n = new Net(); n.buildings = [{ id: 'HQ', type: 'office', floors: 3 }]; return n }
  load(net: Net) { this.net = net; net.last = null; this.terms.clear(); this.undoStack = []; this.redoStack = []; this.probe = null; const d = net.devices.find(hasCli) ?? net.devices.find(d => d.kind !== 'cloud'); this.sel = d?.id ?? ''; this.emit(); this.watch() }
  /** Grades quietly in the background, so progress can update while you work. */
  private lt = 0
  watch() { clearTimeout(this.lt); const l = this.lab; if (!l) return; this.lt = window.setTimeout(() => { if (this.lab !== l) return; this.live = grade(l, this.net, this.answers); if (l.blank && this.live.ok) this.finish(); this.emit() }, 220) }
  private finish() { if (this.lab && !this.done[this.lab.id]) { this.done = { ...this.done, [this.lab.id]: new Date().toISOString() }; mem.set('done', this.done) } }
  reset() { mem.del(this.key); if (this.lab) { this.answers = {}; mem.del('ans:' + this.lab.id) } this.result = null; this.load(this.lab ? start(this.lab) : this.blank()) }
  changed(verifyStale = true) { if (verifyStale) this.result = null; clearTimeout(this.timer); this.timer = window.setTimeout(() => this.flush(), 400); this.emit(); this.watch() }
  flush() { if (!this.timer) return; clearTimeout(this.timer); this.timer = 0; if (!mem.set(this.key, this.net)) this.msg = 'This browser is not saving data. Export your network to keep it.' }
  /** Wraps a cabling or layout edit so that it can be undone. */
  edit(f: () => void) {
    const before = JSON.stringify(this.net); this.msg = ''
    try { f() } catch (e) { this.msg = (e as Error).message; this.emit(); return }
    this.undoStack.push(before); if (this.undoStack.length > 40) this.undoStack.shift(); this.redoStack = []; this.net.touch(); this.changed()
  }
  private swap(from: string[], to: string[]) { const s = from.pop(); if (!s) return; to.push(JSON.stringify(this.net)); this.net = Net.from(JSON.parse(s)); this.terms.forEach((t, id) => { const d = this.net.devices.find(d => d.id === id); if (d) t.s = new Session(this.net, d); else this.terms.delete(id) }); if (!this.net.devices.some(d => d.id === this.sel)) this.sel = this.net.devices[0]?.id ?? ''; this.probe = null; this.changed() }
  undo() { this.swap(this.undoStack, this.redoStack) }
  redo() { this.swap(this.redoStack, this.undoStack) }
  select(id: string) { this.sel = id; this.emit() }
  get dev(): Device | undefined { return this.net.devices.find(d => d.id === this.sel) }
  term(id: string): Term { let t = this.terms.get(id); if (!t) this.terms.set(id, t = { s: new Session(this.net, this.net.dev(id)), lines: [] }); return t }
  run(id: string, text: string) {
    const t = this.term(id), p = t.s.prompt; this.net.last = null
    t.lines.push({ t: 'in', s: p + ' ' + text })
    let out: string; try { out = t.s.exec(text) } catch (e) { out = '% The simulator hit an internal error: ' + (e as Error).message }
    if (out) t.lines.push({ t: /^\s*(%(?! ?Generated)|\^)/.test(out) || /timed out|failed|did not answer|No DHCP server/.test(out) ? 'err' : 'out', s: out })
    if (t.lines.length > 400) t.lines.splice(0, t.lines.length - 400)
    const l = this.net.last as Net['last']; if (l) this.show(l.from, `${text}`, l.r)
    this.changed()
  }
  private show(from: string, label: string, r: Result) { this.probe = { from, label, r, id: ++this.n } }
  test(a: string, b: string, proto: Proto, port: number) {
    const t = this.net.addr(b)
    const none = this.net.dev(b).host + ' has no IP address yet'
    const r = t ? this.net.exchange(a, t, proto, port) : { ok: false, reason: none, fwd: { ok: false, hops: [{ dev: b, note: none, ok: false }], segs: [], reason: none } }
    this.show(a, `${this.net.dev(a).host} to ${this.net.dev(b).host}, ${proto === 'icmp' ? 'ping' : proto.toUpperCase() + ' port ' + port}`, r); this.changed(false)
  }
  verify() {
    if (!this.lab) return
    this.live = this.result = grade(this.lab, this.net, this.answers)
    if (this.result.ok) this.finish()
    this.emit()
  }
  answer(i: number, s: string) { this.answers = { ...this.answers, [i]: s }; mem.set('ans:' + this.lab!.id, this.answers); this.result = null; this.emit(); this.watch() }
  /** New devices line up in tiers, internet at the top and computers at the bottom, so cables stay readable. */
  addDevice(kind: Kind, b: string, f: number, role?: string) {
    const pre: Record<Kind, string> = { router: 'R', switch: 'SW', l3switch: 'CORE', firewall: 'FW', pc: 'PC', laptop: 'LAPTOP', server: 'SRV', camera: 'CAM', ap: 'AP', cloud: 'Internet' }
    const rl = role ? roleOf(role) : undefined
    let i = 1; const nm = (k: number) => (kind === 'cloud' && k === 1 ? 'Internet' : (rl?.prefix ?? pre[kind]) + k); while (this.net.devices.some(d => d.id === nm(i))) i++
    const tier = (k: Kind) => (k === 'cloud' ? 50 : k === 'router' || k === 'firewall' ? 170 : k === 'switch' || k === 'l3switch' ? 300 : k === 'ap' ? 390 : 480), y = tier(kind)
    let x = 500; for (let s = 0; s < 40; s++) { x = 500 + (s % 2 ? -1 : 1) * Math.ceil(s / 2) * 150; if (!this.net.devices.some(d => Math.abs(d.x - x) < 90 && Math.abs(d.y - y) < 70)) break }
    this.edit(() => {
      const d = this.net.add(kind, nm(i), x, y, kind === 'cloud' ? { b: 'WAN', f: 0 } : { b, f })
      if (kind === 'cloud') { d.ifs.forEach((p, k) => { p.ip = ip2n('203.0.113.1') + 4 * k; p.len = 30 }); const lo = this.net.ensureIf(d, 'Loopback0'); lo.ip = ip2n('8.8.8.8'); lo.len = 32; d.services = ['http', 'https', 'dns']; d.names = { 'example.com': lo.ip } }
      if (kind === 'server') d.services = rl ? [...rl.services] : ['http', 'https', 'ssh']
      if (rl?.vms) d.vms = true
      this.sel = d.id
    })
  }
}
export const store = new Store()
export const useStore = () => { useSyncExternalStore(store.sub, () => store.v); return store }
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => store.flush())

const VLAN_HUES = ['#3B82C4', '#B0579F', '#D9822B', '#2A9D8F', '#8A6FD1', '#3AA6B9', '#5E8C31']
export const vlanColor = (v: number) => (v === 1 ? '#8FA39B' : VLAN_HUES[(v / 10 | 0) % VLAN_HUES.length])
/** Cable colours: yellow for trunks, one colour per access VLAN, grey for routed links, red when down. */
export function linkLook(n: Net, id: string): { up: boolean; color: string; note: string } {
  const l = n.links.find(l => l.id === id)!, a = n.dev(l.a), b = n.dev(l.b), ai = n.ifc(a, l.ap)!, bi = n.ifc(b, l.bp)!
  if (!n.up(a, ai) || !n.up(b, bi)) return { up: false, color: '#D8483C', note: 'down' + (n.carrier(a, ai) && n.lineFault(a, ai) ? ', ' + n.lineFault(a, ai) : '') }
  const s = [[a, ai], [b, bi]].find(([d, i]) => isSwitch(d as Device) && (i as any).l2) as [Device, typeof ai] | undefined
  if (l.ap.startsWith('Serial')) return { up: true, color: '#A0703C', note: 'serial' }
  if (!s) return { up: true, color: '#7C9189', note: 'routed' }
  return s[1].mode === 'trunk' ? { up: true, color: '#E0AE00', note: 'trunk' } : { up: true, color: vlanColor(s[1].vlan!), note: 'VLAN ' + s[1].vlan }
}
