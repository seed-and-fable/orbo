# Contracts

The shapes that more than one task depends on. Code to these exactly. The number in brackets is the task that builds each one.

Style: ES modules, Node 20, no dependencies, two spaces, single quotes, short comments that say why. Match the files already in `orbo/scripts/lib/`.

## Where things go

```
orbo/scripts/orbo.mjs              # finds and runs a command (T102)
orbo/scripts/commands/<name>.mjs   # one per command
orbo/scripts/lib/files.mjs         # walk, atomic write, fingerprint, neutral text (T107)
orbo/scripts/lib/mod.mjs           # the mod as data (T104)
orbo/scripts/lib/game.mjs          # names and files in Assets.zip, live (T202)
orbo/scripts/lib/json.mjs          # JSON with line numbers (T204)
orbo/scripts/lib/schema.mjs        # generated schemas and the validator (T203)
orbo/scripts/lib/lint.mjs          # runs the rules (T201)
orbo/scripts/lib/rules/<id>.mjs    # one per lint rule
orbo/scripts/lib/server.mjs        # starts and stops the Hytale server (T301)
orbo/scripts/lib/bootlog.mjs       # reads and judges its log (T302)
orbo/scripts/lib/build.mjs         # Gradle: compile and unit tests (T307)
orbo/scripts/lib/pack.mjs          # makes and checks the release file (T306)
orbo/scripts/lib/evidence.mjs      # writes and reads evidence (T308)
orbo/scripts/lib/gates.mjs         # picks and runs gates (T309)
orbo/scripts/lib/feature.mjs       # reads docs/specs/*.md (T310)
orbo/scripts/lib/scenario.mjs      # gate 4 (T503)
orbo/templates/mod/                # new mods (T304)
orbo/templates/scenario/           # the scenario kit (T502)
orbo/tests/<area>.test.mjs         # run by check.mjs, stand-in only
orbo/tests/samples/lint/<rule>/    # good/ and bad/ samples
orbo/tests/standin/                # the stand-in server (T103)
orbo/tests/canary/                 # the canary mod (T312)
orbo/tests/real/<name>.mjs         # run by hand, needs real Hytale
```

New tests go in new files. Leave `orbo/tests/orbo.test.mjs` alone unless your task owns it.

## Exit codes and errors

| Code | Means |
| --- | --- |
| 0 | Fine, or found |
| 1 | Not found, or a check failed |
| 2 | Bad command, or a hook that blocks |
| 3 | Could not check |

Throw `SetupError(message, fix)` for "could not check" and `UsageError(message)` for a bad command. Both are in `lib/env.mjs`. Never return an empty result when something couldn't be read.

## A command (T102)

```js
// orbo/scripts/commands/lint.mjs
export default {
  name: 'lint',
  order: 60,                       // place in orbo help
  usage: ['  orbo lint [files]    check JSON, references, models and text'],
  flags: ['hook'],                 // options without a value; json and help always exist
  numbers: ['limit'],              // options that must be numbers
  hidden: false,                   // true for hook commands such as guard
  async run({ rest, opts, say, warn, print, need }) { return 0; },
};
```

- `rest` is the words after the command. `opts` holds camelCase options.
- `print(data, text)` prints JSON with `--json` and text without it. `need('a class name')` throws `UsageError` when `rest` is empty.
- `main(argv, say, warn)` stays exported from `orbo.mjs` with the same signature, because the MCP server uses it.
- Only the module for the command being run is loaded. `help` loads them all.

## Files (T107)

```js
walk(dir)                      // relative paths with '/', sorted
writeAtomic(file, text)        // temporary file beside it, then rename
fingerprint(mod)               // 'sha256:<hex>'
neutral(text, mod)             // mod root becomes '.', home folder becomes '~', on every platform
stripAnsi(text)
fileHashes(mod)                // [{ path, hash }], the lines behind fingerprint (T308 exports it)
```

`walk` skips links, `.DS_Store`, `Thumbs.db`, `desktop.ini`, and the folders `.git`, `.gradle`, `.idea`, `build`, `node_modules`, `run` and `out`. Inside `Server/` or `Common/` it skips only `.git`, because `Server/Prefabs/build/` is real content.

`fingerprint` covers only what changes the built mod: the resource, Java, test and scenario folders, `*.gradle`, `*.gradle.kts`, `gradle.properties`, `gradle/`, `.orbo/config.json`, and from T510 on `.orbo/baseline.json`. It hashes sorted lines of `<path>\0<sha256 of content>`. Text files have CRLF turned into LF first, so Windows and Mac agree.

