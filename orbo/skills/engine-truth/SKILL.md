---
name: engine-truth
description: Looks up Hytale engine classes, methods, asset names and asset fields in the mod's pinned game version. Use before writing or changing any code that imports com.hypixel.hytale, before naming a vanilla item, block, sound, particle, model or NPC, and whenever a Hytale API is uncertain, missing or fails to compile.
---

# Look it up first

Hytale changes its API often, so anything recalled from training or read in an older guide may be wrong. Check each engine fact in the pinned version before using it.

## Order of work

1. **Engine class or member:** call the orbo `api` tool with `Class#member`.
2. **Vanilla asset name:** call `asset_find`, then `asset_show` on the closest match.
3. **What an asset affects:** call `asset_refs`.
4. **What a field means or how a system behaves:** open the one relevant page of the official docs, https://docs.hytale.com/api/ or https://docs.hytale.com/assets/.
5. **Still unclear:** say so and ask the user. Do not fill the gap with a guess.

If the tools are missing, run the same lookups with `node "${CLAUDE_PLUGIN_ROOT}/scripts/orbo.mjs" help`.

## Reading the answers

- `FOUND` gives the exact signature. Use it as written, and name the engine version when citing it.
- `NOT FOUND` means the pinned version does not have it. Look at the closest names, then check the patch notes for a replacement.
- `COULD NOT CHECK` is a setup problem, not an answer. Fix it with the `doctor` tool before writing code that depends on the lookup.
- `MARKED FOR REMOVAL` means do not use it in new code.
- A signature shows types, not meaning. It says nothing about threads, call order or null values. Take those from the docs or test them.

## Limits set by Hytale's terms

Read `${CLAUDE_PLUGIN_ROOT}/TERMS.md` when a request comes near one of these.

- Never decompile or disassemble the engine. That includes `javap`, IDE decompilers and build tasks that generate sources.
- Never read the engine's source, neither the shared-source repository nor the sources jar.
- Never copy a game file into the mod. Refer to it by name, inherit from it with `Parent`, or write a new one.
- Open documentation pages one at a time as needed. Do not crawl or save them in bulk.
- Do not automate the game client.

A hook blocks most of these. When it blocks something, change the approach. Do not look for a way around it.
