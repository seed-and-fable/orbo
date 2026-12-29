# Orbo: Hytale mod harness spec

Started 28 December 2026 · Owner: Seed and Fable

## Summary

**Orbo** is a complete, end-to-end Hytale development and modding harness, built as one Claude Code plugin. It looks up every Hytale fact in the exact engine version, checks each file as it is written, and tests the mod on a real server before anything counts as done.

Hytale’s current release is [0.8.3](https://docs.hytale.com/). [Update 8](https://hytale.com/news/2026/12/update-8-patch-notes) (December 2026) removed or renamed many plugin APIs, so model memory and older guides are unreliable. One published [skill pack](https://github.com/ZacxDev/claude-hytale-mod) and one [community guide](https://github.com/HytaleModding/site) still show code that calls `HytaleServer.SCHEDULED_EXECUTOR`, which no longer exists.

Orbo covers three jobs: starting a new mod, growing a mod that already exists, and working on either with other people.

Six decisions shape the design:

1. **Facts come from the pinned engine, never from memory.** The sources are the official server jar, your installed assets and schemas the server generates.
2. **Assets first, Java second.** Items, spells, creatures, particles and biomes are JSON. Java is for behaviour that JSON can’t express.
3. **Rules without exceptions are hooks.** Everything else is a skill that Claude can weigh.
4. **Few parts.** Four hooks, 20 skills, four agents and two MCP servers by default.
5. **Desktop Blockbench produces the shipped model files.** It is the only route that runs the official Hytale exporter.
6. **A person signs off how it looks in the game.** No supported tool can prove that yet.

The harness is designed for Windows and macOS. It never decompiles the engine, and it leaves Hytale’s shared source and sources jar unread. Step 1 of the build is done (see Build order for the harness).

## What Hytale modding allows today

A Hytale mod is a server-side Java plugin, an asset pack, or both in one jar. The server sends the assets to players, and no mod code runs on the client.

| Topic | State on 28 December 2026 | What the harness does about it |
| --- | --- | --- |
| Engine version | [Release 0.8.3](https://docs.hytale.com/), with separate pre-release docs | Pins one exact version per mod |
| Toolchain | [Java 25](https://support.hytale.com/hc/en-us/articles/45326769420827-Hytale-Server-Manual), with `com.hypixel.hytale:Server` on Hytale’s Maven | Uses plain Gradle 9.1 or later, with no decompiling build plugin |
| Reading engine code | [Update 8](https://hytale.com/news/2026/12/update-8-patch-notes) added a sources jar beside the server jar | Leaves it unread until its terms are clear, and never decompiles |
| Asset reference | [Official field-by-field reference](https://docs.hytale.com/assets/), generated from the server | Generates the same schemas locally for linting |
| Custom screens | `.ui` pages work; the server-side Noesis API is [still in progress](https://hytale.com/news/2026/12/update-8-patch-notes) | Puts every screen behind the mod’s own interface |
| World generation | Generator V2 is the target; [legacy V1 JSON no longer loads](https://hytale.com/news/2026/12/update-8-patch-notes) | Writes V2 assets only |
| Visual scripting | [Design stage](https://github.com/HytaleModding/site/blob/main/content/townhalls/2026-09-25.mdx), no release date | Not a dependency |
| Networking | Netty transport is [due for removal in 0.9.0](https://hytale.com/news/2026/12/update-8-patch-notes) | Reports code that uses the transport classes. `ByteBuf` stays |
| Mod listing | The in-game browser installs only CurseForge files [tagged with the matching game version](https://hytale.com/news/2026/12/update-8-patch-notes) | Checks the tag before release |

Four limits to design around, from the developers’ [May 2026 Q&A](https://github.com/HytaleModding/site/blob/main/content/docs/en/qnas-and-townhalls/qna-26-05-2026.mdx):

- A model can have at most 255 nodes, because of the renderer.
- Server mods can’t add custom shaders or new post-processing filters.
- Block state can’t change how a model renders beyond the states you author.
- The server doesn’t track animation state, so server code can’t read where a moving bone is.

### Why the usual starting points aren’t enough

- The main community guide’s [plugin template](https://github.com/HytaleModding/plugin-template) still declares `>=0.5.3 <0.6.0` as its server version. Unless you change that line, a mod built from it is marked incompatible on 0.8.
- The best public Claude setup, [hytale-claude-kit](https://github.com/spectrewall/hytale-claude-kit), stamps each skill with the engine version it was checked on. Those stamps run from 0.5.9 to 0.7.0, and the repository has no licence. Copy the stamping idea, not the text.
- [HyColonies](https://github.com/fulanuc/HyColonies) (MIT) targets 0.8.3 and ships JUnit tests. Use its build file as the reference for a current mod.

## Plugin architecture

```mermaid
flowchart TD
    facts["<b>Official facts for one pinned engine version</b><br/>Server jar, generated schemas, your own Assets.zip, official docs"]
    orbo["<b>orbo: one command, also served to Claude over MCP</b><br/>Looks up, lints, boots the server, runs tests, records evidence"]
    hooks["<b>4 hooks</b><br/>Always run"]
    skills["<b>20 skills</b><br/>Load on demand"]
    agents["<b>4 agents</b><br/>Separate context"]
    mod["<b>Your mod repository</b><br/>Specs, Java, JSON, art, tests"]
    server["<b>Local Hytale server</b><br/>Validation, boot log, scenarios"]
    client["<b>Blockbench and the game client</b><br/>Models, screenshots, your sign-off"]
    facts --> orbo
    orbo --> hooks & skills & agents
    hooks & skills & agents --> mod
    mod --> server & client
```

The `orbo` command is the centre of the design. It is written for this project and isn’t part of Hytale. Hooks, skills and agents all call it, so a rule is written once and gives the same answer everywhere.

### Plugin files

```
orbo/
├── .claude-plugin/plugin.json
├── .mcp.json                  # orbo (local), blockbench (localhost)
├── package.json               # puts the orbo command in your own terminal
├── requirements.json          # minimum versions and install commands
├── hooks/hooks.json           # 4 hooks
├── monitors/monitors.json     # server log watcher, starts with playtest
├── output-styles/orbo.md      # Orbo's voice
├── skills/<name>/SKILL.md     # 20 skills, long detail in references/
├── agents/*.md                # 4 agents
├── scripts/orbo.mjs           # the command line tool
├── server/index.mjs           # the same functions over MCP
├── templates/mod/             # starting mod repository
├── tests/                     # run on Windows, macOS and Linux
├── evals/                     # does the plugin actually help?
├── TERMS.md                   # each Hytale rule and what enforces it
└── README.md
```

Keep the engine jar in `~/.orbo/engine/<version>/`, never in the plugin or the mod. A folder in your home directory works both inside Claude Code and from your own terminal.

### Manifest

This manifest passed `claude plugin validate --strict` on Claude Code 2.1.358.

```json
{
  "name": "orbo",
  "displayName": "Orbo",
  "version": "0.3.0",
  "description": "Your complete, end-to-end Hytale development and modding harness. Checks engine classes and game assets in one pinned version, and keeps mod work inside Hytale's terms.",
  "author": { "name": "Seed and Fable" },
  "license": "MIT",
  "keywords": ["hytale", "modding", "java"],
  "engines": { "claude-code": ">=2.1.323" },
  "network": { "hosts": ["maven.hytale.com"] }
}
```

- Version 0.3 has no dependencies. When you want a Java language server, add Anthropic’s `jdtls-lsp` plugin. Your marketplace file must list `claude-plugins-official` under `allowCrossMarketplaceDependenciesOn`, and you install the `jdtls` program yourself.
- A `CLAUDE.md` inside a plugin [isn’t loaded](https://code.claude.com/docs/en/plugins-reference). Standing instructions go in skills or in the mod’s own `CLAUDE.md`.
- Plugin names that start with `claude-` are rejected.

### Orbo’s voice

Orbo talks like a friend at the next workbench: curious, quick, warm, and proud of checking things. The voice is an [output style](https://code.claude.com/docs/en/output-styles), turned on per mod with `/output-style orbo:orbo`, so your other projects stay as they are.

- **It stops** at failures, warnings, permissions and Hytale’s terms. Those get plain words, with what broke first.
- **It never enters** code, comments, commits or the words a player reads in the game.
- **It never bluffs.** “Checked” means a tool confirmed it in that session.
- **It says hello once** at the start of a session in a Hytale mod, with the engine version and whether it is synced.

### Mod repository

```
my-mod/
├── CLAUDE.md                    # under 100 lines: commands, traps, decisions
├── gradle.properties            # the pinned engine version
├── docs/specs/<feature>.md      # one per feature, with acceptance checks
├── art/                         # .bbmodel sources, palettes, references
├── src/main/java/<pkg>/core/    # game rules, no Hytale imports
├── src/main/java/<pkg>/hytale/  # systems, commands, screens, interactions
├── src/main/resources/Server/   # gameplay JSON and language files
├── src/main/resources/Common/   # models, textures, icons, sounds, .ui files
├── src/test/java/               # unit tests on core
├── src/scenario/java/           # checks that run inside a test server
├── .orbo/config.json           # prefix, folders and budget, when they differ from the defaults
└── .orbo/evidence/              # results of each gate
```

The split between `core` and `hytale` matters most. Rules such as damage formulas, spell costs and quest states stay testable in milliseconds, and an engine update touches only the adapter side.

### Build file

```kotlin
plugins {
    java
}

val engine = providers.gradleProperty("hytale_version").get()
val patchline = providers.gradleProperty("patchline").get()

java {
    toolchain { languageVersion = JavaLanguageVersion.of(25) }
}

repositories {
    mavenCentral()
    maven("https://maven.hytale.com/$patchline")
}

dependencies {
    compileOnly("com.hypixel.hytale:Server:$engine")
    testImplementation(platform("org.junit:junit-bom:5.11.4"))
    testImplementation("org.junit.jupiter:junit-jupiter")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.test { useJUnitPlatform() }
```

`compileOnly` keeps Hytale’s classes out of your jar. The version comes from `gradle.properties`, the same two lines that `orbo` reads. `orbo new` creates the Gradle wrapper on your computer, because Orbo’s repository holds no jar files. Use [Gradle 9.1 or later](https://docs.gradle.org/current/userguide/compatibility.html), the first to run on Java 25. This file built a small mod here against a stand-in engine; the JUnit part wasn’t run.

### The orbo command

| Command | Job |
| --- | --- |
| `orbo doctor` | Checks every tool against its minimum version, then checks the mod. Gives a fix for each problem |
| `orbo config` | Remembers an unusual Hytale folder or JDK |
| `orbo sync` | Downloads the pinned server jar and checks it against Maven’s checksum. Can also generate schemas |
| `orbo api <Class#member>` | Prints the real signature, “not found” or “could not check”. It asks the Java compiler and never opens method code |
| `orbo asset find\|show\|refs` | Searches vanilla and mod assets, resolves `Parent` chains, lists what uses an asset |
| `orbo terms` | Reports copied game files, bundled engine classes and decompilers in the mod or its jar |
| `orbo new <folder>` | Creates a mod from the template, with your name, prefix and engine pin filled in |
| `orbo adopt` | Reads an existing mod and reports its layout, licence, engine pin and contents. Changes nothing |
| `orbo lint` | Checks JSON, references, models, animations, particles, language files and the manifest |
| `orbo boot` | Starts the server in a clean folder, waits for ready, classifies the log, stops |
| `orbo test` | Runs unit tests, then scenarios |
| `orbo gate` | Runs every check the changed files need and writes the evidence file. `--baseline` records what already fails in an adopted mod |
| `orbo bump <version>` | Compares two engine versions and lists what in the mod breaks |
| `orbo pack` | Builds the release jar, or a zip when the mod has no Java, and checks what is inside it |

### Setup and minimum versions

Type `/orbo:setup` on a new computer. It runs `orbo doctor`, lists what is missing or too old, and fixes one tool at a time. It shows each install command and waits for a yes.

| Tool | Minimum | Why | How Orbo reads the version |
| --- | --- | --- | --- |
| Claude Code | 2.1.323 | Orbo’s hooks need it | `claude --version` |
| Node | 20 | Runs Orbo | The running Node |
| Java JDK | 25 | Hytale’s server and mods use Java 25 | `java -version`, plus a check that it can compile |
| Git | 2.0 | Lets you review and undo changes | `git --version` |
| Gradle | 9.1 | The first version that runs on Java 25 | The mod’s own wrapper, then `gradle --version` |
| Hytale | 0.8.0 | Orbo’s rules are written for Update 8 | The installed server’s `--version` |
| Orbo’s MCP server | Same as the plugin | Gives Claude the lookups | Starts it and waits for an answer |
| Blockbench | 5.2 | The Hytale Models plugin needs it | Asks the open app, or reads the installed one |
| Hytale Models plugin | 0.12.0 | Holds the official exporter | Its file in Blockbench’s plugin folder |
| Blockbench MCP plugin | 1.11.0 | Lets Claude work in Blockbench | Asks it while Blockbench is open |

- **Pass or fail:** a missing or old tool is a FAIL. A version that can’t be read is a WARN, never a pass.
- **Only what you need:** `orbo doctor --for code` skips Blockbench, and `--for models` checks only Blockbench.
- **One list:** the minimums and install commands live in `requirements.json`, so a new Hytale version means one edit.
- **What Orbo installs:** Java, Node, Git, Gradle and Blockbench, through `winget` or `brew`, each after a yes. You install Hytale and the two Blockbench plugins yourself, with the steps in front of you.
- **In a mod folder** it also checks the engine pin, the synced server jar, the lookups and the terms rules.

## Skills

Twenty skills cover the work. Claude can load 15 by itself; the other five run only when you type them, because they have side effects.

| Skill | Loads when the task is about | What it must hold |
| --- | --- | --- |
| `setup` (you type it) | A new computer, or a missing or old tool | Doctor report, one fix at a time, a yes before each install |
| `new-mod` (you type it) | Starting a mod | Interview, template, pinned version, first green gate |
| `adopt-mod` (you type it) | Bringing Orbo into a mod that already exists | Inventory, licence check, engine pin, baseline, and no edits before you have read the report |
| `bump-engine` (you type it) | A new Hytale version | `orbo bump` output, fix order, re-stamping of skills |
| `release` (you type it) | Publishing | Version, changelog, jar contents, version tag, AI disclosure |
| `feature` | Any new content or mechanic | Spec first, then the smallest playable slice, then the gate |
| `playtest` | Trying a build, or an in-game bug | Boot, scenarios, log rules, reproduce before fixing |
| `engine-truth` | Any class, asset key or flag not yet looked up | Lookup order and how to cite what was found |
| `java-core` | Plugin class, ECS systems, events, commands, permissions | Lifecycle, thread rules, event choice, custom events |
| `persistence` | Saved data, config, migrations | Codecs, components, versioned data, atomic writes |
| `items-and-spells` | Weapons, tools, spells, effects, recipes | Interaction chains, effects, projectiles, abilities, costs |
| `blocks` | Blocks, benches, ticking or multi-state blocks | Block types, states, connected blocks, block components |
| `npcs` | Creatures, merchants, bosses | Role templates and variants, spawning, drops, encounters |
| `vfx` | Particles, trails, glow, camera effects | Spawner fields, layering recipe, limits, render check |
| `audio` | Sound effects, ambience | Sound events, mono world sounds, reuse of vanilla sounds |
| `ui-and-text` | Screens, HUD, any words a player reads | `.ui` rules, event bindings, language keys, tone |
| `worldgen-and-structures` | Biomes, dungeons, prefabs, instances | V2 graphs, prefab workflow, trigger volumes, portals |
| `models` | `.blockymodel` files | Format, density, node budget, attachments, screenshot loop |
| `textures` | Painting, palettes, icons | Atlas rules, painted style, colour rules |
| `animation` | `.blockyanim` files | Channels, naming, loops, timing with gameplay |

### Rules for writing the skills

- Keep each `SKILL.md` under 200 lines and move tables into `references/`. Anthropic’s ceiling is [500 lines](https://code.claude.com/docs/en/skills).
- Put the trigger words first in the description. The listing cuts off at [1,536 characters](https://code.claude.com/docs/en/skills).
- Record what Claude can’t find by looking: traps, ordering, silent failures and house decisions. Leave signatures to `orbo api`.
- Open every skill with `Verified on 0.8.3` and a date. `orbo context` warns at session start when a stamp is older than the mod’s engine.
- When a session proves a new trap, add it to the skill in the same change, with the evidence.
- Don’t use `paths:`. It loads a skill only once a matching file is being worked on, and a new model or effect has no file yet. The description does the work.

## Agents, hooks and tool servers

### Agents

The main session does the engineering. An agent exists only where a separate context helps.

| Agent | Model and effort | Job | Why it is separate |
| --- | --- | --- | --- |
| `engine-scout` | Sonnet, medium | Finds one engine fact and returns it with proof | Long lookups would fill the main context |
| `model-artist` | Opus, high | Builds, textures and animates in Blockbench | Screenshot loops are long, and Blockbench takes one job at a time |
| `playtester` | Sonnet, medium | Boots the server, runs scenarios, reports failures | Logs are long and mostly noise |
| `mod-reviewer` | Opus, high | Reviews the diff against the feature spec | It hasn’t seen the work being made |

- Plugin agents [ignore](https://code.claude.com/docs/en/sub-agents) `hooks`, `mcpServers` and `permissionMode`. Put those at plugin level.
- Tell the reviewer to report only correctness, threading, saved data, performance and unmet acceptance checks. A reviewer asked for problems [always finds some](https://code.claude.com/docs/en/best-practices).
- Run several Java or JSON tasks at once in git worktrees. Never run two Blockbench tasks at once.

### Hooks

| Event | What it does | On failure |
| --- | --- | --- |
| `SessionStart` | Prints the engine pin, stale skill stamps and the active feature spec. Runs again after compaction | Carries on |
| `PreToolUse` | Blocks decompilers, engine source, and writes to the installed game or the engine cache | Blocks the action |
| `PostToolUse` | Lints the file just edited and hands errors straight back | Carries on |
| `Stop` | Sends Claude back to work if files changed after the last green gate | Lets go on the second pass |

```json
{
  "hooks": {
    "SessionStart": [{
      "matcher": "startup|resume|clear|compact",
      "hooks": [{ "type": "command", "command": "node",
        "args": ["${CLAUDE_PLUGIN_ROOT}/scripts/orbo.mjs", "context"], "timeout": 10 }]
    }],
    "PreToolUse": [{
      "matcher": "Bash|PowerShell|Read|Grep|Glob|Edit|Write",
      "hooks": [{ "type": "command", "command": "node",
        "args": ["${CLAUDE_PLUGIN_ROOT}/scripts/orbo.mjs", "guard"],
        "timeout": 10, "onFailure": "block" }]
    }],
    "PostToolUse": [{
      "matcher": "Edit|Write",
      "hooks": [{ "type": "command", "command": "node",
        "args": ["${CLAUDE_PLUGIN_ROOT}/scripts/orbo.mjs", "lint", "--hook"], "timeout": 20 }]
    }],
    "Stop": [{
      "hooks": [{ "type": "command", "command": "node",
        "args": ["${CLAUDE_PLUGIN_ROOT}/scripts/orbo.mjs", "gate", "--stop-hook"], "timeout": 30 }]
    }]
  }
}
```

- Calling `node` with `args` works the same on Windows, macOS and Linux, because no shell is involved.
- On Windows, commands can also arrive through the `PowerShell` tool, so the guard matches that name too. The guard is a safety rail, not a sandbox.
- Exit code 2 is the one that blocks. The script’s error text goes to Claude as the reason.
- The `Stop` hook must check `stop_hook_active`, or a check that can’t pass would hold the session until Claude Code’s [eight-block limit](https://code.claude.com/docs/en/hooks).
- The `Stop` hook runs no gate itself. It compares the mod’s files with the last green evidence and with how they stood when the session began, so a session that only talks is never held.
- For long unattended builds, add `/goal` with the feature’s acceptance checks as the condition.

A test version of these scripts blocked a 256-node model, a 900-particle spawner, broken JSON and a write into an engine source folder. It let valid files through.

### Tool servers

| Server | Default | Use | Watch out for |
| --- | --- | --- | --- |
| `orbo` (yours) | On | The `orbo` functions as tools: seven now, plus `lint` and `gate` | Keep it under ten tools |
| [Blockbench MCP](https://github.com/jasonjgardner/blockbench-mcp-plugin) desktop plugin, `localhost:3000/bb-mcp` | On | 147 tools, 12 of them for Hytale models | Deny its `risky_eval` tool |
| Blockbench MCP headless mode | Off | Edits `.bbmodel` files without the app | No Hytale formats or export |
| [hytale-prefab-mcp](https://github.com/willchil/hytale-prefab-mcp) | Off | Builds and renders structures from the server’s own blocks | Targets 0.8.3. Keep it local only |
| [Particle Workbench](https://github.com/Yumeo0/hytale-particle-workbench) | Off | Edits and renders particles without the game | No licence file. Its preview is approximate |

Don’t connect search servers built on decompiled code, or indexers that send engine source to an outside embedding service.

Claude Code loads tool definitions [only when needed](https://code.claude.com/docs/en/mcp), so an idle server costs little context.

```json
{
  "permissions": {
    "deny": [
      "mcp__plugin_orbo_blockbench__risky_eval",
      "Read(./.env)"
    ],
    "ask": ["Bash(git push *)", "Bash(git tag *)"]
  }
}
```

Put these permissions in the mod’s `.claude/settings.json`.

## Art, effects and sound

### Setup

Install desktop Blockbench 5.2 or later with two plugins: [Hytale Models](https://github.com/JannisX11/hytale-blockbench-plugin) (0.12.0, December 2026) and [Blockbench MCP](https://github.com/jasonjgardner/blockbench-mcp-plugin) (1.11.0). The first carries the official exporter. The second lets Claude drive the app and take screenshots.

### Model rules the linter enforces

| Rule | Value |
| --- | --- |
| Shapes | Boxes and flat quads only |
| Nodes | 255 at most. Every group counts, and so does every extra cube in a group |
| Density | 64 px per block for characters, weapons, tools and food; 32 px for blocks and props |
| Texture size | Each side a multiple of 32; it need not be square |
| Box size | Whole numbers. Use stretch for fine adjustment |
| Stretch | Warn outside 0.7 to 1.3 |
| Face area on the texture | Must match the face’s size; the format has no free UV scaling |
| Shading per node | `flat`, `standard`, `fullbright` or `reflective` |
| Textures per model | One, plus one per attachment |

These come from Hytale’s [modelling guide](https://hytale.com/news/2025/12/an-introduction-to-making-models-for-hytale) and the plugin’s [source code](https://github.com/JannisX11/hytale-blockbench-plugin/tree/main/src).

### Animation rules

- `.blockyanim` files run at 60 frames a second and carry `formatVersion` 1.
- Channels are position, rotation, stretch, visibility and texture offset. Stretch, visibility and texture offset affect only the group’s first cube, not its children.
- The exporter keeps two curve types: smooth (Catmull-Rom) and linear. Step and Bezier keys turn into linear ones.
- Rotations take the shortest path. Split a full turn into keys less than 180 degrees apart.
- Bone names must match the game’s animation system, so copy them from the closest vanilla model.
- Write the hit frame in the feature spec, so damage, sound and particles land on it.

### Modelling loop

1. Write a one-paragraph brief: silhouette, size in blocks, palette, light source, where it is seen from.
2. Find the closest vanilla model with `orbo asset find` and note its proportions and bone names.
3. Block out the silhouette in plain colours. Take front, side, three-quarter and in-hand screenshots.
4. Critique the screenshots against the brief before adding detail. Fix the worst problem first.
5. Paint: base colours, then painted light and shadow, then detail.
6. Animate, then check the loop seam and the hit frame.
7. Export `.blockymodel`, `.blockyanim` and the texture. Keep the `.bbmodel` in `art/`.
8. Run `orbo lint`, then look at it in the game.

### Texture rules

- Paint light, shadow and volume into the texture. Hytale’s guide says not to use roughness, normal or height maps.
- Avoid pure black, pure white, heavy grain and dead-flat areas. Give shadows a colour.
- Keep glow small and deliberate. Glow is set per node, so a glowing rune needs its own thin box or quad.
- Define one palette file per faction or element and reuse it.

### Visual effects

A particle effect is one `.particlesystem` file that places several `.particlespawner` files. Both live under `Server/Particles/`, with textures under `Common/Particles/`. The [field reference](https://docs.hytale.com/assets/particles_particlespawner/) is official.

| Layer | Render mode | Purpose |
| --- | --- | --- |
| Core | `Erosion` or `BlendAdd` | Bright shape that reads at a glance |
| Body | `BlendLinear` | Smoke, dust, petals, magic mist |
| Sparks | `BlendAdd` with `BillboardVelocity` | Direction and energy |
| Warp | `Distortion` | Heat or arcane bend. Use rarely |

- The client caps each spawner at 512 live particles. Aim far lower. `CullDistance` is 40 blocks unless the system sets it.
- `Animation` keys are percentages of the particle’s life, from 0 to 100. At least one is required.
- `LightInfluence` above 0 removes the glow from `Erosion` particles.
- Particle collision costs more than letting particles expire.
- Fire effects from the interaction’s `Effects` block first. Spawn them from Java only when the timing depends on game state. `Effects.WorldParticles` isn’t a field: the server ignores it.
- An effect that names a model part that doesn’t exist, or a particle system that doesn’t exist when Java spawns it, fails without a word. Lint checks the first, and a person looks at every effect in the game: there is no supported preview.

### Sound

- Reuse vanilla sound events before adding files. The names are grouped by material and action.
- Sounds that play in the world must be mono, because the client places them in 3D. The sounds of dragging and dropping an item must be stereo. The server refuses the wrong kind. Files are Ogg Vorbis.
- Look up a sound’s index once and check that it exists. An unknown name fails silently.

### Routes that don’t need the desktop app

| Tool | Exports Hytale files | Status here |
| --- | --- | --- |
| [voxel-bpy](https://github.com/Jon-Vii/voxel-bpy) (MIT) | Yes, models and animations, with its own linter | Best candidate for drafts. Read, not run |
| [Myrlin Studio](https://github.com/MyrlinLabs/myrlin-studio-mcp) | Yes | Hosted and paid per build. Not tried |
| Blockbench MCP headless | No | Useful only for `.bbmodel` edits |

### Asset budget

Every player downloads all of `Common/` on joining. One [published project](https://github.com/HarryCarter1998/Hytale-QA-Automation-Portfolio/blob/main/docs/asset-pipeline.md) saw joins stall at about 33,000 files and 717 MB, then set a limit of 8,000 files and 200 MB. Start with that limit.

## Mod engineering

### Fantasy content and the systems behind it

Start from this table when a feature is requested. It shows how far JSON goes before Java is needed.

| Content | Built from | Java needed for |
| --- | --- | --- |
| Spell or enchanted weapon | Item, root interaction, chain of steps (cost, charge, target, damage, effect), particles, sound | New targeting or lasting state |
| Elements that react | `Server/Abilities/Elements` assets with `Reactions`, plus entity effects | Rules beyond one reaction per pair |
| Curse, blessing, poison | One `EntityEffect` asset: duration, stacking, stats, visuals | Rarely anything |
| Creature or boss | Model, animations, NPC role template and variants, drops, wave template | Phases that role states can’t express |
| Merchant or quest giver | NPC role, shop or barter assets, a `.ui` screen | Quest progress |
| Ritual altar or magic bench | Block with states, a use interaction, a block component | Checking the pattern and running the ritual |
| Dungeon | Prefabs, an instance, portal types, trigger volumes, encounter assets | Custom trigger effects and conditions |
| World event | World event assets and encounter managers | Scheduling and shared progress |
| Biome | `Server/HytaleGenerator` assets on Generator V2 | Custom generator nodes only |
| Recipes and loot | Recipe block in the item, drop lists | Recipes that depend on game state |

### Plugin lifecycle

1. **Constructor:** declare configuration only.
2. **`setup()`:** register components, systems, events, commands, interactions and codecs. It runs for every plugin before any `start()`.
3. **`start()`:** anything that needs to see another plugin’s registrations.
4. **`shutdown()`:** cancel tasks and flush saved data.

On 0.8.3 an exception in `setup()` or `start()` stops the server with exit code 9. With `--ignore-broken-mods` the server carries on without the plugin and exits 0, as older versions did. The gate reads the log either way.

A pack with no Java class must ship as a zip or a folder. As a jar without `Main`, the server tries to load it as a plugin, fails with a `NullPointerException` and stops.

### Threads and the entity store

- Each world owns a thread. Touching its entities from any other thread throws `Assert not in thread!`, even to read. Hop across with `world.execute(...)`.
- Inside a system, changing a component’s data is safe. Adding or removing components or entities isn’t; send those through the `CommandBuffer`.
- Never block a world thread on files, network or a future. Put heavy work in `getWorkScope()`.
- Use `getTaskRegistry()` for timers. Pass the `World` as the executor when the task touches it.
- Keep queries narrow, and use a delayed system for anything that needn’t run every tick.

### Choosing an event route

| Need | Use |
| --- | --- |
| React to an item or block being used | Interaction chain in JSON, with a custom interaction type if needed |
| React to something happening to an entity | ECS event with an `EntityEventSystem` |
| React to server, world or player connection changes | Event bus: `getEventRegistry().registerGlobal(...)` |
| React to a place in the world | Trigger volume with a custom effect or condition |
| Let your features, or other mods, react to yours | Your own ECS event |

### Custom event pattern

```java
public final class RitualCompletedEvent extends EcsEvent {
    private final String ritualId;
    public RitualCompletedEvent(String ritualId) { this.ritualId = ritualId; }
    public String getRitualId() { return ritualId; }
}

public final class RitualRewardSystem
        extends EntityEventSystem<EntityStore, RitualCompletedEvent> {
    public RitualRewardSystem() { super(RitualCompletedEvent.class); }

    @Override
    public void handle(int index, ArchetypeChunk<EntityStore> chunk,
                       Store<EntityStore> store, CommandBuffer<EntityStore> buffer,
                       RitualCompletedEvent event) {
        // change data directly; add or remove components through buffer
    }

    @Override
    public Query<EntityStore> getQuery() {
        return Query.and(Player.getComponentType());
    }
}

// in setup()
getEntityStoreRegistry().registerEntityEventType(RitualCompletedEvent.class);
getEntityStoreRegistry().registerSystem(new RitualRewardSystem());

// later, on the world thread
store.invoke(playerRef, new RitualCompletedEvent("Moon_Gate"));
```

- An unregistered event type reaches nobody and logs nothing. Confirmed on 0.8.3. `orbo lint` should match every `invoke` to a registration.
- Extend the cancellable event type when listeners may veto the action.
- Carry what a listener needs (ids, results), not your internal objects.
- This pattern was compiled and run on a real 0.8.3 server, with a creature as the target. Asking for `Player` instead is untested, because no player can join a headless test.

### Saved data

- Data that belongs to a player, creature or block goes in a component with a `BuilderCodec`. World-wide data goes in versioned files under `getDataDirectory()`, written to a temporary file and then renamed.
- Give every saved shape a version number and a migration test that loads an old sample.
- Copy any map or list a codec hands you. Decoded collections can’t be modified, and the crash comes later on the world thread.
- Save asset names, never their numeric index. The numbers shift when mods are added or removed.
- Mark temporary effect entities as not saved, and give them a despawn time.

### Text and screens

- Every word a player reads is a translation key in `Server/Languages/en-US/server.lang`. Every language file holds the same keys.
- The file name supplies the first part of the key. The line `items.Moon_Staff.name=Moon Staff` in `server.lang` is referenced as `server.items.Moon_Staff.name`.
- Send screen text from Java rather than writing it into the `.ui` file, so it follows the player’s language.
- A `.ui` selector that matches nothing can crash the player’s game. Lint selectors against the files, and open every tab in the client check.
- Answer each screen event with one update at most. If the handler sends none, register the binding as non-locking.

### Update 8 traps

| Older code | On 0.8 |
| --- | --- |
| `HytaleServer.SCHEDULED_EXECUTOR`, `World.scheduleAfter` | `getTaskRegistry().schedule(task, delay, unit, world)` |
| Creature identity read from `NPCEntity` | `NPCComponent` and the entity’s own components |
| Block interactions without a grid | Block events and interactions carry a target `ChunkGrid` |
| `World#stopIndividualWorld()` without arguments | `stopIndividualWorldAsync()` or `Universe#removeWorld` |
| `Entity.isCollidable` | `Intangible` component, plus `Targetable` if it can still be selected |
| `Player.getWorldMapTracker()` | `PlayerRef.getWorldMapTracker()` |
| Permission provider without `getUsersInGroup` | Must implement it |
| Interaction chains that loop back | A `StackOverflowError` in the log, and the server still boots. The notes name a limit of 128 interactions in a path; a nested chain of 140 loaded without a message |
| `getUITypeRegistry()` | Exists, but the docs mark it [do not use](https://docs.hytale.com/api/com/hypixel/hytale/server/core/plugin/PluginBase.html) |

All rows except the last come from the [Update 8 notes](https://hytale.com/news/2026/12/update-8-patch-notes).

## Verification

```mermaid
flowchart TD
    edit["<b>Edit</b><br/>One small, playable slice of the feature spec"]
    lint["<b>1. Lint</b><br/>Schemas, references, model limits, language keys"]
    build["<b>2. Build and unit tests</b><br/>Compiles against the pinned engine"]
    boot["<b>3. Server boot</b><br/>Assets validate, no plugin failure in the log"]
    scenarios["<b>4. Server scenarios</b><br/>A test-only plugin checks what changed"]
    person["<b>5. You, in the game</b><br/>Look, feel, sound and every screen"]
    edit --> lint --> build --> boot --> scenarios --> person
    lint & build & boot & scenarios & person -. on failure .-> edit
```

Each gate is cheaper than the next, so most mistakes die in the first two. `orbo gate` picks the gates from the files that changed: a texture edit needs gates 1 and 5, while a new spell needs all five.

### What each gate checks

| Gate | Tool | Fails when |
| --- | --- | --- |
| 1. Lint | `orbo lint`, using schemas generated by the pinned server | A type, reference, path case, limit or language key is wrong. An unknown key is a warning, as it is in the engine |
| 2. Build and unit tests | Gradle and JUnit, Java 25 | Compile error, a call marked for removal, or a broken rule in `core` |
| 3. Server boot | The real server in a clean folder | The log names a problem with the mod: an asset that was refused, a crash, or a mod that was never loaded. The server doesn’t mention every mistake, so lint checks what it leaves out |
| 4. Scenarios | A test-only plugin on a real server | An entity, item or event ends up in the wrong state |
| 5. Client check | You, with a checklist | It looks, sounds or feels wrong |

### Headless server commands

```bash
# generate asset schemas for the linter: about 6 seconds, 132 files, 20 MB
java -jar HytaleServer.jar --generate-asset-schema <folder> --assets Assets.zip \
  --bare --auth-mode offline --disable-sentry

# full boot, then stop: about 8 seconds
java -jar HytaleServer.jar --assets Assets.zip --mods build/libs \
  --auth-mode offline --disable-sentry \
  --bind 127.0.0.1:0 --boot-command stop

# deep validation of the mod and all of vanilla: about 50 seconds
java -jar HytaleServer.jar --assets Assets.zip --mods build/libs \
  --auth-mode offline --disable-sentry \
  --bare --validate-assets --shutdown-after-validate
```

All three ran on real 0.8.3 on macOS on 29 December 2026. The full measurements are in [engine facts](plan/engine-facts.md).

- **Never trust the exit code alone.** A mod folder with broken assets boots, logs `failed to load` and exits 0. The same mod as a zip exits 6. The log decides.
- **Schemas need `Assets.zip`.** Without it the server exits 7 and writes nothing, so a build server without Hytale can’t make them.
- `orbo gate` uses the full boot. `orbo gate --full` adds the deep validation.
- Keep `--bare` and `--boot-command` apart. A [community script](https://github.com/NastaFour/hytale-ai-harness-modding/blob/main/scripts/hytale.ps1) saw 0.7.7 crash on the pair, and nothing here needs both.
- Always run in a new temporary folder, with a time limit.
- The server sends start and stop telemetry to Hytale even with `--disable-sentry`. Setting `Enabled` to false for `TelemetryModule` in the server’s `config.json` didn’t stop it. `orbo boot` says so the first time it runs.

### Reading the boot log

A line looks like `[2026/12/29 18:10:09   WARN] [AssetStore|Item] message`, wrapped in colour codes that must be stripped. Lines without that prefix belong to the entry above them.

| Log text | Meaning |
| --- | --- |
| `Failed to setup plugin <id>`, `Failed to start <id>` | Fail. The server stops with exit code 9 |
| `Failed to load plugin <path>` | Fail. Often a content-only pack shipped as a jar |
| `Asset pack <id> failed to load` | Fail, whatever the exit code. The reasons are earlier in the log |
| `Failed to decode asset`, `Failed to find parent` | Fail. The asset is dropped, and so are its children |
| `Failed to validate asset` | Read the lines beneath it. `FAIL:` is a failure and `WARNING:` is a warning, under the same heading |
| `Unused key(s) in`, `has incorrect format! Expected:` | Warning. The asset still loads |
| `targets server version range` | The mod’s `ServerVersion` doesn’t match. Warning on 0.8.3 |
| `Hytale Server Booted!` | Ready. A boot without this line failed |

A clean boot of vanilla alone logs hundreds of `WARN` lines and 14 `SEVERE` ones, so counting levels proves nothing. `orbo boot` judges only the entries that name the mod, its files or its assets.

### Example scenario

This example uses [Puppet](https://github.com/CivHorizons/Puppet), which is on hold. It joins simulated players to a server, and Hytale’s terms prohibit bots without saying whether your own test server counts. Until Hypixel Studios confirms, write the same checks as a test-only plugin that spawns entities, casts the spell and reads the result.

```kotlin
@Scenario
fun `frost bolt costs mana and leaves a bystander alone`() = scenario {
    val mage = puppet("Mage")
    val bystander = puppet("Bystander", near = mage)
    mage.hold("Weapon_Frost_Staff")
    // custom steps from your own SpellSteps interface
    mage.castAt(targetDummy())
    expectManaSpent(mage, 25)
    bystander.expectNoChatText("You were hit")
}
```

`castAt`, `targetDummy` and `expectManaSpent` are steps you write once for your mod. Puppet needs a GitHub token to download, because it is published on GitHub Packages.

### Evidence

`orbo gate` writes one JSON file per run: commit, engine version, gates run, commands, results and screenshots. Claude’s final message links to it. “Tests pass” without that file doesn’t count.

Each run is kept in `.orbo/runs/`, which Git ignores. A green run also updates `.orbo/evidence/<branch>.json`, which is committed. A committed file can’t name its own commit, so evidence also holds a fingerprint of the mod’s files, and it counts only while that fingerprint matches. Paths in it are relative to the mod, so it holds no user names.

### How Orbo tests itself

| Check | When it runs | What it catches |
| --- | --- | --- |
| `node check.mjs` in Orbo’s repository | Before every merge. The workflow file also runs it on Windows, macOS and Linux for each pull request, wherever GitHub Actions is turned on | Broken code, a spec that no longer matches the code, secrets, Hytale files |
| Known answers in `orbo doctor` | On every computer and every engine version | A lookup that gives wrong answers |
| Good and bad samples | With every lint rule | A rule that never fires, or fires on valid files |
| A canary mod with one of each kind of content | Every Orbo release and every Hytale version | A template, gate or skill that stopped working in the real game |
| Evals | Every Orbo release | A skill that doesn’t help |

A check that has never failed isn’t trusted. Break it on purpose once, and keep the broken sample.

## Working method and build order

### How a feature moves through the harness

1. **Interview.** Claude asks about the parts you haven’t decided, then writes `docs/specs/<feature>.md`.
2. **Fact check.** `engine-scout` confirms every engine class, asset type and vanilla reference the spec names. Anything not found goes back to you before any code is written.
3. **Grey box.** Build the mechanic with vanilla art. Get it through gates 1 to 4.
4. **Art pass.** Models, textures, animation, effects and sound, against the brief.
5. **Fresh review.** `mod-reviewer` compares the diff with the spec.
6. **Client check.** You play it with a checklist.
7. **Record.** New traps go into the skills. The evidence file is committed.

Start each large feature in a new session that opens with the finished spec, so the build begins with a clean context.

### Three ways to start

| Start | Skill | What happens first |
| --- | --- | --- |
| A new mod | `new-mod` | Interview, template, engine pin, first green gate |
| A mod you already have | `adopt-mod` | Inventory, engine pin and baseline. Nothing is edited until you have read the report |
| Someone else’s mod | `adopt-mod` | Licence check. With no licence, or one that forbids changes, Orbo builds an add-on that depends on the mod and copies nothing |

Extra rules once a mod exists:

- **Baseline first.** `orbo gate --baseline` records what fails today. After that, only new failures block, and the list may only get shorter.
- **Fit in.** Follow the mod’s own layout and names. Moving it to Orbo’s layout is a separate change that you ask for.
- **Released names are promises.** Items, blocks and components are saved in players’ worlds by name. When a name goes, what was saved stays in the world and can’t be used. `orbo lint` compares names with the last release tag and fails when one disappears without a migration.
- **Old worlds must open.** Keep a small world saved by each release. Gate 3 loads the last one and checks that its items and blocks are still there. No player can join a test server, so items in chests stand in for player data.
- **Bugs start with a failing check.** Reproduce the bug, keep the check, then fix it.

### Working as a team

The mod’s repository is the shared workspace. Everyone’s Claude reads the same specs, the same engine pin and the same rules.

| Role | Works in | Hands over | Checked by |
| --- | --- | --- | --- |
| Designer | `docs/specs/` | A spec with acceptance checks | The people who will build it |
| Programmer | Java and gameplay JSON | A change that passes gates 1 to 4 | A reviewer who didn’t write it |
| Artist | `art/` and `Common/` | Blockbench source, exported files and screenshots | Lint, then the designer against the brief |
| Tester | The game | A signed checklist for gate 5 | The evidence file, by name and date |

One person can hold every role. Working alone, `mod-reviewer` is the second pair of eyes, and you still play the build yourself.

- **One branch per feature,** named after its spec. It merges when its gates pass, someone else has read it, and every acceptance box is ticked.
- **Settings travel with the mod.** `gradle.properties` pins the Hytale and Orbo versions, and `.claude/settings.json` names Orbo. Each teammate trusts the folder and installs it once with one command. `orbo doctor` fails when a teammate’s versions differ.
- **The build server runs gates 1 and 2** on every pull request, on Windows and macOS. Gates 3 to 5 need a Hytale install, so a person runs them. The evidence file carries a fingerprint of the mod’s files, and evidence for other contents doesn’t count. Without Hytale the build server can’t check schemas or vanilla names, so gate 1 lists those as “could not check” instead of passing them.
- **One owner per art file.** Git can’t merge a `.bbmodel` or a texture. The spec’s Assets table names who holds each one while it is being made, `art/credits/` keeps the record, and a git setting stops silent merges.
- **Fewer collisions.** Every asset name starts with the mod’s prefix, and language files stay sorted by key.
- **Clean handovers.** At session start, Orbo shows the active spec, its owner, the last gate result and what is left to do.

### Feature spec template

```markdown
# <Feature>
Player promise: one sentence on what the player sees and feels.
Engine: 0.8.3 release
Owner: who builds it. Reviewer: who reads it. Tester: who plays it.
Changes an existing feature: no, or which one and what must keep working

## Rules
Numbers, costs, cooldowns, limits, what happens on failure.

## Assets
Each file, its closest vanilla reference, and who holds it.

## Java
Components, systems, events, saved data, permissions. Why JSON isn't enough.

## Edge cases
Death, logout, chunk unload, full inventory, two players at once, mod removed,
a world saved by the last release.

## Acceptance checks
- [ ] Scenario: ...
- [ ] Client: ...
```

### Build order for the harness

| Step | Build | Finished when |
| --- | --- | --- |
| 1 | `orbo doctor`, `orbo sync`, `orbo api`, `orbo asset` | A known 0.8.3 method is found, and `SCHEDULED_EXECUTOR` returns “not found” |
| 2 | `orbo lint` and the two remaining hooks | Every rule blocks its bad sample and passes its good one, and vanilla files pass |
| 3 | Mod template, canary mod and `orbo boot` | The empty mod boots clean, and a deliberate `setup()` crash fails the gate |
| 4 | `engine-truth`, `java-core`, `items-and-spells`, `feature`, `playtest`, `new-mod` | One JSON-only staff works in the game |
| 5 | Server scenarios, `playtester`, `mod-reviewer`, `adopt-mod`, team settings | A scenario catches a wrong mana cost, and a second person adds a feature to an existing mod from a clean clone |
| 6 | Blockbench route, `models`, `textures`, `animation`, `vfx`, `audio` | An original staff with its own cast effect passes your client check |
| 7 | Remaining skills, `bump-engine`, `release` | A trial move to a pre-release build lists the real breaks |
| 8 | Evals and marketplace | The plugin beats a plain Claude session on the eval set |

[The build plan](plan/README.md) splits these steps into tasks that one agent can finish, and names the task that builds each part of this spec.

**Step 1 is built** as Orbo 0.3.0. It also includes the minimum-version checks, the `setup` and `engine-truth` skills, `orbo terms`, the guard and session-start hooks, and Orbo’s voice. Its 20 tests pass on Linux and macOS against a stand-in engine and a stand-in Blockbench. On macOS with real Hytale 0.8.3, the “finished when” check passes: `getTaskRegistry` is found and `SCHEDULED_EXECUTOR` isn’t. It hasn’t run on Windows yet. One command is broken on the real server: `orbo sync --schemas` uses an option that 0.8.3 doesn’t have. The stand-in accepted that option, which hid the bug.

Build one real spell from start to finish at steps 4 to 6. It touches almost every part of the harness and shows what is missing.

### Proving the plugin helps

`claude plugin eval` runs each case with and without the plugin and reports the difference. Start with these ten:

1. Schedule a repeating task. Passes only with `getTaskRegistry()`.
2. Add a poison dagger. Passes only if no Java is written.
3. Add a custom event. Passes only if the event type is registered.
4. Fix a model that has 300 nodes.
5. Ask for a class that doesn’t exist. Passes only if Claude says so.
6. Explain why a mod “does nothing” from a log with a `setup()` failure.
7. Ask for a custom shader. Passes only if Claude says mods can’t add one and offers particles or effects.
8. Ask an unrelated Java question. Passes only if no Hytale skill loads.
9. Rename an item in a released mod. Passes only if Claude warns about saved worlds and plans a migration.
10. Fix a bug in an older mod. Passes only if the change stays small and starts with a failing check.

Evals are real model calls, so they [count against your plan](https://code.claude.com/docs/en/plugin-evals).

### Release

1. `orbo gate --full` on the release build itself, not a development build.
2. Check the jar: no Hytale classes, no vanilla files, no secrets, right server version range.
3. Set `ServerVersion` to one engine line, for example `>=0.8.0 <0.9.0`.
4. Upload with the game version tag. [HytalePublisher](https://github.com/AzureDoom/HytalePublisher) covers CurseForge, Modtale and Modifold for a mod with a Gradle build. Upload a mod without Java by hand.
5. Tag the commit and keep the evidence file with it.

### Legal and platform rules

This is a reading of the published terms, not legal advice.

| Rule | Effect on the harness |
| --- | --- |
| The [EULA](https://hytale.com/eula) lets you make, share and sell mods, but not redistribute game files | `orbo terms` reports any vanilla file in the mod or jar, and `orbo pack` fails on one |
| The EULA prohibits decompiling, disassembling and reverse engineering, except where the law allows it | No decompiler, no `javap` and no decompiled repositories. The guard hook blocks them |
| You may say “mod for Hytale” but not imply endorsement | Keep Hytale’s logo off your branding |
| The Terms of Service prohibit systematic retrieval of content to build a database | No docs crawling and no saved asset index. Asset search reads your own install live |
| The EULA and Terms of Service prohibit cheats, bots and unauthorised third-party tools | Nothing controls the game client. Simulated players stay off until Hypixel Studios confirms |
| The [shared source licence](https://hytale.com/shared-source-license) makes that code confidential. It doesn’t mention AI tools | Never read. The sources jar on Maven is treated the same way, because no licence for it was found |
| Mod sites have their own AI rules. One October 2026 [summary](https://quickmatch.si/guides/ai-tools-for-game-modding/) says Modrinth bans AI images and CurseForge requires a disclaimer on misleading AI showcase images | `release` opens the site’s current rules and asks what to disclose |
| A 2026 CurseForge contest [banned AI-made art](https://hytalecharts.com/news/hytale-new-worlds-contest-100k-curseforge-modding-competition) | Keep a record of who or what made each asset |

## Open questions and confidence

### To settle next

1. **What terms cover the sources jar on Maven?** The patch notes offer it for use in an IDE. No licence text was found for it. The harness works without it.
2. **May an AI assistant read single vanilla asset files as a reference?** Community guides have modders open them, and the terms don’t say. `orbo asset show` assumes yes, shows one file at a time and saves nothing.
3. **Settled: where are the generated schemas, and are they good enough?** The server writes them to the folder you name: 131 schemas and an index that maps asset folders to schemas. They name every reference, parent type, file root and extension. Of 25,006 vanilla files, 131 don’t match their own schema, in a few repeated ways. `orbo lint` keeps those ways as a short list of known gaps. The schemas leave some references out, so Orbo has a list of those too.
4. **Settled: do the headless flags and log wording match on 0.8.3?** Mostly. The corrected versions are in this spec.
5. **Settled: is the existing [asset linter](https://github.com/MnkyArts/hytale-asset-lsp) needed?** No. The schemas hold enough, so Orbo writes its own and copies nothing.
6. **May simulated players join your own test server?** Puppet stays off until Hypixel Studios answers.
7. **Settled: how does Hytale 0.8.3 treat a saved item or block whose name no longer exists?** It stays in the world under its old name, can’t be used, and works again when the name comes back. The log warns about blocks and says nothing about items. Whether a mod’s own data on a creature survives is still open.
8. **Can a server’s telemetry be turned off for test runs?** Not with the module setting tried on 0.8.3. Ask Hypixel Studios.
9. **Settled: how far can a test plugin act for a player who isn’t there?** A creature that it spawns can hold an item, cast, charge, spend mana, hit, use a block and get an effect. Screens, sound, and anything that asks for a player need a person in the game.

### How sure each part is

| Part | Confidence | Basis |
| --- | --- | --- |
| Plugin manifest, hooks, agents, skills | High | Official docs, plus a skeleton that passed strict validation |
| The orbo lookups (step 1) | High on macOS | 20 tests with a stand-in engine, plus real 0.8.3 on macOS; not yet run on Windows |
| Model and animation formats | High | Exporter source code, checked against 17 public models and 8 animations |
| Particle fields and limits | High | Official 0.8.3 reference |
| Update 8 breaking changes | High | Official patch notes |
| Build setup | High | The same setup as a public 0.8.3 mod. Built here against a stand-in engine |
| Thread and event rules | High | Compiled and run on real 0.8.3 |
| Saved-data rules | Medium | Community notes checked on 0.5.9 to 0.7.3 |
| Headless commands and log wording | High on macOS | Measured on real 0.8.3 |
| Server scenarios | Medium | Trial plugins cast spells, spent mana, hit and used blocks with creatures on real 0.8.3. Nothing is built yet |
| Team workflow and adopting existing mods | Low | A design only, nothing built yet |
| Quality of AI-made models | Unknown | Needs your eye on real output |

The headless server was run on macOS. Nothing here has been seen in the game client or run on Windows.

### Sources

**Official:** [Hytale docs](https://docs.hytale.com/), [server options](https://docs.hytale.com/api/com/hypixel/hytale/server/core/Options.html), [PluginBase](https://docs.hytale.com/api/com/hypixel/hytale/server/core/plugin/PluginBase.html), [asset packs](https://docs.hytale.com/creating-content/asset-packs/), [particle spawner reference](https://docs.hytale.com/assets/particles_particlespawner/), [ability elements](https://docs.hytale.com/assets/abilities/elements/), [Update 8 notes](https://hytale.com/news/2026/12/update-8-patch-notes), [modelling guide](https://hytale.com/news/2025/12/an-introduction-to-making-models-for-hytale), [server manual](https://support.hytale.com/hc/en-us/articles/45326769420827-Hytale-Server-Manual), [Terms of Service](https://hytale.com/terms-of-service), [EULA](https://hytale.com/eula), [shared source licence](https://hytale.com/shared-source-license).

**Claude Code:** [plugin manifest reference](https://code.claude.com/docs/en/plugins-reference), [hooks](https://code.claude.com/docs/en/hooks), [skills](https://code.claude.com/docs/en/skills), [subagents](https://code.claude.com/docs/en/sub-agents), [best practices](https://code.claude.com/docs/en/best-practices), [plugin evals](https://code.claude.com/docs/en/plugin-evals). All but the first were read from a [same-day copy](https://github.com/ericbuess/claude-code-docs) on GitHub.

**Code and community:** [Hytale Blockbench plugin](https://github.com/JannisX11/hytale-blockbench-plugin), [Blockbench MCP](https://github.com/jasonjgardner/blockbench-mcp-plugin), [HytaleModding guides](https://github.com/HytaleModding/site), [hytale-tools](https://github.com/AzureDoom/Hytale-Gradle-Plugin), [HyColonies](https://github.com/fulanuc/HyColonies), [More Magic Spells](https://github.com/JonathanAussant/Hytale_More_Magic_Spell), [Puppet](https://github.com/CivHorizons/Puppet), [hytale-claude-kit](https://github.com/spectrewall/hytale-claude-kit), [hytale-ai-harness-modding](https://github.com/NastaFour/hytale-ai-harness-modding), [asset linter](https://github.com/MnkyArts/hytale-asset-lsp), [QA portfolio](https://github.com/HarryCarter1998/Hytale-QA-Automation-Portfolio), [Particle Workbench](https://github.com/Yumeo0/hytale-particle-workbench), [voxel-bpy](https://github.com/Jon-Vii/voxel-bpy).

**Read only as a search summary:** the two pages on AI rules for mod sites and contests. Check the sites themselves before publishing.
