# LabWire

A free place to practise networking and network security in a browser. People register, and an administrator approves them.

## Use it

Double-click `LabWire.html`. That one file is the whole app. Until you connect accounts, the sign-in page has a button that opens LabWire without one.

- **Labs**: 121 short exercises in six modules: Layer 2 switching (22), IP routing (27), security and access lists (21), NAT and DHCP services (23), IPv6 (12) and troubleshooting (16). Each has instructions, concept and purpose, and a command reference
- **Projects**: 12 larger jobs. Eight start with an empty canvas and tick off requirements as you build. You can also create your own
- **Security**: 8 scenarios on access lists, port security, rogue DHCP, ARP spoofing, SSH, firewalls and incident response
- **Sandbox**: build any network in 2D or 3D, save it to a file and share it
- **Resources**: guides, a command reference, a subnet calculator with practice questions, and port numbers

Progress is saved in the browser. Use "Download progress" on the Labs page to move it to another computer.

## Put it online for others

Upload `LabWire.html` to any static web host and rename it to `index.html`. GitHub Pages, Cloudflare Pages and Netlify all work. Accounts need a free Supabase project. Follow [setup/README.md](setup/README.md), which takes about 15 minutes.

The sign-in protects the copy that you host and the list of accounts. It cannot keep the lessons secret: this code is public, and anyone can build a copy without the sign-in.

Before you publish, check that the name LabWire is free to use, and choose a licence for the code if you want others to reuse it.

## Change it

You need Node.js 22.12 or newer.

```
npm install
npm run dev      starts a local copy that updates as you edit
npm test         checks the engine and every lab
npm run build    rebuilds LabWire.html
```

| Folder | What is in it |
|---|---|
| `src/engine` | The network simulator, command line and show commands. It does not depend on the interface |
| `src/content` | Labs, projects, security scenarios and guides |
| `src/scene` | The 3D world |
| `src/ui` | Pages, 2D canvas, terminal and device settings |
| `src/auth.ts`, `src/ui/Auth.tsx` | Sign-in, registration and approvals |
| `setup` | Database rules and the guide for connecting accounts |
| `tests` | Protocol tests, and checks that run on every lab |

### Add a lab

Copy an entry in `src/content/labs-services.ts` or `src/content/labs-l2l3.ts` and change it. Give it a starting network, steps with commands, and objectives that test the result. The reference solution and the Reference tab are built from the steps.

Projects that start empty are in `src/content/projects-blank.ts`. Their checks find equipment by type, never by name.

`CLAUDE.md` holds the full project context for a coding agent, and `docs/BUILD_PROMPTS.md` has prompts for the next features.

After a change, `npm test` confirms that the lab starts unsolved, that the solution passes, and that unplugging everything does not.

## What is simplified

The Resources page lists every difference under "What is simulated". The main points: protocols jump straight to their final state, firewall and Wi-Fi password commands use our own simple syntax, and QoS, VPN encryption, 802.1X, IPv6 DHCP and other vendors' command lines are not included.

LabWire is a training simulator. It is not made or endorsed by any network vendor, and it never sends traffic to a real network.
