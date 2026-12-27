import type { Kind } from '../engine/net'
/** Device glyphs, drawn on a 48 by 36 grid. */
export function Glyph({ kind }: { kind: Kind }) {
  const c = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  switch (kind) {
    case 'router': return <g {...c}><circle cx="24" cy="18" r="15" /><path d="M24 14V7m-3 3 3-3 3 3M24 22v7m-3-3 3 3 3-3M20 18h-7m3-3-3 3 3 3M28 18h7m-3-3 3 3-3 3" /></g>
    case 'switch': return <g {...c}><rect x="3" y="8" width="42" height="20" rx="2" /><path d="M9 21v3M14 21v3M19 21v3M24 21v3M29 21v3M34 21v3M39 21v3M10 14h10" /></g>
    case 'l3switch': return <g {...c}><rect x="3" y="5" width="42" height="26" rx="2" /><path d="M9 24v3M15 24v3M21 24v3M27 24v3M33 24v3M39 24v3M14 14h20m-3-3 3 3-3 3M17 11l-3 3 3 3" /></g>
    case 'firewall': return <g {...c}><rect x="5" y="4" width="38" height="28" rx="1" /><path d="M5 13h38M5 23h38M18 4v9M31 4v9M12 13v10M24 13v10M36 13v10M18 23v9M31 23v9" /></g>
    case 'pc': return <g {...c}><rect x="8" y="3" width="32" height="21" rx="2" /><path d="M24 24v7M15 32h18" /></g>
    case 'laptop': return <g {...c}><path d="M11 24V7a2 2 0 0 1 2-2h22a2 2 0 0 1 2 2v17M5 29h38l-4-5H9z" /></g>
    case 'server': return <g {...c}><rect x="13" y="2" width="22" height="32" rx="2" /><path d="M13 12h22M13 22h22M18 7h7M18 17h7M18 28h7" /></g>
    case 'camera': return <g {...c}><path d="M8 6h32M12 6v4a12 12 0 0 0 24 0V6" /><circle cx="24" cy="13" r="4" /></g>
    case 'ap': return <g {...c}><path d="M10 27h28M24 27v-6M16 14a11 11 0 0 1 16 0M12 9a17 17 0 0 1 24 0" /><circle cx="24" cy="19" r="1.5" /></g>
    case 'cloud': return <g {...c}><path d="M14 29a8 8 0 0 1-1-16 11 11 0 0 1 21-2 9 9 0 0 1 1 18z" /></g>
  }
}
export const KIND_NAME: Record<Kind, string> = { router: 'Router', switch: 'Switch', l3switch: 'Layer 3 switch', firewall: 'Firewall', pc: 'Computer', laptop: 'Laptop', server: 'Server', camera: 'Camera', ap: 'Access point', cloud: 'Internet' }
export const Icon = ({ kind, size = 24 }: { kind: Kind; size?: number }) => <svg width={size * 4 / 3} height={size} viewBox="0 0 48 36" aria-hidden="true"><Glyph kind={kind} /></svg>
