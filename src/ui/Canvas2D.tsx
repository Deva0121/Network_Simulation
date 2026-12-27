import { useEffect, useMemo, useRef, useState } from 'react'
import { isHost, short } from '../engine/net'
import { n2ip } from '../engine/ip'
import { linkLook, useStore } from '../store'
import { Glyph, KIND_NAME } from './icons'

export type Tool = 'select' | 'cable' | 'packet'
interface Props { tool: Tool; onPair: (a: string, b: string) => void }
export function Canvas2D({ tool, onPair }: Props) {
  const st = useStore(), n = st.net, svg = useRef<SVGSVGElement>(null)
  const fit = () => { if (!n.devices.length) return { x: 100, y: 0, w: 800, h: 560 }; const xs = n.devices.map(d => d.x), ys = n.devices.map(d => d.y), x = Math.min(...xs) - 110, y = Math.min(...ys) - 70, w = Math.max(...xs) - x + 110, h = Math.max(...ys) - y + 122; return { x, y, w: Math.max(w, 460), h: Math.max(h, 320) } }
  const [vb, setVb] = useState(fit), [first, setFirst] = useState(''), [selLink, setSelLink] = useState(''), [dot, setDot] = useState<{ x: number; y: number; ok: boolean } | null>(null)
  const drag = useRef<{ id?: string; px: number; py: number; ox: number; oy: number; moved: boolean; before: string } | null>(null)
  useEffect(() => { setVb(fit()); setSelLink('') }, [st.lab, n]) // eslint-disable-line
  useEffect(() => setFirst(''), [tool])
  useEffect(() => { // wheel zoom needs a non-passive listener
    const el = svg.current!; const f = (e: WheelEvent) => { e.preventDefault(); const p = pt(e), k = Math.exp(e.deltaY * 0.001); setVb(v => { const w = Math.min(4000, Math.max(240, v.w * k)), r = w / v.w; return { x: p.x - (p.x - v.x) * r, y: p.y - (p.y - v.y) * r, w, h: v.h * r } }) }
    el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f)
  }, [])
  const pt = (e: { clientX: number; clientY: number }) => { const m = svg.current!.getScreenCTM()!.inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return { x: p.x, y: p.y } }

  // Animate the packet along the links it really crossed.
  useEffect(() => {
    const p = st.probe; if (!p) { setDot(null); return }
    const segs = [...p.r.fwd.segs, ...(p.r.back?.segs ?? [])]; if (!segs.length) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t0 = performance.now(), per = Math.max(140, Math.min(420, 3600 / segs.length)); let raf = 0
    const step = (t: number) => {
      const k = Math.max(0, t - t0) / per, i = Math.floor(k); if (i >= segs.length) { setDot(null); return }
      const s = segs[i], l = st.net.links.find(l => l.id === s.link); if (l) { const a = st.net.dev(s.from), b = st.net.dev(l.a === s.from ? l.b : l.a), f = k - i; setDot({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, ok: i < p.r.fwd.segs.length }) }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step); return () => { cancelAnimationFrame(raf); setDot(null) }
  }, [st.probe?.id]) // eslint-disable-line

  const box = svg.current, k = Math.max(1, Math.min(1.7, 0.88 * Math.max(vb.w / (box?.clientWidth || 900), vb.h / (box?.clientHeight || 420)))) // keeps text readable when zoomed out
  const hit = useMemo(() => new Set([...(st.probe?.r.fwd.segs ?? []), ...(st.probe?.r.back?.segs ?? [])].map(s => s.link)), [st.probe])
  const pick = (id: string) => {
    if (tool === 'select') { st.select(id); return }
    if (!first) { setFirst(id); return }
    if (first !== id) onPair(first, id); setFirst('')
  }
  const down = (e: React.PointerEvent, id?: string) => { if (e.button) return; e.stopPropagation(); svg.current!.setPointerCapture(e.pointerId); const p = pt(e), d = id && n.dev(id); drag.current = { id, px: d ? p.x : e.clientX, py: d ? p.y : e.clientY, ox: d ? d.x : vb.x, oy: d ? d.y : vb.y, moved: false, before: d ? JSON.stringify(n) : '' }; if (!id) setSelLink('') }
  const move = (e: React.PointerEvent) => {
    const g = drag.current; if (!g) return
    if (g.id) { const p = pt(e), d = n.dev(g.id); if (!g.moved && Math.hypot(p.x - g.px, p.y - g.py) < 4) return; g.moved = true; d.x = g.ox + p.x - g.px; d.y = g.oy + p.y - g.py; st.emit() }
    else { const k = vb.w / svg.current!.clientWidth, r = Math.max(k, vb.h / svg.current!.clientHeight); g.moved = true; setVb(v => ({ ...v, x: g.ox - (e.clientX - g.px) * r, y: g.oy - (e.clientY - g.py) * r })) }
  }
  const up = () => { const g = drag.current; drag.current = null; if (!g?.id) return; if (g.moved) { st.undoStack.push(g.before); st.redoStack = []; st.changed(false) } else pick(g.id) }

  const groups = n.buildings.length > 1 ? n.buildings.map(b => ({ b, ds: n.devices.filter(d => d.place.b === b.id) })).filter(g => g.ds.length) : []
  const multiFloor = (b: string) => (n.buildings.find(x => x.id === b)?.floors ?? 1) > 1 && new Set(n.devices.filter(d => d.place.b === b).map(d => d.place.f)).size > 1
  return <div className={'canvas2d tool-' + tool}>
    <svg ref={svg} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} onPointerDown={e => down(e)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }} role="group" aria-label="Network diagram" style={{ '--k': k } as React.CSSProperties}>
      {groups.map(({ b, ds }) => { const x = Math.min(...ds.map(d => d.x)) - 62, y = Math.min(...ds.map(d => d.y)) - 52, w = Math.max(...ds.map(d => d.x)) - x + 62, h = Math.max(...ds.map(d => d.y)) - y + 78; return <g key={b.id} className="site"><rect x={x} y={y} width={w} height={h} rx="4" /><text x={x + 10} y={y + 18}>{b.id}</text></g> })}
      {n.links.map(l => {
        const a = n.dev(l.a), b = n.dev(l.b), look = linkLook(n, l.id), par = n.links.filter(k => (k.a === l.a && k.b === l.b) || (k.a === l.b && k.b === l.a)), o = (par.indexOf(l) - (par.length - 1) / 2) * 20
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len * o, ny = dx / len * o, at = (d: number, off: number) => [a.x + nx + dx / len * d + -dy / len * off, a.y + ny + dy / len * d + dx / len * off]
        const blocked = [[a, l.ap], [b, l.bp]].some(([d, p]) => { const i = n.ifc(d as any, p as string)!; return look.up && i.l2 && Object.keys((d as any).vlans).some(v => n.carries(i, +v) && n.isBlocked(d as any, i, +v)) })
        const ux = Math.abs(dx / len), uy = Math.abs(dy / len), clear = Math.min(Math.min(36 / (ux || .01), 29 / (uy || .01)) + (ux * 24 + uy * 10) * k + (ux > .25 && uy > .25 ? 18 * k : 0), len * .4), la = at(clear, 0), lb = at(len - clear, 0), mid = at(len / 2, 0)
        return <g key={l.id} className={'link' + (selLink === l.id ? ' sel' : '') + (hit.has(l.id) ? ' hit' : '')}>
          {hit.has(l.id) && <line x1={a.x + nx} y1={a.y + ny} x2={b.x + nx} y2={b.y + ny} className="halo" />}
          <line x1={a.x + nx} y1={a.y + ny} x2={b.x + nx} y2={b.y + ny} stroke={look.color} strokeWidth={look.note === 'trunk' ? 4 : 2.5} strokeDasharray={!look.up ? '3 7' : l.wifi ? '2 6' : undefined} strokeLinecap="round" />
          <line x1={a.x + nx} y1={a.y + ny} x2={b.x + nx} y2={b.y + ny} className="grab" onPointerDown={e => { e.stopPropagation(); setSelLink(l.id) }}><title>{`${a.host} ${short(l.ap)} to ${b.host} ${short(l.bp)}: ${look.note}${blocked ? ', blocked by spanning tree' : ''}`}</title></line>
          {!l.ap.startsWith('Eth') && !l.wifi && <text x={la[0]} y={la[1]} className="port">{short(l.ap)}</text>}
          {!l.bp.startsWith('Eth') && !l.wifi && <text x={lb[0]} y={lb[1]} className="port">{short(l.bp)}</text>}
          {!look.up && <g transform={`translate(${mid[0]} ${mid[1]})`} className="down"><circle r="9" /><path d="M-3.5-3.5l7 7m0-7l-7 7" /></g>}
          {blocked && <g transform={`translate(${mid[0]} ${mid[1]})`} className="blk"><circle r="9" /><path d="M-5 0h10" /></g>}
          {selLink === l.id && <g transform={`translate(${mid[0]} ${mid[1] - 24})`} className="cut" role="button" tabIndex={0} onPointerDown={e => { e.stopPropagation(); st.edit(() => st.net.unlink(l.id)); setSelLink('') }}><rect x="-38" y="-13" width="76" height="26" rx="3" /><text y="4">Unplug</text></g>}
        </g>
      })}
      {n.devices.map(d => { const ip = d.ifs.find(i => i.ip !== undefined && n.isPhys(i))?.ip ?? d.ifs.find(i => i.ip !== undefined && i.name.startsWith('Vlan'))?.ip
        return <g key={d.id} transform={`translate(${d.x} ${d.y})`} className={'node k-' + d.kind + (st.sel === d.id ? ' sel' : '') + (first === d.id ? ' first' : '')} onPointerDown={e => down(e, d.id)} tabIndex={0} role="button" aria-label={`${KIND_NAME[d.kind]} ${d.host}${ip ? ', ' + n2ip(ip) : ''}`} aria-pressed={st.sel === d.id} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(d.id) } }}>
          <rect x="-34" y="-28" width="68" height="50" rx="5" className="plate" /><g transform="translate(-24 -21)"><Glyph kind={d.kind} /></g>
          {isHost(d) ? <><text y={26 + 12 * k} className="name">{d.host}</text>{ip !== undefined && <text y={26 + 26 * k} className="ip">{n2ip(ip)}</text>}</> : <><text x="41" y={-31} className="name side">{d.host}</text>{ip !== undefined && d.kind !== 'cloud' && <text x="41" y={-31 + 14 * k} className="ip side">{n2ip(ip)}</text>}</>}
          {multiFloor(d.place.b) && <g transform="translate(-34 -28)" className="fl"><circle r="9" /><text y="3.5">{d.place.f || 'G'}</text><title>{d.place.f ? 'Floor ' + d.place.f : 'Ground floor'}</title></g>}
        </g> })}
      {dot && <circle cx={dot.x} cy={dot.y} r="8" className={dot.ok ? 'pkt' : 'pkt back'} />}
    </svg>
    {tool !== 'select' && <p className="tip" role="status">{first ? `${n.dev(first).host} selected. Now pick the ${tool === 'cable' ? 'other end' : 'destination'}.` : tool === 'cable' ? 'Pick the first device to cable.' : 'Pick the device that sends the packet.'}</p>}
    {!n.devices.length && <p className="empty">Nothing here yet. Add a device from the toolbar, or load an example.</p>}
    <button className="fit" onClick={() => setVb(fit())}>Fit</button>
  </div>
}
