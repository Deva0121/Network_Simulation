import { Device, Iface, Net, SERVICE_PORTS, isSwitch, short } from './net'
import { cidr6, fmt6, ip2n, len2mask, n2ip, parse6 } from './ip'

const pad = (s: string | number, n: number) => String(s).padEnd(n)
export const addrText = (x: { a: number; w: number }) => x.w === 0xffffffff ? 'any' : x.w === 0 ? 'host ' + n2ip(x.a) : `${n2ip(x.a)} ${n2ip(x.w)}`
export const ruleText = (r: any, std = false) => std ? `${r.act} ${addrText(r.src)}${r.log ? ' log' : ''}` :
  `${r.act} ${r.proto} ${addrText(r.src)} ${addrText(r.dst)}${r.dp !== undefined ? ' eq ' + r.dp : ''}${r.est ? ' established' : ''}${r.log ? ' log' : ''}`
export const ranges = (v: number[]) => { const o: string[] = []; const s = [...v].sort((a, b) => a - b); for (let i = 0; i < s.length;) { let j = i; while (s[j + 1] === s[j] + 1) j++; o.push(i === j ? '' + s[i] : `${s[i]}-${s[j]}`); i = j + 1 } return o.join(',') }

export function runningConfig(n: Net, d: Device): string {
  const o: string[] = [], a = (s: string) => o.push(s), sw = isSwitch(d)
  a('hostname ' + d.host); a('!')
  if (d.kind === 'ap') { for (const x of d.ssids ?? []) { a('dot11 ssid ' + x.name); if (x.vlan) a(' vlan ' + x.vlan); if (x.key) a(' wpa2-psk ' + x.key); a('!') } a('end'); return o.join('\n') }
  if (d.stamps) a('service timestamps log datetime'); if (d.minPw) a('security passwords min-length ' + d.minPw)
  if (d.pwEnc) a('service password-encryption')
  if (d.enable) a('enable secret 9 ' + d.enable)
  for (const u of d.users) a(`username ${u.name} privilege ${u.priv} secret 9 ${u.secret}`)
  if (d.domain) a('ip domain-name ' + d.domain)
  if (d.rsa) a('crypto key generate rsa modulus ' + d.rsa)
  if (d.sshv2) a('ip ssh version 2')
  if (d.kind === 'l3switch' && d.routing) a('ip routing')
  if (d.v6routing) a('ipv6 unicast-routing')
  if (d.noCdp) a('no cdp run'); if (d.lldp) a('lldp run')
  for (const x of d.sla ?? []) { a('ip sla ' + x.id); if (x.dst !== undefined) a(' icmp-echo ' + n2ip(x.dst)); a(' frequency ' + x.freq); if (x.on) a(`ip sla schedule ${x.id} life forever start-time now`) }
  for (const t of d.tracks ?? []) a(t.ifc ? `track ${t.id} interface ${t.ifc} line-protocol` : `track ${t.id} ip sla ${t.sla} reachability`)
  if (sw) {
    if (d.stpMode) a('spanning-tree mode ' + d.stpMode)
    if (d.mst) { a('spanning-tree mst configuration'); if (d.mst.name) a(' name ' + d.mst.name); if (d.mst.rev) a(' revision ' + d.mst.rev); for (const [k, v] of Object.entries(d.mst.map)) a(` instance ${k} vlan ${ranges(v)}`); for (const [k, v] of Object.entries(d.mst.prio)) a(`spanning-tree mst ${k} priority ${v}`) }
    if (d.snoop.on) a('ip dhcp snooping')
    if (d.snoop.vlans.length) a('ip dhcp snooping vlan ' + ranges(d.snoop.vlans))
    if (d.dai.length) a('ip arp inspection vlan ' + ranges(d.dai))
    for (const [v, p] of Object.entries(d.stp)) a(`spanning-tree vlan ${v} priority ${p}`)
    for (const [v, name] of Object.entries(d.vlans)) if (+v > 1) { a('vlan ' + v); a(' name ' + name) }
  }
  for (const [x, y] of d.excluded) a(`ip dhcp excluded-address ${n2ip(x)}${x === y ? '' : ' ' + n2ip(y)}`)
  for (const p of d.pools) { a('ip dhcp pool ' + p.name); if (p.net !== undefined) a(` network ${n2ip(p.net)} ${n2ip(len2mask(p.len!))}`); if (p.gw !== undefined) a(' default-router ' + n2ip(p.gw)); if (p.dns !== undefined) a(' dns-server ' + n2ip(p.dns)); if (p.domain) a(' domain-name ' + p.domain); if (p.lease) a(' lease ' + p.lease) }
  for (const z of d.zones) a('zone ' + z)
  a('!')
  for (const i of d.ifs) {
    a('interface ' + i.name)
    if (i.desc) a(' description ' + i.desc)
    if (i.encap) a(` encapsulation dot1q ${i.encap}${i.encapNative ? ' native' : ''}`)
    if (sw && (n.isPhys(i) || i.name.startsWith('Port-channel')) && !i.l2) { a(' no switchport'); if (i.channel) a(` channel-group ${i.channel.id} mode ${i.channel.mode}`) }
    if (i.speed) a(' speed ' + i.speed); if (i.duplex) a(' duplex ' + i.duplex); if (i.bw) a(' bandwidth ' + i.bw); if (i.noCdp) a(' no cdp enable')
    if (i.ser === 'ppp') a(' encapsulation ppp'); if (i.clock) a(' clock rate ' + i.clock)
    if (i.tsrc) a(' tunnel source ' + i.tsrc); if (i.tdst !== undefined) a(' tunnel destination ' + n2ip(i.tdst))
    if (i.l2) {
      if (i.mode === 'trunk') { if (i.native !== 1) a(' switchport trunk native vlan ' + i.native); if (i.allowed) a(' switchport trunk allowed vlan ' + (i.allowed.length ? ranges(i.allowed) : 'none')) ; a(' switchport mode trunk') }
      else if (i.vlan !== 1) a(' switchport access vlan ' + i.vlan)
      const s = i.psec
      if (s) { if (s.max !== 1) a(' switchport port-security maximum ' + s.max); if (s.violation !== 'shutdown') a(' switchport port-security violation ' + s.violation); if (s.sticky) a(' switchport port-security mac-address sticky'); if (s.on) a(' switchport port-security') }
      if (i.portfast) a(' spanning-tree portfast'); if (i.bpduguard) a(' spanning-tree bpduguard enable')
      if (i.snoopTrust) a(' ip dhcp snooping trust'); if (i.daiTrust) a(' ip arp inspection trust')
      if (i.channel) a(` channel-group ${i.channel.id} mode ${i.channel.mode}`)
    }
    if (i.ip !== undefined) a(` ip address ${n2ip(i.ip)} ${n2ip(len2mask(i.len!))}`)
    for (const h of i.helper ?? []) a(' ip helper-address ' + n2ip(h))
    if (i.aclIn) a(` ip access-group ${i.aclIn} in`); if (i.aclOut) a(` ip access-group ${i.aclOut} out`)
    if (i.v6on) a(' ipv6 enable'); if (i.ll) a(` ipv6 address ${fmt6(i.ll)} link-local`); for (const x of i.v6 ?? []) a(` ipv6 address ${fmt6(x.a)}/${x.len}`); if (i.v6auto) a(' ipv6 address autoconfig'); if (i.raOff) a(' ipv6 nd ra suppress'); if (i.ospf3) a(` ipv6 ospf ${i.ospf3.pid} area ${i.ospf3.area}`)
    for (const f of i.fhrp ?? []) { const k = f.proto === 'hsrp' ? ' standby ' : ' vrrp '; if (f.ip !== undefined) a(`${k}${f.grp} ip ${n2ip(f.ip)}`); if (f.prio !== 100) a(`${k}${f.grp} priority ${f.prio}`); if (f.preempt && f.proto === 'hsrp') a(`${k}${f.grp} preempt`); if (f.track) a(`${k}${f.grp} track ${f.track.id} decrement ${f.track.dec}`) }
    if (i.nat) a(' ip nat ' + i.nat); if (i.zone) a(' zone-member ' + i.zone)
    if (i.ospfCost) a(' ip ospf cost ' + i.ospfCost); if (i.hello) a(' ip ospf hello-interval ' + i.hello)
    if (i.shut) a(' shutdown'); else if (!sw && n.isPhys(i)) a(' no shutdown')
    a('!')
  }
  if (d.ospf) {
    a('router ospf ' + d.ospf.pid); if (d.ospf.rid !== undefined) a(' router-id ' + n2ip(d.ospf.rid))
    for (const p of d.ospf.passive) a(' passive-interface ' + p)
    for (const x of d.ospf.nets) a(` network ${n2ip(x.a)} ${n2ip(x.w)} area ${x.area}`)
    if (d.ospf.defOrig) a(' default-information originate'); if (d.ospf.redist) a(' redistribute static subnets'); a('!')
  }
  if (d.eigrp) { a('router eigrp ' + d.eigrp.as); for (const p of d.eigrp.passive) a(' passive-interface ' + p); for (const x of d.eigrp.nets) a(` network ${n2ip(x.a)} ${n2ip(x.w)}`) }
  if (d.bgp) { a('router bgp ' + d.bgp.as); if (d.bgp.rid !== undefined) a(' bgp router-id ' + n2ip(d.bgp.rid)); for (const x of d.bgp.nbrs) { a(` neighbor ${n2ip(x.ip)} remote-as ${x.as}`); if (x.src) a(` neighbor ${n2ip(x.ip)} update-source ${x.src}`); if (x.self) a(` neighbor ${n2ip(x.ip)} next-hop-self`) } for (const x of d.bgp.nets) a(` network ${n2ip(x.net)} mask ${n2ip(len2mask(x.len))}`) }
  if (d.ospf3) { a('ipv6 router ospf ' + d.ospf3.pid); if (d.ospf3.rid !== undefined) a(' router-id ' + n2ip(d.ospf3.rid)); for (const p of d.ospf3.passive) a(' passive-interface ' + p) }
  for (const x of d.statics6 ?? []) a(`ipv6 route ${fmt6(x.net)}/${x.len}${x.ifc ? ' ' + x.ifc : ''}${x.via ? ' ' + fmt6(x.via) : ''}${x.ad === 1 ? '' : ' ' + x.ad}`)
  if (d.gw !== undefined) a('ip default-gateway ' + n2ip(d.gw))
  if (d.httpServer) a('ip http server')
  for (const s of d.statics) a(`ip route ${n2ip(s.net)} ${n2ip(len2mask(s.len))} ${n2ip(s.via)}${s.track !== undefined ? ' track ' + s.track : s.ad === 1 ? '' : ' ' + s.ad}`)
  for (const p of d.natPools ?? []) a(`ip nat pool ${p.name} ${n2ip(p.from)} ${n2ip(p.to)} netmask ${n2ip(len2mask(p.len))}`)
  if (d.natDyn) a(`ip nat inside source list ${d.natDyn.acl} pool ${d.natDyn.pool}${d.natDyn.over ? ' overload' : ''}`)
  if (d.natList) a(`ip nat inside source list ${d.natList.acl} interface ${d.natList.ifc} overload`)
  for (const s of d.natStatic) a(`ip nat inside source static ${s.proto ? `${s.proto} ${n2ip(s.il)} ${s.lp} ${n2ip(s.ig)} ${s.gp}` : `${n2ip(s.il)} ${n2ip(s.ig)}`}`)
  for (const [name, l] of Object.entries(d.acls)) { a(`ip access-list ${l.type} ${name}`); for (const r of l.rules) a(` ${r.seq} ${ruleText(r, l.type === 'standard')}`) }
  for (const p of d.policies) a(`policy ${p.seq} from ${p.from} to ${p.to} ${ruleText(p)}`)
  for (const x of d.snmp ?? []) a(`snmp-server community ${x.name} ${x.rw ? 'rw' : 'ro'}${x.acl ? ' ' + x.acl : ''}`); if (d.snmpLoc) a('snmp-server location ' + d.snmpLoc); if (d.snmpContact) a('snmp-server contact ' + d.snmpContact)
  if (d.logTrap) a('logging trap ' + d.logTrap)
  if (d.logHost !== undefined) a('logging host ' + n2ip(d.logHost)); if (d.ntp !== undefined) a('ntp server ' + n2ip(d.ntp))
  if (d.banner) a('banner motd #' + d.banner + '#')
  a('line vty 0 4')
  if (d.vty.acl) a(` access-class ${d.vty.acl} in`); if (d.vty.timeout !== undefined) a(' exec-timeout ' + d.vty.timeout)
  if (d.vty.password) a(' password ' + (d.pwEnc ? '7 ' + d.vty.password : d.vty.password)); if (d.vty.login) a(d.vty.login === 'local' ? ' login local' : ' login')
  if (d.vty.transport !== 'all') a(' transport input ' + d.vty.transport)
  a('end'); return o.join('\n')
}

