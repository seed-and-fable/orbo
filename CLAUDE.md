# Orbo repository

Orbo is a Claude Code plugin for making Hytale mods. This repository builds the plugin. It is not a mod.

- Spec and build order: `docs/spec.md`. It is the master copy. Read the section you are working on first.
- Plugin: `orbo/`. Plain Node 20+, no dependencies, plus one Java file and the Java templates in `orbo/templates/scenario/` (the scenario kit) and `orbo/templates/mod/` (new mods). Keep it that way.
- Check everything: `node check.mjs`. Run it before saying anything is done.
- One test file: `node --test orbo/tests/orbo.test.mjs`. It needs a JDK (21 or 25) and takes about 30 seconds.

## Rules

- Work on a branch, never on `main`. Commit only when asked. Follow `CONTRIBUTING.md`.
- Change the spec in the same branch as the behaviour.
- Never decompile Hytale, read its source, or commit its files. `orbo/TERMS.md` has the details.
- The repository is public and MIT licensed. Add no secrets, private paths, personal details, or text and code copied from other projects.
- Every new rule gets a sample that must fail and one that must pass. Every bug fix starts with a failing test.
- "Not found" and "could not check" are different answers. Never turn the second into the first.
- Windows and macOS both matter. Test path logic by passing the platform in, as `defaultHytaleHomes` does.
- Say plainly what ran on real Hytale and what ran on a stand-in.

## Design questions to ask of every change

1. Does it work when several people share the mod?
2. Does it work on a mod that already exists, not only a new one?
3. How will Orbo notice if this breaks?
