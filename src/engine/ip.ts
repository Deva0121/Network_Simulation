export const ip2n = (s: string): number => {
  const p = s.split('.')
  if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return -1
  return ((+p[0] << 24) | (+p[1] << 16) | (+p[2] << 8) | +p[3]) >>> 0
}
export const n2ip = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.')
export const len2mask = (l: number) => (l === 0 ? 0 : (0xffffffff << (32 - l)) >>> 0)
/** Prefix length of a contiguous mask, or -1. */
export const mask2len = (m: number) => {
  for (let l = 0; l <= 32; l++) if (len2mask(l) === m) return l
  return -1
}
export const netOf = (ip: number, len: number) => (ip & len2mask(len)) >>> 0
export const inNet = (ip: number, net: number, len: number) => netOf(ip, len) === netOf(net, len)
export const wildMatch = (ip: number, a: number, w: number) => ((ip | w) >>> 0) === ((a | w) >>> 0)
export const cidr = (s: string) => { const [a, l] = s.split('/'); return { ip: ip2n(a), len: +l } }

// ---- IPv6. An address is kept as 32 hex digits, so it stays plain text in saved files. ----
export function parse6(s: string): string | null {
  if (!/^[0-9a-f:]+$/i.test(s) || !s.includes(':') || /:::/.test(s) || (s.match(/::/g) ?? []).length > 1) return null
  const [l, r] = s.split('::'), a = l ? l.split(':') : [], b = r ? r.split(':') : []
  if (r === undefined ? a.length !== 8 : a.length + b.length > 7) return null
  const all = r === undefined ? a : [...a, ...Array(8 - a.length - b.length).fill('0'), ...b]
  return all.some(x => !/^[0-9a-f]{1,4}$/i.test(x)) ? null : all.map(x => x.toLowerCase().padStart(4, '0')).join('')
}
export function fmt6(h: string): string {
  const g = h.match(/.{4}/g)!.map(x => parseInt(x, 16).toString(16)); let at = -1, n = 1
  for (let i = 0; i < 8; i++) { let j = i; while (j < 8 && g[j] === '0') j++; if (j - i > n) { n = j - i; at = i } }
  return at < 0 ? g.join(':') : g.slice(0, at).join(':') + '::' + g.slice(at + n).join(':')
}
export const net6 = (h: string, len: number) => len === 0 ? '0'.repeat(32) : ((BigInt('0x' + h) >> BigInt(128 - len)) << BigInt(128 - len)).toString(16).padStart(32, '0')
export const in6 = (h: string, net: string, len: number) => net6(h, len) === net6(net, len)
export const cidr6 = (s: string): { a: string; len: number } | null => { const m = /^(.+)\/(\d{1,3})$/.exec(s), a = m && parse6(m[1]); return a && +m![2] <= 128 ? { a, len: +m![2] } : null }
/** Interface ID built from the MAC address (modified EUI-64, RFC 4291). */
export const eui64 = (mac: string) => { const m = mac.replace(/\./g, ''); return (parseInt(m.slice(0, 2), 16) ^ 2).toString(16).padStart(2, '0') + m.slice(2, 6) + 'fffe' + m.slice(6) }