const state = (n: Net, d: Device, i: Iface) => i.shut ? 'administratively down' : (n.isPhys(i) && !i.err ? n.carrier(d, i) : n.up(d, i)) ? 'up' : 'down'
export const show = {
  ipbrief: (n: Net, d: Device) => pad('Interface', 24) + pad('IP-Address', 17) + pad('Status', 23) + 'Protocol\n' + d.ifs.map(i => pad(i.name, 24) + pad(i.ip === undefined ? 'unassigned' : n2ip(i.ip), 17) + pad(state(n, d, i), 23) + (n.up(d, i) ? 'up' : 'down')).join('\n'),
  interfaces: (n: Net, d: Device, only?: Iface) => (only ? [only] : d.ifs).map(i => `${i.name} is ${state(n, d, i)}, line protocol is ${n.up(d, i) ? 'up' : 'down'}${i.err ? ` (err-disabled: ${i.err})` : n.isPhys(i) && n.carrier(d, i) && n.lineFault(d, i) ? ` (${n.lineFault(d, i)})` : ''}\n  Hardware address is ${i.mac}${i.desc ? `\n  Description: ${i.desc}` : ''}${i.ip !== undefined ? `\n  Internet address is ${n2ip(i.ip)}/${i.len}` : ''}${i.name.startsWith('Serial') ? `\n  Encapsulation ${(i.ser ?? 'hdlc').toUpperCase()}, BW ${n.bwOf(i)} Kbit/sec` : i.name.startsWith('Tunnel') ? `\n  Tunnel source ${i.tsrc ?? 'not set'}, destination ${i.tdst === undefined ? 'not set' : n2ip(i.tdst)}\n  Tunnel protocol/transport GRE/IP` : n.isPhys(i) && !i.name.includes('.') ? `\n  ${n.duplexOf(d, i) === 'full' ? 'Full' : 'Half'}-duplex, ${i.speed ?? 1000}Mb/s${n.duplexClash(d, i) ? '\n  1482 input errors, 1390 CRC, 611 late collisions' : '\n  0 input errors, 0 CRC, 0 late collisions'}` : ''}`).join('\n'),
  status: (n: Net, d: Device) => pad('Port', 9) + pad('Name', 20) + pad('Status', 14) + pad('Duplex', 8) + pad('Speed', 8) + 'Vlan\n' + d.ifs.filter(i => n.isPhys(i)).map(i => pad(short(i.name), 9) + pad((i.desc ?? '').slice(0, 18), 20) + pad(i.err ? 'err-disabled' : i.shut ? 'disabled' : n.up(d, i) ? 'connected' : 'notconnect', 14) + pad((i.duplex ? '' : 'a-') + n.duplexOf(d, i), 8) + pad((i.speed ? '' : 'a-') + (i.speed ?? 1000), 8) + (i.l2 ? i.mode === 'trunk' ? 'trunk' : i.vlan : 'routed')).join('\n'),
  trunk: (n: Net, d: Device) => { const t = d.ifs.filter(i => i.mode === 'trunk' && n.isPhys(i) && n.up(d, i)); return t.length ? pad('Port', 9) + pad('Mode', 8) + pad('Status', 11) + pad('Native', 8) + 'Allowed VLANs\n' + t.map(i => pad(short(i.name), 9) + pad('on', 8) + pad('trunking', 11) + pad(i.native!, 8) + (i.allowed ? ranges(i.allowed) || 'none' : '1-4094')).join('\n') : 'No trunks are up.' },
  vlan: (n: Net, d: Device) => pad('VLAN', 6) + pad('Name', 22) + pad('Status', 9) + 'Ports\n' + Object.entries(d.vlans).map(([v, m]) => { const p = d.ifs.filter(i => n.isPhys(i) && i.l2 && i.mode === 'access' && i.vlan === +v).map(i => short(i.name)); const rows: string[] = []; for (let k = 0; k < Math.max(1, p.length); k += 6) rows.push(p.slice(k, k + 6).join(', ')); return pad(v, 6) + pad(m, 22) + pad('active', 9) + rows.join('\n' + ' '.repeat(37)) }).join('\n'),
  mac: (_n: Net, d: Device) => pad('Vlan', 7) + pad('Mac Address', 18) + pad('Type', 10) + 'Port\n' + (Object.entries(d.mac).map(([m, x]) => pad(x.vlan, 7) + pad(m, 18) + pad('DYNAMIC', 10) + short(x.port)).join('\n') || 'No addresses learned yet. Send some traffic first.'),
  stp: (n: Net, d: Device, only?: number) => Object.keys(d.vlans).map(Number).filter(v => only === undefined || v === only).map(v => {
    const s = n.stp(v); let r = d; const cost = s.cost[d.id] ?? 0
    if (cost > 0) { const seen = new Set<string>(); let c = d; while (s.cost[c.id] > 0 && !seen.has(c.id)) { seen.add(c.id); const rp = c.ifs.find(i => s.roles[c.id + '|' + i.name] === 'Root'); if (!rp) break; c = n.peer(c.id, rp.name)![0] } r = c }
    const inst = (x: Device) => +(Object.entries(x.mst?.map ?? {}).find(([, vs]) => vs.includes(v))?.[0] ?? 0), pr = (x: Device) => x.stpMode === 'mst' ? (x.mst?.prio[inst(x)] ?? 32768) + inst(x) : (x.stp[v] ?? 32768) + v
    const ports = d.ifs.filter(i => i.l2 && n.isPhys(i) && n.l2up(d, i) && n.carries(i, v)).map(i => { const role = s.roles[d.id + '|' + i.name] ?? 'Desg'; const bn = n.bundled(d, i); return pad(bn ? `Po${i.channel!.id}(${short(i.name)})` : short(i.name), 14) + pad(role, 6) + pad(n.isBlocked(d, i, v) ? 'BLK' : 'FWD', 5) + (bn ? 3 : 4) + (i.portfast ? '   Edge' : '') })
    return `VLAN${String(v).padStart(4, '0')}\n  Protocol   ${d.stpMode === 'mst' ? 'mstp' : d.stpMode === 'rapid-pvst' ? 'rstp' : 'ieee'}\n  Root ID    Priority ${pr(r)}  Address ${r.ifs[0].mac}${r === d ? '\n             This bridge is the root' : `  Cost ${cost}`}\n  Bridge ID  Priority ${pr(d)}  Address ${d.ifs[0].mac}\n  ${pad('Interface', 14)}${pad('Role', 6)}${pad('Sts', 5)}Cost\n${ports.map(p => '  ' + p).join('\n')}`
  }).join('\n\n') || 'No spanning tree instance for that VLAN.',
  etherchannel: (n: Net, d: Device) => { const ids = [...new Set(d.ifs.flatMap(i => i.channel ? [i.channel.id] : []))]; return ids.length ? 'Flags: P bundled, I stand-alone, s suspended, D down\n' + ids.map(id => { const m = d.ifs.filter(i => i.channel?.id === id); return `${pad(id, 4)}Po${id}(${m.some(i => n.bundled(d, i)) ? 'SU' : 'SD'})  ${m[0].channel!.mode === 'on' ? '-   ' : /act|pas/.test(m[0].channel!.mode) ? 'LACP' : 'PAgP'}  ${m.map(i => `${short(i.name)}(${n.bundleState(d, i)})`).join(' ')}` }).join('\n') : 'No EtherChannel groups are configured.' },
  route: (n: Net, d: Device) => { if (!d.routing) return d.gw !== undefined ? `Default gateway is ${n2ip(d.gw)}\nRouting is off on this device.` : 'Routing is off on this device.'; const r = n.routes(d), g = r.find(x => x.len === 0); return `Codes: C connected, S static, D EIGRP, O OSPF, IA inter area, E2 external, B BGP, * default\n\nGateway of last resort is ${g ? n2ip(g.via!) : 'not set'}\n\n` + (r.map(x => pad(x.code, 6) + `${n2ip(x.net)}/${x.len} ` + (x.via === undefined ? `is directly connected, ${x.ifc}` : `[${x.ad}/${Math.floor(x.metric)}] via ${n2ip(x.via)}, ${x.ifc}`)).join('\n') || 'No routes.') },
  ospfn: (n: Net, d: Device) => { if (!d.ospf) return '% OSPF is not configured.'; const b = n.neighbors(d); return b.length ? pad('Neighbor ID', 17) + pad('State', 8) + pad('Address', 17) + pad('Area', 6) + 'Interface\n' + b.map(x => pad(n2ip(x.rid), 17) + pad('FULL', 8) + pad(n2ip(x.ip), 17) + pad(x.area, 6) + x.ifc).join('\n') : 'No OSPF neighbors.' },
  eigrp: (n: Net, d: Device) => { if (!d.eigrp) return '% EIGRP is not configured.'; const b = n.eigrpNbrs(d); return `EIGRP-IPv4 neighbors for AS(${d.eigrp.as})\n` + (b.length ? pad('Address', 17) + 'Interface\n' + b.map(x => pad(n2ip(x.ip), 17) + x.ifc).join('\n') : 'None.') },
  bgpsum: (n: Net, d: Device) => { if (!d.bgp) return '% BGP is not configured.'; const c = n.bgpCompute(); return `Local AS ${d.bgp.as}\n` + pad('Neighbor', 17) + pad('AS', 8) + 'State/Prefixes\n' + d.bgp.nbrs.map(x => pad(n2ip(x.ip), 17) + pad(x.as, 8) + (c.up[d.id]?.includes(x.ip) ? c.tab[d.id].filter(p => p.from === x.ip).length : 'Active')).join('\n') },
  bgp: (n: Net, d: Device) => { if (!d.bgp) return '% BGP is not configured.'; const t = n.bgpCompute().tab[d.id] ?? []; return '   ' + pad('Network', 20) + pad('Next Hop', 17) + 'Path\n' + t.map(p => `*${p.best ? '>' : ' '}${p.ibgp ? 'i' : ' '}` + pad(`${n2ip(p.net)}/${p.len}`, 20) + pad(n2ip(p.nh), 17) + [...p.path, 'i'].join(' ')).join('\n') },
  fhrp: (n: Net, d: Device, proto: string) => { const r = d.ifs.flatMap(i => (i.fhrp ?? []).filter(f => f.proto === proto).map(f => [i, f] as const)); return r.length ? pad('Interface', 12) + pad('Grp', 5) + pad('Pri', 5) + pad('State', 10) + 'Virtual IP\n' + r.map(([i, f]) => pad(short(i.name), 12) + pad(f.grp, 5) + pad(n.fhrpPrio(d, f), 5) + pad(!n.up(d, i) || f.ip === undefined ? 'Init' : n.fhrpActive(d, i, f) ? proto === 'hsrp' ? 'Active' : 'Master' : proto === 'hsrp' ? 'Standby' : 'Backup', 10) + (f.ip === undefined ? 'not set' : n2ip(f.ip))).join('\n') : 'No groups are configured.' },
  sla: (n: Net, d: Device) => d.sla?.map(x => `IPSLA operation id: ${x.id}\n  Target ${x.dst === undefined ? 'not set' : n2ip(x.dst)}, every ${x.freq} seconds\n  ${!x.on ? 'Not started. Schedule it first.' : 'Latest return code: ' + (x.dst !== undefined && n.trackUp({ ...d, tracks: [{ id: 0, sla: x.id }] }, 0) ? 'OK' : 'Timeout')}`).join('\n') || 'No IP SLA operations.',
  track: (n: Net, d: Device) => d.tracks?.map(t => `Track ${t.id}\n  ${t.ifc ? `Interface ${t.ifc} line-protocol` : `IP SLA ${t.sla} reachability`}\n  ${t.ifc ? 'Line protocol' : 'Reachability'} is ${n.trackUp(d, t.id) ? 'Up' : 'Down'}`).join('\n') || 'Nothing is tracked.',
  ntp: (n: Net, d: Device) => d.ntp === undefined ? 'Clock is unsynchronized. No NTP server is configured.' : n.clone().exchange(d.id, d.ntp, 'udp', 123).ok ? `Clock is synchronized, reference is ${n2ip(d.ntp)}` : `Clock is unsynchronized. ${n2ip(d.ntp)} does not answer.`,
  snmp: (d: Device) => `Location: ${d.snmpLoc ?? 'not set'}\nContact: ${d.snmpContact ?? 'not set'}\n` + (d.snmp?.map(c => `Community ${c.name}: ${c.rw ? 'read-write' : 'read-only'}${c.acl ? ', access list ' + c.acl : ''}`).join('\n') || 'No communities.'),
  lldp: (n: Net, d: Device) => { if (!d.lldp) return '% LLDP is not enabled.'; const r = d.ifs.filter(i => n.isPhys(i) && n.up(d, i)).map(i => [i, n.peer(d.id, i.name)!] as const).filter(([, p]) => p[0].lldp); return r.length ? pad('Device ID', 18) + pad('Local Intf', 13) + 'Port ID\n' + r.map(([i, p]) => pad(p[0].host, 18) + pad(short(i.name), 13) + short(p[1].name)).join('\n') : 'No LLDP neighbors.' },
  cdpd: (n: Net, d: Device) => { const r = d.ifs.filter(i => n.isPhys(i) && n.up(d, i) && !i.noCdp && !d.noCdp).map(i => [i, n.peer(d.id, i.name)!] as const).filter(([, p]) => ['router', 'switch', 'l3switch', 'firewall'].includes(p[0].kind) && !p[0].noCdp && !p[1].noCdp); return r.map(([i, p]) => { const ip = (p[1].ip !== undefined ? p[1] : p[0].ifs.find(x => x.ip !== undefined))?.ip; return `Device ID: ${p[0].host}\n  Platform: ${p[0].kind}\n  Interface: ${i.name}, port ID (outgoing port): ${p[1].name}\n  IP address: ${ip === undefined ? 'none' : n2ip(ip)}` }).join('\n-------------------------\n') || 'No neighbors found.' },
  ipif: (n: Net, d: Device, i: Iface) => `${i.name} is ${state(n, d, i)}\n  Internet address is ${i.ip === undefined ? 'not set' : `${n2ip(i.ip)}/${i.len}`}\n  Outgoing access list is ${i.aclOut ?? 'not set'}\n  Inbound access list is ${i.aclIn ?? 'not set'}\n  Helper address is ${i.helper?.map(n2ip).join(', ') || 'not set'}\n  NAT: ${i.nat ?? 'not set'}`,
  v6brief: (n: Net, d: Device) => d.ifs.filter(i => n.has6(i) || n.isPhys(i)).map(i => `${pad(i.name, 24)}[${state(n, d, i)}/${n.up(d, i) ? 'up' : 'down'}]\n` + (n.has6(i) ? [n.linkLocal(i), ...n.addrs6(d, i).map(x => x.a)].map(x => '    ' + fmt6(x)).join('\n') : '    unassigned')).join('\n'),
  route6: (n: Net, d: Device) => `IPv6 routing is ${d.v6routing ? 'on' : 'off'}\nCodes: C connected, S static, O OSPF, OI OSPF inter area\n` + (n.routes6(d).map(x => pad(x.code, 4) + `${fmt6(x.net)}/${x.len} [${x.ad}/${x.metric}]\n      via ${x.via ? fmt6(x.via) + ', ' : ''}${x.ifc}`).join('\n') || 'No routes.'),
  ospf6: (n: Net, d: Device) => { if (!d.ospf3) return '% OSPFv3 is not configured.'; if (!n.rid3(d)) return '% OSPFv3 has no router ID. Set one with "router-id".'; const b = n.nbrs6(d); return b.length ? pad('Neighbor ID', 17) + pad('State', 8) + pad('Area', 6) + 'Interface\n' + b.map(x => pad(n2ip(x.rid), 17) + pad('FULL', 8) + pad(x.area, 6) + x.ifc).join('\n') : 'No OSPFv3 neighbors.' },
  wifi: (n: Net, d: Device) => (d.ssids?.map(x => `SSID ${x.name}: VLAN ${x.vlan ?? 1}, ${x.key ? 'WPA2 personal' : 'open, no encryption'}`).join('\n') || 'No SSIDs. Any laptop can connect without a password.') + '\n' + d.ifs.filter(i => i.name.startsWith('Wlan') && n.linkAt(d.id, i.name)).map(i => { const p = n.peer(d.id, i.name)!; return `Client ${p[0].host}: ${n.up(d, i) ? 'associated' : 'not associated, ' + n.lineFault(d, i)}` }).join('\n'),
  acl: (d: Device) => Object.entries(d.acls).map(([k, l]) => `${l.type === 'standard' ? 'Standard' : 'Extended'} IP access list ${k}\n` + l.rules.map(r => `    ${r.seq} ${ruleText(r, l.type === 'standard')}${r.hits ? ` (${r.hits} matches)` : ''}`).join('\n')).join('\n') || 'No access lists.',
  nat: (d: Device) => { const r = [...d.natStatic.map(s => pad(s.proto ?? '---', 6) + pad(n2ip(s.ig) + (s.gp ? ':' + s.gp : ''), 24) + n2ip(s.il) + (s.lp ? ':' + s.lp : '') + '  (static)'), ...d.xlate.map(x => pad(x.proto, 6) + pad(`${n2ip(x.ig)}:${x.gp}`, 24) + `${n2ip(x.il)}:${x.lp}`)]; return r.length ? pad('Pro', 6) + pad('Inside global', 24) + 'Inside local\n' + r.join('\n') : 'No translations yet.' },
  dhcp: (d: Device) => d.leases.length ? pad('IP address', 17) + pad('Hardware address', 18) + 'Pool\n' + d.leases.map(l => pad(n2ip(l.ip), 17) + pad(l.mac, 18) + l.pool).join('\n') : 'No leases.',
  snoop: (d: Device) => `DHCP snooping is ${d.snoop.on ? 'enabled' : 'disabled'}\nVLANs: ${ranges(d.snoop.vlans) || 'none'}\nTrusted ports: ${d.ifs.filter(i => i.snoopTrust).map(i => short(i.name)).join(', ') || 'none'}`,
  binds: (d: Device) => d.snoop.binds.length ? pad('MacAddress', 18) + pad('IpAddress', 17) + pad('VLAN', 6) + 'Interface\n' + d.snoop.binds.map(b => pad(b.mac, 18) + pad(n2ip(b.ip), 17) + pad(b.vlan, 6) + short(b.ifc)).join('\n') : 'The binding table is empty.',
  dai: (d: Device) => `ARP inspection VLANs: ${ranges(d.dai) || 'none'}\nTrusted ports: ${d.ifs.filter(i => i.daiTrust).map(i => short(i.name)).join(', ') || 'none'}`,
  psec: (d: Device) => { const p = d.ifs.filter(i => i.psec?.on); return p.length ? pad('Port', 9) + pad('Max', 5) + pad('Current', 9) + pad('Violations', 12) + 'Action\n' + p.map(i => pad(short(i.name), 9) + pad(i.psec!.max, 5) + pad(i.psec!.macs.length, 9) + pad(i.psec!.count, 12) + i.psec!.violation).join('\n') : 'Port security is not enabled on any port.' },
  arp: (d: Device) => Object.keys(d.arp).length ? pad('Address', 17) + 'Hardware Addr\n' + Object.entries(d.arp).map(([a, m]) => pad(n2ip(+a), 17) + m).join('\n') : 'The ARP table is empty.',
  cdp: (n: Net, d: Device) => { const r = d.ifs.filter(i => n.isPhys(i) && n.up(d, i)).map(i => [i, n.peer(d.id, i.name)!] as const).filter(([i, p]) => ['router', 'switch', 'l3switch', 'firewall', 'ap'].includes(p[0].kind) && !d.noCdp && !p[0].noCdp && !i.noCdp && !p[1].noCdp); return r.length ? pad('Device ID', 18) + pad('Local Port', 13) + pad('Platform', 12) + 'Remote Port\n' + r.map(([i, p]) => pad(p[0].host, 18) + pad(short(i.name), 13) + pad(p[0].kind, 12) + short(p[1].name)).join('\n') : 'No neighbors found.' },
  log: (d: Device) => d.logs.join('\n') || 'The log is empty.',
  policy: (d: Device) => (d.policies.length ? [...d.policies].sort((a, b) => a.seq - b.seq).map(p => `${pad(p.seq, 6)}${p.from} to ${p.to}: ${ruleText(p)}  (${p.hits} hits)`).join('\n') + '\n' : '') + 'default  any to any: deny',
  zones: (d: Device) => d.zones.map(z => `${pad(z, 14)}${d.ifs.filter(i => i.zone === z).map(i => short(i.name)).join(', ') || 'no interfaces'}`).join('\n') || 'No zones.',
  sessions: (d: Device) => d.sessions.join('\n') || 'No sessions.',
  ssh: (d: Device) => d.rsa ? `SSH enabled, version ${d.sshv2 ? '2.0' : '1.99'}\nRSA key size: ${d.rsa} bits` : 'SSH disabled. Generate an RSA key to enable it.',
}

