import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Building, Device, Net, Seg, short } from '../engine/net'
import { linkLook } from '../store'

/** Everything here is modelled in code from simple shapes. Units are metres. */
export type View = 'site' | 'building' | 'top' | 'rack' | 'walk'
export interface Label { id: string; text: string; x: number; y: number; show: boolean; kind: 'dev' | 'bld' }
interface Dim { w: number; d: number; h: number; x: number }
const RACK_W = 1.04, FACE_W = 0.92, RACK_H = 2.2
const inRack = (d: Device, b?: Building) => b?.type === 'datacenter' || ['router', 'switch', 'l3switch', 'firewall', 'server'].includes(d.kind)
const heightOf = (d: Device) => (d.kind === 'server' ? 0.18 : d.kind === 'router' || d.kind === 'firewall' ? 0.15 : ['pc', 'laptop'].includes(d.kind) ? 0.18 : 0.11)

export class World {
  scene = new T.Scene(); cam = new T.PerspectiveCamera(42, 1, 0.05, 900); gl: T.WebGLRenderer; ctl: OrbitControls
  view: View = 'building'; bld = ''; floor = 0; night = false
  onPick: (id: string) => void = () => {}; onPort: (id: string, port: string) => void = () => {}; onBuilding: (id: string) => void = () => {}; onLabels: (l: Label[]) => void = () => {}
  private net = new Net(); private sel = ''; private portSel = ''
  private ext = new Map<string, T.Group>(); private int = new Map<string, T.Group>(); private dyn = new T.Group(); private sky = new T.Group()
  private ports: { mesh: T.InstancedMesh; ids: [string, string][] }[] = []; private leds: { mesh: T.InstancedMesh; ids: [string, string][] }[] = []
  private pos = new Map<string, T.Vector3>(); private devPos = new Map<string, T.Vector3>(); private curves = new Map<string, { c: T.Curve<T.Vector3>; a: string }>()
  private racks = new Map<string, T.Vector3>(); private bodies: T.Object3D[] = []
  private sig = ''; private lsig = ''; private need = true; private raf = 0; private dead = false; private mats = new Map<string, T.MeshStandardMaterial>(); private box = new T.BoxGeometry(1, 1, 1)
  private hemi = new T.HemisphereLight(0xffffff, 0xb4bfb8, 1.6); private lamp = new T.PointLight(0xffe2b0, 0, 60, 1.1); private sun = new T.DirectionalLight(0xfff4dd, 2.4); private lamps: T.MeshStandardMaterial[] = []
  private packet = new T.Mesh(new T.SphereGeometry(1, 14, 10), new T.MeshBasicMaterial({ color: 0xffd21f })); private anim: { segs: Seg[]; split: number; t0: number; per: number } | null = null
  private keys = new Set<string>(); private yaw = 0; private pitch = 0; private fly: { p: T.Vector3; t: T.Vector3; p0: T.Vector3; t0v: T.Vector3; s: number } | null = null; private last = 0
  private ro: ResizeObserver; private cctv = new T.PerspectiveCamera(78, 16 / 9, 0.05, 80); private mark: T.Mesh; private calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(private host: HTMLElement) {
    this.gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) // throws when WebGL is unavailable
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2)); this.gl.outputColorSpace = T.SRGBColorSpace; this.gl.toneMapping = T.ACESFilmicToneMapping
    const el = this.gl.domElement; el.tabIndex = 0; el.setAttribute('aria-label', '3D view of the network. Arrow keys move the camera.'); host.prepend(el)
    this.ctl = new OrbitControls(this.cam, el); this.ctl.maxPolarAngle = Math.PI * 0.52; this.ctl.minDistance = 0.7; this.ctl.maxDistance = 260; this.ctl.addEventListener('change', () => { this.need = true })
    this.sun.position.set(30, 60, 45); this.scene.add(this.hemi, this.sun, this.lamp, this.dyn, this.sky, this.packet); this.packet.visible = false
    this.mark = new T.Mesh(new T.TorusGeometry(0.42, 0.03, 8, 40), new T.MeshBasicMaterial({ color: 0xf4c20d })); this.mark.rotation.x = Math.PI / 2; this.mark.visible = false; this.scene.add(this.mark)
    this.ground(); this.setNight(false)
    let dx = 0, dy = 0, px = 0, py = 0, drag = false
    el.addEventListener('pointerdown', e => { dx = px = e.clientX; dy = py = e.clientY; drag = this.view === 'walk'; if (drag) el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true }) })
    el.addEventListener('pointermove', e => { if (!drag) return; this.yaw -= (e.clientX - px) * 0.004; this.pitch = T.MathUtils.clamp(this.pitch - (e.clientY - py) * 0.004, -1.3, 1.3); px = e.clientX; py = e.clientY; this.need = true })
    el.addEventListener('pointerup', e => { drag = false; if (Math.hypot(e.clientX - dx, e.clientY - dy) < 5) this.pick(e) })
    el.addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', '+', '-', '='].includes(k)) { e.preventDefault(); if (this.view === 'walk') this.keys.add(k); else this.orbitKey(k); this.need = true } })
    el.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase())); el.addEventListener('blur', () => this.keys.clear())
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(host); this.size(); this.raf = requestAnimationFrame(this.loop)
  }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.ctl.dispose(); this.scene.traverse(o => { const m = o as T.Mesh; if (m.isMesh) { m.geometry.dispose() } }); this.gl.dispose(); this.gl.forceContextLoss(); this.gl.domElement.remove() }
  private size() { const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1; this.gl.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.need = true }
  private orbitKey(k: string) { const o = this.cam.position.clone().sub(this.ctl.target), s = new T.Spherical().setFromVector3(o); if (k === 'arrowleft' || k === 'a') s.theta -= 0.12; if (k === 'arrowright' || k === 'd') s.theta += 0.12; if (k === 'arrowup') s.phi = Math.max(0.1, s.phi - 0.08); if (k === 'arrowdown') s.phi = Math.min(1.6, s.phi + 0.08); if (k === '+' || k === '=' || k === 'w') s.radius *= 0.88; if (k === '-' || k === 's') s.radius *= 1.13; this.cam.position.copy(this.ctl.target).add(o.setFromSpherical(s)); this.ctl.update() }

  // ---------- materials and helpers ----------
  private mat(c: number | string, o: T.MeshStandardMaterialParameters = {}) { const k = c + JSON.stringify(o); let m = this.mats.get(k); if (!m) this.mats.set(k, m = new T.MeshStandardMaterial({ color: c, roughness: 0.75, ...o })); return m }
  private cube(g: T.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: T.Material) { const b = new T.Mesh(this.box, m); b.scale.set(w, h, d); b.position.set(x, y, z); g.add(b); return b }
  private inst(g: T.Object3D, geo: T.BufferGeometry, m: T.Material, ps: { p: [number, number, number]; s?: [number, number, number]; r?: number }[]) { if (!ps.length) return null; const im = new T.InstancedMesh(geo, m, ps.length), o = new T.Object3D(); ps.forEach((q, i) => { o.position.set(...q.p); o.scale.set(...(q.s ?? [1, 1, 1])); o.rotation.set(0, q.r ?? 0, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix) }); g.add(im); return im }
  private text(s: string, w: number, h: number, bg = '#F2F4EE', fg = '#1A1A2E') { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d')!; x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; let f = c.height * 0.72; x.font = `600 ${f}px "Barlow Semi Condensed", sans-serif`; f *= Math.min(1, 480 / x.measureText(s).width); x.font = `600 ${f}px "Barlow Semi Condensed", sans-serif`; x.fillText(s, 256, c.height / 2); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, toneMapped: false })) }
  private free(g: T.Object3D) { g.traverse(o => { const m = o as T.Mesh; if (!m.isMesh) return; if (m.geometry !== this.box) m.geometry.dispose(); for (const x of new Set([m.material].flat() as T.MeshStandardMaterial[])) if (x.map) { x.map.dispose(); x.emissiveMap?.dispose(); x.dispose() } if ((m as any).isInstancedMesh) (m as T.InstancedMesh).dispose() }); g.removeFromParent() }

  // ---------- surroundings ----------
  private ground() {
    const g = new T.Mesh(new T.CircleGeometry(420, 48), this.mat('#8FA886', { roughness: 1 })); g.rotation.x = -Math.PI / 2; g.position.y = -0.06; this.sky.add(g)
    const road = new T.Mesh(new T.PlaneGeometry(700, 9), this.mat('#5C6562', { roughness: 1 })); road.rotation.x = -Math.PI / 2; road.position.set(0, -0.03, 21); this.sky.add(road)
    this.inst(this.sky, this.box, this.mat('#E6E3C8'), Array.from({ length: 60 }, (_, i) => ({ p: [-180 + i * 6, -0.02, 21] as [number, number, number], s: [2.4, 0.02, 0.16] as [number, number, number] })))
    let s = 5; const r = () => (s = (s * 48271) % 2147483647) / 2147483647
    const town: any[] = [], trees: any[] = []; for (let i = 0; i < 90; i++) { const z = i % 3 ? -62 - r() * 130 : 46 + r() * 60, h = 4 + r() * 11; town.push({ p: [-170 + r() * 340, h / 2, z], s: [8 + r() * 12, h, 8 + r() * 10] }) } for (let i = 0; i < 70; i++) { const h = 2.5 + r() * 2.5; trees.push({ p: [-120 + r() * 240, h / 2 + 0.4, -15 - r() * 26], s: [h * 0.5, h, h * 0.5] }) }
    this.inst(this.sky, this.box, this.mat('#C3CBC4'), town); this.inst(this.sky, new T.IcosahedronGeometry(0.7, 1), this.mat('#4E7A55', { flatShading: true }), trees)
  }
  setNight(n: boolean) { this.night = n; const c = new T.Color(n ? '#1A1A2E' : '#BFD6DE'); this.scene.background = c; this.scene.fog = new T.Fog(c, 90, 330); this.hemi.intensity = n ? 0.75 : 1.6; this.hemi.color.set(n ? '#9FB4D8' : '#FFFFFF'); this.sun.intensity = n ? 0.35 : 2.4; this.sun.color.set(n ? '#9DB8FF' : '#FFF4DD'); for (const m of this.lamps) m.emissiveIntensity = n ? 1.1 : 0.05; this.lamp.intensity = n && this.view !== 'site' ? 55 : 0; this.need = true }

  private dim(b: Building): Dim { const i = this.net.buildings.indexOf(b), dc = b.type === 'datacenter'; let x = 0; for (let k = 0; k < i; k++) x += 38; return { x: x - (this.net.buildings.length - 1) * 19, w: dc ? 26 : 22, d: dc ? 15 : 13, h: 3.5 } }
  private exterior(b: Building) {
    const g = new T.Group(), { w, d, h, x } = this.dim(b), H = b.floors * h; g.position.x = x; g.userData.b = b.id
    if (b.type === 'datacenter') {
      const H1 = 5.4; this.cube(g, w, H1, d, 0, H1 / 2, 0, this.mat('#D3D8D2')); this.cube(g, w + 0.1, 0.7, d + 0.1, 0, H1 - 1, 0, this.mat('#F4C20D')); this.cube(g, 3, 2.6, 0.2, -7, 1.3, d / 2 + 0.05, this.mat('#1B2F66'))
      const fans: any[] = [], tops: any[] = []; for (let i = 0; i < 7; i++) for (let k = 0; k < 2; k++) { fans.push({ p: [-10 + i * 3.3, H1 + 0.6, -3 + k * 5], s: [2.3, 1.2, 2.6] }); tops.push({ p: [-10 + i * 3.3, H1 + 1.24, -3 + k * 5] }) }
      this.inst(g, this.box, this.mat('#9AA6A0'), fans); this.inst(g, new T.CylinderGeometry(0.85, 0.85, 0.1, 18), this.mat('#3E4C47'), tops)
    } else {
      const c = document.createElement('canvas'), e = document.createElement('canvas'); c.width = e.width = 512; c.height = e.height = 64 * Math.min(b.floors, 32); const a = c.getContext('2d')!, l = e.getContext('2d')!, fl = Math.min(b.floors, 32); a.fillStyle = b.type === 'tower' ? '#5E7770' : '#D9D3C4'; a.fillRect(0, 0, 512, c.height); l.fillStyle = '#000'; l.fillRect(0, 0, 512, c.height); let s = 3 + b.floors; const r = () => (s = (s * 48271) % 2147483647) / 2147483647
      for (let f = 0; f < fl; f++) for (let k = 0; k < 14; k++) { const X = 10 + k * 36, Y = f * 64 + 14; a.fillStyle = '#7FA3AC'; a.fillRect(X, Y, 28, 38); a.fillStyle = 'rgba(255,255,255,.25)'; a.fillRect(X, Y, 28, 10); if (r() > 0.45) { l.fillStyle = r() > 0.3 ? '#FFD98A' : '#CFE4FF'; l.fillRect(X, Y, 28, 38) } }
      const t = new T.CanvasTexture(c), u = new T.CanvasTexture(e); t.colorSpace = u.colorSpace = T.SRGBColorSpace; const m = new T.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: u, emissiveIntensity: this.night ? 1.1 : 0.05, roughness: 0.5 }); this.lamps.push(m)
      const roof = this.mat('#6C7873'), bx = new T.Mesh(this.box, [m, m, roof, roof, m, m]); bx.scale.set(w, H, d); bx.position.y = H / 2; g.add(bx)
      this.cube(g, w + 0.5, 0.4, d + 0.5, 0, H + 0.2, 0, this.mat('#22315E')); this.cube(g, 5, 1.8, 4, -4, H + 1.2, 0, this.mat('#A9B3AC')); this.cube(g, 4, 2.6, 0.3, 0, 1.3, d / 2 + 0.1, this.mat('#1B2F66')); this.cube(g, 6, 0.25, 2, 0, 2.8, d / 2 + 1, this.mat('#F4C20D'))
      if (b.type === 'tower') { const mast = new T.Mesh(new T.CylinderGeometry(0.08, 0.16, 9, 8), this.mat('#8C9994')); mast.position.set(5, H + 4.6, 0); g.add(mast) }
    }
    const sign = this.text(b.id, 6, 1.1, '#1A1A2E', '#F4C20D'); sign.position.set(6, b.type === 'datacenter' ? 3 : 2.1, d / 2 + 0.16); g.add(sign)
    this.scene.add(g); this.ext.set(b.id, g)
  }

  // ---------- interiors ----------
  private deskSpot(k: number): [number, number] { const c = k % 5, r = Math.floor(k / 5) % 3; return [-4.2 + c * 3.1, 4.2 - r * 3.5] }
  private interior(b: Building) {
    const g = new T.Group(), { w, d, h, x } = this.dim(b), dc = b.type === 'datacenter'; g.position.x = x; const devs = this.net.devices.filter(v => v.place.b === b.id)
    const wall = this.mat('#E3E7E0', { side: T.DoubleSide }), glass = this.mat('#A8CFCB', { transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.1 }), wood = this.mat('#C79A62'), dark = this.mat('#2B3A36'), steel = this.mat('#8D9994', { metalness: 0.5, roughness: 0.45 })
    for (let f = 0; f < b.floors; f++) {
      const y = f * h, carpet = this.mat(dc ? '#C9D0CC' : f % 2 ? '#8FA79E' : '#9DB0A0'), here = devs.filter(v => v.place.f === f), busy = here.length > 0
      this.cube(g, w, 0.2, d, 0, y - 0.1, 0, carpet); this.cube(g, w, h - 0.2, 0.12, 0, y + h / 2 - 0.1, -d / 2, wall); this.cube(g, 0.12, h - 0.2, d, -w / 2, y + h / 2 - 0.1, 0, wall)
      for (const px of [-w / 2, w / 2]) this.cube(g, 0.28, h - 0.2, 0.28, px, y + h / 2 - 0.1, d / 2 - 0.2, this.mat('#F4F5F0'))
      if (dc) {
        const lines: any[] = []; for (let i = 0; i <= w / 0.9; i++) lines.push({ p: [-w / 2 + i * 0.9, y + 0.006, 0], s: [0.02, 0.01, d] }); for (let i = 0; i <= d / 0.9; i++) lines.push({ p: [0, y + 0.006, -d / 2 + i * 0.9], s: [w, 0.01, 0.02] }); this.inst(g, this.box, this.mat('#A5AFAA'), lines)
        const rk: any[] = [], fr: any[] = [], lt: any[] = []; let s = 9; const r = () => (s = (s * 48271) % 2147483647) / 2147483647
        for (let q = 0; q < 4; q++) for (let k = 0; k < 18; k++) { const X = -10.2 + k * 1.2, Z = -5.2 + q * 3; if (q === 3 && Math.abs(X) < 3) continue; rk.push({ p: [X, y + 1.1, Z], s: [1.04, 2.2, 1] }); fr.push({ p: [X, y + 1.1, Z + 0.505], s: [0.9, 2.05, 0.02] }); for (let u = 0; u < 7; u++) if (r() > 0.25) lt.push({ p: [X - 0.36 + r() * 0.5, y + 0.3 + u * 0.27, Z + 0.52], s: [0.05, 0.02, 0.01] }) }
        this.inst(g, this.box, this.mat('#26332F'), rk); this.inst(g, this.box, this.mat('#3B4A45'), fr); this.inst(g, this.box, new T.MeshBasicMaterial({ color: '#7DE2A6' }), lt)
        for (let q = 0; q < 4; q++) this.cube(g, w - 2, 0.08, 0.4, 0, y + 2.75, -5.2 + q * 3, this.mat('#F4C20D'))
      } else {
        // equipment closet, back left, behind glass
        this.cube(g, 0.06, h - 0.3, 4.4, -w / 2 + 4.6, y + h / 2 - 0.1, -d / 2 + 2.2, glass); this.cube(g, 4.6, 0.1, 0.1, -w / 2 + 2.3, y + h - 0.35, -d / 2 + 4.4, dark); this.cube(g, 4.5, 0.02, 4.3, -w / 2 + 2.3, y + 0.012, -d / 2 + 2.2, this.mat('#CDD5D0'))
        this.cube(g, w - 6, 0.06, 0.36, 2.4, y + h - 0.45, -d / 2 + 1, steel)
        const n = 15, D: any[] = [], L: any[] = [], C: any[] = [], B: any[] = [], M: any[] = [], used = here.filter(v => !inRack(v, b) && ['pc', 'laptop', 'server'].includes(v.kind)).length
        for (let k = 0; k < n; k++) { const [X, Z] = this.deskSpot(k); D.push({ p: [X, y + 0.74, Z], s: [1.7, 0.05, 0.85] }); L.push({ p: [X - 0.78, y + 0.36, Z], s: [0.05, 0.72, 0.75] }, { p: [X + 0.78, y + 0.36, Z], s: [0.05, 0.72, 0.75] }); C.push({ p: [X, y + 0.47, Z + 0.85], s: [0.5, 0.08, 0.5] }); B.push({ p: [X, y + 0.82, Z + 1.08], s: [0.48, 0.6, 0.06] }); if (k >= used && (k * 7 + f) % 3) M.push({ p: [X, y + 1.05, Z - 0.15], s: [0.62, 0.38, 0.04] }) }
        this.inst(g, this.box, wood, D); this.inst(g, this.box, steel, L); this.inst(g, this.box, this.mat('#3E6E63'), C); this.inst(g, this.box, this.mat('#3E6E63'), B); this.inst(g, this.box, dark, M)
        this.cube(g, 0.5, 0.5, 0.5, w / 2 - 1, y + 0.25, -d / 2 + 1, this.mat('#D8D2C3')); const pl = new T.Mesh(new T.IcosahedronGeometry(0.6, 1), this.mat('#4E8A57', { flatShading: true })); pl.position.set(w / 2 - 1, y + 1.1, -d / 2 + 1); g.add(pl)
      }
      const rack = here.filter(v => inRack(v, b)).sort((p, q) => this.rank(p) - this.rank(q))
      const rp = dc ? new T.Vector3(0, y, 3.8) : new T.Vector3(-w / 2 + 2.3, y, -d / 2 + 2)
      if (rack.length || busy) this.rack(g, rp, rack, b, f)
      let desk = 0, cam = 0, ap = 0
      for (const v of here.filter(v => !inRack(v, b))) this.furniture(g, v, y, h, d, w, () => desk++, () => cam++, () => ap++, x)
    }
    if (!dc) { this.cube(g, w, 0.12, 0.12, 0, b.floors * h - 0.1, d / 2 - 0.2, this.mat('#F4F5F0')) }
    this.scene.add(g); this.int.set(b.id, g)
  }
  private rank(d: Device) { return ({ firewall: 0, router: 1, l3switch: 2, switch: 3 } as any)[d.kind] ?? 5 }
  private rack(g: T.Group, p: T.Vector3, devs: Device[], b: Building, f: number) {
    const need = devs.reduce((s, d) => s + heightOf(d) + 0.085, 0.3), H = Math.max(RACK_H, need), frame = this.mat('#1B2724', { metalness: 0.4, roughness: 0.5 }), Z = 0.42
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.cube(g, 0.06, H, 0.06, p.x + sx * (RACK_W / 2 - 0.03), p.y + H / 2, p.z + sz * Z, frame)
    this.cube(g, RACK_W, 0.06, 0.9, p.x, p.y + H, p.z, frame); this.cube(g, RACK_W, 0.06, 0.9, p.x, p.y + 0.03, p.z, frame); this.cube(g, 0.02, H, 0.84, p.x - RACK_W / 2, p.y + H / 2, p.z, this.mat('#2F3D39')); this.cube(g, 0.02, H, 0.84, p.x + RACK_W / 2, p.y + H / 2, p.z, this.mat('#2F3D39'))
    const wp = new T.Vector3(p.x + g.position.x, p.y, p.z); this.racks.set(b.id + '|' + f, wp)
    const holes: any[] = [], lights: any[] = [], ids: [string, string][] = []; let top = p.y + H - 0.14
    for (const d of devs) {
      const h = heightOf(d), y = top - h / 2, z = p.z + Z + 0.02; top -= h + 0.085
      const col = { router: '#3F6F63', firewall: '#8A3B2E', switch: '#4A5D66', l3switch: '#3B5673', server: '#303B38' }[d.kind as string] ?? '#303B38'
      const body = this.cube(g, FACE_W, h, 0.7, p.x, y, z - 0.33, this.mat(col, { metalness: 0.25, roughness: 0.55 })); body.userData.dev = d.id; this.bodies.push(body)
      for (const s of [-1, 1]) this.cube(g, 0.05, h, 0.02, p.x + s * (FACE_W / 2 + 0.02), y, z + 0.01, this.mat('#9AA6A0', { metalness: 0.5 }))
      const tape = this.text(d.host, 0.2, 0.05); tape.position.set(p.x - FACE_W / 2 + 0.13, y + h / 2 - 0.036, z + 0.024); tape.userData.dev = d.id; g.add(tape); this.bodies.push(tape)
      if (d.kind === 'server') for (let k = 0; k < 4; k++) this.cube(g, 0.12, h - 0.09, 0.012, p.x - 0.36 + k * 0.135, y - 0.025, z + 0.02, this.mat('#54635E'))
      this.devPos.set(d.id, new T.Vector3(p.x + g.position.x, y, z + 0.02))
      const phys = d.ifs.filter(i => this.net.isPhys(i)), two = phys.length > 12, step = two ? 0.052 : 0.075, x0 = p.x + FACE_W / 2 - 0.06 - (two ? 11 : phys.length - 1) * step
      phys.forEach((i, k) => { const px = x0 + (two ? k >> 1 : k) * step, py = two ? y + (k % 2 ? -0.024 : 0.022) : y - 0.02; holes.push({ p: [px, py, z + 0.024], s: [two ? 0.038 : 0.046, two ? 0.032 : 0.038, 0.014] }); lights.push({ p: [px - 0.012, py + (two ? (k % 2 ? -0.0195 : 0.0195) : 0.027), z + 0.03], s: [0.012, 0.007, 0.004] }); ids.push([d.id, i.name]); this.pos.set(d.id + '|' + i.name, new T.Vector3(px + g.position.x, py, z + 0.032)) })
    }
    const pm = this.inst(g, this.box, this.mat('#0C1311'), holes); if (pm) this.ports.push({ mesh: pm, ids })
    const lm = this.inst(g, this.box, new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), lights); if (lm) this.leds.push({ mesh: lm, ids })
    const sign = this.text(b.type === 'datacenter' ? 'Row D, rack 9' : f ? `Floor ${f} closet` : 'Main equipment room', 0.9, 0.12, '#1A1A2E', '#F4C20D'); sign.position.set(p.x, p.y + H + 0.12, p.z + Z); g.add(sign)
  }
  private furniture(g: T.Group, v: Device, y: number, h: number, d: number, w: number, desk: () => number, cam: () => number, ap: () => number, gx: number) {
    const o = new T.Group(); let port: T.Vector3
    if (v.kind === 'camera') {
      const k = cam(), spots: [number, number, number][] = [[w / 2 - 1.2, -d / 2 + 1, -2.3], [-w / 2 + 5.4, d / 2 - 1.2, 0.75], [w / 2 - 1.2, d / 2 - 1.2, -0.75], [1, -d / 2 + 1, 3.14]], [cx, cz, r] = spots[k % 4]
      this.cube(o, 0.34, 0.06, 0.34, 0, 0, 0, this.mat('#EDEFEA')); const dome = new T.Mesh(new T.SphereGeometry(0.15, 20, 12, 0, 7, Math.PI / 2, Math.PI / 2), this.mat('#111917', { roughness: 0.15, metalness: 0.4 })); dome.position.y = -0.03; o.add(dome)
      o.position.set(cx, y + h - 0.3, cz); o.userData.look = r; port = new T.Vector3(cx + gx, y + h - 0.26, cz)
    } else if (v.kind === 'ap') { const k = ap(); const m = new T.Mesh(new T.CylinderGeometry(0.22, 0.2, 0.06, 24), this.mat('#F4F5F0')); o.add(m); const px = 2 + (k % 3) * 3, pz = 0.6; o.position.set(px, y + h - 0.28, pz); port = new T.Vector3(px + gx, y + h - 0.25, pz) }
    else {
      const [X, Z] = this.deskSpot(desk()), scr = this.mat('#173B33', { emissive: '#3FA37F', emissiveIntensity: 0.55 })
      if (v.kind === 'laptop') { this.cube(o, 0.46, 0.03, 0.32, 0, 0.78, 0.1, this.mat('#AEB8B3')); const s = this.cube(o, 0.46, 0.3, 0.02, 0, 0.94, -0.09, this.mat('#AEB8B3')); s.rotation.x = -0.25; const e = this.cube(o, 0.42, 0.26, 0.022, 0, 0.94, -0.08, scr); e.rotation.x = -0.25 }
      else { this.cube(o, 0.72, 0.44, 0.04, 0, 1.13, -0.15, this.mat('#1E2A27')); this.cube(o, 0.67, 0.39, 0.012, 0, 1.13, -0.124, scr); this.cube(o, 0.06, 0.16, 0.06, 0, 0.85, -0.17, this.mat('#1E2A27')); this.cube(o, 0.5, 0.02, 0.16, 0, 0.78, 0.18, this.mat('#E4E8E3')); this.cube(o, 0.2, 0.46, 0.46, 0.6, 0.24, 0, this.mat('#1E2A27')) }
      o.position.set(X, y, Z); port = new T.Vector3(X + gx + (v.kind === 'laptop' ? 0.2 : 0.6), y + (v.kind === 'laptop' ? 0.79 : 0.3), Z - 0.24)
    }
    o.traverse(m => { m.userData.dev = v.id; if ((m as T.Mesh).isMesh) this.bodies.push(m) }); g.add(o)
    for (const i of v.ifs) this.pos.set(v.id + '|' + i.name, port); this.devPos.set(v.id, new T.Vector3(o.position.x + gx, o.position.y + (v.kind === 'camera' || v.kind === 'ap' ? -0.1 : 1.2), o.position.z)); if (v.kind === 'camera') this.devPos.get(v.id)!.setComponent(1, o.position.y - 0.08), (this as any)['r' + v.id] = o.userData.look
  }
  private outside() { // devices that belong to the provider stand in street cabinets
    const g = new T.Group(); let k = 0; const left = this.net.buildings.length ? this.dim(this.net.buildings[0]).x - 18 : -18
    for (const v of this.net.devices.filter(v => !this.net.buildings.some(b => b.id === v.place.b))) { const x = left, z = 8 - k++ * 5, m = this.cube(g, 1.8, 2, 1, x, 1, z, this.mat(v.kind === 'cloud' ? '#3F6F63' : '#7A857F')); m.userData.dev = v.id; this.bodies.push(m); const s = this.text(v.host, 1.5, 0.34); s.position.set(x, 1.5, z + 0.51); g.add(s); const p = new T.Vector3(x + 0.9, 0.4, z); for (const i of v.ifs) this.pos.set(v.id + '|' + i.name, p); this.devPos.set(v.id, new T.Vector3(x, 2.3, z)) }
    this.scene.add(g); this.int.set('', g)
  }

  // ---------- cables ----------
  private gapY(d: Device) { return this.devPos.get(d.id)!.y - heightOf(d) / 2 - 0.035 }
  private path(la: Device, ap: string, lb: Device, bp: string, k: number): T.Curve<T.Vector3> {
    const a = this.pos.get(la.id + '|' + ap)!, b = this.pos.get(lb.id + '|' + bp)!, V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
    const A = this.net.buildings.find(x => x.id === la.place.b), B = this.net.buildings.find(x => x.id === lb.place.b), ra = !!A && inRack(la, A), rb = !!B && inRack(lb, B)
    if (ra && rb && A === B && la.place.f === lb.place.f) { const o = 0.08 + (k % 5) * 0.018, side = (a.x + b.x) / 2 > this.racks.get(A!.id + '|' + la.place.f)!.x ? 0.5 : -0.5, sx = this.racks.get(A!.id + '|' + la.place.f)!.x + side + (k % 4) * 0.012; const ga = this.gapY(la), gb = this.gapY(lb); return new T.CatmullRomCurve3([a, V(a.x, a.y - 0.004, a.z + o * 0.6), V(a.x, ga + 0.01, a.z + o * 0.7), V(a.x + (sx > a.x ? 0.04 : -0.04), ga, a.z + o * 0.6), V(sx, ga, a.z + o * 0.6), V(sx, gb, b.z + o * 0.6), V(b.x + (sx > b.x ? 0.04 : -0.04), gb, b.z + o * 0.6), V(b.x, gb + 0.01, b.z + o * 0.7), V(b.x, b.y - 0.004, b.z + o * 0.6), b], false, 'centripetal') }
    const j = (k % 7) * 0.035, pts: T.Vector3[] = []
    const out = (d: Device, p: T.Vector3, b: Building | undefined, rk: boolean) => { // from the port up to the ceiling tray
      if (!b) return [p, V(p.x + 0.6, 0.12, p.z)]
      const { h, x, w, d: dep } = this.dim(b), tray = d.place.f * h + (b.type === 'datacenter' ? 2.8 : h - 0.38), tz = b.type === 'datacenter' ? 3.8 : -dep / 2 + 1 + j
      if (rk) { const r = this.racks.get(b.id + '|' + d.place.f)!, sx = r.x + 0.5 + j * 0.4; const gy = this.gapY(d) + (k % 3) * 0.012; return [p, V(p.x, p.y, p.z + 0.05), V(p.x, gy, p.z + 0.055), V(sx, gy, p.z + 0.05), V(sx, tray, p.z + 0.04), V(sx + 0.1, tray, tz)] }
      void x; void w; return [p, V(p.x, d.kind === 'camera' || d.kind === 'ap' ? tray : p.y, p.z - (d.kind === 'camera' || d.kind === 'ap' ? 0.05 : 0.25)), V(p.x, tray, p.z - 0.3), V(p.x, tray, tz)]
    }
    pts.push(...out(la, a, A, ra)); const tail = out(lb, b, B, rb).reverse()
    if (A !== B) { const e = (d: Device, B0?: Building) => { if (!B0) return [] as T.Vector3[]; const { x, w, d: dep, h } = this.dim(B0), s = x - w / 2 + 0.3 + j; return [V(s, d.place.f * h + 2.6, -dep / 2 + 0.3), V(s, 0.1, -dep / 2 + 0.3), V(s, 0.1, dep / 2 + 1.5)] }; pts.push(...e(la, A)); tail.unshift(...e(lb, B).reverse()) }
    else if (A && la.place.f !== lb.place.f) { const { x, w, d: dep, h } = this.dim(A), s = x - w / 2 + 4.2 - j; pts.push(V(s, la.place.f * h + h - 0.38, -dep / 2 + 0.3)); tail.unshift(V(s, lb.place.f * h + h - 0.38, -dep / 2 + 0.3)) }
    const all = [...pts, ...tail], c = new T.CurvePath<T.Vector3>(); for (let i = 1; i < all.length; i++) if (all[i].distanceTo(all[i - 1]) > 0.004) c.add(new T.LineCurve3(all[i - 1], all[i])); return c
  }
  private cables() {
    for (const o of [...this.dyn.children]) this.free(o); this.curves.clear()
    this.net.links.forEach((l, k) => {
      const a = this.net.dev(l.a), b = this.net.dev(l.b); if (!this.pos.has(l.a + '|' + l.ap) || !this.pos.has(l.b + '|' + l.bp)) return
      const look = linkLook(this.net, l.id); let c: T.Curve<T.Vector3>
      if (l.wifi) { const p = this.pos.get(l.a + '|' + l.ap)!, q = this.pos.get(l.b + '|' + l.bp)!; c = new T.LineCurve3(p, q) } else c = this.path(a, l.ap, b, l.bp, k)
      this.curves.set(l.id, { c, a: l.a })
      const same = a.place.b === b.place.b, near = same && a.place.f === b.place.f && c instanceof T.CatmullRomCurve3
      if (l.wifi) { const p: any[] = []; for (let i = 1; i < 16; i++) { const v = c.getPointAt(i / 16); p.push({ p: [v.x, v.y, v.z], s: [0.05, 0.05, 0.05] }) } const m = this.inst(this.dyn, this.box, this.mat(look.color, { emissive: look.color, emissiveIntensity: 0.4 }), p); if (m) m.userData.link = l.id; return }
      const addSeg = (cv: T.Curve<T.Vector3>, n: number, r: number) => { const m = new T.Mesh(new T.TubeGeometry(cv, n, r, 7), this.mat(look.color, { roughness: 0.5, emissive: look.color, emissiveIntensity: look.up ? 0.22 : 0.05 })); m.userData = { link: l.id, bs: [a.place.b, b.place.b] }; this.dyn.add(m) }
      if (near) addSeg(c, 90, 0.006)
      else { const cs = (c as T.CurvePath<T.Vector3>).curves; cs.forEach((s, i) => { const e = Math.min(i, cs.length - 1 - i); addSeg(s, 1, e < 3 ? 0.006 : e < 4 ? 0.013 : 0.032) }) }
    })
  }

  // ---------- updates ----------
  update(net: Net, sel: string) {
    this.net = net; this.sel = sel
    const sig = JSON.stringify([net.buildings, net.devices.map(d => [d.id, d.host, d.kind, d.place, d.ifs.length])])
    if (sig !== this.sig) {
      const fresh = !this.sig; this.sig = sig; this.lsig = ''
      for (const g of [...this.int.values(), ...this.ext.values()]) this.free(g); this.int.clear(); this.ext.clear(); this.lamps = []; this.ports = []; this.leds = []; this.pos.clear(); this.devPos.clear(); this.racks.clear(); this.bodies = []
      for (const b of net.buildings) { this.exterior(b); this.interior(b) } this.outside()
      if (!net.buildings.some(b => b.id === this.bld)) { this.bld = net.buildings[0]?.id ?? ''; this.floor = 0 }
      this.layers(); if (fresh) this.go(this.view, this.bld, this.floor, true)
    }
    const lsig = JSON.stringify(net.links.map(l => [l, linkLook(net, l.id)]))
    if (lsig !== this.lsig) { this.lsig = lsig; this.cables(); this.layers() }
    const c = new T.Color(); for (const { mesh, ids } of this.leds) { ids.forEach(([d, p], i) => { const dv = net.dev(d), f = net.ifc(dv, p)!; mesh.setColorAt(i, c.set(f.err ? '#FF8A1E' : f.shut ? '#3A2420' : net.up(dv, f) ? '#45F08A' : net.linkAt(d, p) ? '#FF4B3A' : '#26332F')) }); mesh.instanceColor!.needsUpdate = true }
    this.paintPorts(); const p = this.devPos.get(sel); this.mark.visible = !!p && !this.racks.size ? false : !!p && this.view !== 'site' && this.view !== 'rack' && ['pc', 'laptop'].includes(net.devices.find(d => d.id === sel)?.kind ?? ''); if (p) this.mark.position.set(p.x, p.y + 0.35, p.z)
    this.need = true
  }
  setPort(k: string) { this.portSel = k; this.paintPorts(); this.need = true }
  private paintPorts() { const c = new T.Color(); for (const { mesh, ids } of this.ports) { ids.forEach(([d, p], i) => mesh.setColorAt(i, c.set(this.portSel === d + '|' + p ? '#FFFFFF' : '#0C1311'))); if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; (mesh.material as T.MeshStandardMaterial).color.set('#FFFFFF') } }
  private layers() { for (const [id, g] of this.ext) g.visible = this.view === 'site' || id !== this.bld; for (const [id, g] of this.int) g.visible = !id || (this.view !== 'site' && id === this.bld); for (const m of this.dyn.children) { const bs: string[] = m.userData.bs ?? []; m.visible = this.view === 'site' ? new Set(bs).size > 1 : !bs.length || bs.includes(this.bld) } }

  // ---------- camera ----------
  go(v: View, b = this.bld, f = this.floor, jump = false) {
    const B = this.net.buildings.find(x => x.id === b) ?? this.net.buildings[0]; if (!B) return; this.view = v; this.bld = B.id; this.floor = Math.min(f, B.floors - 1)
    const { x, w, d, h } = this.dim(B), y = this.floor * h, t = new T.Vector3(), p = new T.Vector3(), asp = Math.max(0.6, this.cam.aspect), wide = 1.75 / Math.min(1.75, asp)
    this.ctl.enabled = v !== 'walk'; this.gl.clippingPlanes = v === 'top' ? [new T.Plane(new T.Vector3(0, -1, 0), y + h - 0.3)] : []
    if (v === 'site') { const span = (this.net.buildings.length - 1) * 38 + 46, tall = Math.max(...this.net.buildings.map(q => q.floors * 3.5)); t.set(-6, tall * 0.4, 0); const r = Math.max(span * 0.85 * wide, tall * 2); p.set(r * 0.3, tall * 0.5 + r * 0.34, r) }
    else if (v === 'building') { const tall = B.floors > 4 ? 7 : B.floors * h, base = B.floors > 4 ? Math.max(0, y - 2) : 0; t.set(x + 0.4, base + tall * 0.52, 0); const r = Math.max(w * 0.92 * wide, tall * 1.75); p.set(x + r * 0.2, base + tall * 0.55 + r * (B.type === 'datacenter' ? 0.36 : 0.09), r) }
    else if (v === 'top') { t.set(x, y, 0); p.set(x, y + Math.max(w * 0.72 * wide, d * 1.9), 0.8) }
    else if (v === 'rack') { const r = this.racks.get(B.id + '|' + this.floor) ?? this.racks.get([...this.racks.keys()].find(k => k.startsWith(B.id + '|')) ?? ''); if (r) { const ds = this.net.devices.filter(q => q.place.b === B.id && this.devPos.get(q.id) && Math.abs(this.devPos.get(q.id)!.x - r.x) < 0.1 && Math.abs(this.devPos.get(q.id)!.y - r.y - 1.2) < 1.4), my = ds.length ? ds.reduce((s, q) => s + this.devPos.get(q.id)!.y, 0) / ds.length : r.y + 1.6; t.set(r.x + 0.05, my + 0.03, r.z + 0.4); p.set(r.x + 0.12, my + 0.12, r.z + 0.4 + 1.25 * Math.max(1, wide * 0.8)) } }
    else { p.set(x + 1, y + 1.65, d / 2 - 1.2); this.yaw = 0.55; this.pitch = -0.12; if (B.type === 'datacenter') { p.set(x + 6, y + 1.65, 5.8); this.yaw = 1.1 } this.fly = null; this.cam.position.copy(p); this.look() }
    if (v !== 'walk') { if (jump || this.calm) { this.cam.position.copy(p); this.ctl.target.copy(t); this.ctl.update(); this.fly = null } else this.fly = { p, t, p0: this.cam.position.clone(), t0v: this.ctl.target.clone(), s: performance.now() } }
    this.lamp.position.set(x, y + 2.6, d / 2 + 4); this.lamp.intensity = this.night && v !== 'site' ? 55 : 0; this.layers(); this.update(this.net, this.sel); this.need = true
  }
  private look() { this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ') }
  private walkStep(dt: number) {
    const k = this.keys, f = +(k.has('w') || k.has('arrowup')) - +(k.has('s') || k.has('arrowdown')), s = +k.has('d') - +k.has('a'), r = +k.has('arrowleft') - +k.has('arrowright')
    this.yaw += r * dt * 1.8; const v = 3.2 * dt, B = this.net.buildings.find(b => b.id === this.bld)!, { x, w, d } = this.dim(B), p = this.cam.position
    p.x = T.MathUtils.clamp(p.x + (-Math.sin(this.yaw) * f + Math.cos(this.yaw) * s) * v, x - w / 2 + 0.5, x + w / 2 - 0.5); p.z = T.MathUtils.clamp(p.z + (-Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) * v, -d / 2 + 0.5, d / 2 - 0.4); this.look()
  }
  nudge(k: string, on: boolean) { if (on) this.keys.add(k); else this.keys.delete(k); this.need = true }

  play(segs: Seg[], back: Seg[]) { const a = [...segs, ...back].filter(s => this.curves.has(s.link)); if (!a.length || this.calm) return; this.anim = { segs: a, split: segs.length, t0: performance.now(), per: Math.max(220, Math.min(650, 5200 / a.length)) }; this.need = true }
  private pick(e: PointerEvent) {
    const r = this.gl.domElement.getBoundingClientRect(), rc = new T.Raycaster(); rc.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.cam)
    if (this.view === 'site') { const h = rc.intersectObjects([...this.ext.values()], true)[0]; let o: T.Object3D | null = h?.object ?? null; while (o && !o.userData.b) o = o.parent; if (o) this.onBuilding(o.userData.b); return }
    const vis = (o: T.Object3D | null): boolean => !o || (o.visible && vis(o.parent)), h = rc.intersectObjects([...this.bodies, ...this.ports.map(p => p.mesh)].filter(vis), false)[0]; if (!h) return
    const pm = this.ports.find(p => p.mesh === h.object); if (pm && h.instanceId !== undefined) this.onPort(...pm.ids[h.instanceId]); else if (h.object.userData.dev) this.onPick(h.object.userData.dev)
  }
  /** Draws what one security camera sees into a small canvas. */
  feed(id: string, out: HTMLCanvasElement) {
    const d = this.net.devices.find(d => d.id === id), p = this.devPos.get(id), x = out.getContext('2d'); if (!d || !p || !x) return
    const keep = [...this.int].map(([k, g]) => [g, g.visible, k] as const), ex = [...this.ext].map(([k, g]) => [g, g.visible, k] as const); for (const [g, , k] of keep) g.visible = k === d.place.b; for (const [g, , k] of ex) g.visible = k !== d.place.b
    const mk = this.mark.visible; this.mark.visible = false; this.cctv.position.copy(p).add(new T.Vector3(0, -0.12, 0)); this.cctv.rotation.set(-0.5, (this as any)['r' + id] ?? 0, 0, 'YXZ'); if (this.cctv.rotation.y === -2.3) this.cctv.rotation.y = 0.9 + Math.PI / 2
    this.gl.render(this.scene, this.cctv); x.drawImage(this.gl.domElement, 0, 0, out.width, out.height)
    for (const [g, v] of [...keep, ...ex]) g.visible = v; this.mark.visible = mk; this.gl.render(this.scene, this.cam)
  }
  stats() { return { calls: this.gl.info.render.calls, tris: this.gl.info.render.triangles } }
  /** Timing helper used by the performance test. */
  bench(n = 60) { const g = this.gl.getContext(), px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < n; i++) { this.gl.render(this.scene, this.cam); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px) } return (performance.now() - t) / n }

  private loop = (t: number) => {
    if (this.dead) return; this.raf = requestAnimationFrame(this.loop); const dt = Math.min(0.05, (t - this.last) / 1000); this.last = t
    if (this.fly) { const k = Math.min(1, (performance.now() - this.fly.s) / 700), e = 1 - Math.pow(1 - k, 3); this.cam.position.lerpVectors(this.fly.p0, this.fly.p, e); this.ctl.target.lerpVectors(this.fly.t0v, this.fly.t, e); this.ctl.update(); if (k === 1) this.fly = null; this.need = true }
    if (this.view === 'walk' && this.keys.size) { this.walkStep(dt); this.need = true } else if (this.view === 'walk') this.look()
    if (this.anim) { const a = this.anim, k = (performance.now() - a.t0) / a.per, i = Math.floor(k); if (i >= a.segs.length) { this.anim = null; this.packet.visible = false } else { const s = a.segs[i], c = this.curves.get(s.link); if (c) { const f = k - i; c.c.getPointAt(s.from === c.a ? f : 1 - f, this.packet.position); this.packet.scale.setScalar(this.view === 'rack' ? 0.024 : this.view === 'site' ? 0.7 : 0.16); this.packet.visible = true; (this.packet.material as T.MeshBasicMaterial).color.set(i < a.split ? '#FFD21F' : '#FFFFFF') } } this.need = true }
    if (!this.need) return; this.need = false; this.gl.render(this.scene, this.cam); this.labels()
  }
  private labels() {
    const w = this.host.clientWidth, h = this.host.clientHeight, v = new T.Vector3(), out: Label[] = []
    if (this.view === 'site') for (const b of this.net.buildings) { const { x, h: fh } = this.dim(b); v.set(x, b.floors * fh + 4, 0).project(this.cam); out.push({ id: b.id, text: b.id, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, show: v.z < 1, kind: 'bld' }) }
    else if (this.view === 'building' || this.view === 'top') for (const d of this.net.devices) { const p = this.devPos.get(d.id); if (!p || (d.place.b !== this.bld) || (this.view === 'top' && d.place.f !== this.floor)) continue; const b = this.net.buildings.find(b => b.id === this.bld)!; const rk = inRack(d, b); v.copy(p); if (rk) v.x -= 0.6; v.project(this.cam); out.push({ id: d.id, text: d.host, x: (v.x + 1) / 2 * w - (rk ? 34 : 0), y: (1 - v.y) / 2 * h - (rk ? 0 : 18), show: v.z < 1, kind: 'dev' }) }
    const o = out.filter(l => l.kind === 'dev').sort((a, b) => a.y - b.y); for (let i = 1; i < o.length; i++) for (let j = 0; j < i; j++) if (Math.abs(o[i].x - o[j].x) < 62 && Math.abs(o[i].y - o[j].y) < 20) o[i].y = o[j].y + 20
    this.onLabels(out)
  }
  portName(k: string) { const [d, p] = k.split('|'); return `${this.net.devices.find(x => x.id === d)?.host} ${short(p ?? '')}` }
}