## The mod (T104)

```js
loadMod(cwd = process.cwd(), { needPin = true } = {})   // throws SetupError when there is no mod, or no pin and needPin is true
```

```js
{
  root, pin,                   // pin comes from projectPin()
  manifest, manifestPath,      // parsed object or null; path relative to root
  id,                          // 'Group:Name' or null
  prefix,                      // from config, else null
  hasJava,                     // true when any java folder holds a .java file
  config,                      // defaults below, with .orbo/config.json on top
  files(),                     // ModFile[], read once
}
```

```js
// .orbo/config.json, every key optional
{ "prefix": null, "resources": ["src/main/resources"], "java": ["src/main/java"], "tests": ["src/test/java"],
  "scenario": "src/scenario", "art": "art", "corePackage": null, "languages": ["en-US"],
  "budget": { "files": 8000, "megabytes": 200 } }
```

`corePackage: null` means a package named `core`, when the mod has one. When someone sets a name that no package has, lint reports it (T217).

```js
// ModFile
{ path: 'src/main/resources/Server/Item/Items/Moon_Staff.json',   // relative to root, always '/'
  abs, asset: 'Server/Item/Items/Moon_Staff.json',                // relative to its resource folder, or null
  id: 'Moon_Staff', ext: '.json',
  kind: 'asset' }  // asset | common | lang | ui | model | animation | image | sound | java | manifest | other
```

`kind` is `asset` for data under `Server/`, `lang` for `.lang`, `ui` for `.ui`, `model` for `.blockymodel`, `animation` for `.blockyanim`, `image` for `.png`, `sound` for `.ogg`, `common` for anything else under `Common/`.

## A finding (T201)

Lint, boot, build, pack and scenarios all report problems in one shape.

```js
{ rule: 'references', level: 'error',            // error | warning
  file: 'src/main/resources/Server/...json',     // relative to the mod root, or null
  line: 12, at: 'Interactions.Primary',          // either can be null
  message: 'No RootInteraction is named "No_Such_Root"',
  fix: 'Closest names: Root_Frost' }             // or null
```

Text form:

```
ERROR  src/main/resources/Server/Item/Items/X.json:12  No RootInteraction is named "No_Such_Root"  [references]
       -> Closest names: Root_Frost
```

`at` writes keys with dots and list places as `[0]`: `Spawners[0].SpawnerId`.

## A lint rule (T201)

```js
// orbo/scripts/lib/rules/particles.mjs
export default {
  id: 'particles',
  title: 'Particle limits',
  needs: ['schemas'],                          // any of 'schemas', 'game'; [] when it needs neither
  applies: (file) => /\.particlespawner$/.test(file.path),
  check(file, ctx) { return []; },             // findings for one file
  checkMod(ctx) { return []; },                // optional: whole-mod findings, skipped while Claude edits
};
```

```js
// ctx
{ mod, game, schemas,           // game and schemas are null when they can't be had
  text(file), json(file),       // cached; json() returns what parseJson returns
  unchecked(reason, fix) }      // records "could not check" for this rule
```

```js
await lint(mod, { files = null, quick = false, rules = null })     // a promise, because rules load with import
// → { ok, findings, unchecked: [{ rule, reason, fix }], files: 42, seconds: 0.8 }
```

- When something in `needs` is missing, the runner records it under `unchecked` and doesn't call the rule.
- `unchecked` is only for something the person can put right, such as installing Hytale or making the schemas. It keeps gate 1 from passing. For a limit nobody can fix, such as a file type the rule can't read, say nothing in the output and write the limit in the rule's first comment.
- `ok` means no errors. Warnings and `unchecked` don't change it, but the text output always shows both.
- Each rule has `orbo/tests/samples/lint/<id>/good/` and `bad/`. A sample is a folder laid out like a mod's root. `bad/<case>/expect.json` lists the findings it must give, as `[{ "level", "file", "at", "message" }]`, where `message` may be a part of the full text. `orbo/tests/samples/lint/<id>/game/`, when it is there, stands in for the player's `Assets.zip` and holds your own files. One test (T201) runs every sample of every rule.
- `runRules(rules, { mod, game, schemas, files, quick, reasons, read })` isn't async, and `read(file)` returns a file's bytes (T206 reads them from the archive).
- `namesOf(ctx, type)` in `rules/references.mjs` (T207) gives every name of a type, from the mod and the game.

