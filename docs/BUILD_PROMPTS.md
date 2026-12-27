# LabWire: build prompts

The app described in `PROJECT_CONTEXT.md` (saved as `CLAUDE.md` in the repo) is built and working. These prompts extend it. Paste one at a time, in a new session, from the `labwire` folder.

## Add labs to a module

```
Read CLAUDE.md. Add [NUMBER] labs to the [MODULE] module on [TOPICS].

First list titles, levels and what each lab adds that existing labs do not cover.
Wait for my approval. Then write them in the compact form from section 5, with
original scenarios. If the engine lacks something, stop and tell me instead of
faking output. Run npm test and npm run build, and show me the results.
```

## Add a project that starts empty

```
Read CLAUDE.md. Add a project to projects-blank.ts: [ONE-SENTENCE BRIEF].

Plan 3 to 5 steps, each with 1 or 2 requirements that find equipment by type and
cabling, never by name. Every failing requirement must say what is still to do.
Include at least one requirement that survives a failure or blocks something.
Test it by building the network by hand in the browser with device names that
differ from the reference design.
```

## Practice exams

```
Read CLAUDE.md. Add a Practice exams section.

- Original questions only, written from public exam topics. Never use or
  imitate real exam questions.
- Question types: single choice, multiple choice, ordering, and "what does this
  output mean", where the output comes from the live engine.
- Explain why the right answer is right and why each wrong one is wrong.
- Timed and untimed modes, results by topic, and a link from each weak topic to
  the matching lab.
- Start with 60 questions, 10 per module. Have a second pass check every answer
  against vendor documentation or the RFC, and list anything uncertain.
```

## Guided learning paths

```
Read CLAUDE.md. Add a Paths section that orders existing labs, guides and
projects into courses: "First network", "Routing and switching", "Secure the
network" and "IPv6". Each step says what to learn and why it comes next. Show
progress per path, and let learners skip ahead. Reuse existing labs.
```

## Another vendor's command line

```
Read CLAUDE.md. Propose how to add a [Junos | EOS]-style command line on the
existing engine. List where its configuration model differs, such as a candidate
configuration and commit. Keep the protocol code unchanged. Work from public
documentation and cite it. Wait for my approval before you write code.
```

## Accounts and sync (needs hosting)

```
Read CLAUDE.md. Plan optional accounts so that progress follows a learner between
devices. The app must keep working signed out and offline. Compare two hosting
options with their free-tier limits and monthly cost at 100 and 10,000 learners.
List what personal data would be stored and how a learner deletes it. Do not
write code until I choose.
```

## Review before publishing

```
Act as a reviewer who has not seen this code. Read CLAUDE.md, then:

1. Compare 25 engine behaviors with RFCs or vendor documentation. List every
   mismatch that is not in LIMITS.
2. Solve 15 labs in a different way from the reference steps. Report any valid
   solution that fails.
3. Look for script injection through hostnames, banners, descriptions, project
   names and imported files.
4. Use the lab and project workspaces with the keyboard only.
5. Measure load time, command response, and 3D frame rate on a real laptop.

Rank the findings by severity with steps to reproduce. Fix the serious ones and
add a test for each.
```
