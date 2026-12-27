import { describe, expect, it } from 'vitest'
import { ALL } from '../src/content'
import { grade, solve, start } from '../src/content/build'
import { Session, apply } from '../src/engine/cli'
import { hasCli, isHost } from '../src/engine/net'
import { runningConfig } from '../src/engine/show'

const answers = (l: any) => Object.fromEntries(l.objectives.map((o: any, i: number) => [i, o.ask?.answer[0] ?? '']))
describe.each(ALL.map(l => [l.id, l] as const))('%s', (_id, l) => {
  it('starts unsolved', () => { const n = start(l); expect(grade(l, n, {}).ok).toBe(false); expect(l.objectives.filter(o => o.check).some((o, i) => !grade(l, n).results[l.objectives.indexOf(o)] || i < 0)).toBe(true) })
  it('is solved by the reference solution, the same way twice', () => {
    const { n, errors } = solve(l); expect(errors).toEqual([])
    const g = grade(l, n, answers(l))
    expect(l.objectives.filter((_, i) => !g.results[i]).map(o => o.text)).toEqual([])
    expect(grade(l, n, answers(l))).toEqual(g)
  })
  it('does not pass when everything is unplugged', () => { const { n } = solve(l); n.links = []; n.touch(); if (!['create-vlans', 'acl-hygiene', 'acl-accounts'].includes(l.id)) expect(grade(l, n, answers(l)).ok).toBe(false) })
  it('shows hints the simulator accepts as commands', () => {
    const n = l.blank ? solve(l).n : start(l); void isHost
    for (const s of l.steps) if (s.on && !l.solution[s.on]?.includes(s.hint)) { const S = new Session(n, n.dev(s.on)); if (S.isCli) S.mode = 'priv'; for (const h of s.hint.split('\n')) expect(S.exec(h), h).not.toMatch(/Invalid input|Incomplete|Ambiguous|is not a command|^Usage/) }
    if (!l.blank) for (const s of l.steps) for (const h of s.hint.split('\n')) expect(h.length).toBeGreaterThan(2)
    for (const d of n.devices.filter(hasCli)) { // running-config replays to the same configuration on a blank device
      for (const [x, s] of Object.entries(l.solution)) if (x === d.id) apply(n, x, s)
      const text = runningConfig(n, d), m = l.blank ? solve(l).n : start(l); m.remove(d.id); m.add(d.kind, d.id)
      expect(apply(m, d.id, text)).toEqual([]); expect(runningConfig(m, m.dev(d.id))).toBe(text)
    }
  })
})
