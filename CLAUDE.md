# LabWire: project context

> Keep this file in the repo root as `CLAUDE.md` or `AGENTS.md`, so a coding agent always has it. It describes the app as built. Prompts for the next features are in `BUILD_PROMPTS.md`.

## 1. What it is

A free, browser-based trainer for networking and network security. Learners type real-style commands, cable equipment in 2D or 3D, and are graded on whether the network works.

- **Free for everyone:** no paywall, no tracking. People register, and an administrator approves each account by hand.
- **One file:** `npm run build` produces `LabWire.html`, which opens with a double-click and works offline.
- **One network, several views:** the terminal, 2D canvas, 3D world, packet inspector and grader all read the same state.

## 2. Content

### Lab modules (121 labs)

| Module | Labs | Covers |
|---|---|---|
| Layer 2 switching | 22 | VLANs, access and trunk ports, native and allowed VLANs, STP, rapid STP, MST, root placement, LACP, PAgP, static and routed bundles, port security, speed and duplex, management address |
| IP routing | 27 | Interfaces, static, default, floating and specific routes, subinterfaces, SVIs, OSPF (single area, areas, cost, passive, default, redistribution), EIGRP, eBGP, two providers, iBGP, serial, PPP, GRE, branch, capstone |
| Security and access lists | 21 | Standard, extended and named lists, direction, order, SSH, keys, accounts, access class, password hygiene, port security actions, WPA2 Wi-Fi, management end to end |
| NAT and DHCP services | 23 | Pools, options, relay, PAT, static NAT, port forwarding, NAT pools, HSRP, VRRP, tracking, load sharing, IP SLA, syslog, NTP, SNMP |
| IPv6 | 12 | Addressing, routing, static, default and link-local routes, dual stack, SLAAC, autoconfiguration, OSPFv3 |
| Troubleshooting | 16 | Tickets that give a symptom, never the cause |

### Other sections

- **Security scenarios (8):** guest isolation, kiosk lock-down, rogue DHCP, ARP spoofing, SSH hardening, DMZ, firewall audit, beaconing.
- **Projects (12):** eight start with an empty canvas, and four have equipment in place. Learners can also create their own with a brief and a checklist.
- **Sandbox, Resources:** free building, guides, command search, subnet trainer, port numbers, simulation limits.

## 3. Screens

**Accounts**
- Everything is behind the sign-in page: sign in, register, forgot password, waiting for approval, turned down.
- Administrators get an Approvals page (`#/approvals`) with Waiting, Approved and Turned down lists.
- A copy with no `.env` says that accounts are not connected and offers to open without one. That button never appears on a connected copy.

**Lab workspace, three panes**
- Left: labs grouped by module, with search, progress per module, and a Hide button.
- Center: 2D or 3D network above, and a dock below with Terminal, Ports and settings, Packet path and Logs.
- Right: a live count of objectives met, and four tabs:
  - **Instructions:** the situation, graded objectives, steps with commands behind a click, and the full solution.
  - **Concept and purpose:** what it is, why it exists, and the common mistake.
  - **Reference:** every command used in this lab, where it is typed, what it does and why. Each one can be copied.
  - **Notes:** saved per lab.

**Project workspace**
- Starts empty. "Add device" opens a searchable list: Network, Servers (12 roles) and End devices.
- The right pane shows the brief, the equipment list, a step sequence and the requirements of the current step. Requirements update while the learner works and say what is still to do.
- The project completes on its own when every requirement is met.

**3D views:** Site, Building, Top, Rack and Walk, plus night mode, camera pictures, cable legend and "Running now".

**Small screens:** one pane at a time, with a switch between Instructions and Network.

## 4. Architecture

```
src/engine    Network simulator, command line, show output. No DOM and no React
src/content   Labs, scenarios, projects, guides, reference notes
src/scene     3D world (three.js)
src/ui        Pages, canvas, terminal, guide, palette, projects
src/auth.ts   Accounts, over Supabase's web API with plain fetch
setup         Database rules (SQL) and the setup guide
src/store.ts  App state, undo, saving, background grading
tests         Protocol tests, and checks that run on every lab
```

