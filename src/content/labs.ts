import type { Lab } from './build'
import { Net } from '../engine/net'
import { ip2n } from '../engine/ip'

const V = (n: Net, d: string, v: number) => n.dev(d).vlans[v]
const I = (n: Net, d: string, p: number | string) => n.ifc(n.dev(d), typeof p === 'number' ? 'GigabitEthernet0/' + p : p)!
const full = (n: Net, d: string, k: number) => n.neighbors(n.dev(d)).length >= k

export const LABS: Lab[] = [
  // ---------------- Switching ----------------
  {
    id: 'first-ping', title: 'Give two computers an address', topic: 'Switching', level: 'Beginner', mins: 5,
    situation: 'A repair shop has two computers plugged into one switch. The cables are fine, but neither computer has an address, so they cannot share files.',
    concept: ['An IP address has two parts: the network it belongs to and the host on that network. The number after the slash says how many bits belong to the network. With /24, the first three numbers are the network.', 'Two hosts on the same network talk directly through a switch. No router is needed, so no gateway is needed either.', 'Before the first packet, the sender broadcasts an ARP request asking who owns the address. The reply carries the MAC address the switch uses to deliver the frame.'],
    steps: [{ do: 'Open PC1 and set its address.', hint: 'ip 192.168.1.11/24' }, { do: 'Open PC2 and give it a different address on the same network.', hint: 'ip 192.168.1.12/24' }, { do: 'Ping PC1 from PC2, then look at the ARP table.', hint: 'ping 192.168.1.11\narp -a' }],
    objectives: [
      { text: 'PC1 uses 192.168.1.11/24.', check: n => I(n, 'PC1', 'Eth0').ip === ip2n('192.168.1.11') && I(n, 'PC1', 'Eth0').len === 24, fail: 'Check the address and prefix length with ipconfig on PC1.' },
      { text: 'PC2 uses 192.168.1.12/24.', check: n => I(n, 'PC2', 'Eth0').ip === ip2n('192.168.1.12') && I(n, 'PC2', 'Eth0').len === 24, fail: 'Check the address and prefix length with ipconfig on PC2.' },
      { text: 'The two computers can ping each other.', check: n => n.ping('PC1', 'PC2'), fail: 'Both addresses must be on the same network.' }],
    build: b => b.add('switch', 'SW1', 500, 170).add('pc', 'PC1', 330, 400).add('pc', 'PC2', 670, 400).link('PC1', 'SW1:1').link('PC2', 'SW1:2'),
    solution: { PC1: 'ip 192.168.1.11/24', PC2: 'ip 192.168.1.12/24' },
  },
  {
    id: 'create-vlans', title: 'Create and name VLANs', topic: 'Switching', level: 'Beginner', mins: 8,
    situation: 'A new switch will serve the workshop and the front desk of a bike hire company. Create a VLAN for each team before the desks are cabled.',
    concept: ['A VLAN splits one switch into separate networks. A broadcast in one VLAN never reaches another.', 'The number is what switches use. The name is for people: it appears in show vlan brief and saves the next engineer from guessing.'],
    steps: [{ do: 'Enter configuration mode on SW1.', hint: 'enable\nconfigure terminal' }, { do: 'Create VLAN 10 and name it WORKSHOP.', hint: 'vlan 10\nname WORKSHOP' }, { do: 'Create VLAN 20 and name it FRONTDESK.', hint: 'vlan 20\nname FRONTDESK' }, { do: 'Check the result.', hint: 'end\nshow vlan brief' }],
    objectives: [
      { text: 'VLAN 10 exists and is named WORKSHOP.', check: n => V(n, 'SW1', 10) === 'WORKSHOP', fail: 'Names are case sensitive. Look at show vlan brief.' },
      { text: 'VLAN 20 exists and is named FRONTDESK.', check: n => V(n, 'SW1', 20) === 'FRONTDESK', fail: 'Names are case sensitive. Look at show vlan brief.' }],
    build: b => b.add('switch', 'SW1', 500, 260),
    solution: { SW1: 'vlan 10\nname WORKSHOP\nvlan 20\nname FRONTDESK' },
  },
  {
    id: 'access-ports', title: 'Put computers in the right VLAN', topic: 'Switching', level: 'Beginner', mins: 10,
    situation: 'The bike hire desks are now cabled. PC1 and PC2 belong to the workshop on VLAN 10. PC3 works at the front desk on VLAN 20. Right now everyone is in VLAN 1.',
    concept: ['An access port belongs to exactly one VLAN. The computer knows nothing about it: the switch adds the VLAN when a frame arrives and removes it when the frame leaves.', 'All three computers here have addresses on the same IP network. Once the ports are separated, PC3 cannot reach the others at all, because its ARP broadcast stays inside VLAN 20.'],
    steps: [{ do: 'Select the two workshop ports and make them access ports in VLAN 10.', hint: 'interface range gi0/1 - 2\nswitchport mode access\nswitchport access vlan 10' }, { do: 'Do the same for port 3 with VLAN 20.', hint: 'interface gi0/3\nswitchport mode access\nswitchport access vlan 20' }, { do: 'Check the ports, then ping from PC1 to 10.0.0.2 and 10.0.0.3.', hint: 'show vlan brief' }],
    objectives: [
      { text: 'PC1 can reach PC2.', check: n => n.ping('PC1', 'PC2'), fail: 'Both workshop ports need the same access VLAN.' },
      { text: 'PC3 is in VLAN 20.', check: n => I(n, 'SW1', 3).vlan === 20 && n.up(n.dev('SW1'), I(n, 'SW1', 3)), fail: 'Set the access VLAN on port 3 and leave the port on.' },
      { text: 'PC1 cannot reach PC3.', check: n => n.ping('PC1', 'PC2') && !n.ping('PC1', 'PC3'), fail: 'PC3 must be separated from the workshop, and the workshop must still work.' }],
    build: b => b.add('switch', 'SW1', 500, 150).add('pc', 'PC1', 280, 400).add('pc', 'PC2', 500, 420).add('pc', 'PC3', 720, 400).link('PC1', 'SW1:1').link('PC2', 'SW1:2').link('PC3', 'SW1:3').ip('PC1', '10.0.0.1/24').ip('PC2', '10.0.0.2/24').ip('PC3', '10.0.0.3/24').cli('SW1', 'vlan 10\nname WORKSHOP\nvlan 20\nname FRONTDESK'),
    solution: { SW1: 'interface range gi0/1 - 2\nswitchport mode access\nswitchport access vlan 10\ninterface gi0/3\nswitchport access vlan 20' },
  },
  {
    id: 'trunk', title: 'Carry VLANs between two switches', topic: 'Switching', level: 'Beginner', mins: 12,
    situation: 'A library has a switch on each floor. Staff use VLAN 10 and public computers use VLAN 20 on both floors. One cable joins the switches, but it only carries VLAN 1.',
    concept: ['A trunk carries many VLANs over one link by adding a tag to each frame. The tag holds the VLAN number, so the far switch knows where the frame belongs.', 'One VLAN, the native VLAN, crosses without a tag. Both ends must agree on which one it is.', 'A VLAN must exist on both switches. A tagged frame for an unknown VLAN is dropped.'],
    steps: [{ do: 'Turn port 24 into a trunk on SW1.', hint: 'interface gi0/24\nswitchport mode trunk' }, { do: 'Do the same on SW2.', hint: 'interface gi0/24\nswitchport mode trunk' }, { do: 'Check the trunk on both switches.', hint: 'show interfaces trunk' }],
    objectives: [
      { text: 'Staff on both floors can reach each other.', check: n => n.ping('STAFF1', 'STAFF2'), fail: 'VLAN 10 is not crossing the link. Both ends must be trunks.' },
      { text: 'Public computers on both floors can reach each other.', check: n => n.ping('PUBLIC1', 'PUBLIC2'), fail: 'VLAN 20 is not crossing the link. Both ends must be trunks.' },
      { text: 'Staff and public computers stay separate.', check: n => n.ping('STAFF1', 'STAFF2') && !n.ping('STAFF1', 'PUBLIC2'), fail: 'Staff and public traffic must not mix.' }],
    build: b => { b.add('switch', 'SW1', 320, 190, 0).add('switch', 'SW2', 680, 190, 1).add('pc', 'STAFF1', 220, 420, 0).add('pc', 'PUBLIC1', 400, 420, 0).add('pc', 'STAFF2', 600, 420, 1).add('pc', 'PUBLIC2', 780, 420, 1).link('SW1:24', 'SW2:24').link('STAFF1', 'SW1:1').link('PUBLIC1', 'SW1:2').link('STAFF2', 'SW2:1').link('PUBLIC2', 'SW2:2').ip('STAFF1', '10.0.10.1/24').ip('STAFF2', '10.0.10.2/24').ip('PUBLIC1', '10.0.10.3/24').ip('PUBLIC2', '10.0.10.4/24'); for (const s of ['SW1', 'SW2']) b.cli(s, 'vlan 10\nname STAFF\nvlan 20\nname PUBLIC\ninterface gi0/1\nswitchport access vlan 10\ninterface gi0/2\nswitchport access vlan 20') },
    solution: { SW1: 'interface gi0/24\nswitchport mode trunk', SW2: 'interface gi0/24\nswitchport mode trunk' },
  },
  {
    id: 'stp-root', title: 'Choose the spanning tree root', topic: 'Switching', level: 'Intermediate', mins: 12,
    situation: 'Three switches are cabled in a triangle so that one broken cable cannot split the network. Spanning tree elected an old closet switch, ACCESS1, as the root. Make CORE the root and ACCESS2 the backup for VLAN 1.',
    concept: ['A loop of switches would circulate broadcasts forever. Spanning tree prevents that by blocking just enough ports to leave one path.', 'Everything is measured from the root bridge, the switch with the lowest bridge ID. The ID is the priority, then the MAC address. With default priorities, the lowest MAC wins, which is often the oldest switch.', 'Put the root in the middle of the network, where most traffic already goes. Set a second-best priority on the switch that should take over.'],
    steps: [{ do: 'See who the root is now.', hint: 'show spanning-tree vlan 1' }, { do: 'Lower the priority on CORE.', hint: 'spanning-tree vlan 1 priority 4096' }, { do: 'Give ACCESS2 the next lowest priority.', hint: 'spanning-tree vlan 1 priority 8192' }, { do: 'Unplug a cable in the topology and watch the blocked port take over. Then plug it back in.', hint: 'show spanning-tree vlan 1' }],
    objectives: [
      { text: 'CORE is the root for VLAN 1.', check: n => n.stp(1).root.id === 'CORE', fail: 'CORE needs the lowest priority of the three.' },
      { text: 'ACCESS2 takes over if CORE fails.', check: n => { n.remove('CORE'); return n.stp(1).root.id === 'ACCESS2' }, fail: 'ACCESS2 needs the second-lowest priority.' },
      { text: 'The triangle is intact, with one port blocked.', check: n => n.links.filter(l => l.a.length > 3 && l.b.length > 3).length >= 3 && n.stp(1).blocked.size === 1, fail: 'All three switch links must be connected.' },
      { text: 'PC1 can reach PC2.', check: n => n.ping('PC1', 'PC2'), fail: 'Check the cables to the computers.' }],
    build: b => b.add('switch', 'ACCESS1', 260, 330).add('switch', 'CORE', 500, 130).add('switch', 'ACCESS2', 740, 330).add('pc', 'PC1', 260, 500).add('pc', 'PC2', 740, 500).link('CORE:1', 'ACCESS1:23').link('CORE:2', 'ACCESS2:23').link('ACCESS1:24', 'ACCESS2:24').link('PC1', 'ACCESS1:1').link('PC2', 'ACCESS2:1').ip('PC1', '10.0.0.1/24').ip('PC2', '10.0.0.2/24'),
    solution: { CORE: 'spanning-tree vlan 1 priority 4096', ACCESS2: 'spanning-tree vlan 1 priority 8192' },
  },
  {
    id: 'etherchannel', title: 'Bundle two links with LACP', topic: 'Switching', level: 'Intermediate', mins: 12,
    situation: 'A video studio joined two switches with two cables to double the bandwidth. Spanning tree blocks one of them, so half the capacity sits idle. Bundle both cables into one logical link.',
    concept: ['EtherChannel makes several cables act as one link. Spanning tree sees a single port, so nothing is blocked, and one failed cable only reduces capacity.', 'LACP negotiates the bundle. Active sends requests and passive only answers. Active with active works, active with passive works, but passive with passive never starts.', 'Mode on skips negotiation. It does not work with LACP at the other end.'],
    steps: [{ do: 'Put ports 23 and 24 on SW1 into channel group 1 with LACP.', hint: 'interface range gi0/23 - 24\nchannel-group 1 mode active' }, { do: 'Do the same on SW2.', hint: 'interface range gi0/23 - 24\nchannel-group 1 mode active' }, { do: 'Look for the flag P next to both ports.', hint: 'show etherchannel summary' }],
    objectives: [
      { text: 'Ports 23 and 24 are bundled on both switches with LACP.', check: n => ['SW1', 'SW2'].every(d => [23, 24].every(p => n.bundled(n.dev(d), I(n, d, p)) && ['active', 'passive'].includes(I(n, d, p).channel!.mode))), fail: 'Look at show etherchannel summary. At least one side must be active.' },
      { text: 'No port is blocked.', check: n => n.stp(1).blocked.size === 0, fail: 'A port is still blocked, so the links are not one bundle.' },
      { text: 'EDIT1 still reaches EDIT2 with one cable unplugged.', check: n => { const l = n.linkAt('SW1', 'GigabitEthernet0/23'); if (!l || !n.linkAt('SW1', 'GigabitEthernet0/24')) return false; n.unlink(l.id); return n.ping('EDIT1', 'EDIT2') }, fail: 'Keep both cables connected. Traffic must survive losing one.' }],
    build: b => b.add('switch', 'SW1', 320, 200).add('switch', 'SW2', 680, 200).add('pc', 'EDIT1', 320, 420).add('pc', 'EDIT2', 680, 420).link('SW1:23', 'SW2:23').link('SW1:24', 'SW2:24').link('EDIT1', 'SW1:1').link('EDIT2', 'SW2:1').ip('EDIT1', '10.0.0.1/24').ip('EDIT2', '10.0.0.2/24'),
    solution: { SW1: 'interface range gi0/23 - 24\nchannel-group 1 mode active', SW2: 'interface range gi0/23 - 24\nchannel-group 1 mode passive' },
  },
  {
    id: 'switch-mgmt', title: 'Give a switch a management address', topic: 'Switching', level: 'Beginner', mins: 8,
    situation: 'You manage a school network from the office, one router away from the classroom switch. The switch has no address, so every change means a walk down the corridor.',
    concept: ['A layer 2 switch forwards frames without an IP address. It needs one only so that you can reach the switch itself.', 'The address goes on a VLAN interface, not on a physical port. The switch also needs a default gateway to answer you when you are on another network.'],
    steps: [{ do: 'Put an address on interface VLAN 1 of SW1.', hint: 'interface vlan 1\nip address 10.0.1.2 255.255.255.0\nno shutdown' }, { do: 'Set the default gateway.', hint: 'ip default-gateway 10.0.1.1' }, { do: 'Ping 10.0.1.2 from ADMIN.', hint: 'ping 10.0.1.2' }],
    objectives: [
      { text: 'SW1 answers on 10.0.1.2.', check: n => n.dev('SW1').ifs.some(i => i.name === 'Vlan1' && i.ip === ip2n('10.0.1.2') && n.up(n.dev('SW1'), i)), fail: 'Interface VLAN 1 needs the address and must be up.' },
      { text: 'ADMIN can ping the switch from the office network.', check: n => n.ping('ADMIN', '10.0.1.2'), fail: 'The switch receives the ping but needs a gateway to reply.' }],
    build: b => b.add('router', 'R1', 500, 150).add('switch', 'SW1', 740, 260).add('pc', 'ADMIN', 230, 260).add('pc', 'CLASS1', 740, 440).link('ADMIN', 'R1:0').link('R1:1', 'SW1:24').link('CLASS1', 'SW1:1').ip('ADMIN', '10.0.0.10/24', '10.0.0.1').ip('CLASS1', '10.0.1.10/24', '10.0.1.1').cli('R1', 'interface gi0/0\nip address 10.0.0.1 255.255.255.0\nno shutdown\ninterface gi0/1\nip address 10.0.1.1 255.255.255.0\nno shutdown'),
    solution: { SW1: 'interface vlan 1\nip address 10.0.1.2 255.255.255.0\nno shutdown\nip default-gateway 10.0.1.1' },
  },
  // ---------------- Routing ----------------
  {
    id: 'router-interfaces', title: 'Connect two networks with a router', topic: 'Routing', level: 'Beginner', mins: 10,
    situation: 'A bakery has a shop network and an office network. A router sits between them, straight out of the box. The computers are already set to use it as their gateway.',
    concept: ['A router joins networks. Each of its interfaces needs an address on the network it connects to, and hosts use that address as their gateway.', 'Router interfaces start turned off. The command no shutdown turns one on.', 'As soon as an interface is up with an address, its network appears in the routing table as a connected route, marked C.'],
    steps: [{ do: 'Set up the shop side.', hint: 'interface gi0/0\nip address 192.168.10.1 255.255.255.0\nno shutdown' }, { do: 'Set up the office side.', hint: 'interface gi0/1\nip address 192.168.20.1 255.255.255.0\nno shutdown' }, { do: 'Check both interfaces and the routing table.', hint: 'show ip interface brief\nshow ip route' }],
    objectives: [
      { text: 'SHOP can ping its gateway, 192.168.10.1.', check: n => n.ping('SHOP', '192.168.10.1'), fail: 'Gi0/0 needs the address and must be turned on.' },
      { text: 'OFFICE can ping its gateway, 192.168.20.1.', check: n => n.ping('OFFICE', '192.168.20.1'), fail: 'Gi0/1 needs the address and must be turned on.' },
      { text: 'SHOP can ping OFFICE.', check: n => n.ping('SHOP', 'OFFICE'), fail: 'Both router interfaces must be up.' }],
    build: b => b.add('router', 'R1', 500, 150).add('switch', 'SW1', 300, 270).add('switch', 'SW2', 700, 270).add('pc', 'SHOP', 300, 440).add('pc', 'OFFICE', 700, 440).link('R1:0', 'SW1:24').link('R1:1', 'SW2:24').link('SHOP', 'SW1:1').link('OFFICE', 'SW2:1').ip('SHOP', '192.168.10.10/24', '192.168.10.1').ip('OFFICE', '192.168.20.10/24', '192.168.20.1'),
    solution: { R1: 'interface gi0/0\nip address 192.168.10.1 255.255.255.0\nno shutdown\ninterface gi0/1\nip address 192.168.20.1 255.255.255.0\nno shutdown' },
  },
  {
    id: 'static-routes', title: 'Write static routes', topic: 'Routing', level: 'Beginner', mins: 12,
    situation: 'A garden centre has two sites joined by one link. Each router knows only the networks plugged into it, so the sites cannot reach each other.',
    concept: ['A router drops a packet when no route matches its destination. A static route tells it which neighbor to use.', 'Traffic needs a way back. If only one router has a route, the request arrives and the reply is lost, which looks exactly like a failed ping.', 'When several routes match, the longest prefix wins. A /24 beats a /16, and a default route, /0, is used only when nothing else matches.'],
    steps: [{ do: 'On WEST, send traffic for 10.2.0.0/24 to EAST.', hint: 'ip route 10.2.0.0 255.255.255.0 10.255.0.2' }, { do: 'On EAST, add the return route.', hint: 'ip route 10.1.0.0 255.255.255.0 10.255.0.1' }, { do: 'Trace the path from TILL.', hint: 'tracert 10.2.0.10' }],
    objectives: [
      { text: 'WEST has a route to 10.2.0.0/24.', check: n => n.lookup(n.dev('WEST'), ip2n('10.2.0.10'))?.via === ip2n('10.255.0.2'), fail: 'The next hop is the address of EAST on the link between the sites.' },
      { text: 'EAST has a route to 10.1.0.0/24.', check: n => n.lookup(n.dev('EAST'), ip2n('10.1.0.10'))?.via === ip2n('10.255.0.1'), fail: 'Replies need a route too.' },
      { text: 'TILL can ping STOCK.', check: n => n.ping('TILL', 'STOCK'), fail: 'Test each hop with tracert to see where it stops.' }],
    build: b => b.buildings({ id: 'West', type: 'office', floors: 1 }, { id: 'East', type: 'office', floors: 1 }).add('router', 'WEST', 340, 180, 0, 'West').add('router', 'EAST', 660, 180, 0, 'East').add('pc', 'TILL', 220, 400, 0, 'West').add('pc', 'STOCK', 780, 400, 0, 'East').link('WEST:0', 'TILL').link('EAST:0', 'STOCK').link('WEST:1', 'EAST:1').ip('TILL', '10.1.0.10/24', '10.1.0.1').ip('STOCK', '10.2.0.10/24', '10.2.0.1').cli('WEST', 'interface gi0/0\nip address 10.1.0.1 255.255.255.0\nno shutdown\ninterface gi0/1\nip address 10.255.0.1 255.255.255.252\nno shutdown').cli('EAST', 'interface gi0/0\nip address 10.2.0.1 255.255.255.0\nno shutdown\ninterface gi0/1\nip address 10.255.0.2 255.255.255.252\nno shutdown'),
    solution: { WEST: 'ip route 10.2.0.0 255.255.255.0 10.255.0.2', EAST: 'ip route 10.1.0.0 255.255.255.0 10.255.0.1' },
  },
  {
    id: 'router-on-a-stick', title: 'Route between VLANs on one cable', topic: 'Routing', level: 'Intermediate', mins: 15,
    situation: 'A vet practice has reception in VLAN 10 and treatment rooms in VLAN 20. The router has one spare port, and both VLANs need a gateway.',
    concept: ['One physical router port can serve many VLANs. Each VLAN gets a subinterface with its own tag and its own address.', 'The switch port facing the router must be a trunk, or the tags are never sent.', 'The physical interface needs no address, but it must be turned on. If it is off, every subinterface is off.'],
    steps: [{ do: 'Make the switch port to the router a trunk.', hint: 'interface gi0/24\nswitchport mode trunk' }, { do: 'Turn on the router port.', hint: 'interface gi0/0\nno shutdown' }, { do: 'Create the subinterface for VLAN 10.', hint: 'interface gi0/0.10\nencapsulation dot1q 10\nip address 10.0.10.1 255.255.255.0' }, { do: 'Create the subinterface for VLAN 20.', hint: 'interface gi0/0.20\nencapsulation dot1q 20\nip address 10.0.20.1 255.255.255.0' }],
    objectives: [
      { text: 'RECEPTION can ping its gateway, 10.0.10.1.', check: n => n.ping('RECEPTION', '10.0.10.1'), fail: 'Check the trunk, the tag and the address for VLAN 10.' },
      { text: 'TREATMENT can ping its gateway, 10.0.20.1.', check: n => n.ping('TREATMENT', '10.0.20.1'), fail: 'Check the trunk, the tag and the address for VLAN 20.' },
      { text: 'RECEPTION can reach TREATMENT through the router.', check: n => n.ping('RECEPTION', 'TREATMENT') && n.crosses('RECEPTION', 'TREATMENT', 'R1'), fail: 'The two VLANs must stay separate and meet only at the router.' }],
    build: b => b.add('router', 'R1', 500, 110).add('switch', 'SW1', 500, 270).add('pc', 'RECEPTION', 330, 440).add('pc', 'TREATMENT', 670, 440).link('R1:0', 'SW1:24').link('RECEPTION', 'SW1:1').link('TREATMENT', 'SW1:2').ip('RECEPTION', '10.0.10.10/24', '10.0.10.1').ip('TREATMENT', '10.0.20.10/24', '10.0.20.1').cli('SW1', 'vlan 10\nname RECEPTION\nvlan 20\nname TREATMENT\ninterface gi0/1\nswitchport access vlan 10\ninterface gi0/2\nswitchport access vlan 20'),
    solution: { SW1: 'interface gi0/24\nswitchport mode trunk', R1: 'interface gi0/0\nno shutdown\ninterface gi0/0.10\nencapsulation dot1q 10\nip address 10.0.10.1 255.255.255.0\ninterface gi0/0.20\nencapsulation dot1q 20\nip address 10.0.20.1 255.255.255.0' },
  },
  {
    id: 'svi-routing', title: 'Route between VLANs on a switch', topic: 'Routing', level: 'Intermediate', mins: 12,
    situation: 'The vet practice grew, and all traffic between rooms now crosses one router cable. Move the routing into the new layer 3 switch.',
    concept: ['A layer 3 switch can hold an address in each VLAN on a virtual interface and route between them internally. No traffic leaves the box.', 'Routing is off by default. Without ip routing, the switch owns the gateway addresses but does not forward between them.'],
    steps: [{ do: 'Turn on routing.', hint: 'ip routing' }, { do: 'Create the gateway for VLAN 10.', hint: 'interface vlan 10\nip address 10.0.10.1 255.255.255.0\nno shutdown' }, { do: 'Create the gateway for VLAN 20.', hint: 'interface vlan 20\nip address 10.0.20.1 255.255.255.0\nno shutdown' }, { do: 'Check the routing table.', hint: 'show ip route' }],
    objectives: [
      { text: 'Both gateways answer.', check: n => n.ping('RECEPTION', '10.0.10.1') && n.ping('TREATMENT', '10.0.20.1'), fail: 'Each VLAN interface needs its address.' },
      { text: 'RECEPTION can reach TREATMENT.', check: n => n.ping('RECEPTION', 'TREATMENT'), fail: 'If both gateways answer but this fails, routing is still off.' }],
    build: b => b.add('l3switch', 'CORE', 500, 180).add('pc', 'RECEPTION', 330, 400).add('pc', 'TREATMENT', 670, 400).link('RECEPTION', 'CORE:1').link('TREATMENT', 'CORE:2').ip('RECEPTION', '10.0.10.10/24', '10.0.10.1').ip('TREATMENT', '10.0.20.10/24', '10.0.20.1').cli('CORE', 'vlan 10\nname RECEPTION\nvlan 20\nname TREATMENT\ninterface gi0/1\nswitchport access vlan 10\ninterface gi0/2\nswitchport access vlan 20'),
    solution: { CORE: 'ip routing\ninterface vlan 10\nip address 10.0.10.1 255.255.255.0\ninterface vlan 20\nip address 10.0.20.1 255.255.255.0' },
  },
  {
    id: 'ospf-single', title: 'Let routers learn routes with OSPF', topic: 'Routing', level: 'Intermediate', mins: 15,
    situation: 'A bus company has three depots joined in a ring. Static routes break whenever a link goes down. Run OSPF so that the routers find another way on their own.',
    concept: ['OSPF routers introduce themselves on each link, become neighbors, and share a map of the network. Each router works out the best path from that map.', 'The network command does not advertise a network directly. It selects which interfaces run OSPF, using a wildcard mask, where 0 bits must match.', 'When a link fails, the routers update the map and recalculate. In a ring, traffic goes the other way round.'],
    steps: [{ do: 'Turn on OSPF for every interface of R1.', hint: 'router ospf 1\nnetwork 10.0.0.0 0.255.255.255 area 0' }, { do: 'Do the same on R2 and R3.', hint: 'router ospf 1\nnetwork 10.0.0.0 0.255.255.255 area 0' }, { do: 'Check the neighbors and routes.', hint: 'show ip ospf neighbor\nshow ip route' }, { do: 'Unplug the cable between R1 and R2, then ping again.', hint: 'tracert 10.2.0.10' }],
    objectives: [
      { text: 'Every router has two OSPF neighbors.', check: n => ['R1', 'R2', 'R3'].every(r => full(n, r, 2)), fail: 'Each interface between routers must run OSPF in area 0, and every cable must be connected.' },
      { text: 'DEPOT1 can ping DEPOT2.', check: n => n.ping('DEPOT1', 'DEPOT2'), fail: 'The networks where the computers sit must run OSPF too.' },
      { text: 'Traffic reroutes when the link between R1 and R2 fails.', check: n => { const l = n.links.find(l => [l.a, l.b].sort().join() === 'R1,R2'); if (!l) return false; n.unlink(l.id); return n.ping('DEPOT1', 'DEPOT2') && n.crosses('DEPOT1', 'DEPOT2', 'R3') }, fail: 'The path through R3 must also run OSPF.' }],
    build: b => {
      b.add('router', 'R1', 300, 240).add('router', 'R2', 700, 240).add('router', 'R3', 500, 90).add('pc', 'DEPOT1', 300, 430).add('pc', 'DEPOT2', 700, 430).link('R1:1', 'R2:1').link('R1:2', 'R3:1').link('R2:2', 'R3:2').link('R1:0', 'DEPOT1').link('R2:0', 'DEPOT2').ip('DEPOT1', '10.1.0.10/24', '10.1.0.1').ip('DEPOT2', '10.2.0.10/24', '10.2.0.1')
      const up = (p: number, ip: string, m = '255.255.255.252') => `interface gi0/${p}\nip address ${ip} ${m}\nno shutdown\n`
      b.cli('R1', up(0, '10.1.0.1', '255.255.255.0') + up(1, '10.255.12.1') + up(2, '10.255.13.1')).cli('R2', up(0, '10.2.0.1', '255.255.255.0') + up(1, '10.255.12.2') + up(2, '10.255.23.1')).cli('R3', up(1, '10.255.13.2') + up(2, '10.255.23.2'))
    },
    solution: { R1: 'router ospf 1\nnetwork 10.0.0.0 0.255.255.255 area 0', R2: 'router ospf 1\nnetwork 10.0.0.0 0.255.255.255 area 0', R3: 'router ospf 1\nnetwork 10.0.0.0 0.255.255.255 area 0' },
  },
  {
    id: 'ospf-default', title: 'Share a default route with OSPF', topic: 'Routing', level: 'Intermediate', mins: 15,
    situation: 'The head office router, EDGE, has the only internet connection. BRANCH already runs OSPF with it but knows no way out. OSPF hellos are also being sent to user computers, where they do not belong.',
    concept: ['A router with a static default route can share it through OSPF with default-information originate. The other routers mark it O*E2.', 'A passive interface is still advertised, but the router sends no hellos there and forms no neighbors. Use it on every interface that faces users.'],
    steps: [{ do: 'Give EDGE a default route to the provider.', hint: 'ip route 0.0.0.0 0.0.0.0 203.0.113.1' }, { do: 'Share it through OSPF.', hint: 'router ospf 1\ndefault-information originate' }, { do: 'Make the user interface on BRANCH passive.', hint: 'router ospf 1\npassive-interface gi0/0' }],
    objectives: [
      { text: 'BRANCH learns a default route from OSPF.', check: n => n.routes(n.dev('BRANCH')).some(r => r.len === 0 && r.code.startsWith('O')), fail: 'EDGE must have a default route itself before it can share one.' },
      { text: 'Gi0/0 on BRANCH is passive.', check: n => n.dev('BRANCH').ospf!.passive.includes('GigabitEthernet0/0'), fail: 'Set passive-interface under router ospf 1.' },
      { text: 'BRANCH and EDGE are still neighbors.', check: n => full(n, 'BRANCH', 1), fail: 'The link between the routers must not be passive.' },
      { text: 'USER can ping 8.8.8.8.', check: n => n.ping('USER', '8.8.8.8'), fail: 'Follow the packet with tracert 8.8.8.8 to see where it stops.' }],
    build: b => b.internet(840, 130).add('router', 'EDGE', 620, 200).add('router', 'BRANCH', 380, 200).add('pc', 'USER', 220, 400).link('Internet:0', 'EDGE:0').link('EDGE:1', 'BRANCH:1').link('BRANCH:0', 'USER').ip('USER', '10.1.0.10/24', '10.1.0.1').cli('EDGE', 'interface gi0/0\nip address 203.0.113.2 255.255.255.252\nip nat outside\nno shutdown\ninterface gi0/1\nip address 10.255.0.1 255.255.255.252\nip nat inside\nno shutdown\naccess-list 1 permit 10.0.0.0 0.255.255.255\nip nat inside source list 1 interface gi0/0 overload\nrouter ospf 1\nnetwork 10.255.0.0 0.0.0.3 area 0').cli('BRANCH', 'interface gi0/0\nip address 10.1.0.1 255.255.255.0\nno shutdown\ninterface gi0/1\nip address 10.255.0.2 255.255.255.252\nno shutdown\nrouter ospf 1\nnetwork 10.0.0.0 0.255.255.255 area 0'),
    solution: { EDGE: 'ip route 0.0.0.0 0.0.0.0 203.0.113.1\nrouter ospf 1\ndefault-information originate', BRANCH: 'router ospf 1\npassive-interface gi0/0' },
  },
  {
    id: 'ospf-areas', title: 'Split OSPF into areas', topic: 'Routing', level: 'Advanced', mins: 15,
    situation: 'A hospital group keeps every site in one OSPF area. A new site joins through R2. Put it in area 1 so that its changes do not make every other router recalculate.',
    concept: ['Every area connects to area 0, the backbone. A router with interfaces in two areas is an area border router. It passes summaries between them instead of the full map.', 'The area belongs to an interface, not to the router. Both ends of a link must be in the same area, or the routers never become neighbors.', 'Routes from another area appear as O IA.'],
    steps: [{ do: 'On R2, put the link to R3 in area 1. Leave the link to R1 in area 0.', hint: 'router ospf 1\nnetwork 10.255.23.0 0.0.0.3 area 1' }, { do: 'On R3, put both interfaces in area 1.', hint: 'router ospf 1\nnetwork 10.0.0.0 0.255.255.255 area 1' }, { do: 'Look for O IA on R1.', hint: 'show ip route' }],
    objectives: [
      { text: 'R2 has a neighbor in area 0 and one in area 1.', check: n => { const a = n.neighbors(n.dev('R2')).map(x => x.area); return a.includes(0) && a.includes(1) }, fail: 'Check the area on both ends of each link.' },
      { text: 'R1 sees 10.3.0.0/24 as an inter-area route.', check: n => n.lookup(n.dev('R1'), ip2n('10.3.0.10'))?.code === 'O IA', fail: 'The new site network must be in area 1 on R3.' },
      { text: 'MAIN can ping NEWSITE.', check: n => n.ping('MAIN', 'NEWSITE'), fail: 'Check the neighbors first, then the routes.' }],
    build: b => b.add('router', 'R1', 280, 180).add('router', 'R2', 500, 180).add('router', 'R3', 720, 180).add('pc', 'MAIN', 280, 400).add('pc', 'NEWSITE', 720, 400).link('R1:1', 'R2:1').link('R2:2', 'R3:1').link('R1:0', 'MAIN').link('R3:0', 'NEWSITE').ip('MAIN', '10.1.0.10/24', '10.1.0.1').ip('NEWSITE', '10.3.0.10/24', '10.3.0.1').cli('R1', 'interface gi0/0\nip address 10.1.0.1 255.255.255.0\nno shutdown\ninterface gi0/1\nip address 10.255.12.1 255.255.255.252\nno shutdown\nrouter ospf 1\nnetwork 10.0.0.0 0.255.255.255 area 0').cli('R2', 'interface gi0/1\nip address 10.255.12.2 255.255.255.252\nno shutdown\ninterface gi0/2\nip address 10.255.23.1 255.255.255.252\nno shutdown\nrouter ospf 1\nnetwork 10.255.12.0 0.0.0.3 area 0').cli('R3', 'interface gi0/0\nip address 10.3.0.1 255.255.255.0\nno shutdown\ninterface gi0/1\nip address 10.255.23.2 255.255.255.252\nno shutdown'),
    solution: { R2: 'router ospf 1\nnetwork 10.255.23.0 0.0.0.3 area 1', R3: 'router ospf 1\nnetwork 10.0.0.0 0.255.255.255 area 1' },
  },
  // ---------------- Services ----------------
  {
    id: 'dhcp', title: 'Hand out addresses with DHCP', topic: 'Services', level: 'Beginner', mins: 12,
    situation: 'A co-working space has new visitors every day, and someone types an address into each laptop by hand. Let the router do it. The printer keeps 192.168.1.5, so addresses .1 to .20 must stay reserved.',
    concept: ['A DHCP client broadcasts a request. The server offers an address, a mask, a gateway and a DNS server from a pool.', 'Exclude addresses you assign by hand, or the server will eventually give one of them to a visitor.', 'An address starting with 169.254 means the client asked and nobody answered.'],
    steps: [{ do: 'Reserve the first 20 addresses.', hint: 'ip dhcp excluded-address 192.168.1.1 192.168.1.20' }, { do: 'Create the pool.', hint: 'ip dhcp pool VISITORS\nnetwork 192.168.1.0 255.255.255.0\ndefault-router 192.168.1.1\ndns-server 8.8.8.8' }, { do: 'Renew the address on a laptop.', hint: 'ipconfig /renew' }],
    objectives: [
      { text: 'LAPTOP1 and LAPTOP2 get different addresses above .20.', check: n => { const a = ['LAPTOP1', 'LAPTOP2'].map(d => I(n, d, 'Eth0').ip!); return a[0] !== a[1] && a.every(x => x > ip2n('192.168.1.20') && x < ip2n('192.168.1.255')) }, fail: 'Check the pool network and the excluded range.' },
      { text: 'Clients receive 192.168.1.1 as their gateway.', check: n => n.dev('LAPTOP1').gw === ip2n('192.168.1.1'), fail: 'Set default-router in the pool.' },
      { text: 'Clients receive a DNS server.', check: n => n.dev('LAPTOP1').dns !== undefined, fail: 'Set dns-server in the pool.' }],
    build: b => b.add('router', 'R1', 500, 110).add('switch', 'SW1', 500, 260).add('laptop', 'LAPTOP1', 320, 430).add('laptop', 'LAPTOP2', 500, 450).add('server', 'PRINTER', 680, 430).link('R1:0', 'SW1:24').link('LAPTOP1', 'SW1:1').link('LAPTOP2', 'SW1:2').link('PRINTER', 'SW1:3').ip('PRINTER', '192.168.1.5/24', '192.168.1.1').dhcp('LAPTOP1', 'LAPTOP2').cli('R1', 'interface gi0/0\nip address 192.168.1.1 255.255.255.0\nno shutdown'),
    solution: { R1: 'ip dhcp excluded-address 192.168.1.1 192.168.1.20\nip dhcp pool VISITORS\nnetwork 192.168.1.0 255.255.255.0\ndefault-router 192.168.1.1\ndns-server 8.8.8.8' },
  },
  {
    id: 'dhcp-relay', title: 'Reach a DHCP server on another network', topic: 'Services', level: 'Intermediate', mins: 10,
    situation: 'A college runs one DHCP server for every building. Students get addresses, but the new library on Gi0/1 gets none. The pool for 10.0.20.0/24 already exists on the server.',
    concept: ['A DHCP request is a broadcast, and routers do not forward broadcasts. The server never hears clients on other networks.', 'A helper address tells the router to pass the request to the server as a normal packet. The server picks the right pool from the address of the interface where the request arrived.', 'Put the helper on the interface that faces the clients, not the one that faces the server.'],
    steps: [{ do: 'Add the helper to the library interface.', hint: 'interface gi0/1\nip helper-address 10.0.99.10' }, { do: 'Renew the address on LIBRARY.', hint: 'ipconfig /renew' }],
    objectives: [
      { text: 'LIBRARY gets an address in 10.0.20.0/24.', check: n => { const i = I(n, 'LIBRARY', 'Eth0'); return !!i.dhcp && (i.ip! >>> 8) === (ip2n('10.0.20.0') >>> 8) }, fail: 'The helper goes on the interface facing the library.' },
      { text: 'LIBRARY can ping the server.', check: n => n.ping('LIBRARY', 'DHCP'), fail: 'Check the gateway the client received.' },
      { text: 'STUDENT still gets an address.', check: n => (I(n, 'STUDENT', 'Eth0').ip! >>> 8) === (ip2n('10.0.10.0') >>> 8), fail: 'The student network worked before. Look at what changed.' }],
    build: b => { b.add('router', 'R1', 500, 150).add('server', 'DHCP', 760, 150).add('pc', 'STUDENT', 340, 380).add('pc', 'LIBRARY', 660, 380).link('R1:0', 'STUDENT').link('R1:1', 'LIBRARY').link('R1:2', 'DHCP').ip('DHCP', '10.0.99.10/24', '10.0.99.1').dhcp('STUDENT', 'LIBRARY').cli('R1', 'interface gi0/0\nip address 10.0.10.1 255.255.255.0\nip helper-address 10.0.99.10\nno shutdown\ninterface gi0/1\nip address 10.0.20.1 255.255.255.0\nno shutdown\ninterface gi0/2\nip address 10.0.99.1 255.255.255.0\nno shutdown'); b.n.dev('DHCP').pools = [10, 20].map(v => ({ name: 'NET' + v, net: ip2n(`10.0.${v}.0`), len: 24, gw: ip2n(`10.0.${v}.1`), dns: ip2n('8.8.8.8') })) },
    solution: { R1: 'interface gi0/1\nip helper-address 10.0.99.10' },
  },
  {
    id: 'pat', title: 'Share one public address', topic: 'Services', level: 'Intermediate', mins: 15,
    situation: 'A café has one public address from its provider and a room full of private ones. The router can reach the internet, but customers cannot, because the internet does not route private addresses.',
    concept: ['Port address translation, or PAT, lets many hosts share one public address. The router swaps the source address on the way out and uses port numbers to tell the replies apart.', 'It needs three things: an inside interface, an outside interface, and an access list saying which addresses to translate.', 'The keyword overload is what allows sharing.'],
    steps: [{ do: 'Mark the two sides.', hint: 'interface gi0/1\nip nat inside\ninterface gi0/0\nip nat outside' }, { do: 'List the addresses to translate.', hint: 'access-list 1 permit 192.168.1.0 0.0.0.255' }, { do: 'Turn on PAT.', hint: 'ip nat inside source list 1 interface gi0/0 overload' }, { do: 'Ping 8.8.8.8 from PC1, then look at the table.', hint: 'show ip nat translations' }],
    objectives: [
      { text: 'PC1 can ping 8.8.8.8.', check: n => n.ping('PC1', '8.8.8.8'), fail: 'Check inside, outside, the access list and the NAT rule.' },
      { text: 'PC2 can open a web page at 8.8.8.8 too.', check: n => n.tcp('PC2', '8.8.8.8', 443), fail: 'The access list must match the whole customer network.' },
      { text: 'Both share the address of Gi0/0.', check: n => { n.dev('R1').xlate = []; n.ping('PC1', '8.8.8.8'); n.ping('PC2', '8.8.8.8'); const x = n.dev('R1').xlate; return x.length === 2 && x.every(t => t.ig === ip2n('203.0.113.2')) }, fail: 'Use the interface with overload.' }],
    build: b => b.internet(500, 60).add('router', 'R1', 500, 190).add('switch', 'SW1', 500, 320).add('laptop', 'PC1', 360, 470).add('laptop', 'PC2', 640, 470).link('Internet:0', 'R1:0').link('R1:1', 'SW1:24').link('PC1', 'SW1:1').link('PC2', 'SW1:2').ip('PC1', '192.168.1.10/24', '192.168.1.1').ip('PC2', '192.168.1.11/24', '192.168.1.1').cli('R1', 'interface gi0/0\nip address 203.0.113.2 255.255.255.252\nno shutdown\ninterface gi0/1\nip address 192.168.1.1 255.255.255.0\nno shutdown\nip route 0.0.0.0 0.0.0.0 203.0.113.1'),
    solution: { R1: 'interface gi0/1\nip nat inside\ninterface gi0/0\nip nat outside\naccess-list 1 permit 192.168.1.0 0.0.0.255\nip nat inside source list 1 interface gi0/0 overload' },
  },
  {
    id: 'static-nat', title: 'Publish a web server', topic: 'Services', level: 'Intermediate', mins: 12,
    situation: 'A museum hosts its ticket site on a server with the private address 192.168.1.80. Visitors on the internet should reach it at 203.0.113.2 on port 443. Nothing else on the server should be exposed.',
    concept: ['PAT works only for connections that start inside. To let the outside start one, the router needs a fixed rule.', 'Forward one port rather than the whole address. A full one-to-one mapping exposes every service on the server, including remote login.'],
    steps: [{ do: 'Forward port 443.', hint: 'ip nat inside source static tcp 192.168.1.80 443 203.0.113.2 443' }, { do: 'Test from VISITOR.', hint: 'connect 203.0.113.2 443' }, { do: 'Check that remote login is not reachable.', hint: 'connect 203.0.113.2 22' }],
    objectives: [
      { text: 'VISITOR can reach the site at 203.0.113.2 on port 443.', check: n => n.tcp('VISITOR', '203.0.113.2', 443), fail: 'Check the addresses and ports in the static rule.' },
      { text: 'Port 22 on the server stays unreachable from outside.', check: n => n.tcp('VISITOR', '203.0.113.2', 443) && !n.tcp('VISITOR', '203.0.113.2', 22), fail: 'Forward only the one port, not the whole address.' },
      { text: 'WEB can still reach the internet.', check: n => n.ping('WEB', '8.8.8.8'), fail: 'Leave the existing NAT rule in place.' }],
    build: b => { b.internet(500, 70).add('laptop', 'VISITOR', 760, 90, 0, 'WAN').add('router', 'R1', 500, 230).add('server', 'WEB', 500, 420).link('Internet:0', 'R1:0').link('Internet:1', 'VISITOR').link('R1:1', 'WEB').ip('VISITOR', '198.51.100.10/24', '198.51.100.1').ip('WEB', '192.168.1.80/24', '192.168.1.1').svc('WEB', 'https', 'ssh').cli('R1', 'interface gi0/0\nip address 203.0.113.2 255.255.255.252\nip nat outside\nno shutdown\ninterface gi0/1\nip address 192.168.1.1 255.255.255.0\nip nat inside\nno shutdown\nip route 0.0.0.0 0.0.0.0 203.0.113.1\naccess-list 1 permit 192.168.1.0 0.0.0.255\nip nat inside source list 1 interface gi0/0 overload'); const i = I(b.n, 'Internet', 1); i.ip = ip2n('198.51.100.1'); i.len = 24; b.n.touch() },
    solution: { R1: 'ip nat inside source static tcp 192.168.1.80 443 203.0.113.2 443' },
  },
  // ---------------- Troubleshooting ----------------
  {
    id: 'ts-port-down', title: 'Ticket: "My computer has no network"', topic: 'Troubleshooting', level: 'Beginner', mins: 8,
    situation: 'Ticket from Priya in accounts: "I moved to desk 2 this morning and nothing works. The desk was empty all year." Her colleague at desk 1 has no problem.',
    concept: ['Start at the bottom. Is the link up? Is the port in the right VLAN? Is the address right? Only then look further away.', 'Compare a broken device with a working one beside it. The difference is usually the answer.', 'Many teams shut down unused ports and park them in a spare VLAN. That is good practice until someone moves desks.'],
    steps: [{ do: 'Compare the two desk ports.', hint: 'show interfaces status' }, { do: 'Check the VLAN as well as the state.', hint: 'show vlan brief' }, { do: 'Fix everything that differs from the working port.', hint: 'interface gi0/2\nswitchport access vlan 10\nno shutdown' }],
    objectives: [
      { text: 'PRIYA can ping FILES.', check: n => n.ping('PRIYA', 'FILES'), fail: 'There is more than one difference between the two desk ports.' },
      { text: 'DESK1 still works.', check: n => n.ping('DESK1', 'FILES'), fail: 'Desk 1 worked before. Change only what is broken.' }],
    build: b => b.add('switch', 'SW1', 500, 200).add('pc', 'DESK1', 300, 400).add('pc', 'PRIYA', 500, 430).add('server', 'FILES', 700, 400).link('DESK1', 'SW1:1').link('PRIYA', 'SW1:2').link('FILES', 'SW1:3').ip('DESK1', '10.0.10.1/24').ip('PRIYA', '10.0.10.2/24').ip('FILES', '10.0.10.50/24').cli('SW1', 'vlan 10\nname ACCOUNTS\nvlan 999\nname PARKED\ninterface gi0/1\nswitchport access vlan 10\ninterface gi0/2\nswitchport access vlan 999\nshutdown\ninterface gi0/3\nswitchport access vlan 10'),
    solution: { SW1: 'interface gi0/2\nswitchport access vlan 10\nno shutdown' },
    review: 'The port was shut down and parked in VLAN 999. Turning it on fixed the link light but not the network, which is why it pays to test again after each fix.',
  },
  {
    id: 'ts-missing-vlan', title: 'Ticket: "Only phones upstairs are broken"', topic: 'Troubleshooting', level: 'Intermediate', mins: 10,
    situation: 'Ticket from the facilities desk: "Computers upstairs are fine. The desk phones upstairs stopped working after last night\'s maintenance. Phones downstairs are fine." Phones use VLAN 30.',
    concept: ['When one VLAN fails and another works over the same cable, the cable is fine. Look at what the trunk carries.', 'The command switchport trunk allowed vlan 20 replaces the whole list. To add a VLAN, use the add keyword. Leaving it out is a classic maintenance mistake.'],
    steps: [{ do: 'Check the allowed VLANs at both ends.', hint: 'show interfaces trunk' }, { do: 'Add the missing VLAN without replacing the list.', hint: 'interface gi0/24\nswitchport trunk allowed vlan add 30' }],
    objectives: [
      { text: 'The phone upstairs can reach the phone downstairs.', check: n => n.ping('PHONE2', 'PHONE1'), fail: 'Compare the allowed list on both ends of the trunk.' },
      { text: 'The computer upstairs can still reach the one downstairs.', check: n => n.ping('PC2', 'PC1'), fail: 'You may have replaced the allowed list instead of adding to it.' }],
    build: b => { b.add('switch', 'DOWN', 320, 190, 0).add('switch', 'UP', 680, 190, 1).add('pc', 'PC1', 220, 420, 0).add('laptop', 'PHONE1', 400, 420, 0).add('pc', 'PC2', 600, 420, 1).add('laptop', 'PHONE2', 780, 420, 1).link('DOWN:24', 'UP:24').link('PC1', 'DOWN:1').link('PHONE1', 'DOWN:2').link('PC2', 'UP:1').link('PHONE2', 'UP:2').ip('PC1', '10.0.20.1/24').ip('PC2', '10.0.20.2/24').ip('PHONE1', '10.0.30.1/24').ip('PHONE2', '10.0.30.2/24'); for (const s of ['DOWN', 'UP']) b.cli(s, `vlan 20\nname DATA\nvlan 30\nname VOICE\ninterface gi0/1\nswitchport access vlan 20\ninterface gi0/2\nswitchport access vlan 30\ninterface gi0/24\nswitchport mode trunk\nswitchport trunk allowed vlan ${s === 'UP' ? '20' : '20,30'}`) },
    solution: { UP: 'interface gi0/24\nswitchport trunk allowed vlan add 30' },
    review: 'The allowed list on UP was replaced during maintenance, which dropped VLAN 30.',
  },
  {
    id: 'ts-return-route', title: 'Ticket: "The new branch cannot open files"', topic: 'Troubleshooting', level: 'Intermediate', mins: 12,
    situation: 'Ticket from the branch manager: "We cannot reach the file server at head office. The engineer said the route is in place." The branch router does have a route.',
    concept: ['A ping tests a round trip. A failure may be on the way there or on the way back.', 'Test from both ends. If the server cannot reach the branch either, look at the route on its side.', 'Open the packet inspector after a failed ping. It shows the request and the reply separately.'],
    steps: [{ do: 'Ping from BRANCHPC and open the inspector to see which direction fails.', hint: 'ping 10.10.0.50' }, { do: 'Check the routes on HQ.', hint: 'show ip route' }, { do: 'Fix the route for the branch network.', hint: 'no ip route 10.30.0.0 255.255.255.0 10.255.0.2\nip route 10.20.0.0 255.255.255.0 10.255.0.2' }],
    objectives: [
      { text: 'BRANCHPC can reach FILES.', check: n => n.ping('BRANCHPC', 'FILES'), fail: 'The request arrives. Where does the reply go?' },
      { text: 'HQ no longer has the incorrect route.', check: n => !n.dev('HQ').statics.some(s => s.net === ip2n('10.30.0.0')), fail: 'Remove the route that points to a network that does not exist.' }],
    build: b => b.add('router', 'HQ', 340, 190).add('router', 'BRANCH', 660, 190).add('server', 'FILES', 220, 400).add('pc', 'BRANCHPC', 780, 400).link('HQ:0', 'FILES').link('BRANCH:0', 'BRANCHPC').link('HQ:1', 'BRANCH:1').ip('FILES', '10.10.0.50/24', '10.10.0.1').ip('BRANCHPC', '10.20.0.10/24', '10.20.0.1').cli('HQ', 'interface gi0/0\nip address 10.10.0.1 255.255.255.0\nno shutdown\ninterface gi0/1\nip address 10.255.0.1 255.255.255.252\nno shutdown\nip route 10.30.0.0 255.255.255.0 10.255.0.2').cli('BRANCH', 'interface gi0/0\nip address 10.20.0.1 255.255.255.0\nno shutdown\ninterface gi0/1\nip address 10.255.0.2 255.255.255.252\nno shutdown\nip route 10.10.0.0 255.255.255.0 10.255.0.1'),
    solution: { HQ: 'no ip route 10.30.0.0 255.255.255.0 10.255.0.2\nip route 10.20.0.0 255.255.255.0 10.255.0.2' },
    review: 'A typing error at head office sent the return route to 10.30.0.0 instead of 10.20.0.0.',
  },
  {
    id: 'ts-ospf', title: 'Ticket: "Two routers will not become neighbors"', topic: 'Troubleshooting', level: 'Advanced', mins: 15,
    situation: 'A colleague set up OSPF between two warehouses and went on leave. The routers can ping each other, but neither lists a neighbor.',
    concept: ['OSPF neighbors must agree on the area, the subnet mask, and the hello and dead timers. They also need different router IDs.', 'A ping proves the link works but says nothing about those settings. Compare the two configurations line by line.'],
    steps: [{ do: 'Compare the OSPF settings on both routers.', hint: 'show running-config | section ospf\nshow running-config interface gi0/1' }, { do: 'Correct the area on NORTH.', hint: 'router ospf 1\nnetwork 10.255.0.0 0.0.0.3 area 0' }, { do: 'Return the hello timer on SOUTH to 10 seconds.', hint: 'interface gi0/1\nip ospf hello-interval 10' }],
    objectives: [
      { text: 'NORTH and SOUTH are neighbors in area 0.', check: n => n.neighbors(n.dev('NORTH')).some(x => x.area === 0), fail: 'There are two mismatches. Compare the area and the timers.' },
      { text: 'RACK1 can ping RACK2.', check: n => n.ping('RACK1', 'RACK2') && n.dev('NORTH').statics.length === 0, fail: 'The routes should come from OSPF, not from static routes.' }],
    build: b => b.add('router', 'NORTH', 340, 190).add('router', 'SOUTH', 660, 190).add('pc', 'RACK1', 220, 400).add('pc', 'RACK2', 780, 400).link('NORTH:0', 'RACK1').link('SOUTH:0', 'RACK2').link('NORTH:1', 'SOUTH:1').ip('RACK1', '10.1.0.10/24', '10.1.0.1').ip('RACK2', '10.2.0.10/24', '10.2.0.1').cli('NORTH', 'interface gi0/0\nip address 10.1.0.1 255.255.255.0\nno shutdown\ninterface gi0/1\nip address 10.255.0.1 255.255.255.252\nno shutdown\nrouter ospf 1\nnetwork 10.1.0.0 0.0.0.255 area 0\nnetwork 10.255.0.0 0.0.0.3 area 1').cli('SOUTH', 'interface gi0/0\nip address 10.2.0.1 255.255.255.0\nno shutdown\ninterface gi0/1\nip address 10.255.0.2 255.255.255.252\nip ospf hello-interval 30\nno shutdown\nrouter ospf 1\nnetwork 10.0.0.0 0.255.255.255 area 0'),
    solution: { NORTH: 'router ospf 1\nnetwork 10.255.0.0 0.0.0.3 area 0', SOUTH: 'interface gi0/1\nip ospf hello-interval 10' },
    review: 'The link was in area 1 on one side and area 0 on the other, and SOUTH used a 30-second hello timer.',
  },
]