export const HOST_HELP = `ipconfig [/all | /renew]        show or renew the IP address
ip <address>/<length> [gateway]  set a static address
dns <address>                    set the DNS server
ping <address or name>           test reachability
tracert <address or name>        list each router on the way
arp -a                           show the ARP table
nslookup <name>                  look up a name
ip6 <address>/<length> [gateway]  set a static IPv6 address
ip6 auto                         take an IPv6 address from the router
wifi join <network> [password]   join a Wi-Fi network
snmpget <community> <address>    read a device over SNMP
snmpset <community> <address>    try to change a device over SNMP
connect <address> <port>         open a TCP connection
ssh <address> / telnet <address> try a remote login`
export function hostRun(n: Net, d: Device, line: string): string {
  const [c, ...a] = line.trim().split(/\s+/), i = d.ifs[0], cmd = c.toLowerCase()
  type Tg = { a?: number | string; e?: string }
  const target = (s?: string): Tg => { if (!s) return { e: 'Give an address or a name.' }; const h = parse6(s); if (h) return { a: h }; const x = ip2n(s); if (x >= 0) return { a: x }; const r = n.nslookup(d.id, s); return r.ip !== undefined ? { a: r.ip } : { e: `Could not find ${s}. ${r.why}` } }
  const conf6 = () => n.has6(i) ? `\n  IPv6 link-local  . : ${fmt6(n.linkLocal(i))}${n.addrs6(d, i).map(x => `\n  IPv6 address . . . : ${fmt6(x.a)}/${x.len}`).join('')}${d.gw6 || n.auto6(d, i) ? `\n  IPv6 gateway . . . : ${fmt6(d.gw6 ?? n.auto6(d, i)!.gw)}` : ''}` : ''
  const conf = () => `  IPv4 address . . . : ${i.ip === undefined ? 'none' : n2ip(i.ip)}\n  Subnet mask  . . . : ${i.ip === undefined ? '' : n2ip(len2mask(i.len!))}\n  Default gateway  . : ${d.gw === undefined ? '' : n2ip(d.gw)}` + conf6()
  switch (cmd) {
    case '?': case 'help': return HOST_HELP
    case 'ipconfig': case 'ifconfig': {
      if (a[0] === '/renew') { const r = n.renew(d.id); return r ? r + '\n' + conf() : conf() }
      return conf() + (a[0] === '/all' ? `\n  Physical address . : ${i.mac}\n  DHCP enabled . . . : ${i.dhcp ? 'yes' : 'no'}\n  DNS server . . . . : ${d.dns === undefined ? '' : n2ip(d.dns)}\n  Link . . . . . . . : ${n.up(d, i) ? 'connected' : 'disconnected'}` : '')
    }
    case 'ip': {
      const m = /^([\d.]+)\/(\d{1,2})$/.exec(a[0] ?? ''), g = a[1] ? ip2n(a[1]) : 0
      if (!m || ip2n(m[1]) < 0 || +m[2] > 32 || g < 0) return 'Usage: ip 192.168.1.10/24 192.168.1.1'
      n.setIp(d.id, a[0], a[1]); return conf()
    }
    case 'dns': { const x = ip2n(a[0] ?? ''); if (x < 0) return 'Usage: dns 192.168.1.53'; d.dns = x; n.touch(); return `DNS server set to ${a[0]}` }
    case 'ping': { const t = target(a[0]); return t.e ?? pingText(n, d, t.a!) }
    case 'tracert': case 'traceroute': { const t = target(a[0]); return t.e ?? traceText(n, d, t.a!) }
    case 'arp': return show.arp(d)
    case 'nslookup': { if (!a[0]) return 'Give a name to look up.'; const r = n.nslookup(d.id, a[0]); return r.ip === undefined ? r.why : `${a[0]} is ${n2ip(r.ip)}` }
    case 'connect': case 'ssh': case 'telnet': {
      const t = target(a[0]), port = cmd === 'ssh' ? 22 : cmd === 'telnet' ? 23 : +a[1]
      if (t.e) return t.e; const T = t.a!; if (!(port > 0 && port < 65536)) return 'Usage: connect 10.0.0.10 443'
      const r = n.exchange(d.id, T, 'tcp', port); return r.ok ? `Connected to ${show4(T)} on port ${port}.` : `Connection failed.\n${r.reason}`
    }
    case 'ip6': case 'ipv6': { if (a[0] === 'auto') { i.v6auto = true; delete i.v6; delete d.gw6; n.touch(); const x = n.auto6(d, i); return x ? `Address ${fmt6(x.a)}/64, gateway ${fmt6(x.gw)}` : 'No router advertised a prefix yet. The computer has only a link-local address.' }
      const x = cidr6(a[0] ?? ''), g = a[1] ? parse6(a[1]) : undefined; if (!x || g === null) return 'Usage: ip6 2001:db8:1::10/64 2001:db8:1::1'; i.v6 = [x]; i.v6auto = false; d.gw6 = g; n.touch(); return `IPv6 address set to ${fmt6(x.a)}/${x.len}` }
    case 'wifi': { if (a[0] !== 'join' || !a[1]) return 'Usage: wifi join NETWORK password'; const l = n.linkAt(d.id, i.name); if (!l?.wifi) return 'This computer is not near an access point. Connect it to one first.'; i.ssid = a[1]; i.key = a.slice(2).join(' ') || undefined; n.touch(); return n.up(d, i) ? `Joined ${a[1]}.` : `Connection failed: ${n.lineFault(d, i)}` }
    case 'snmpget': case 'snmpset': { const x = ip2n(a[1] ?? ''); if (x < 0) return `Usage: ${cmd} community 192.168.1.1`; const w = n.snmp(d.id, x, a[0], cmd === 'snmpset'); if (w) return w; const e = n.devices.find(v => n.owns(v, x))!; return cmd === 'snmpset' ? 'Accepted: this community can change the device.' : `sysName: ${e.host}\nsysLocation: ${e.snmpLoc ?? ''}\nsysContact: ${e.snmpContact ?? ''}` }
    default: return `"${c}" is not a command on this device. Type ? for the list.`
  }
}
export const show4 = (t: number | string) => typeof t === 'string' ? fmt6(t) : n2ip(t)
export const pingText = (n: Net, d: Device, t: number | string) => { const r = n.exchange(d.id, t); return r.ok ? `Reply from ${show4(t)}: 5 of 5 received` : `Request timed out: 0 of 5 received\n${r.reason}` }
export function traceText(n: Net, d: Device, t: number | string) {
  const o: string[] = []
  for (let ttl = 1; ttl <= 16; ttl++) {
    const r = n.exchange(d.id, t, 'icmp', 0, ttl)
    if (r.fwd.at6 !== undefined) { o.push(`${String(ttl).padStart(3)}  ${fmt6(r.fwd.at6)}`); continue }
    if (r.fwd.at !== undefined) { o.push(`${String(ttl).padStart(3)}  ${n2ip(r.fwd.at)}`); continue }
    o.push(r.ok ? `${String(ttl).padStart(3)}  ${show4(t)}\nTrace complete.` : `${String(ttl).padStart(3)}  *  no reply\n${r.reason}`); break
  }
  return o.join('\n')
}
export { SERVICE_PORTS }