**Stack:** TypeScript strict, React, three.js, Vite with a single-file build, Vitest. No other runtime libraries. The only network requests go to the Supabase project in `.env`.

**Rules**
1. The engine never imports from `ui` or `scene`.
2. The same input always gives the same result. Do not use the clock or random numbers in the engine.
3. `show` output comes from state. Never write sample output into a lab.
4. The grader works on a copy, so checking never changes the learner's network.
5. Learner text (hostnames, banners, descriptions, imported files) is always rendered as text, never as HTML.
6. Replaying `show running-config` on a blank device must reproduce it exactly.
7. A command that exists in real life but is not modeled must say so. Never accept it silently.
8. The database decides who is approved. Never trust the page, or anything a person typed when registering, for that.
9. The repository is public. Never commit `.env`, a secret key or a real person's email address.

**How results are computed:** the control plane (spanning tree, OSPF, EIGRP, BGP, HSRP) is calculated straight to its final state after each change. Packets are then followed hop by hop, and each hop records its decision for the packet inspector.

## 5. Writing labs

Labs are data. Use the compact form in `src/content/labs-services.ts`:

```ts
N('svc-gateway', 'Match the pool to the interface', 'Beginner', 8,
  'The situation: a real workplace, a visible symptom, one goal.',
  ['What it is.', 'Why it exists, and the mistake people make.'],
  b => { /* starting network */ },
  [['R1', 'What to do, in one sentence.', 'commands\non separate lines'],
   ['?PC1', 'A step that only looks. The question mark keeps it out of the solution.', 'ipconfig']],
  [['Objective in plain words.', n => n.ping('PC1', 'FILES'), 'What to look at if it fails.']],
  'Optional review, shown after success.')
```

**Every lab must**
- grade the result, never the commands typed, so that any valid solution passes
- include at least one objective that something keeps working
- start unsolved, pass with its steps, and fail when everything is unplugged (`npm test` checks this)
- use reserved example addresses for anything public: 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24 and 2001:db8::/32. The simulated internet also answers as 8.8.8.8

**Projects that start empty** (`projects-blank.ts`): checks find equipment by type and cabling, never by name. A check returns `true`, or a sentence that says what is still missing.

**Style:** plain words, short sentences, sentence case. Hints say where to look before they give the answer. No jokes at the learner's expense.

## 6. Design

- Identity: midnight blue gradient (#0047AB to #1A1A2E) behind every page, dark navy panels, patch-cable yellow for main actions, Barlow and Red Hat Mono type.
- Signature idea: labs are ports on a patch panel, and finishing one plugs in a cable.
- Cable colors carry meaning: yellow trunk, one color per VLAN, grey routed, brown serial, red down. A symbol always backs up the color.
- Light and dark themes, full keyboard use, reduced motion respected.

## 7. Known limits

Kept up to date in `LIMITS` in `src/content/resources.ts`, which learners can read in the app. Whenever you simplify something, add a line there.

Not included: QoS, VPN encryption, 802.1X, IPv6 DHCP and access lists, practice exams, vendor command lines other than the IOS-style one, syncing progress between devices, and email alerts for new registrations.

## 8. Boundaries

- **BuildTheNet** is a reference for scope and general layout only. Its terms prohibit copying course content, labs, questions or explanations, and scraping. Write every title, scenario, explanation and project from scratch. Do not copy its artwork, logo or wording.
- **REA** (github.com/morluto/rea) is a reverse-engineering toolkit, not a simulator. Use it only on this project's own build, for example to look for leaked secrets. Do not point it at BuildTheNet without the owner's written permission.
- **Vendors:** name them only to describe what a lab teaches. Do not label devices with real product models, because the simulator does not reproduce them. Every console says that it is a simulator.
- **Security content:** attacks are scripted events inside the simulator. Never send real packets or include working attack code.
- **Exams:** do not promise results or use real exam questions.

## 9. How the agent should work

- Write a protocol test before you add a protocol feature.
- Run `npm test` and `npm run build`, then open `LabWire.html` and try the change.
- Say plainly what is missing or simplified. Do not report a stub as finished.
- Ask before adding a library, a server or anything that costs money.