## Game and schemas (T202, T203)

```js
withGame(opts, fn)             // fn(game), or fn(null) when Hytale isn't installed
game.has('Server/Item/Items/X.json')      // exact case
game.actual('common/icons/x.png')         // the real path when only the case differs, else null
game.ids('Item/Items', extension = null)  // Set of asset names under Server/<folder>
game.pathOf('Item/Items', 'X', extension = null)   // the full path of that asset, or null; asset names ignore case
game.list('Server/Languages/')            // full paths that start with this, sorted
game.read(path)                           // Buffer
game.file                                 // the path of Assets.zip, for messages
```

```js
loadSchemas(version)           // null when they haven't been generated
schemas.typeFor('Server/Item/Items/X.json')      // 'Item', or null
schemas.folderFor('Item')                        // { path: 'Item/Items', extension: '.json', builtIn: [], namedBy: null }
schemas.types()                                  // the sorted names of all types
schemas.check('Item', data)                      // [{ path: ['MaxStack'], kind: 'type', message, expected }]
schemas.visit('Item', data, (node, value, path, isKey) => {})   // every matching schema node, for hytaleAssetRef and others
```

Schemas live in `~/.orbo/engine/<version>/schemas/`, exactly as the server wrote them: `Schema/*.json` and `.vscode/settings.json`. They come from your own install and never go into a repository.

## JSON with line numbers (T204)

```js
parseJson(text)
// → { data, error: null | { line, column, message }, duplicates: [{ path, line }], lineOf(path) }
```

`path` is a list such as `['Spawners', 0, 'SpawnerId']`. `formatAt(path)` gives the text form.

## The server (T301)

```js
runServer({ jar, assets, mods = [], args = [], config = null, timeout = 90000, onLine = null,
            java = requireJava().command, keep = false, platform = process.platform })
// → Promise<{ exit, timedOut, seconds, limit, log, dir }>  limit is timeout in whole seconds; log is plain text without colour codes; dir is the run folder with keep, else null
```

`mods` are full paths of jars, zips or pack folders. It copies them, so the originals are never locked. It makes its own temporary folder, always adds `--auth-mode offline --disable-sentry --bind 127.0.0.1:0`, stops the whole process tree on timeout, and removes the folder afterwards. It never uses the player's own Hytale folders.

## Reading a boot (T302)

```js
readLog(text)       // → { entries: [{ time, level, source, message, extra: [] }], ready, readySeconds, stop: { code, reason }, packs, plugins }
judge(read, mod, { expectReady = true, built = [], run = null })   // read is what readLog returned → { ok, problems: Finding[], ignored: 690 }
```

`judge` uses `rule: 'boot'`. An entry belongs to the mod when it names the mod's id, a path inside the mod or its built file, or an asset id the mod defines. `built` holds the file names given to the server, and `run` is what `runServer` returned. No `Booted!` line is itself an error, unless `expectReady` is false, as in deep validation.

## Evidence (T308)

```json
{ "orbo": "0.5.0", "engine": "0.8.3", "patchline": "release", "mod": "Moon:Staffs", "modVersion": "0.1.0",
  "branch": "moon-staff", "commit": "abc1234", "dirty": true, "fingerprint": "sha256:...",
  "kinds": { "java": "sha256:...", "asset": "sha256:..." }, "base": "moon-staff, 2026-12-28T18:00:00Z",
  "when": "2026-12-29T18:00:00Z", "platform": "darwin arm64", "ok": true,
  "gates": [{ "gate": 1, "name": "lint", "needed": true, "state": "pass", "seconds": 1.2, "command": "orbo lint", "problems": [], "known": 0, "notes": [] }],
  "client": { "checks": ["The staff glows"], "signedBy": null, "date": null },
  "attachments": ["art/shots/moon-staff-front.png"] }
```

- `state` is `pass`, `fail`, `unchecked` or `skipped`. A gate with anything under `unchecked` is `unchecked`, never `pass`.
- `kinds` has one fingerprint for each kind of file, so Orbo can tell what changed since a green run without Git. `base` names what the changes were compared with, or is `null` for a full run.
- `needed` is false for a gate that had nothing to do. `ok` is true when every gate with `needed: true` is `pass`. A gap in Orbo is never a needed gate.
- Every run goes to `.orbo/runs/<time>.json`, which Git ignores and which keeps the newest 20. A green run also writes `.orbo/evidence/<branch>.json`, which is committed.
- A signature counts for exactly the files it was given for. A later run for the same files takes over `client` from the evidence.
- All text passes through `neutral()`.
- `known` counts problems already in `.orbo/baseline.json` (T510): `[{ rule, file, at, message }]`, sorted, and only ever shorter.
- `.orbo/retired.json` (T511) lists names that a release removed on purpose: `[{ name, in, why }]`.

