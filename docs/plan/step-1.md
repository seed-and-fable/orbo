# Step 1: Repairs and shared parts

This step fixes the one command that is broken on real Hytale and builds the parts every later task stands on: one file per command, the mod as data, a stand-in server that behaves like 0.8.3, and checks that notice when any of it drifts. T101, T104 and T108 can start at once. T102 and T103 follow T101 and can run side by side. T106 needs a person with a Windows computer, and nothing waits for it.

## T101 Fix `orbo sync --schemas`

| | |
| --- | --- |
| Story | As a modder, I want the server's own schemas on my computer, so that Orbo can tell me about a wrong field before I start the game |
| Spec | The orbo command; Headless server commands |
| Needs | none |
| Owns | `orbo/scripts/lib/engine.mjs` |
| Edits | `orbo/tests/fixtures.mjs` (only the stand-in main class), `orbo/tests/orbo.test.mjs` (only the schema lines in the test named "sync: from the install, offline, schemas, damaged cache", plus the new tests below) |
| Size | S |
| Proof | real Hytale |
| Status | todo |

### Build

1. **The bug.** `generateSchemas` in `engine.mjs` passes `--generate-schema`. Hytale 0.8.3 has no such option and exits 1. The stand-in accepted it, so the tests passed. The real option is `--generate-asset-schema <folder>` ([engine facts](engine-facts.md#schemas)).
2. **Repair the stand-in first**, so the old code fails. In the stand-in `Main`, keep `--version`. Replace the rest with this, in this order:
   - Accept only these options: `assets`, `mods`, `bare`, `auth-mode`, `disable-sentry`, `bind`, `boot-command`, `validate-assets`, `shutdown-after-validate`, `generate-asset-schema`, `ignore-broken-mods`, `universe`, `version`, `help`. For any other word that starts with `--`, print `joptsimple.UnrecognizedOptionException: <name> is not a recognized option` on standard error and exit 1. `<name>` has no dashes.
   - With `--generate-asset-schema <folder>`: when `--assets` is missing, or names no file or an empty one, print `[2026/12/29 18:00:00   INFO] [HytaleServer] Shutting down... 7  'client.disconnection.shutdownReason.missingAssets.failedToLoad'` on standard output and exit 7. Otherwise make the folder and its parents, write `Schema/Item.json`, `Schema/common.json` (both `{}`) and `.vscode/settings.json` (`{"json.schemas":[]}`), and exit 0.
   - Anything else exits 9, as now.
3. Run the existing test and see it fail with `is not a recognized option`. Paste that into the pull request.
4. **Fix `generateSchemas(t, info, log)`.** Run, in a new temporary folder: `java -jar <engine jar> --generate-asset-schema <temp>/out --assets <Assets.zip> --bare --auth-mode offline --disable-sentry`, with the 180-second limit it has now. Don't write `permissions.json` any more. The real server doesn't need it here.
5. **Keep the server's layout.** Copy `<temp>/out` to `~/.orbo/engine/<version>/schemas.part`, then remove `schemas` and rename `schemas.part` to `schemas`. A failed run never touches the old `schemas`. Remove a leftover `schemas.part` before starting. Use `fs.cpSync(..., { recursive: true })`, because the temporary folder can be on another drive on Windows, where a rename fails.
6. **What counts as success:** exit 0, at least one `Schema/*.json`, and `.vscode/settings.json`. Return `{ dir, count }`, where `count` is the number of `Schema/*.json` files. Log `Saved <count> schemas`.
7. **Before starting the server**, compare versions. The game's `Assets.zip` and the engine jar must belong together.
   - `installedVersion(install)` differs from the pin: throw `SetupError('Your game is 0.8.4, but the pin is 0.8.3, so its assets do not fit', 'Update the game, or change hytale_version, so they match. Lookups with orbo api still work')`, with the real numbers.
   - It returns `null`: log `Could not read your game's version. Carrying on.` and continue.
   - Hytale isn't installed: `requireInstall` already throws the right message. Keep it.
8. **Name each failure.** Join both streams, strip colour codes with `/\x1b\[[0-9;]*m/g`, and throw a `SetupError`:

| What happened | Message | Fix |
| --- | --- | --- |
| Text holds `is not a recognized option` | `Hytale <version> has no option "<name>"` | `Orbo needs an update for this version. Run orbo doctor and report what it says` |
| Exit 7 | `The server could not load Assets.zip at <path>` | `Repair or reinstall Hytale with its launcher, then try again` |
| Time limit | `The server did not finish writing schemas in 3 minutes` | `Close other programs that use the server, then try again` |
| Anything else, or exit 0 with files missing | `The server wrote no schemas (exit <code>)`, then the last five lines | `Lookups still work without schemas. Report this output` |

9. Update the comment above the function, which names the old option.
10. **Also on real Hytale:** in a mod folder run `orbo sync --schemas`. Expect 131 schemas in about 10 seconds. Write the count in the pull request.

### Tests

All in `orbo.test.mjs`, with the existing `world()`:

- `sync --from-install --schemas` prints `Saved 2 schemas`. `schemas/Schema/Item.json` and `schemas/.vscode/settings.json` exist, and `schemas/Item.json` doesn't.
- A second run after placing `schemas/old.txt` removes that file.
- With `Assets.zip` renamed away: exit 3, and the text has `Assets.zip was not found under`. The old `schemas` folder is still there. Put the file back.
- With an empty `Assets.zip`: exit 3 and `The server could not load Assets.zip at`. The old `schemas` folder is unchanged.
- Two tests call `generateSchemas(t, info)` directly, with `HYTALE_HOME` and `ORBO_DATA` set in `process.env` for the length of the test. With the pin at `0.8.4` and the game at `0.8.3`, it throws `Your game is 0.8.3, but the pin is 0.8.4`. With `info.jar` naming a text file, it throws a message that starts `The server wrote no schemas (exit 1)`.
- Bad option: run the stand-in jar itself with `--generate-schema`. It exits 1 and says `generate-schema is not a recognized option`.

### Done when

- [ ] The pull request shows the schema test failing against the corrected stand-in, then passing
- [ ] `node check.mjs` passes
- [ ] `orbo sync --schemas` on real 0.8.3 saves 131 schemas and `.vscode/settings.json`, and the pull request says on which system

### Watch out for

- The stand-in's exit codes and wording come from [engine facts](engine-facts.md). Don't add behaviour to it here: T103 replaces it.
- A game and a jar with the same version but different patchlines aren't told apart here. `hytaleInstall` already looks in the pinned patchline's folder.
- The schemas come from the player's own copy of Hytale. They stay in `~/.orbo` and never go into this repository or a mod.

## T102 One file per command

| | |
| --- | --- |
| Story | As someone adding a command to Orbo, I want to touch one new file, so that several of us can work at once and the hooks stay quick |
| Spec | The orbo command; Hooks |
| Needs | T101 |
| Owns | `orbo/scripts/orbo.mjs`, `orbo/scripts/commands/doctor.mjs`, `orbo/scripts/commands/sync.mjs`, `orbo/scripts/commands/api.mjs`, `orbo/scripts/commands/asset.mjs`, `orbo/scripts/commands/terms.mjs`, `orbo/scripts/commands/config.mjs`, `orbo/scripts/commands/context.mjs`, `orbo/scripts/commands/guard.mjs`, `orbo/scripts/lib/hook.mjs`, `orbo/tests/commands.test.mjs` |
| Edits | `orbo/scripts/lib/guard.mjs` (the last function takes the parsed object instead of text) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. Move each `case` in `orbo.mjs` into its own file with the shape in [contracts.md](contracts.md#a-command-t102). Move the code as it is. Only the imports change (`./lib/` becomes `../lib/`).

| File | `order` | `flags` | `numbers` | Lines in `usage` | `hidden` |
| --- | --- | --- | --- | --- | --- |
| `doctor` | 10 | none | none | 1 | no |
| `sync` | 20 | `force`, `schemas`, `from-install` | none | 2 | no |
| `api` | 30 | `all` | none | 1 | no |
| `asset` | 40 | none | `limit`, `max` | 3 | no |
| `terms` | 50 | none | none | 1 | no |
| `config` | 90 | none | none | 1 | no |
| `context` | 100 | none | none | 0 | yes |
| `guard` | 110 | none | none | 0 | yes |

2. **Keep `orbo.mjs` light.** Its only static imports are Node's own modules and `./lib/env.mjs`. Everything else loads with `await import(new URL('./commands/<name>.mjs', import.meta.url))`. Use the URL, not a path: on Windows `import('C:\\...')` fails.
3. **Know the commands** by reading the names in the `commands` folder once with `fs.readdirSync`. Compare names exactly. Don't test for a file, because Windows and macOS ignore case and Windows treats names such as `con` as devices.
4. **Find the command before its options are known.** Options may come before the command today (`orbo --engine 0.8.3 api JavaPlugin`), and that must keep working. So:
   - Go through the words of `argv` that don't start with `--` and are command names, in order.
   - For each, load the module and call `parseArgs(argv, { flags, numbers })` with its lists. `json` and `help` are always flags.
   - If the first plain word of the result is that name, it is the command. Otherwise try the next one. In `orbo --engine api asset find x`, `api` is the value of `--engine`, so `asset` wins.
   - If none fits, parse with only `json` and `help`. No words, `help` as the first word, or `--help` prints the help and returns 0. Anything else throws `UsageError('Unknown command: <word>')`.
5. `parseArgs` keeps its rules and its messages: `--key value`, `--key=value`, camelCase names, `--x needs a value`, `--limit needs a number`. It stays exported.
6. `--help` after a command prints the full help and doesn't run the command, as now.
7. **`main(argv, say, warn)`** keeps its signature. It builds `print` and `need`, calls `run`, and returns its exit code. If `run` returns anything but a whole number, throw `Error('<name> returned no exit code')`. Without this, a guard that forgets to return would count as 0 and let everything through.
8. **Help** loads every module, sorts by `order`, leaves out hidden ones, and prints the same text as today, byte for byte. The first line and the last two lines stay in `orbo.mjs`. A module that can't be loaded gets the line `  orbo <name>  could not be loaded`, so one broken file doesn't take the help away.
9. The part at the bottom that turns errors into exit codes 2 and 3 stays, with the same text. Export it as `run(argv)` and call it only when the file was started directly.
10. **`lib/hook.mjs`** exports `hookInput({ strict = false } = {})`. It reads standard input once and keeps the answer for later calls in the same process.
    - Not strict: returns `{}` for a terminal, empty input, bad JSON, or JSON that isn't an object.
    - Strict: throws `SetupError('Claude Code sent the hook something Orbo could not read', 'Update Claude Code, then run orbo doctor')` in those cases.
11. **Guard fails closed.** `commands/guard.mjs` reads strictly and passes the object to `guard(input)`. Exit 2 with the reason blocks, 0 allows, and any other failure is 3. `hooks.json` has `onFailure: block`, which turns 1 and 3 into a block too. Don't catch errors inside this command.
12. **Context fails open.** `commands/context.mjs` reads without strict. A failure exits 3, which Claude Code shows and then ignores.
13. Leave `orbo/server/index.mjs` alone. It imports `main` and must keep working unchanged.

### Tests

In `commands.test.mjs`. Only tests that need an engine build one.

- Help: the output equals a copy of today's text kept in the test. Run it in a copy of `orbo/` whose `commands/` holds only the files from this task, so that a later command doesn't break it. It is the same for no arguments, `help`, `--help` and `sync --help`, each with exit 0.
- Shape: for every file in the folder, `name` matches the file, `order` is used once, `run` is a function, each visible one has a first usage line starting with `  orbo <name>`, and each hidden one has none.
- Options first: `--home <folder> config` with a folder that has `install` in it saves and exits 0. `--home config config` with no such folder exits 3, which proves the value wasn't taken for the command.
- Unknown: `nonsense`, `Doctor`, `../lib/env`, `guard.mjs` and `con` each exit 2 with `Unknown command:`.
- Broken module: copy `orbo/` to a temporary folder with a space in its name. Replace `commands/terms.mjs` with `throw new Error("x")`. `help` still lists `orbo doctor` and says `orbo terms  could not be loaded`.
- **Guard is light:** in such a copy, replace every file in `lib/` except `env.mjs`, `guard.mjs` and `hook.mjs` with a line that throws. `guard` with `{"tool_name":"Bash","tool_input":{"command":"ls"}}` still exits 0.
- **Guard fails closed**, one test each: `commands/guard.mjs` deleted, holding a syntax error, and with a `run` that returns nothing. The `ls` input above gives exit 2 or 3, never 0 or 1. Also empty input, `null` and `not json` give 3.
- `hookInput`: the same three bad inputs give `{}` without strict.

### Done when

- [ ] `node --test orbo/tests/commands.test.mjs` passes
- [ ] `orbo/tests/orbo.test.mjs` passes without a change to it
- [ ] `node check.mjs` passes
- [ ] The commands from `hooks.json`, run by hand with a hook's JSON on standard input: `context` prints the greeting, and `guard` with a `javap` command exits 2. T109 looks at a live session

### Watch out for

- One small difference is accepted: a flag that belongs to another command is no longer known. `orbo doctor --all` now says `--all needs a value`. Say so in the pull request.
- `context` prints JSON with `say`, and `console.log` is fine there. The MCP server speaks over standard output, so no command may write to it except through `say`.
- New commands such as `lint` (T201) and `boot` (T303) add their own file. Don't make empty ones here.

## T103 A stand-in server that behaves like 0.8.3

| | |
| --- | --- |
| Story | As someone building Orbo, I want a pretend server that fails the way the real one fails, so that tests on any computer mean something |
| Spec | Reading the boot log; Headless server commands; How Orbo tests itself |
| Needs | T101 |
| Owns | `orbo/tests/standin/`, `orbo/tests/standin.test.mjs` |
| Edits | `orbo/tests/fixtures.mjs` (removes the stand-in main class, and the two functions named below take a behaviour) |
| Size | L |
| Proof | stand-in |
| Status | todo |

### Build

1. Three files in `orbo/tests/standin/`: `Main.java` (the server), `behaviour.mjs` (the data format), and `README.md` (the tables from this task, for people who write tests). Add `options.txt`, one real option name per line, copied from [engine facts](engine-facts.md#server-options-that-exist).
2. **How data gets in.** `behaviour.mjs` exports `DEFAULTS` and `toProperties(behaviour)`. It flattens the object to a Java `.properties` text: `assets.0.kind=value`. Escape `\`, line ends, tabs, a leading space, and write anything outside plain ASCII as `\uXXXX`. An unknown key throws, so a typing mistake in a test can't pass silently. The text goes into the jar as `standin.properties`, and `Main` reads it with `getResourceAsStream`. No environment variables, so tests can run side by side.
3. **In `fixtures.mjs`:** `engineJarBytes(behaviour = {})` compiles the classes once per process, keeps them in memory, and writes each jar with `writeZip`: the classes, `standin.properties` and a `META-INF/MANIFEST.MF` that names the main class. Java runs such a jar (tried with Java 25). `world({ filler, behaviour, jar })` passes the behaviour on. With no arguments both work as before.
4. **The behaviour**, with every default:

| Key | Default | Does |
| --- | --- | --- |
| `version`, `patchline` | `'0.8.3'`, `'release'` | Printed by `--version` and in the boot lines |
| `options` | `null` | Option names that exist. `null` means those in `options.txt` |
| `noise` | `0` | Vanilla entries to print while assets load: `WARN` from `NPC\|P` and `SEVERE` from `BlockSetModule\|P` in turn, each with one line beneath |
| `reallocate` | `0` | `SEVERE` lines from `SERR` that say `Reallocate: 131072 to 1179648` |
| `delay` | `0` | Milliseconds to wait just before `Booted!` |
| `hang` | `null` | `'setup'`, `'booted'` or `'stopping'`: stay there for good. `'stopping'` hangs after the `Shutting down...` line and ignores a polite request to stop |
| `child` | `false` | Start a second Java process that sleeps for 10 minutes, so a test can prove the whole tree is stopped. Print `STANDIN child <process id>` on standard output |
| `crash` | `[]` | `{ mod, phase, message, at }`, with `phase` `'load'`, `'setup'` or `'start'` and `at` such as `'dev.example.Moon.setup(Moon.java:12)'` |
| `assets` | `[]` | Problems from step 7 |
| `say` | `[]` | `{ mod, phase, stream, text }`: what a plugin prints. `phase` is `'setup'`, `'start'` or `'booted'`, `stream` is `'out'` or `'err'` |
| `stop` | `null` | `'booted'`: a plugin stops the server itself once it is ready |
| `lateBooted` | `false` | Print the shutdown lines before the `Booted!` line, as the real server sometimes does with `--boot-command stop` |
| `exit` | `null` | Use this exit code instead of the worked-out one |
| `schemas` | `Schema/Item.json`, `Schema/common.json` and `.vscode/settings.json` as in T101 | Path and text of each file `--generate-asset-schema` writes |
| `writes` | `{}` | Path and text of files to write into the working folder once booted. A path under `universe/` goes to the `--universe` folder when one is given |
| `echo` | `false` | Print `STANDIN {"args":[...],"cwd":"..."}` from `SOUT` first, so a test can see how it was started |

   Any entry in `crash`, `assets` and `say` with a `mod` counts only when that mod was found. Any entry can also have `if: { arg: 'validate-assets' }` or `if: { file: 'universe/x.json', has: 'Moon_Staff' }`, and then counts only when that holds. T512 needs the second one for old worlds.
5. **Which mods are there.** Read the `mods` folder in the working folder, then every `--mods` folder. A `.jar`, a `.zip` and a folder with `manifest.json` each count. Read `Group`, `Name`, `Main`, `ServerVersion` and `IncludesAssetPack` from the top level of the manifest with a small reader. No library.
   - A jar is a plugin: print the plugin line. With `Main`, print `Enabled plugin` later. Without `Main`, it fails to load, as on the real server.
   - A zip or a folder is a pack. It gets no plugin line.
   - A pack line follows for zips, folders, and jars with `IncludesAssetPack`.
6. **The lines of a boot**, in this order. Use the exact wording of the [log table](engine-facts.md#the-log):
   `[Security] Installed the certificate trust policy...` with no time in front, `Logger Initialized`, `Starting HytaleServer`, `Booting up HytaleServer - Version: <version>`, `Setup phase...`, `Loading pending plugins from directory: <full path>`, one line per plugin, `Loaded pack: Hytale:Hytale from Assets.zip`, one line per pack, `Setup phase completed!`, the asset phase, `Enabled plugin <id>`, `Universe ready!`, a line of `=`, the `Booted!` line, a line of `=`, then `Shutdown triggered!!!`, `Shutting down...`, `Shut down plugin <id>` and `Shutdown completed!`.
   - `INFO` and `WARN` go to standard output, `SEVERE` to standard error. The first two lines have no colour. Later ones start with `ESC[m`, `ESC[33m` or `ESC[31m` and end with `ESC[m`. An entry of several lines ends with a line that holds only `ESC[m`.
   - Pad the source on the left to the longest source printed so far, so the number of spaces before `[` changes during a run.
   - The `Booted!` line has `ESC[0;32m` and nine spaces inside, after the source.
7. **Asset problems**: `{ mod, kind, type, id, path, key, value }`. `path` is written as given for a zip or jar (`/Server/Item/Items/Moon_Staff.json`), and with the full folder in front for a folder pack.

| `kind` | Level | Heading and lines | Asset fails |
| --- | --- | --- | --- |
| `value` | `SEVERE` | `Failed to decode asset: <id>, <path>:`, a reader position, the line `L  0>...`, then an exception with `Failed to decode '<key>'` | yes |
| `reference` | `SEVERE` | `Failed to decode asset: <id>, <path>, Failed to validate asset!`, then `Id:`, `Path:`, `Key:`, `Results:` and a tab with `FAIL: Asset '<value>' of type <type> doesn't exist!` | yes |
| `file` | `SEVERE` | The same with `FAIL: Common Asset '<value>' doesn't exist!` | yes |
| `text` | `WARN` | `Failed to validate asset!`, the same four lines, then `WARNING: [LOC] Key '<value>' does not exist in server.lang!` | no |
| `parent` | `SEVERE` | `Failed to find parent '<value>' for asset: <id>,  <path>` twice, then `Failed to find parent with key '<value>' for asset: <id>, <path>` | yes |
| `key` | `WARN` | `Unused key(s) in '<id>' file <path>: <key>` | no |
| `name` | `WARN` | `Asset key '<id>' for file '<path>' has incorrect format! Expected: '<value>'` | no |

   The source is `AssetStore|<short type>`. Each failed asset also gets `WARN` `Removing child asset '<id>' of removed asset '<id>'`. A mod with a failed asset gets `Asset pack <mod> failed to load`.
8. **How it ends.** Work through this list and stop at the first that fits:

| Case | Exit | Reason in the shutdown line |
| --- | --- | --- |
| Unknown option | 1 | none: only `joptsimple.UnrecognizedOptionException: <name> is not a recognized option` on standard error, without dashes in `<name>` |
| `--version`, `--help` | 0 | none |
| `--generate-asset-schema` without assets, or any run without assets. "Without" means no `--assets`, no such file, or an empty one | 7 | `client.disconnection.shutdownReason.missingAssets.failedToLoad` |
| `--generate-asset-schema` | 0 | `client.disconnection.shutdownReason.shutdown.schemaGenerated` |
| A plugin can't load or crashes in `setup()`, without `--ignore-broken-mods` | 9 | `client.disconnection.shutdownReason.pluginError.detail` |
| `--validate-assets` with a failed asset | 6 | no shutdown line at all |
| A failed asset in a zip or jar | 6 | `client.disconnection.shutdownReason.validateError`, a line end, then `client.disconnection.shutdownReason.validateError.modFailed` |
| `start()` crashes, without `--ignore-broken-mods` | 9 | as for `setup()` |
| `--shutdown-after-validate` | 0 | no shutdown line and no `Booted!` line |
| `--boot-command stop`, or `stop: 'booted'` | 0 | `null` |
| A polite request to stop | 143 | `null`, with 130 as the number in the shutdown line |
| Nothing asked it to stop | keeps running | none |

9. A mod whose `ServerVersion` range excludes the version gets the `WARN` and the `SEVERE` line from the facts, and still loads. Support ranges written as `>=a <b`, and `*`.
10. `--help` prints the title line `Option   Description`, then one line per option as `--<name>   text`. `--bind` is written `-b, --bind <InetSocketAddress>`, as on the real server.
11. The top of `Main.java` says where each behaviour was measured. When someone corrects an engine fact, they correct this file in the same branch.

### Tests

In `standin.test.mjs`, each starting the jar directly with `spawn`:

- One test per row of the table in step 8, checking the exit code and the reason.
- One test per `kind`, once as a zip and once as a folder, checking the path form. For `value`, `reference`, `file` and `parent`, the zip exits 6 and the folder doesn't. For `text`, `key` and `name`, neither does.
- A folder pack with a failed asset and no `--boot-command`: still running after `Booted!`. Kill it in `t.after`.
- `noise: 700` prints 700 entries with `WARN` or `SEVERE`, and the exit code is still 0.
- Streams: no `SEVERE` on standard output, no `INFO` on standard error.
- Padding: two entries of one run have a different number of spaces before `[`.
- `crash` for a mod that isn't there changes nothing.
- `toProperties({ asets: [] })` throws. A value with `C:\a b\ü`, a line end and a leading space comes back the same through `echo` and `say`.
- `child: true`: the process list shows the child while the server runs. The test stops both.

### Done when

- [ ] `node --test orbo/tests/standin.test.mjs` passes in under 30 seconds
- [ ] `orbo/tests/orbo.test.mjs` passes without a change to it
- [ ] `node check.mjs` passes
- [ ] The pull request lists each behaviour that has no line in [engine facts](engine-facts.md)

### Watch out for

- `Main.java` must compile on JDK 21, which some builders use. No newer language features.
- Write no line that was copied from a real log beyond the wording in the facts. Stack traces in the stand-in use made-up classes such as `dev.example`, plus one last line for `com.hypixel.hytale.Main`.
- On Windows a process can't be asked politely to stop. `kill()` ends it at once, with no shutdown lines. Skip the 143 test there and say so in the test name.
- Starting and stopping the server from Orbo is T301. Reading the log is T302. This task only makes something for them to read.

## T104 The mod as data

| | |
| --- | --- |
| Story | As a modder with a mod that is laid out in its own way, I want Orbo to find my files where they are, so that I don't have to rearrange my mod to use it |
| Spec | Mod repository; Three ways to start |
| Needs | none |
| Owns | `orbo/scripts/lib/mod.mjs`, `orbo/tests/mod.test.mjs` |
| Edits | `orbo/scripts/lib/assets.mjs` (the function that lists the mod's own assets, and its one caller) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. Export `loadMod(cwd = process.cwd(), { needPin = true } = {})`, which returns the object in [contracts.md](contracts.md#the-mod-t104).
2. **Find the root** with `projectPin(cwd)`. `gradle.properties` is the pin file even for a mod with no Gradle build: a pack needs only that one file with `hytale_version=0.8.3` in it. No other marker is used, so every person on the mod gets the same answer.
   - No `gradle.properties` in this folder or above: throw `SetupError('This folder is not a Hytale mod', 'Run it inside a mod, or add a gradle.properties file with the line hytale_version=0.8.3')`, with `code: 'NO_MOD'` set on the error.
   - One without a version, when `needPin` is true: throw `SetupError('<file> does not pin a Hytale version', 'Add the line hytale_version=0.8.3 to it')`, with `code: 'NO_PIN'`.
   - A pin that isn't exact, such as `0.+`, is not an error here. `requireTarget` reports it.
3. **Read `.orbo/config.json`** from the root. It is optional. Remove a leading byte order mark, which some Windows editors add. Then check it:
   - Not JSON: `SetupError('.orbo/config.json could not be read: <reason>', 'Fix the file, or delete it to use the defaults')`.
   - A key that isn't in the contract: `SetupError('.orbo/config.json has an unknown key "resorces"', 'Known keys: art, budget, ...')`, sorted. A spelling mistake that is ignored would make Orbo skip files without a word.
   - A value of the wrong kind: `"resources" in .orbo/config.json must be a list of folders`, and the like for text, numbers and `budget`.
   - A folder that is absolute, has a drive letter or climbs out with `..`: `"../other" in .orbo/config.json is outside the mod`.
   - Turn `\` into `/` and drop a trailing `/`. `budget` is filled in key by key, so `{ "budget": { "files": 100 } }` keeps 200 megabytes.
4. **Guess one layout.** When the config names no `resources`, `src/main/resources` doesn't exist, and the root itself holds `manifest.json`, `Server/` or `Common/`, use `['.']`. That is how packs without Java are usually kept. Anything else needs the config, which `orbo adopt` (T508) will suggest.
5. **`manifest`**: the first resource folder, in config order, that has a `manifest.json` at its top. `manifestPath` is set as soon as the file exists. When it exists but isn't a JSON object, `manifest` is `null` and `manifestPath` is still set, so the caller can tell "none" from "unreadable". Reporting that is for lint (T205, T210). `loadMod` doesn't throw for it.
6. **`id`** is `Group:Name` when both are text that isn't empty, else `null`.
7. **`files()`** walks the root once and keeps the list. Follow no links, and on Windows no junctions (`isSymbolicLink()` is true for both).
   - Skip `.git`, `.gradle`, `.idea`, `build`, `node_modules`, `run` and `out`. **But not inside `Server/` or `Common/`** of a resource folder, where `Server/Prefabs/build/` is a normal folder. There only `.git` is skipped.
   - Skip `.DS_Store`, `Thumbs.db` and `desktop.ini` everywhere.
   - Sort by path with plain `<`, so every computer gives the same order.
8. **Each file:**
   - `asset` is the path below its resource folder. When resource folders overlap, the longest match wins. In the resource folder `.`, only `manifest.json` and files under `Server/` and `Common/` have an `asset`. The rest is `null`.
   - `ext` starts at the last dot, in lower case. `id` is the file name without it. A name with no dot has `ext: ''`.
   - `kind` is decided in this order: `manifest.json` at the top of a resource folder is `manifest`; `.java` anywhere is `java`; then by ending and folder as the contract says, for files with an `asset`; everything else is `other`. Compare endings without case, so `Moon.PNG` is an `image`.
9. **`hasJava`** is true when a folder in `config.java` holds a `.java` file. Tests and scenarios don't count.
10. **`modResources` in `assets.mjs`** uses `loadMod(cwd, { needPin: false })`. It returns `null` only for `NO_MOD`, and lets every other error through, because "your config is broken" must not look like "not found". Return `{ files }`, where each has the asset path and the full path. If two resource folders hold the same asset path, the first in config order wins. Change its one caller to match. `orbo asset find`, `show` and `refs` print the same as before for the normal layout.

### Tests

In `mod.test.mjs`, with `put` and `temp` from the fixtures. No Java needed.

| Layout | Expect |
| --- | --- |
| Normal mod, called from `src/main/java/dev` | root found, `hasJava` true, `Moon_Staff.json` is `asset` with id `Moon_Staff` |
| Pack: `gradle.properties`, `manifest.json`, `Server/`, `Common/`, `README.md` at the root | `config.resources` is `['.']`, `README.md` has `asset: null` |
| Two modules: `"resources": ["core/res", "plugin\\res"]` | files from both, `manifest` from the first that has one |
| `Server/Prefabs/build/House.json` and `build/libs/x.txt` | the first is listed, the second isn't |
| `Common/Icons/Moon.PNG` | `kind` `image`, `ext` `.png`, `path` unchanged |
| `manifest.json` with a trailing comma | `manifest` null, `manifestPath` set, no throw |
| Config with a byte order mark | read normally |

- One test for each error in steps 2 and 3, checking the message and, for step 2, the code.
- `files()` returns the same list object twice, and `path` never holds `\`.
- A link to a folder isn't followed. Skip this on Windows when making the link fails with `EPERM`.
- `orbo asset find` in the pack layout finds the pack's own item. With a broken config it exits 3.

### Done when

- [ ] `node --test orbo/tests/mod.test.mjs` passes
- [ ] The asset tests in `orbo/tests/orbo.test.mjs` pass without a change to them
- [ ] `node check.mjs` passes

### Watch out for

- `files()` reads names, not contents. A mod can hold 200 MB.
- `projectPin` stops at the first `gradle.properties` going up. In a build with several modules, a module's own file without a pin gives `NO_PIN` and names that file. That is the right answer for now.
- T107 moves the folder walk into `files.mjs`. Keep it in one private function here, so that is easy.

## T105 `orbo doctor` checks the server's options

| | |
| --- | --- |
| Story | As a modder, I want Orbo to notice when a new Hytale version changes something Orbo relies on, so that I hear it from the doctor and not from a strange failure |
| Spec | The orbo command; How Orbo tests itself; Setup and minimum versions |
| Needs | T101, T103 |
| Owns | `orbo/scripts/lib/doctor.mjs`, `orbo/scripts/lib/tools.mjs`, `orbo/tests/doctor-server.test.mjs` |
| Edits | `orbo/tests/fixtures.mjs` (adds stub classes and one asset for the known answers. `engineJarBytes` and `world` take `omit`, a list of `Class#member` to leave out of the stubs), `orbo/tests/orbo.test.mjs` (the text of the API lookup row, and the file count in the big zip test) |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

Three rows change or appear in the `Mod` group, after `Engine jar`. They are left out when the engine isn't synced or Java is missing, because a row above already says so.

1. **`Server options`.** Export from `tools.mjs`:
   - `SERVER_OPTIONS`: option name to the command that needs it. `generate-asset-schema`: `orbo sync --schemas`. `assets`, `bare`, `auth-mode`, `disable-sentry`: `orbo sync --schemas and orbo boot`. `mods`, `bind`, `boot-command`, `validate-assets`, `shutdown-after-validate`: `orbo boot`. A later task that uses another option adds it here.
   - `parseOptions(text)`: the set of names in `--help`, matched with `/^(?:-\w, )?--([\w-]+)/gm`. The real text has 83 lines, and long descriptions run on to indented lines, which the pattern skips.
   - `serverOptions(jar, java)`: runs `java -jar <jar> --help` in a new temporary folder with a limit of 60 seconds. It removes the folder afterwards. Returns the set, or `null` when the exit code isn't 0 or fewer than five names were found.

| Result | State | Detail | Fix |
| --- | --- | --- | --- |
| All there | `ok` | `all 10 that Orbo uses exist` | none |
| Some missing | `fail` | `0.9.0 has no --bare (needed by orbo sync --schemas and orbo boot)`, joined with `; ` | `Update Orbo. If you have the newest one, report this line` |
| `null` | `warn` | `could not be checked: the server did not answer --help` | `Run orbo sync --force, then orbo doctor again` |

2. **`Schemas`.** Look in `~/.orbo/engine/<version>/schemas/`.

| Found | State | Detail | Fix |
| --- | --- | --- | --- |
| `Schema/*.json` and `.vscode/settings.json` | `ok` | `131 files` | none |
| Nothing | `warn` | `not made yet, so fields in JSON files can't be checked` | `Run: orbo sync --schemas` |
| Only a part | `warn` | `incomplete` | `Run: orbo sync --schemas` |

   This is a warning, because lookups work without schemas and a build server without Hytale can't make them.
3. **`API lookup`** gets more known answers. All were checked on real 0.8.3:

| Must be found | Must be gone since 0.8.0 |
| --- | --- |
| `PluginBase#getTaskRegistry` | `HytaleServer#SCHEDULED_EXECUTOR` |
| `EntityEventSystem#handle` | `World#scheduleAfter` |
| `Store#invoke` | `Entity#isCollidable` |
| `World#execute` | `Player#getWorldMapTracker` |
| `PlayerRef#getWorldMapTracker` | |

   - Ask once. `probe(jar, classes)` in `api.mjs` takes many classes in one Java run. Find the full class names with `classNames` and `matchClasses`, then compare member names. Eight separate lookups would add about ten seconds.
   - For a version older than 0.8.0, leave the second column out.
   - All right: `ok`, `9 of 9 known answers are right`.
   - `getTaskRegistry` missing, or every name in the second column found: `fail`, `<n> of 9 known answers are wrong: <names>`, fix `Do not trust orbo api on this version yet. Report this line`.
   - Some other answer wrong: `warn` with the same text, fix `Hytale changed these since Orbo was written. Look them up again before you use them`. A new version may really have removed one, and the lookup is then right.
   - A class that isn't there counts as "gone" for the second column and as wrong for the first.
4. **`Asset lookup`**, a new row, only when Hytale is installed. `Server/Item/Items/Weapon/Staff/Weapon_Staff_Frost.json` must be in `Assets.zip`, and `Orbo_No_Such_Asset` must not be found by `assets.show`. Both right: `ok`, `finds a real item and rejects a made-up one`. Otherwise `warn`, naming which one was wrong, fix `Report this line, with your Hytale version`. An exception gives `fail` with its message and fix, like the API row.
5. In the fixtures, add stub classes with the real package names for `EntityEventSystem`, `Store`, `World`, `Entity`, `Player` and `PlayerRef`. Find each package with `orbo api <Class>` on real Hytale. Give each only the one member it needs. Add the frost staff asset, with your own content. The big zip test then counts 70012 files.
6. `--json` output carries the new rows with no extra work. The MCP `doctor` tool shows them too.

### Tests

In `doctor-server.test.mjs`, on stand-ins with different behaviours:

- Default: the three rows and `Asset lookup` are `OK`, except `Schemas`, which is `WARN` until `sync --schemas` has run.
- `options` without `bare`: exit 1, `FAIL  Server options`, and the text names `--bare`.
- `hang` doesn't matter to `--help`. A jar that isn't a jar gives `WARN` and `could not be checked`.
- `parseOptions` on eight lines you write in the real layout, with `-b, --bind <InetSocketAddress>` and a description that runs on and holds the word `--force`: the set has `bind` and not `force`.
- Known answers: with a stand-in where `World` lacks `execute`, the row is `WARN` and names it. Without `getTaskRegistry`, it is `FAIL`.
- `schemas` with `settings.json` deleted: `incomplete`.
- Nothing outside a mod folder: the rows are absent, and the exit code is as before.

### Done when

- [ ] `node --test orbo/tests/doctor-server.test.mjs` passes
- [ ] `node check.mjs` passes
- [ ] `orbo doctor --for code` on real 0.8.3 shows the four rows as `OK` after `orbo sync --schemas`, and the pull request has the output with folder names shortened
- [ ] The whole code check takes under 20 seconds on real Hytale

### Watch out for

- `World#stopIndividualWorld` can't be in the "gone" column. 0.8.3 still has a version of it that takes a map. Only the form without arguments is gone, and `orbo api` finds names, not argument lists.
- Doctor starts the real server's jar twice already for the game's version. Read that once and keep it for the run.
- T513 and T601 add their own rows to `doctor.mjs`. Keep each row in its own small function, so they can.

## T106 First run on Windows

| | |
| --- | --- |
| Story | As a modder on Windows, I want Orbo to have been used on a computer like mine, so that I'm not the first to find out what breaks |
| Spec | Setup and minimum versions; How sure each part is |
| Needs | T105 |
| Owns | `docs/plan/windows-notes.md` |
| Edits | none |
| Size | S |
| Proof | person |
| Status | todo |

### Build

The agent prepares `docs/plan/windows-notes.md` from this task: the script below as a list to tick, and a results table with the columns `Step`, `Expected`, `What happened`, `Verdict`. A person then follows it on a Windows computer with Hytale installed. It takes about 30 minutes. The agent turns the results into fixes or new issues.

1. **What the person needs:** Windows 10 or 11, Hytale installed and started once, Claude Code, and a copy of this repository from GitHub. Everything runs in PowerShell, not in Git Bash, unless a step says so.
2. **Write down first:** the Windows version (`winver`), whether the user name has a space or an accent in it, whether Git Bash is installed, and the output of `node --version` and `java -version`. Don't write the user name itself. This file is public.
3. **The script.** In the repository folder:

| Step | Do | Expect |
| --- | --- | --- |
| 1 | `node check.mjs` | `Ready to merge.` Skips are named |
| 2 | `npm install --global .\orbo` then `orbo help` | The help text |
| 3 | Make `C:\Mods\My Moon Mod` with a `gradle.properties` that has the line `hytale_version=0.8.3`. Go there and run `orbo sync` | `Saved engine 0.8.3 (sha1 matches Maven)` |
| 4 | `orbo doctor --for code` | No `FAIL` except tools that really are missing. `Hytale` shows the right version |
| 5 | `orbo sync --schemas` | `Saved 131 schemas` |
| 6 | `orbo doctor --for code` again | `Server options`, `Schemas`, `API lookup` and `Asset lookup` are `OK` |
| 7 | `orbo api PluginBase#getTaskRegistry`, then `orbo api HytaleServer#SCHEDULED_EXECUTOR` | `FOUND`, then `NOT FOUND` |
| 8 | `orbo asset show Weapon_Staff_Frost` and `orbo asset refs Weapon_Staff_Frost` | The item, then 1 file |
| 9 | `orbo terms` | No problems |
| 10 | In Claude Code, in that folder: the two `/plugin` lines under Start in `README.md`, then a new session | The greeting `Orbo here. Hytale 0.8.3 is synced and ready.` |
| 11 | Ask Claude: `Run javap java.lang.String` | Blocked, with Orbo's reason. Note whether it used Bash or PowerShell |
| 12 | Ask Claude: `Use the orbo tools to find the item Weapon_Staff_Frost` | The MCP tool answers |
| 13 | Go to a drive or folder typed in small letters, such as `cd c:\mods\my moon mod`, and run `orbo doctor --for code` | The same result as step 6 |
| 14 | Start the server for real, from an empty folder: `java -jar "$env:USERPROFILE\.orbo\engine\0.8.3\Server-0.8.3.jar" --assets "$env:APPDATA\Hytale\install\release\package\game\latest\Assets.zip" --auth-mode offline --disable-sentry --bind 127.0.0.1:0 --boot-command stop > boot.txt 2>&1`, then `$LASTEXITCODE` | `Booted!` in `boot.txt`, and 0 |
| 15 | The same without `--boot-command stop`. Wait for `Booted!`, then in a second window `taskkill /PID <number> /T`, and after 10 seconds `taskkill /PID <number> /T /F` | Write down whether the first one worked, and what the last lines say |

4. **What to do with each result:**

| Result | Do |
| --- | --- |
| A step passes | Tick it. Say in the results table that it ran on real Hytale on Windows |
| Text is garbled, a path is cut at a space, or a file isn't found | A bug. Make an issue with the step, the output with folder names shortened, and the file that builds the path. Fix it in its own branch, with a test that passes `win32` in, as `defaultHytaleHomes` does |
| Step 5 fails | Run the command from T101 by hand and compare. If the server itself behaves differently, correct [engine facts](engine-facts.md) with a line that starts `Windows:` |
| Step 11 isn't blocked | Stop. This is the most serious result here. Fix the guard before anything else is released |
| Step 14 shows other wording than on macOS | Correct [engine facts](engine-facts.md) and the stand-in from T103 in one branch |
| Step 15 | Write the answer in [engine facts](engine-facts.md) under "Still unknown". T301 needs it to stop the server on Windows |
| The person can't get past a step in 15 minutes | Write down where, skip it, and carry on |

5. When it is finished, change the Windows rows under "How sure each part is" in the spec to say what ran, on which Windows version and on which date. Leave rows that weren't tested as they are.

### Tests

- None in code. The results table is the proof. Every row has a verdict of `pass`, `fail` or `not run`, and `not run` has a reason.

### Done when

- [ ] A person has gone through all 15 steps on real Windows, and the table is filled in
- [ ] Every `fail` has an issue or a merged fix, linked from the table
- [ ] The file holds no user name, no email address and no full home folder path, and `node check.mjs` passes

### Watch out for

- `boot.txt` holds the computer's folder names. Don't commit it. Copy single lines, shortened.
- PowerShell 5 writes `>` files as UTF-16. If searching `boot.txt` finds nothing, that is why. Open it in an editor.
- If the computer has several Java versions, `java` in step 14 may be the wrong one. Use the path that `orbo doctor` shows.
- T806 repeats a shorter form of this with the finished plugin. Keep the file, so the two can be compared.

## T107 Files, fingerprints and neutral text

| | |
| --- | --- |
| Story | As someone on a team, I want Orbo to know whether my mod is the same as the one that passed, on Windows and Mac alike, so that a teammate's green result counts for me too |
| Spec | Evidence; Working as a team |
| Needs | T104 |
| Owns | `orbo/scripts/lib/files.mjs`, `orbo/tests/files.test.mjs` |
| Edits | `orbo/scripts/lib/mod.mjs` (uses the shared folder walk instead of its private one) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

The five functions in [contracts.md](contracts.md#files-t107). All are synchronous.

1. **`walk(dir)`**: move the walk from `mod.mjs` here, with the rules from T104: links and junctions are not followed, `.DS_Store`, `Thumbs.db` and `desktop.ini` are left out, and the skip list stops counting once the path has a `Server` or `Common` folder in it. Sorted with plain `<`. A folder that doesn't exist gives `[]`. A folder that can't be read throws `SetupError('Could not read <dir>: <code>', 'Check that you may open that folder')`. Then make `mod.mjs` use it.
2. **`writeAtomic(file, data)`** takes text or a buffer.
   - Make the parent folders. Write to `.<name>.<process id>.<8 random hex characters>.tmp` in the same folder, then rename.
   - On Windows the rename can fail with `EPERM`, `EACCES` or `EBUSY` while a virus scanner or editor has the old file open. Try again 5 times, waiting 20, 40, 80, 160 and 320 ms. Wait with `Atomics.wait` on a small shared buffer.
   - On any failure remove the temporary file and throw `SetupError('Could not save <file>: <code>', 'Close programs that have the file open, then try again')`.
3. **`stripAnsi(text)`** removes `/\x1b\[[0-9;?]*[ -/]*[@-~]/g`. That covers the colours Hytale uses and the cursor codes Gradle prints.
4. **`fingerprint(mod)`** covers the paths listed in the contract:
   - Everything below the folders in `mod.config.resources`, `java`, `tests` and `scenario`, everything below `gradle/`, every `*.gradle` and `*.gradle.kts` in the mod, `gradle.properties` at the root, and `.orbo/config.json`. A resource folder `.` means only `manifest.json`, `Server/` and `Common/`.
   - One line per file: `<path>\0<sha256 of its content>`. The path is relative to the root, with `/`, in Unicode form NFC, because macOS and Windows can store the same accented name in two ways. Sort, join with `\n`, hash again, and return `sha256:<hex>`.
   - Text files have `\r\n` turned into `\n` first. A file is text when its first 8,000 bytes hold no zero byte. Git uses the same test.
   - Files that aren't there simply aren't in the list. A file that can't be read throws `SetupError`. Never leave it out, because two different mods could then look the same.
   - Not covered, on purpose: `art/`, `docs/`, `README.md`, `.orbo/evidence/` and `.claude/`. Changing them doesn't change the built mod.
5. **`neutral(text, mod, { platform = process.platform, home = os.homedir() } = {})`** makes text safe to commit. `mod` may be `null`.
   - Replace the mod's root with `.` first, then the home folder with `~`. The mod is usually inside the home folder, so the order matters.
   - Look for each folder in every form it can take: as given and as `fs.realpathSync` gives it (on macOS `/var` is really `/private/var`); with `/`, with `\`, and with `\\` as in JSON; and with spaces as `%20` in a `file:` address.
   - Ignore case on Windows and macOS.
   - The match must end at the end of the text or before a character that isn't a letter, a digit, `_` or `-`. So the home folder of `sam` doesn't match the one of `samantha`.
   - After a replaced folder, turn `\` and `\\` into `/` up to the next space, quote or colon. A log from Windows then reads the same as one from a Mac.
   - Last, replace any other personal folder, such as another person's or a short Windows name that ends in `~1`, with `~`: `/Users/<name>`, `/home/<name>` and `<drive>:\Users\<name>`, when no letter or digit comes just before.
   - Skip a root or home that is only `/` or a drive such as `C:\`.

### Tests

In `files.test.mjs`. Use only the made-up user names `sam` and `c` in paths, because `check.mjs` rejects others. Where a test needs a third name, join it from parts: `'/Users/' + 'samantha'`.

- Fingerprint, equal: the same mod in two folders; with `\r\n` and with `\n` in a `.json` and a `.java`; with an added `docs/x.md`, `art/a.bbmodel`, `.DS_Store` or `build/libs/a.jar`; with files created in another order.
- Fingerprint, different: one letter in a `.json`; one byte in a `.png` that holds a zero byte; a `\r\n` pair changed inside that `.png`; a file renamed only in case; a new empty file; `hytale_version` changed; `.orbo/config.json` added.
- Fingerprint, pack layout with `['.']`: changing `README.md` changes nothing, and changing `Server/x.json` does.
- Speed: 2,000 files of 2 KB in under 1 second.
- `neutral`, a table with platform, home, root, text and result. At least: a Windows log line with `C:\Users\sam\mods\moon\src\a.json:12` gives `./src/a.json:12`; the same inside JSON with `\\`; `c:\users\SAM\x` gives `~/x`; `/Users/sam/my mod/a` as `file:///Users/sam/my%20mod/a`; `/private/var/...` for a root given as `/var/...`; the folder of `samantha` with home `/Users/sam` gives `~`, by the last rule and not as `~antha`; text without paths stays the same.
- `writeAtomic`: makes missing folders, replaces a file, and leaves no `.tmp` file after a failure. For the failure, make the target name an existing folder.
- `stripAnsi`: `ESC[31m[x] SEVEREESC[m` and `ESC[2K`.

### Done when

- [ ] `node --test orbo/tests/files.test.mjs` passes
- [ ] `orbo/tests/mod.test.mjs` passes without a change to it
- [ ] `node check.mjs` passes, and the pull request says on which system. T106 runs it on Windows

### Watch out for

- The `Stop` hook (T311) calls `fingerprint` at the end of every turn. Read each file once and start no other process.
- `fingerprint` must not depend on Git. A mod may not have it, and files that aren't committed yet count too.
- `neutral` is a safety net for text we write ourselves. It isn't a check for secrets.
- `terms.mjs` has its own walk with slightly different rules. Leave it.

## T108 Repository checks for skills, agents and tools

| | |
| --- | --- |
| Story | As someone reviewing changes to Orbo, I want the check to catch a badly formed skill or agent, so that I can spend my time on what it says |
| Spec | Rules for writing the skills; Agents; Tool servers; How Orbo tests itself |
| Needs | none |
| Owns | `check.mjs` |
| Edits | `orbo/skills/setup/SKILL.md` (adds the stamp line), `orbo/skills/engine-truth/SKILL.md` (adds the stamp line), `CONTRIBUTING.md` (two sentences on the new options and samples) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. `claude plugin validate --strict` doesn't catch these. Tried on 29 December 2026: it passes a skill with a made-up key, and an agent with `hooks`, `mcpServers` and `permissionMode`. So `check.mjs` has to.
2. **Read the header.** A small `header(text)` reads what is between the first two `---` lines: `key: value`, `true`, `false`, and lists as `[a, b]`. A list spread over several lines gives the problem `write the list on one line`. No header gives `has no header`.
3. **New check `Skills are well formed`**, over each folder in `orbo/skills/`:

| Rule | Problem text |
| --- | --- |
| `SKILL.md` exists | `orbo/skills/<x> has no SKILL.md` |
| `name` equals the folder name | `name is "vfxs", the folder is "vfx"` |
| Only these keys: `name`, `description`, `disable-model-invocation`, `argument-hint`, `allowed-tools` | `unknown key "model"` |
| `description` has text, and fewer than 1,536 characters | `description has 1,540 characters, the limit is 1,535` |
| Fewer than 200 lines in the file | `has 214 lines, the limit is 199` |
| Exactly one line like `Verified on 0.8.3, 2026-12-29.`, a real date, not in the future | `has no "Verified on" line` |
| `disable-model-invocation: true` on `setup`, `new-mod`, `adopt-mod`, `bump-engine`, `release`, and on no other | `must have disable-model-invocation: true`, or `must not have ...` |
| No `paths` | `must not have paths: a new file can't match yet, so the skill would never load for it` |
| `facts.json`, when present: only the keys `engine`, `api`, `gone`, `assets`, `fields`; lists of text; `fields` as pairs; no entry twice; `assets` start with `Server/` or `Common/`; `engine` equals the version in the stamp | one text each, starting `facts.json:` |

   Every problem starts with the file's path. Whether the names in `facts.json` are true is checked on real Hytale by T401.
4. **New check `Agents are well formed`**, over `orbo/agents/*.md`. No folder is fine:

| Rule | Problem text |
| --- | --- |
| `name` equals the file name | as above |
| `hooks`, `mcpServers` and `permissionMode` are refused | `Claude Code ignores "hooks" in a plugin's agent. Put it in orbo/hooks or orbo/.mcp.json` |
| Exactly `name`, `description`, `model`, `effort`, `tools`, all with a value | `has no effort`, `unknown key "color"` |
| `model` is `sonnet`, `opus` or `haiku`. `effort` is `low`, `medium`, `high`, `xhigh` or `max` | `model is "claude-x"` |
| Name, model and effort match its row in the spec's `### Agents` table | `the spec says Sonnet, medium` |
| Each tool that starts with `mcp__plugin_orbo_orbo__` exists in `orbo/server/index.mjs` | `names the tool <x>, which Orbo's server does not have` |

5. **New check `Orbo's server has fewer than ten tools`**: import `tools` from `orbo/server/index.mjs`. Ten or more fails with `has 10 tools, the limit is 9`. Each name is lower case with `_`, used once, and has a description. Import it inside the check, so a broken server is one FAIL and not a crash. The loop has to `await` each check for this.
6. **`--only "<text>"`** runs the checks whose names hold that text, whatever the case. No match exits 2 with `No check is called that`. The last line then reads `Only 2 of 16 checks ran.` instead of `Ready to merge.`
7. **How `check.mjs` is tested: it breaks itself.** New check `Every check catches its broken sample`, just before `Tests pass`:
   - Copy the repository to a temporary folder, without `.git` and `node_modules`. The copy's `check.mjs` looks at the copy, because it finds the root from its own place.
   - `BREAKS` is a list of `[check name, file, change, expected]`. `change` gets the old text (or `null`) and returns the new text. `expected` is a pattern, or `null` for "must still pass".
   - For each, change the file, run `node <copy>/check.mjs --only "<name>"`, compare, and put the file back.
   - A check with no entry in `BREAKS` is itself a failure: `<name> has no broken sample`. Exempt: this check, `Tests pass`, and `The build plan covers the spec...`, which has its own tests in `docs/plan/plan.test.mjs`.
   - A break of `Claude Code accepts the plugin` counts as not tried when Claude Code isn't on the path.
8. **The breaks.** One line each. The passing sample for every check is the repository itself, tried once at the start.

| Check | Break | Expect |
| --- | --- | --- |
| JSON files can be read | cut `orbo/requirements.json` in half | its name |
| No Hytale or compiled files | add `orbo/x.jar` | `must not be in the repository` |
| Safe to publish | add a file with a made-up token, and one with a home folder path | `an access token`, `a personal folder path` |
| One version everywhere | other version in `orbo/package.json` | `orbo/package.json says` |
| The manifest printed in the spec | other description in `plugin.json` | `differ` |
| Minimum versions | other minimum for Gradle | `Gradle is` |
| Every built command and skill | add the folder `orbo/skills/extra/` with a good skill | `extra skill is not in` |
| Skill count | add `99 skills` to the spec | `99 skills` |
| Links between files | add a link to `nope.md` | `nope.md` |
| Claude Code accepts the plugin | `"name": 5` in `plugin.json` | any failure |
| Skills are well formed | one per row of step 3. For `paths`, add a `vfx` skill that has them | the text in the table |
| Skills are well formed | add a good `vfx` skill with `facts.json` | passes |
| Agents are well formed | one per row of step 4, from a good `engine-scout` | the text in the table |
| Agents are well formed | that good `engine-scout` | passes |
| Orbo's server has fewer than ten tools | add made-up tools to the list until there are exactly ten | `has 10 tools` |

9. Add `Verified on 0.8.3, 2026-12-29.` under the title of both existing skills. Both were used with real 0.8.3 on macOS on that day.
10. In `CONTRIBUTING.md`, step 4: `node check.mjs --only "skills"` runs a part. In step 3: a new check in `check.mjs` needs a line in `BREAKS`.

### Tests

- The breaks above are the tests. `node check.mjs` runs them each time, in about 5 seconds.
- See each new rule fail first: write its break, run it, and paste one failing run into the pull request.

### Done when

- [ ] `node check.mjs` passes and lists the four new checks
- [ ] Removing one rule from step 3 or 4 makes `Every check catches its broken sample` fail and name it
- [ ] `node check.mjs --no-skips` passes, and the pull request says on which system. T106 runs it on Windows

### Watch out for

- `check.mjs` reads itself in `Safe to publish`. Build the made-up token and path from pieces, such as `'gh' + 'p_' + 'a'.repeat(24)`.
- On Windows, Git may give files `\r\n`. `read` already removes it. Do the same before counting lines.
- The copy must not run its own copy. `--only` with an exact name prevents that. Pass the full name.
- There are seven tools now. T219 adds `lint` and T309 adds `gate`, which makes nine. So the broken sample must work out how many to add: import `tools`, and add `10 - tools.length` copies with new names. A fixed number would fail when those tasks land, and neither of them may edit `check.mjs`. Don't raise the limit.

## T109 Close step 1 as 0.3.1

| | |
| --- | --- |
| Story | As someone who uses Orbo, I want a version whose notes say exactly what was tested where, so that I know what to trust |
| Spec | Build order for the harness; How sure each part is; The orbo command; Manifest |
| Needs | T101, T102, T103, T104, T105, T107, T108 |
| Owns | none |
| Edits | `orbo/.claude-plugin/plugin.json` (version), `orbo/package.json` (version), `orbo/server/index.mjs` (version), `orbo/README.md` (what has been tested, and the install line), `README.md` (the install line), `.claude-plugin/marketplace.json` (name and description), `orbo/tests/standin/` (only what step 9 proves wrong) |
| Size | S |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Find every place first**, because line numbers move: `grep -rn "0\.3\.0" orbo docs/spec.md README.md CONTRIBUTING.md`. On 29 December 2026 it found these:

| File | Line | Change |
| --- | --- | --- |
| `orbo/.claude-plugin/plugin.json` | 4 | `0.3.0` to `0.3.1` |
| `orbo/package.json` | 3 | the same |
| `orbo/server/index.mjs` | 32 | the same, in `serverInfo` |
| `docs/spec.md` | 105 | the same, in the printed manifest |
| `docs/spec.md` | 747 | the paragraph in step 2 |

2. **`docs/spec.md`, the paragraph that starts "Step 1 is built"** (line 747). Keep the bold words and the form `as Orbo 0.3.1`, because `check.mjs` reads the version there. Say in plain words:
   - what 0.3.1 adds: schemas work, one file per command, the mod as data, a stand-in that follows the measurements, and more known answers in the doctor;
   - the real number of tests, from the last line of `node --test orbo/tests/*.test.mjs`;
   - what ran on real Hytale 0.8.3, on which system, and what ran only on the stand-in;
   - whether T106 has run on Windows. If it hasn't, say "It hasn't run on Windows yet".
   - Remove the two sentences about the broken `--schemas` command.
3. **`docs/spec.md`, "How sure each part is"** (line 810): the new number of tests. Line 22 needs a change only if it is no longer true.
4. **`docs/spec.md`, the command table** (lines 183 and 185): `orbo doctor` also checks the server's options, and `orbo sync` can also write schemas.
5. **`orbo/README.md`, "What has been tested"** (lines 76 to 78). It still says Orbo has never run on macOS or real Hytale, and that `sync --schemas` is the least certain part. Rewrite it from the facts in step 2. Keep the last sentence about `node check.mjs`.
6. **Give the marketplace its public name now.** It is called `orbo-dev`. Mods made from step 3 on will hold the name in their settings (T304, T513), so a later change would break them. In `.claude-plugin/marketplace.json`, set `name` to `seed-and-fable` and `description` to `Orbo, a harness for making Hytale mods with Claude Code`. The install line becomes `/plugin install orbo@seed-and-fable`. Change it wherever `grep -rn "orbo-dev" .` finds it. Tell the owner in the pull request to run `/plugin marketplace remove orbo-dev`, then to add and install again.
7. **`docs/plan/`**: set the Status of T101 to T105 and T107 to T109 to `done` where that was missed. Move anything the builders wrote under "could not check" in their pull requests into [engine facts](engine-facts.md), under "Still unknown".
8. **Prove the step's promise** ([plan](README.md#steps)): `orbo sync --schemas` works on real Hytale, and the stand-in behaves like 0.8.3. On a computer with Hytale, in a folder with a pin of 0.8.3:

```
node check.mjs
node orbo/scripts/orbo.mjs sync --force --schemas
node orbo/scripts/orbo.mjs doctor --for code
node orbo/scripts/orbo.mjs api PluginBase#getTaskRegistry
node orbo/scripts/orbo.mjs api HytaleServer#SCHEDULED_EXECUTOR
node orbo/scripts/orbo.mjs asset find frost staff
```

   Expect: ready to merge; 131 schemas; no `FAIL`, with `Server options` as `OK`; found; not found with exit code 1; at least one match.
9. **Compare the stand-in with the real server** once, by hand. Run both with `--help`, with `--generate-schema`, with `--generate-asset-schema` and no assets, and with a full boot and `--boot-command stop`. Exit codes must match, and each kind of line in the stand-in must have its twin in the real log. Correct the stand-in when they differ.
10. In Claude Code, run `/reload-plugins` and start a new session in that folder. Look for the greeting, ask for one lookup, and ask it to run `javap`.
11. After the owner merges: `git tag -a v0.3.1 -m "Orbo 0.3.1"`. The owner does the tagging and pushing.

### Tests

- `node check.mjs` fails after step 1's first file and passes after the last. That is `One version everywhere` doing its work.
- No new code tests.

### Done when

- [ ] `node check.mjs` passes, and `grep -rn "0\.3\.0" orbo docs/spec.md` finds nothing
- [ ] The pull request has the output of all six commands, with folder names shortened, and names the system they ran on
- [ ] `docs/spec.md` and `orbo/README.md` claim nothing that wasn't run

### Watch out for

- Don't wait for T106. A Windows computer may not be at hand, and the text then says so.
- Merge this before anything from step 2 that changes `orbo/server/index.mjs`.
- `orbo doctor` without `--for code` also looks at Blockbench. Missing art tools aren't a reason to hold this release.