```js
latestGreen(mod)     // newest evidence whose fingerprint matches the files now, or null
```

## Gates (T309)

| Changed file | Gates |
| --- | --- |
| Java, Gradle files | 1, 2, 3, 4 |
| `asset`, `manifest` | 1, 3, 4, and 5 when a spec has client checks |
| `lang` | 1, 3 |
| `ui` | 1, 3, 5 |
| `model`, `animation`, `image`, `sound`, `common` | 1, 5 |
| Scenario or test folders | The gate that runs them |

"Changed" means different from the last green evidence, or from the main branch when there is none. `--full` runs everything and adds the deep validation. `--only 1,3` runs a part, and its evidence can't be `ok` for the gates left out.

## Hooks

- The hook's JSON arrives on standard input. Read it once with the helper from T102.
- **PostToolUse** (`lint --hook`): exit 2 with the errors on standard error. For warnings alone, exit 0 and print `{"hookSpecificOutput":{"hookEventName":"PostToolUse","additionalContext":"..."}}`. Say nothing for a file outside a mod.
- **Stop** (`gate --stop-hook`): exit 0 when `stop_hook_active` is true, when this isn't a mod, when the files match the fingerprint saved at session start, when `latestGreen` exists, or when only a person or a missing tool is left. It holds Claude once for each state of the files. Otherwise exit 2 and name the gates to run. T311 has the full list.
- **SessionStart** (`context`): saves the starting fingerprint (T310) to `~/.orbo/sessions/<session_id>.json` and removes files there older than 30 days.
- A hook that hits its own bug must not stop the person working. Only `guard` fails closed.

## Scenarios (T502, T503)

A scenario plugin prints one JSON object per line, after a fixed word:

```
ORBO_SCENARIO {"event":"start","name":"moon bolt costs mana"}
ORBO_SCENARIO {"event":"check","name":"moon bolt costs mana","ok":false,"message":"mana spent","expected":"25","actual":"20"}
ORBO_SCENARIO {"event":"end","name":"moon bolt costs mana","ok":false,"ms":412}
ORBO_SCENARIO {"event":"unchecked","name":"moon bolt costs mana","reason":"..."}
ORBO_SCENARIO {"event":"done","total":3,"failed":1,"unchecked":0}
```

No `done` line means the run failed, whatever else was printed. `unchecked` means that a scenario could not find out. It is no pass and no failure. Ignore events with an unknown name.

## A skill

```markdown
---
name: vfx
description: Particles, trails, glow and camera effects for Hytale mods. Use when ...
---

# Visual effects

Verified on 0.8.3, 2026-12-29.
```

- Under 200 lines. Trigger words first in the description, which stays under 1,536 characters.
- `setup`, `new-mod`, `adopt-mod`, `bump-engine` and `release` have `disable-model-invocation: true`. No skill uses `paths`: it would keep a skill from loading until a matching file exists, and a new model or effect has none.
- Hold what Claude can't find by looking: traps, order, silent failures, house decisions. Leave signatures to `orbo api`.
- `facts.json` beside `SKILL.md` lists every engine name the skill relies on:

```json
{ "engine": "0.8.3", "api": ["PluginBase#getTaskRegistry"], "gone": ["HytaleServer#SCHEDULED_EXECUTOR"],
  "assets": ["Server/Item/Items/Weapon/Staff/Weapon_Staff_Frost.json"], "fields": [["EntityEffect", "Duration"]] }
```

- `node orbo/tests/real/skill-facts.mjs` (T401) checks every `facts.json` on the real engine. A claim it can't check carries its source in the text: a docs link, or "measured on 0.8.3".
- Write your own words and samples. Name vanilla assets, but never paste one.

## An agent

`orbo/agents/<name>.md` with `name`, `description`, `model`, `effort` and `tools`. Claude Code ignores `hooks`, `mcpServers` and `permissionMode` there, so `check.mjs` rejects them (T108).

## Mod settings and the Orbo pin

`gradle.properties` holds `hytale_version`, `patchline` and `orbo_version`. `.claude/settings.json` turns Orbo on and holds the permissions from the spec (T513).
