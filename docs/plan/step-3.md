# Step 3: Template, boot and gate

This step gives a modder a new mod that boots clean, one command that runs every check, and proof of the result that a team can share. It also gives Orbo its own canary: a small mod with one of each kind of content, and a set of breaks that must be caught on real Hytale.

T301, T302, T304, T307 and T308 can run at once. T305 follows T304, T306 follows T307, T303 needs the first ones, and T309 ties them all together. T312 can start as soon as T304 is merged.

## T301 Start and stop the server

| | |
| --- | --- |
| Story | As a modder, I want Orbo to start a real server for a check and leave nothing behind, so that I can run it fifty times a day without a slow computer or a stray Java process |
| Spec | Headless server commands |
| Needs | T103, T107 |
| Owns | `orbo/scripts/lib/server.mjs`, `orbo/tests/server.test.mjs` |
| Edits | none |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. Export `runServer` with the shape in [contracts.md](contracts.md#the-server-t301), plus three optional keys: `java` (path of the Java command, default `requireJava().command`), `keep` (default `false`), and `platform` (default `process.platform`, for tests). The result also has `dir`: the run folder when `keep` is true, else `null`.
2. **The run folder.** `fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'orbo-boot-')))`. The server writes everything into its working folder, so this folder is the `cwd` of the process. Write `config` as `config.json` there when it is given.
3. **The mods.** `mods` is a list of full paths. Each is a `.jar`, a `.zip` or a pack folder. Copy each into `<run folder>/orbo-mods/` under its own name. Running from a copy means Windows never locks the file in `build/libs`. Two with the same name throw `Error('Two mods are called moon-0.1.0.jar')`. When the list isn't empty, pass `--mods <run folder>/orbo-mods`.
4. **The command**, as a list and without a shell, in this order:

```
java -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8 -Dorbo.run=<name of the run folder>
     -jar <jar> --assets <assets> [--mods <folder>] --auth-mode offline --disable-sentry
     --bind 127.0.0.1:0 <args>
```

   - `--bind 127.0.0.1:0` is always there, so no other computer can reach the server, and port 0 lets several run at once. If `args` holds `--bind` or `-b`, throw `Error('runServer always binds to 127.0.0.1')`. It works together with `--bare` too (measured on 0.8.3).
   - The two encodings matter on Windows, where Java otherwise writes the console's code page and names such as `Mö` arrive broken.
   - `-Dorbo.run` marks the process, so step 9 can recognise it.
   - Never pass `--client-pid`. On 0.8.3 a server with that option kept running after the named process had ended, so it protects nobody.
5. **Start it** with `spawn` and `stdio: ['ignore', 'pipe', 'pipe']`, `windowsHide: true`, and `detached: platform !== 'win32'`. On macOS and Linux `detached` makes a new process group, so the whole tree can be stopped at once. On Windows it would open a console window.
6. **The log.** Call `setEncoding('utf8')` on both streams. Split each into lines on its own, so half a line of one never joins the other. `INFO` and `WARN` come on standard output, `SEVERE` on standard error. Append each finished line to one list in the order it arrives, after `stripAnsi`. Call `onLine(line)` for each. An error thrown by `onLine` stops the server and rejects. When a stream ends, its last line without a line end counts too. `log` is the list joined with `\n`.
7. **Stop the tree** with one function, `stopTree(pid, platform)`:
   - macOS and Linux: `process.kill(-pid, 'SIGKILL')`. Ignore `ESRCH`.
   - Windows: `spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true })`. Without `/T` a second Java stays: the `java.exe` that Oracle puts on the `PATH` starts another one.
   - There is no polite stop first. The run folder is thrown away, so nothing needs saving.
8. **When it ends:**

| What happened | `exit` | `timedOut` |
| --- | --- | --- |
| The server ended by itself | its exit code | `false` |
| `timeout` milliseconds passed, and `stopTree` was called | `null` | `true` |
| Java couldn't be started | throw `SetupError('Could not start Java: <code>', 'Run orbo doctor')` | |

   `limit` is `timeout` in whole seconds, for the message after a time limit. `seconds` also holds the time that stopping took.
   Wait for the `close` event, not `exit`, because lines still arrive after `exit`. After `stopTree`, wait at most 5 seconds for `close`, then go on. Then remove the run folder with `fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })`. Windows holds files for a moment after a process ends. If it still fails, leave the folder and carry on: step 9 tries again next time. `seconds` has one decimal.
9. **Nothing may stay behind, even when Orbo itself is killed.**
   - While a server runs, handle `SIGINT`, `SIGTERM` and, except on Windows, `SIGHUP`: stop the tree, remove the folder, remove the handlers, then send the same signal to the own process again. A detached child doesn't get the Ctrl+C from the terminal, so this is needed. An `exit` handler does the same work without the signal.
   - Before the start, write `<dataDir>/run/<pid of Orbo>-<name of the run folder>.json` with `{ "pid": <server>, "orbo": <pid of Orbo>, "dir": "...", "mark": "<name of the run folder>" }` through `writeAtomic`. Remove it at the end.
   - Each `runServer` first reads that folder. For a file whose `orbo` process is gone (`process.kill(pid, 0)` throws `ESRCH`), look at the command line of `pid`. Only when it contains `-Dorbo.run=<mark>` call `stopTree`. A process id is used again by the system, so never stop one without that text. Then remove the folder, but only if its name starts with `orbo-boot-` and it is directly in `os.tmpdir()`. Then remove the file.
   - Read a command line with `ps -o command= -p <pid>` on macOS and Linux. On Windows: `powershell -NoProfile -NonInteractive -Command "(Get-CimInstance Win32_Process -Filter 'ProcessId=<pid>').CommandLine"`. When that fails, leave the process alone and keep the file.
10. It never reads or writes the player's Hytale folder, apart from passing the path of `Assets.zip`.

### Tests

In `server.test.mjs`, with the stand-in from T103. Set `ORBO_DATA` to a temporary folder.

- Normal run with `--boot-command stop`: `exit` 0, `timedOut` false, the log has `Booted!`, no `\x1b`, and the run folder is gone.
- `echo: true`: the arguments hold `--auth-mode`, `offline`, `--disable-sentry`, `--bind`, `127.0.0.1:0`, and `cwd` starts with `orbo-boot-`. `args: ['--bind', '0.0.0.0:1']` throws.
- Exit code 9 from a `setup` crash comes back as 9.
- `hang: 'booted'` and `child: true` with `timeout: 3000`: `timedOut` is true, `exit` is null, it returns in under 9 seconds, and neither Java process is alive afterwards. Find them by the `-Dorbo.run` text and by the child's id from the log.
- `TMPDIR` (on Windows `TEMP` and `TMP`) is a folder named `My Temp ü`: works.
- A mod called `Moon Staffs.jar` is found, and the original can be deleted while the server runs.
- `config: { a: 1 }` is in `config.json`. Check with `keep: true`, then remove the folder.
- `onLine` gets every line of `log` once, in the same order. An `onLine` that throws rejects, and no process is left.
- Killed Orbo: a small Node script calls `runServer` with `hang: 'booted'`. Kill the script with `SIGKILL`. The next `runServer` stops the leftover. A record whose `pid` belongs to a harmless other process, started by the test, leaves that process running.
- `SIGINT` to such a script stops the server. Skip on Windows and say so in the test's name.
- `java: '/nope/java'` throws the `SetupError`.

### Done when

- [ ] `node --test orbo/tests/server.test.mjs` passes, and `ps` or Task Manager shows no Java from Orbo afterwards
- [ ] On a computer with Hytale: vanilla boots with `--boot-command stop`, exits 0, and the pull request gives the seconds and the system
- [ ] `node check.mjs` passes

### Watch out for

- The real server doesn't stop when its standard input closes, so closing it is no way to end it.
- With `--boot-command stop` the lines `Shutting down...` can come before `Booted!`. Don't stop reading at either one.
- T106 finds out how a server stops on Windows. If its notes are there, read them first, and correct step 7 if they disagree.
- Judging the log is T302. Printing anything is T303. This file prints nothing.

## T302 Read and judge the log

| | |
| --- | --- |
| Story | As a modder, I want Orbo to pick my mod's problems out of a log with hundreds of lines about the game itself, so that I see three real mistakes and not 700 false ones |
| Spec | Reading the boot log; What each gate checks |
| Needs | T104, T107, T204 |
| Owns | `orbo/scripts/lib/bootlog.mjs`, `orbo/tests/bootlog.test.mjs`, `orbo/tests/samples/logs/` |
| Edits | none |
| Size | L |
| Proof | stand-in |
| Status | todo |

### Build

1. Export `readLog(text)` and `judge(read, mod, { expectReady = true, built = [], run = null })`, where `read` is what `readLog` returned, with the shapes in [contracts.md](contracts.md#reading-a-boot-t302). `built` holds the file names that were given to the server, such as `['moon-0.1.0.jar']`. `run` is what `runServer` returned. Add both to the contract in this branch.
2. **`readLog`.** Remove colours with `stripAnsi`, and turn `\r\n` and `\r` into `\n`. A line that matches this starts an entry:

```js
/^\[(\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d)\s+([A-Z]+)\]\s+\[([^\]]+)\] ?(.*)$/
```

   Every other line goes to `extra` of the entry above. Lines before the first entry are dropped. `packs` are the ids in `Loaded pack: <id> from ...`. `plugins` are the ids in `Enabled plugin <id>`. `stop` comes from `Shutting down... <code>  '<reason>'`, else `null`. `ready` is true when `Hytale Server Booted!` stands anywhere, also after `Shutting down...`: the real server prints them in either order. `readySeconds` adds up the parts of `took 5sec 335ms 438us 83ns`.
3. **Which entries belong to the mod.** Look only at `WARN` and `SEVERE`. Turn `\` into `/` first. The message and `extra` together must hold one of these:
   - the mod's id, with no letter, digit, `_` or `:` beside it. `ThirdParty(Moon:Staffs)` in a stack trace counts;
   - a name from `built` at the end of a path;
   - a path that ends in the `asset` of one of `mod.files()`, with `/` before it. Jars and zips log `/Server/Item/Items/Moon_Staff.json`, folders log the full path;
   - the id of an `asset` file, written in quotes, after `asset: `, `interaction ` or `item `, or before `=>`. Use only ids with an underscore, because a mod may replace a vanilla asset called `Fox`, and vanilla's own noise names those.
   - The source is `<Name>|P`, where `Name` comes from the manifest: that is the mod's own logger.
   All other entries are counted in `ignored`. Never judge by the wording alone: vanilla logs hundreds of `Failed to find ...` lines and 14 `SEVERE [SERR] Reallocate: ...` lines.
4. **Drop these even when they belong to the mod:** `Task took <time> ...` (a slow-task note that names only a Java class); `Removing child asset '<id>' of removed asset ...` and `Missing interaction <id>` when that id already has an error; and in `Unused key(s)` entries from `AssetStore|TriggerEffectAsset`, keys that end in `.Type`. The server prints that last one for every vanilla trigger file too, so it is the engine's mistake.
5. **Turn each entry into findings.** First match wins. All have `rule: 'boot'`. `<reason>` is the first line of `extra` without its Java package, such as `IllegalStateException: no config`.

| Log text | Level | Message | Fix |
| --- | --- | --- | --- |
| `Failed to setup plugin <id>` | error | `The plugin crashed in setup(): <reason>` | null |
| `Failed to start <id>` | error | `The plugin crashed in start(): <reason>` | null |
| `Failed to load '<id>' because the dependency '<x>' could not be found` | error | `<x> is missing, so the server refused this mod` | `Put its jar in .orbo/mods/, or list it under OptionalDependencies` |
| `Failed to load manifest file!` or `Failed to load manifest for pack` | error | `The server could not read manifest.json, so it skipped the mod` | `Run orbo lint` |
| `Failed to load plugin <path>` | error | `The server could not load <file name> as a plugin: <reason>` | without `Main` in the manifest: `A mod without Java must be a zip. orbo pack makes one`; else `Check that Main in manifest.json names a class that exists` |
| `targets server version range '<a>' ... version '<b>'` | warning | `ServerVersion is <a>, but the server is <b>` | `Set it to ">=0.8.0 <0.9.0"`, worked out from the pin |
| `Failed to decode asset: <id>` | error | `<id> could not be read: <last line of extra that starts with "Failed to decode" or names an exception>` | null |
| `Failed to find parent '<x>'`, `Failed to find parent with key '<x>'` | error | `No parent is named "<x>"` | null |
| `Failed to validate asset`, or any entry with lines `FAIL:` or `WARNING:` in `extra` | `FAIL:` error, `WARNING:` warning | one finding per such line, with its text. Shorten `com.hypixel.….ParticleSpawner` to `ParticleSpawner` | null |
| `Unused key(s) in '<id>' file <path>: <keys>` | warning | `The server does not know <keys>` | null |
| `has incorrect format! Expected: '<x>'` | warning | `The name should be <x>` | null |
| source `NPC\|P`, `FAIL: <path>: <exception>: <text>` | error | `<text>` | null |
| `LoadedAssetsEvent` or `Failed to fetch damage value` in the message, and `extra` starts with `java.lang.StackOverflowError` | error, once per log | `Interactions call each other in a circle` | `Break the loop. Fields such as Next and Failed must not lead back` |
| `Exception in thread ... potentially caused by <id>:` | error | `The mod crashed while the world was running: <reason>` | null |
| `Failed to dispatch event`, `Scheduled task ... failed` | error | `The mod crashed in an event handler: <reason>`, or `in a scheduled task` | null |
| `Asset pack <id> failed to load` | error, only when nothing else gave an error | `The asset pack did not load, and the log does not say why` | `Run orbo boot --keep and read the log` |
| anything else | `SEVERE` error, `WARN` warning | the message, cut at 300 characters | null |

6. **File, line and `at`.** An asset finding gets the `path` of the matching file. The line comes from `Key: <key>` in `extra`, or `Failed to decode '<key>'`: turn `Spawners.0.SpawnerId` into `Spawners[0].SpawnerId` for `at`, and find the line with `parseJson(text).lineOf(path)` from T204. A Java finding takes the first `at ThirdParty(<id>)//<class>.<method>(<File>.java:<line>)` and the `java` file whose path ends in the package folders and that name.
7. **Checks on the whole log**, only with `expectReady`. These catch mods that fail without a word. Each is an error:

| When | Message | Fix |
| --- | --- | --- |
| The id is in no `- <id> from path`, `Loaded pack` or `Enabled plugin` line, and nothing else gave an error | `The server never found this mod` | `Run orbo pack and check that manifest.json is at the top of the file` |
| The mod has files under `Server/` or `Common/`, and its id isn't in `packs` | `The server loaded none of the mod's assets` | `Set "IncludesAssetPack": true in manifest.json` |
| The mod has Java, its id isn't in `plugins`, and nothing else gave an error | `The plugin was never enabled` | `Run orbo boot --keep and read the log` |
| `ready` is false | `The server stopped with code 9 before it was ready`, without `with code` when there is none, or with `run.timedOut`: `The server was not ready after 90 seconds`, where the number is `run.limit` | null |

   With `expectReady: false`, `Asset validation FAILED` with no other error gives the same text as `Asset pack ... failed to load`. `--bare` prints no `INFO` lines, so such a log can't prove that the mod was there at all. Say that in a comment, and don't guess.
8. A crash of another mod: when `ready` is false and no error belongs to the mod, look for `Failed to setup plugin`, `Failed to start` or `Failed to load` of another id, and add `Another mod stopped the server: Other:Library` as an error.
9. **Same problem once.** Drop findings with equal `file`, `at` and `message`. The server prints a missing parent three times. Sort errors first, then by file and line. `ok` is true without errors.

### Tests

Samples are short logs **written by hand** in `orbo/tests/samples/logs/<name>.log`, with the wording above and the mod `OrboTest:Sample` in `orbo/tests/samples/logs/mod/`. Never copy a real log: it holds folder names and vanilla content. Each has at least 5 lines of made-up vanilla noise (`WARN [NPC|P]`, `SEVERE [BlockSetModule|P]`). `cases.json` lists what each must give, and one test runs them all.

| Sample | Must give |
| --- | --- |
| `healthy` (also a `Task took` line with the mod's class) | ok, 0 findings, `ignored` above 5 |
| `late-ready` (`Shutting down...` before `Booted!`) | ok |
| `setup-crash` (exit 9), `start-crash` | crash with Java file and line, and `stopped with code 9` |
| `ignored-crash` (crash, then `Booted!`) | the crash, although it was ready |
| `jar-without-java` (names only the path of the jar) | `could not load`, with the zip fix |
| `bad-value-zip` (no `Shutting down...` line) | decode error `at` `MaxStack`, never ready, no line about `Removing child asset` |
| `quiet-folder` (boots and is broken: full paths, a parent printed three times, two missing references, a missing icon, wrong name, unknown key, missing text) | 4 errors, 3 warnings |
| `wrong-version` | 1 warning, ok |
| `missing-dependency`, `broken-manifest` | 1 cause each. `broken-manifest` has `Booted!` |
| `no-asset-pack` (clean log, no `Loaded pack`), `never-enabled` | the errors from step 7 |
| `npc-role`, `loop`, `tick-crash`, `event-crash`, `task-crash`, `own-logger` (`SEVERE [Sample\|P]`) | 1 error each |
| `trigger-type` | ok, 0 findings |
| `killed` with `run.timedOut` | `not ready after 90 seconds`, from `run.limit` |
| `other-mod` | `Another mod stopped the server` |
| `deep-bad`, `deep-ok` with `expectReady: false` | 1 error; ok |
| `windows` (paths with `C:\\Users\\sam\\...` and `\r\n`) | the same as `quiet-folder` |

- `readLog` on empty text: no entries, `ready` false, and `judge` gives `The server stopped before it was ready`.
- A mod file `Fox.json` and vanilla noise that names `'Fox'`: ignored.
- Speed: 200,000 lines in under 2 seconds.

### Done when

- [ ] `node --test orbo/tests/bootlog.test.mjs` passes, and the pull request shows `ignored-crash` and `no-asset-pack` passing as "ok" before their checks existed
- [ ] On a computer with Hytale, a boot of vanilla with a one-file healthy mod gives 0 findings, and `ignored` is above 500
- [ ] `node check.mjs` passes

### Watch out for

- The exit code proves nothing: `quiet-folder`, `ignored-crash`, `broken-manifest`, `no-asset-pack` and the crashes in events and tasks all exit 0 on the real server.
- A line can hold one asset id thousands of characters in. Build one regular expression from all ids once, not one per entry.
- The wording belongs to 0.8.3. T313 runs the real server against it on every new version, which is how Orbo notices a change.

## T303 `orbo boot`

| | |
| --- | --- |
| Story | As a modder, I want one command that starts my mod on a real server and tells me what broke, so that I don't have to start the game and read a log to find out |
| Spec | The orbo command; Headless server commands; Reading the boot log |
| Needs | T102, T201, T301, T302, T306, T307 |
| Owns | `orbo/scripts/commands/boot.mjs`, `orbo/tests/boot.test.mjs` |
| Edits | none |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

1. `order: 70`. Usage: `  orbo boot [--validate]     start a real server with the mod, judge the log, stop`. Flags `validate`, `keep`. Numbers `timeout` (seconds).
2. Export the work as a function, so that `gates.mjs` (T309) can use it without a second process:

```js
bootMod(mod, { build = true, validate = false, keep = false, timeout = 90, say = () => {} })
// → { ok, problems: Finding[], ignored, seconds, readySeconds, file, kept: null | '<folder>', notes: [] }
```

3. **Before anything is built**, check in this order. Each failure is a `SetupError`, so exit 3:
   - `requireJava`, `requireEngine` and `requireInstall`, with the messages they have.
   - `installedVersion(install)` against the pin. Different: `Your game is 0.8.4, but this mod is pinned to 0.8.3, so its assets do not fit`, fix `Update the game, or change hytale_version in gradle.properties`. `null`: go on, and add the note `Could not read your game's version`.
   - `mod.id` is `null`: this is a finding from `judge`'s point of view, not a missing tool. Return `ok: false` with an error on `manifestPath`: `manifest.json has no Group and Name`, or, without a manifest, `The mod has no manifest.json`.
4. **Build and pack.** With `build` true and `mod.hasJava`, call `buildMod(mod, { tests: false })` (T307). Its errors end the command with exit 1, and no server starts. Then `packMod(mod)` (T306) gives one jar or zip. Without a file the command ends there. With a file and errors, boot all the same and join the findings: an older mod often has no `ServerVersion`, and that must not hide what the server says. Leave out the warning about `ServerVersion` from `judge` when `packMod` already gave an error about it. With `build: false` only `packMod` runs.
5. **Mods it depends on.** Add every `.jar` and `.zip` directly in `<mod root>/.orbo/mods/`, sorted by name. Git ignores that folder. When it holds files, print `Also loading: Library-1.2.jar`. Put the names in `notes`, because a teammate may have other ones.
6. **The boot.** `runServer({ jar, assets, mods: [file, ...others], args: ['--boot-command', 'stop'], timeout: timeout * 1000 })`, then `judge(readLog(run.log), mod, { built: [path.basename(file)], run })`, where `run` is what `runServer` returned. Never pass `--ignore-broken-mods`: it hides the very thing this looks for.
7. **`--validate`** does the boot from step 6 first. Only when that is `ok`, it starts a second server with `['--bare', '--validate-assets', '--shutdown-after-validate']` and a limit of 300 seconds, or `--timeout` when given. It took 61 to 81 seconds here on 0.8.3. Judge it with `expectReady: false` and join the findings, each problem once. The full boot has to come first, because with `--bare` the log never says that the mod was loaded. Never put `--boot-command` and `--bare` together.
   - After the second one timed out: an error, `The deep validation did not finish in 300 seconds`.
   - Don't add `--validate-prefabs` or `--validate-world-gen`. Tried on 0.8.3 with a prefab that names a block that doesn't exist and a world that names no real biome: no word about either.
8. **`--keep`** passes `keep` on, writes the log as `boot.log` into the run folder, and prints its full path. Without it, a failing boot also saves the log as `.orbo/runs/last-boot.log` through `neutral`. Git ignores that folder. Replace it each time.
9. **The telemetry notice**, once per computer, before the first server starts:

```
Hytale's server tells Hytale when it starts and stops, also in tests. Orbo can't turn that off.
```

   Then `writeOptions({ telemetryTold: true })`. In a run from the MCP server it goes to the same `say`. Don't ask, and don't wait.
10. **What it prints.** Findings use the text form from [contracts.md](contracts.md#a-finding-t201). Import `formatFinding` from `lint.mjs`. The first lines come while it works, through `say`, except with `--json`:

```
Building moon-0.1.0.jar
Starting Hytale 0.8.3
OK  Moon:Staffs is ready after 5.4 seconds, with no problems. 694 lines about the game itself were left out.
```

```
ERROR  src/main/java/com/example/moon/hytale/MoonPlugin.java:12  The plugin crashed in setup(): IllegalStateException: no config  [boot]
ERROR  The server stopped with code 9 before it was ready  [boot]
FAIL  2 errors, 0 warnings. The full log is in .orbo/runs/last-boot.log
```

   With warnings only, the last line is `OK  Moon:Staffs is ready after 5.4 seconds, with 2 warnings.` `--json` prints what `bootMod` returned. Exit 0 when `ok`, 1 when not, 3 when it could not check.
11. One boot at a time per mod isn't needed: each has its own folder and port. Don't add a lock.

### Tests

In `boot.test.mjs`, with the stand-in, a mod without Java, and one with a stand-in Gradle wrapper as in T307.

- Healthy pack: exit 0, the `OK` line, and the notice. A second run prints no notice.
- `crash` in `setup`: exit 1, the Java file and line, and `last-boot.log` exists without the home folder in it.
- An asset with a wrong value in a pack without Java: exit 1, and the file and line of the asset.
- `hang: 'setup'` with `--timeout 3`: exit 1, `not ready after 3 seconds`, and no Java is left.
- The game at 0.8.4 with a pin of 0.8.3, and no Hytale at all: exit 3, and no server was started.
- `.orbo/mods/lib.jar`: both are found. A library that crashes gives `Another mod stopped the server`.
- `--validate`: two starts, checked through `echo`. The second has `--bare` and no `--boot-command`. When the first fails there is no second.
- A build error from the stand-in Gradle: exit 1 and no server.
- A pack without `ServerVersion` and with a wrong value: both findings come.
- `--json` prints one JSON object and nothing else. `--keep` leaves a folder with `boot.log`. The test removes it.
- No manifest, and one without `Group`: exit 1.

### Done when

- [ ] `node --test orbo/tests/boot.test.mjs` passes
- [ ] On real 0.8.3, the pull request shows: a mod without Java boots clean; one wrong `MaxStack` fails with file and line; `--validate` passes on the healthy one
- [ ] "The orbo command" in `docs/spec.md` names `--validate` and `--keep`
- [ ] `node check.mjs` passes

### Watch out for

- In an adopted mod the first boot often shows old problems. That is right. T510 adds the list of known ones.
- `java -jar` output on Windows can end lines with `\r\n`. T302 handles it. Don't split lines here again.
- The MCP server speaks over standard output. Print only through `say` and `print`.

## T304 The mod template

| | |
| --- | --- |
| Story | As a modder, I want a new mod to start with the right layout, a build that works and one example test, so that my first hour goes into the idea and not into a build file |
| Spec | Mod repository; Build file; Feature spec template; Tool servers |
| Needs | T104 |
| Owns | `orbo/templates/mod/`, `orbo/templates/mod.json`, `orbo/tests/template.test.mjs` |
| Edits | none |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. Make these files under `orbo/templates/mod/`, with their real names. `J` marks the ones a mod without Java doesn't get. T305 reads that mark from `orbo/templates/mod.json`, so list them there too, as `{ "javaOnly": ["build.gradle.kts", ...] }`.

| File | J | Holds |
| --- | --- | --- |
| `CLAUDE.md` | | step 5 |
| `gradle.properties` | | `hytale_version=@@ENGINE@@` and `patchline=@@PATCHLINE@@`, with a comment above: `# The Hytale version this mod is built for. Everyone on the mod uses the same one.` |
| `settings.gradle.kts` | J | `rootProject.name = "@@FILE_NAME@@"` |
| `build.gradle.kts` | J | step 3 |
| `.gitignore` | | step 4 |
| `.gitattributes` | | `* text=auto eol=lf`, `*.bat text eol=crlf`, and `binary` for `*.png`, `*.ogg`, `*.jar`, `*.bson`, `*.bbmodel` |
| `.claude/settings.json` | | the JSON under "Tool servers" in the spec, exactly |
| `.orbo/config.json` | | `{ "prefix": "@@PREFIX@@" }` |
| `docs/specs/TEMPLATE.md` | | the text under "Feature spec template" in the spec, with `Engine: @@ENGINE@@ @@PATCHLINE@@` |
| `art/README.md` | | two sentences: Blockbench sources, palettes and references live here, and nothing in this folder goes into the mod |
| `src/main/resources/manifest.json` | | step 2 |
| `src/main/resources/Server/Languages/en-US/server.lang` | | `mods.@@PREFIX@@.name=@@NAME@@` |
| `src/main/java/__PACKAGE__/core/Cooldown.java` | J | step 6 |
| `src/main/java/__PACKAGE__/hytale/__CLASS__Plugin.java` | J | step 6 |
| `src/test/java/__PACKAGE__/core/CooldownTest.java` | J | step 6 |

   No `Common/` folder and no `src/scenario/`: Git can't hold empty folders, and `orbo test --init` (T503) makes the second. No Gradle wrapper, because it has a jar in it: T305 makes it on the person's computer. No README and no licence file, because those are the owner's words. `CLAUDE.md` names both as still to do.
2. **Placeholders** are `@@WORD@@` in text and `__WORD__` in paths. Only these exist: `ENGINE`, `PATCHLINE`, `SERVER_VERSION`, `NAME`, `GROUP`, `PREFIX`, `FILE_NAME`, `PACKAGE`, `CLASS`. In JSON they stand only inside texts, so each template file still parses, as `check.mjs` wants. `manifest.json`:

```json
{ "Group": "@@GROUP@@", "Name": "@@NAME@@", "Version": "0.1.0", "Description": "", "Authors": [{ "Name": "@@GROUP@@" }],
  "Website": "", "ServerVersion": "@@SERVER_VERSION@@", "Dependencies": {}, "OptionalDependencies": {},
  "DisabledByDefault": false, "Main": "@@PACKAGE@@.hytale.@@CLASS@@Plugin", "IncludesAssetPack": true }
```

   `IncludesAssetPack` must stay `true`. Without it a jar boots clean on 0.8.3 and its assets are missing without a word.
3. **`build.gradle.kts`** is the block from "Build file" in the spec with these additions. The version has one home, `manifest.json`, because players and Orbo read it there:

```kotlin
version = (groovy.json.JsonSlurper().parse(file("src/main/resources/manifest.json")) as Map<*, *>)["Version"] as String

tasks.withType<JavaCompile>().configureEach {
    options.encoding = "UTF-8"
    options.compilerArgs.add("-Xlint:removal")
}
```

   Without the encoding, Windows can read Java files with its own code page. Put the same block into the spec in this branch, so both stay equal.
4. **`.gitignore`**, one per line: `build/`, `.gradle/`, `.idea/`, `*.iml`, `.vscode/`, `run/`, `out/`, `.orbo/runs/`, `.orbo/mods/`, `.orbo/worlds/`, `.claude/settings.local.json`, `.env`, `.DS_Store`, `Thumbs.db`, `Assets.zip`, `HytaleServer.jar`. Not `*.jar`: the wrapper's jar must be committed. `.orbo/evidence/`, `.orbo/config.json` and `.claude/settings.json` are not listed, because the team shares them.
5. **`CLAUDE.md`**, under 60 lines so the mod can add its own up to 100, with these headings and this content:
   - `# @@NAME@@`: one line, `A Hytale mod for @@ENGINE@@. Orbo checks it.`, then `<!-- One sentence: what does a player get? -->`.
   - `## Commands`: `orbo gate` (all checks for what changed), `orbo lint`, `orbo boot`, `orbo asset find <words>`, `orbo api <Class#member>`, each with four to eight words.
   - `## Where things go`: the tree from "Mod repository" as a list of five lines.
   - `## Rules`: every asset name starts with `@@PREFIX@@_`. Rules and numbers go in `core`, which never imports Hytale. Look up every Hytale name before using it. No text for players in code: use language keys. A released name never changes. Never copy vanilla files, never decompile. A feature starts with a spec in `docs/specs/`, on a branch with the same name. "Done" means `orbo gate` is green, and a person has looked at what it can't see.
   - Put `<!-- java -->` on the line before and `<!-- /java -->` on the line after each part that makes sense only with Java. T305 uses these marks for mods without it.
   - `## Traps we hit` and `## Decisions`: each with `<!-- Add one line when you learn something -->`.
   - `## Still to do`: a README, a licence, and who owns which art file.
6. **Java.** `@@CLASS@@Plugin` was compiled and booted on real 0.8.3 in this form:

```java
/** Registers what the mod adds. Rules and numbers belong in the core package. */
public final class @@CLASS@@Plugin extends JavaPlugin {
    public @@CLASS@@Plugin(JavaPluginInit init) { super(init); }

    @Override
    protected void setup() { getLogger().atInfo().log("@@NAME@@ is ready"); }
}
```

   Both imports come from `com.hypixel.hytale.server.core.plugin`. `Cooldown` is `public record Cooldown(long millis)` with a compact constructor that throws `IllegalArgumentException("A cooldown can't be negative")`, and `boolean ready(long lastUse, long now)`, which returns `now - lastUse >= millis`. `CooldownTest` has three JUnit 5 tests: not ready one millisecond early, ready exactly on time, and a negative one throws. They use only `Test`, `assertTrue`, `assertFalse` and `assertThrows`.

### Tests

In `template.test.mjs`. A helper fills the placeholders with `ENGINE 0.8.3`, `NAME MoonStaffs`, `GROUP Sam`, `PREFIX Moon`, `FILE_NAME moon-staffs`, `PACKAGE com.sam.moonstaffs`, `CLASS MoonStaffs`, into a folder with a space in its name. In a path, the dots of the package become folders.

- Every file from step 1 is there, and nothing else. `mod.json` names exactly the `J` files.
- After filling, no `@@` and no `__` is left in any path or text. An unknown placeholder in a template fails the test.
- `loadMod` gives id `Sam:MoonStaffs`, prefix `Moon`, `hasJava` true, and a `kind` other than `other` for every file under `src/`.
- `CLAUDE.md` has under 60 lines. The permissions equal the block in `docs/spec.md`. The dependencies and the toolchain in `build.gradle.kts` equal those in the spec's block.
- **Java:** compile both main files against the stand-in engine jar, which needs `JavaPlugin`, `JavaPluginInit` and `getLogger` in it. If the fixture lacks one, write a tiny one in this test instead of editing `fixtures.mjs`. Compile the test against small stand-ins for `Test` and `Assertions` that this test writes, run its three methods by reflection, and expect all to pass. Then change `>=` to `>` and see one fail.
- With Git present, `git check-ignore` in a filled mod ignores `build/a`, `.orbo/runs/a` and `.env`, and doesn't ignore `gradle/wrapper/gradle-wrapper.jar`, `.orbo/evidence/a.json` or any template file.

### Done when

- [ ] `node --test orbo/tests/template.test.mjs` passes
- [ ] The spec's "Mod repository" tree and "Build file" match the template
- [ ] The pull request says: not built with real Gradle yet. T314 does that
- [ ] `node check.mjs` passes, with no link in a template file that leads nowhere

### Watch out for

- Claude Code reads a nested `CLAUDE.md` when someone works on files in the template. Start it with a comment: `<!-- Template for new mods. In Orbo's repository this is not an instruction. -->`. T305 removes that line.
- The template's `.gitignore` and `.gitattributes` also count inside this repository. Look at `git status --ignored` before you commit.
- T404, T513, T514, T601 and T609 each change one part of the template later. Don't build theirs: the Orbo version pin, the workflow, the Blockbench rule or the art credits.

## T305 `orbo new`

| | |
| --- | --- |
| Story | As a modder, I want to start a mod with one command that fills in my name, prefix and Hytale version, so that I begin with something that already passes its checks |
| Spec | The orbo command; Mod repository; Build file; Three ways to start |
| Needs | T102, T107, T304 |
| Owns | `orbo/scripts/commands/new.mjs`, `orbo/tests/new.test.mjs` |
| Edits | none |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. `order: 15`. Usage: `  orbo new <folder> --group Sam [--no-java]     make a mod from the template`. Flags: `no-java`. Everything else takes a value: `name`, `group`, `prefix`, `package`, `engine`, `patchline`.
2. **The values**, each checked before a single file is written:

| Value | Default | Must match | Message when it doesn't (`UsageError`, exit 2) |
| --- | --- | --- | --- |
| `<folder>` | none | missing or empty | `need('a folder')`; or `<folder> already holds files. orbo new only fills an empty folder. For a mod you already have, use /orbo:adopt-mod` |
| `--group` | none | `^[A-Za-z][A-Za-z0-9_-]{0,31}$` | `Add --group with the name you publish under, such as --group Sam. It becomes the first half of the mod's id and can't change later` |
| `--name` | the folder's name without spaces, dashes and underscores, each part with a capital: `moon-staffs` gives `MoonStaffs` | the same pattern | `"<name>" can't be a mod name. Use letters, digits, - and _, and start with a letter` |
| `--prefix` | the first part of the folder's name with a capital: `Moon` | `^[A-Z][A-Za-z0-9]{1,15}$` | `"<prefix>" can't be a prefix. Use one word with a capital first, such as Moon` |
| `--package` | `com.<group>.<name>` in small letters, without `_` and `-`. A part that is a Java keyword gets `mod` behind it | Java package parts in small letters | `"<package>" is not a Java package` |

   - `FILE_NAME` is the mod's name in small letters with `-` between its parts. `CLASS` is the name without `_` and `-`. `SERVER_VERSION` comes from the engine: `0.8.3` gives `>=0.8.0 <0.9.0`, as the spec's "Release" says.
   - The spec's word "folder" may hold spaces. Only the default name leaves them out.
   - A folder that holds nothing but `.git`, `.DS_Store`, `README.md`, `LICENSE` or `.gitattributes` counts as empty, because a new GitHub repository looks like that. Existing files win: keep each one and say `Kept your README.md`.
3. **The engine version:** `--engine`, else the version of the installed game (`installedVersion`), else the newest release from Maven (`latestVersion`). `--engine latest` always asks Maven. Say which: `Hytale 0.8.3, the version you have installed`. When none can be found, throw `SetupError('Could not find out which Hytale version to use', 'Add --engine 0.8.3')`. Don't use the version that `orbo sync` saved last: it may belong to another mod. `--patchline` defaults to `release`.
4. **Gradle first.** Without `--no-java`, call `gradleVersion()` from `tools.mjs` before writing. None or older than the minimum in `requirements.json`: `SetupError('Gradle 9.1 or later is needed once, to make the wrapper', '<howTo of that tool>, or add --no-java for a mod with only JSON and art')`.
5. **Write** each template file with `writeAtomic`. Fill the paths and texts, and leave out the `javaOnly` files with `--no-java`. Take the first comment line out of `CLAUDE.md`. For `--no-java` also remove `Main` from the manifest, and the lines about `core` and Java from `CLAUDE.md`: they stand between `<!-- java -->` and `<!-- /java -->`, which are always removed. T304 puts those marks in the template. Values go into JSON through `JSON.stringify`, never by plain text.
6. **The wrapper.** In the new folder run `gradle wrapper --no-daemon --console=plain`, with a limit of 180 seconds. It writes the version of the installed Gradle into `gradle-wrapper.properties`. On Windows `gradle` is a `.bat`, which only a shell can start, so pass it as one fixed text with `shell: true`, as `ask` in `tools.mjs` does. The folder goes in as `cwd`, never into the text. Success means that `gradle/wrapper/gradle-wrapper.jar`, `gradle-wrapper.properties`, `gradlew` and `gradlew.bat` exist. When it fails, keep the mod and throw `SetupError('The mod is there, but Gradle could not make its wrapper: <last line that says something>', 'In <folder>, run: gradle wrapper')`.
7. **Print** at the end, without `--json`:

```
Made MoonStaffs in moon-staffs, for Hytale 0.8.3.
Next:
  cd moon-staffs
  orbo sync        get the engine for lookups and builds
  orbo gate        run every check once
```

   - When the engine is already there (`engineInfo`), leave the `orbo sync` line out.
   - Outside a Git repository add `  git init         so that you and others can see changes`. Orbo doesn't run it: some people make the repository on GitHub first.
   - `--json` prints `{ folder, name, group, prefix, package, engine, patchline, java, files: [...] }`.
8. Nothing from the person's Git settings or computer goes into the mod. Many people publish under another name, so the group is asked for.

### Tests

In `new.test.mjs`. Put a stand-in `gradle` on `PATH` (a small shell script, and `gradle.bat` on Windows) that answers `--version` and, for `wrapper`, writes the four files.

- `orbo new "My Mods/moon-staffs" --group Sam --engine 0.8.3`: exit 0. `loadMod` gives `Sam:MoonStaffs`, prefix `Moon`, pin `0.8.3`. No `@@`, no `__`, no `<!-- java -->`. The wrapper is there.
- `--no-java`: no `.kts`, no `src/main/java`, no wrapper, no `Main`. Works without any Gradle on `PATH`. `orbo pack` in it makes a zip once T306 is there.
- Folder names `Moon Staffs`, `moon_staffs`, `münze` and `2fast`: the first two give `MoonStaffs`, the last two exit 2 and ask for `--name`.
- Group `new`: the package is `com.newmod.moonstaffs`.
- One test per message in step 2. After each, the folder doesn't exist.
- A folder with `.git/` and `README.md`: made, and the README is unchanged. With `manifest.json` in it: exit 2, and nothing is changed.
- Gradle missing, and Gradle 8.10: exit 3, and the folder doesn't exist. Gradle that fails at `wrapper`: exit 3, the mod is there, and the fix names the command.
- No `--engine`, with the stand-in game at 0.8.3: `0.8.3`. No game and no network (`latestVersion` fails): exit 3.
- `--engine 0.9.0-pre.1` gives `SERVER_VERSION` `>=0.9.0-pre.1 <0.10.0`.
- Help lists `orbo new` after `orbo doctor`.

### Done when

- [ ] `node --test orbo/tests/new.test.mjs` passes
- [ ] On a computer with Hytale: `orbo new` with `--no-java`, then `orbo sync --schemas`, `orbo lint` and `orbo boot` pass. Without T303 or T201 at hand, say so and leave it to T314
- [ ] `node check.mjs` passes

### Watch out for

- `orbo new .` is allowed. Take the name from the real folder.
- Before a mod exists there is no pin, so this command must not call `loadMod` or `requireTarget` first.
- The interview about the idea is the `new-mod` skill (T406). This command asks nothing and reads no standard input, so Claude can run it.
- The pin of Orbo's own version is T513, and the workflow for pull requests is T514.

## T306 `orbo pack`

| | |
| --- | --- |
| Story | As a modder, I want one file that I can hand out, checked for things that must never be in it, so that I don't publish Hytale's own files, a password or a mod that nobody can load |
| Spec | The orbo command; Release; Legal and platform rules |
| Needs | T102, T104, T107, T201, T210, T307, T220 |
| Owns | `orbo/scripts/lib/pack.mjs`, `orbo/scripts/commands/pack.mjs`, `orbo/tests/pack.test.mjs` |
| Edits | `orbo/scripts/lib/rules/manifest.mjs` (exports its range reader as `inRange`) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. `lib/pack.mjs` exports:

```js
packMod(mod)              // → { ok, file, kind: 'jar' | 'zip', entries: 41, megabytes: 0.3, problems: Finding[], notes: [] }
checkPack(file, mod)      // → { problems, notes }, for any jar or zip
makeZip(entries, file)    // entries: [{ name, data }]
```

   `packMod` never starts Gradle. All findings have `rule: 'pack'`, and `file` names a source file when there is one, else `null`.
2. **With Java** (`mod.hasJava`), pick the jar that Gradle made:
   - Look at `*.jar` directly in `build/libs/`. In a build with several modules, also in `<module>/build/libs/`, where `<module>` is each folder above a folder in `config.java` that holds a `build.gradle` or `build.gradle.kts`.
   - Leave out names that end in `-sources`, `-javadoc`, `-plain`, `-tests` or `-test-fixtures`.
   - Keep those whose top-level `manifest.json` has the mod's `Group` and `Name`, and its `Version`. When a value in the source manifest holds `$`, Gradle fills it in, so don't compare that one.
   - From several, prefer a name that ends in `-all`, which holds bundled libraries. Then the newest file.
   - None: error. Without any jar, `There is no jar in build/libs`, with the fix `Run orbo boot or orbo gate, which build it first`. With others, `No jar in build/libs belongs to Moon:Staffs 0.2.0. Found moon-staffs-0.1.0.jar`.
3. **Without Java**, make `build/orbo/<Name>-<Version>.zip`. Put in every file of `mod.files()` that has an `asset`, under that path, so `manifest.json` is at the top. Leave out `.bbmodel`, `.java`, `.md`, `.gitkeep` and names that start with a dot. When two resource folders hold the same path, the first in config order wins, with a note. Such a mod must be a zip: a jar without Java fails to load on 0.8.3.
4. **`makeZip`**: sorted by name, deflated with `zlib.deflateRawSync`, the date 1 January 1980 for every entry, UTF-8 names (flag `0x0800`), no folder entries. The same files then give the same bytes on Windows and Mac. Up to 65,535 files and 4 GB; beyond that throw `SetupError('This mod is too large for one zip', 'Split it, or remove files that nobody uses')`. Read files in one at a time.
5. **`checkPack`** opens the file with `withZip`:

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| Not a readable zip | error | `moon.jar can't be opened: <reason>` | `Build it again` |
| No `manifest.json` at the top | error | `manifest.json is not at the top of moon.jar` | `Zip what is inside the folder, not the folder itself` when it is one level down, else null |
| Files below `com/hypixel/`, or a copy of a game file | error | the text from `checkTerms(file)` | `Use compileOnly for the server` or `Refer to the asset by name` |
| `checkTerms` had no game to compare with | note | its note, as it is | |
| A name such as `.env`, `id_rsa`, `*.pem`, `*.key`, `*.p12`, `*.jks`, `*.keystore`, `credentials.json` | error | `secrets.key looks like a secret` | `Remove it, and replace the secret: it was in a file meant for others` |
| A text file under 1 MB that holds a private key header, or a token that starts with `ghp_`, `gho_`, `ghs_`, `github_pat_`, `sk-ant-`, `AKIA`, `xoxb-` or `AIza` and is as long as a real one | error | `config.json holds what looks like a GitHub token` (the kind, never the value) | the same |
| A class from the scenario or test folders | error | `ScenarioPlugin is test code and must not ship` | `Keep it out of the main source set` |
| `ServerVersion` missing | error | `manifest.json has no ServerVersion` | `Set it to ">=0.8.0 <0.9.0"` |
| `inRange` is false for the pin | error | `ServerVersion is >=0.5.3 <0.6.0, which leaves out 0.8.3, the version this mod is built for` | the same |
| `*`, or `inRange` is null | warning | `ServerVersion is *, so it also claims versions nobody has tried` or `Orbo can't read the range "..."` | the same |
| A jar with files under `Server/` or `Common/`, and `IncludesAssetPack` isn't `true` | error | `The server will ignore the mod's assets` | `Set "IncludesAssetPack": true in manifest.json` |
| A jar whose manifest has no `Main` | error | `A mod without Java must be a zip` | null |
| A jar whose `Main` isn't in it as a class | error | `Main names com.example.Moon, and that class is not in the jar` | null |
| An `asset` of the mod isn't in the file | one error | `3 files are missing in moon.jar, such as Server/Item/Items/Moon_Staff.json` | `Build it again` |
| `.bbmodel`, `.java`, `.DS_Store`, `Thumbs.db`, `.git` in it | one warning | `2 files don't belong in a mod, such as art.bbmodel` | null |

   - Test classes are found by path: each `.java` under `config.tests` and `config.scenario` gives `<package folders>/<Name>`. Match `<that>.class` and `<that>$*.class`.
   - `inRange(range, version)` gives true, false, or `null` when the range can't be read. It is the reader that T210 wrote for the `manifest` rule. Export it there and import it here, so that lint and pack never disagree.
   - A text file is one without a zero byte in its first 8,000 bytes.
   - Release-only checks, such as the licence, the version tag and the site's rules, are T708. Don't add them here.
6. **`commands/pack.mjs`**: `order: 80`. Usage: `  orbo pack [file]     build the file you publish, and check what is inside`. Without a word it runs `buildMod(mod)` from T307 when the mod has Java, then `packMod`. With a file it runs only `checkPack`. Output, exit 0 without errors and 1 with:

```
OK  build/libs/moon-staffs-0.1.0.jar  41 files, 0.3 MB
```

   Findings and notes come first, through `formatFinding` from `lint.mjs`. The last line of a failure is `FAIL  2 errors in build/libs/moon-staffs-0.1.0.jar`. A game that isn't installed is a note and not a failure, and the line then starts `OK, but copies of game files were not checked`.

### Tests

In `pack.test.mjs`, with jars and zips from `writeZip` in the fixtures. No Gradle.

- A pack: the zip has `manifest.json` at the top, opens with `withZip`, and is byte for byte the same when made twice, and when the source has another file date.
- A good jar passes with 0 findings. One bad jar per row in step 5, each checking level and message. The token in the sample is put together from pieces, so `check.mjs` doesn't find it in this repository.
- A token's value never appears in the output.
- Choice of jar: `moon-0.1.0.jar`, `moon-0.2.0.jar`, `moon-0.2.0-sources.jar` and `moon-0.2.0-all.jar` with version 0.2.0 gives the last. A manifest with `"${version}"` in the source is accepted.
- `build/libs` missing, and one that holds only an old version.
- Ranges, each through a small jar: `>=0.8.0 <0.9.0` passes for a pin of 0.8.3 and fails for 0.7.9 and 0.9.0. `*` and `latest` warn.
- Pack layout `['.']`: `README.md`, `art/` and `.git` aren't in the zip.
- `orbo pack other.zip` checks a file outside `build/`.

### Done when

- [ ] `node --test orbo/tests/pack.test.mjs` passes
- [ ] On real 0.8.3, a zip made by `makeZip` boots, and the log says `Loaded pack` for it
- [ ] `node check.mjs` passes

### Watch out for

- `checkTerms` reads all of `Assets.zip`'s directory. Call it once per file.
- The file name of the zip becomes part of the log. Use only the manifest's `Name` and `Version`, with every character outside `A-Za-z0-9._-` turned into `-`.

## T307 Build and unit tests

| | |
| --- | --- |
| Story | As a modder, I want a failed build to say which line is wrong, in the same form as every other problem, so that neither I nor Claude has to dig through Gradle's output |
| Spec | What each gate checks; Build file; Verification |
| Needs | T104, T107 |
| Owns | `orbo/scripts/lib/build.mjs`, `orbo/tests/build.test.mjs` |
| Edits | none |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. Export one function. It is asynchronous, so Orbo can still react to Ctrl+C:

```js
buildMod(mod, { tests = true, timeout = 600, platform = process.platform, say = () => {} })
// → { ok, skipped: null | 'This mod has no Java', problems: Finding[], tests: { total, failed, skipped },
//     seconds, command: 'gradle compileJava test assemble' }
```

2. A mod without Java returns at once with `ok: true` and `skipped` set. That is not a failure.
3. **Start the wrapper without its scripts:**

```
<java> -Dorg.gradle.appname=gradlew -cp gradle/wrapper/gradle-wrapper.jar org.gradle.wrapper.GradleWrapperMain <tasks> <options>
```

   This is what `gradlew.bat` does in Gradle 8. Newer scripts use `-jar` instead, which older wrapper jars may not support. When Java answers `Could not find or load main class`, try once more with `-jar gradle/wrapper/gradle-wrapper.jar`. Neither form was run here yet: T314 does. It avoids three problems: `gradlew` that lost its executable mark on a Windows computer, `gradlew.bat` that Node can't start without a shell, and spaces in folder names. `<java>` is `requireJava().command`. Set `JAVA_HOME` to the folder above its `bin`, so Gradle itself uses the same JDK. The working folder is the one that holds `gradle/wrapper/`: the mod root, or the nearest folder above it.
   - Tasks: `compileJava --rerun`, then `test` when `tests` is true, then `assemble`. `--rerun` belongs to the task before it and exists since [Gradle 7.6](https://docs.gradle.org/7.6/release-notes.html). Without it an unchanged file isn't compiled again, and its removal warnings don't come back.
   - Options: `--console=plain --continue`, and `--no-daemon` when `CI` is set. Else keep the daemon: the second build then takes a few seconds.
   - `-Pkey` values aren't added. Everything the build needs is in the mod.
   - `spawn` with a list, no shell, `windowsHide: true`, `stdio: ['ignore', 'pipe', 'pipe']`. Join both streams in the order they arrive, then `stripAnsi`. On the time limit stop the process, not the daemon.
4. **Java compiler lines** become findings with `rule: 'build'`. The path is full, on Windows with a drive letter, so match from the end: `/^(.+\.java):(\d+): (error|warning): (?:\[(\w+)\] )?(.*)$/`.

| Line | Level | Message | Fix |
| --- | --- | --- | --- |
| `...: error: <text>` | error | `<text>`, and for `cannot find symbol` also the `symbol:` line: `cannot find symbol: method sing()` | `orbo api <Class>` when the text names a `com.hypixel` package or class, else null |
| `...: warning: [removal] <text>` | error | `<text>`, with package names cut off | `This goes away in a coming Hytale version. Look for the new way with orbo api` |
| other `warning:` lines | dropped, and counted in one note: `4 compiler warnings` | | |

   The last one is why the note exists: old mods have many. The same line twice gives one finding. Paths become relative to the mod root, with `/`. A path outside the mod stays as `neutral` gives it.
5. **Tests.** Read every `build/test-results/test/TEST-*.xml` that is newer than the start of this run. With several modules, look beside each folder in `config.tests`. Use a small reader for `<testcase name classname>`, `<failure message>`, `<error message>` and `<skipped>`: attributes with `&lt;`, `&quot;`, `&#10;` and CDATA must come out right. Each failure is an error: file and line from the first stack line that names the test's own class, message `CooldownTest.readyOnTime: expected: <true> but was: <false>`. Never copy the attribute `hostname`: it is the computer's name.
   - `test` ran and found no result file: `total: 0`, and the note `This mod has no unit tests`. Not a failure.
6. **When Gradle fails without a finding**, make one error with `file: null`: the text after `* What went wrong:` up to the next empty line or line that starts with `* `, else the last 15 lines. Pass it through `neutral`.
7. **"Could not check"**, each a `SetupError`:

| What happened | Message | Fix |
| --- | --- | --- |
| No `gradle/wrapper/gradle-wrapper.jar` or `.properties` up to the mod root | `This mod has no Gradle wrapper` | `Run once in the mod: gradle wrapper`. With a `.gitignore` that ignores `*.jar`, add: `Then commit gradle/wrapper/gradle-wrapper.jar, which .gitignore leaves out now` |
| Java, but no `build.gradle` and no `build.gradle.kts` (Maven and others) | `Orbo can only build with Gradle` | `Build it yourself, then run orbo pack <file>` |
| The output has `Could not resolve`, `Could not GET`, `Could not download`, `UnknownHostException`, `ConnectException` or `Read timed out`, and there is no compiler finding | `Gradle could not download <the thing named, or "what it needs">` | `Check your connection, then try again. For com.hypixel.hytale:Server, check that hytale_version exists` |
| `Unsupported class file major version`, or `requires at least Gradle` | `The mod's Gradle <version> can't run on Java <major>` | `Run: gradle wrapper --gradle-version 9.1.0 or later` |
| The time limit | `Gradle did not finish in 10 minutes` | `Run it by hand once: the first build downloads a lot` |

8. `ok` is true without errors and with exit code 0. A failing exit code with only dropped lines still counts as step 6.

### Tests

In `build.test.mjs`. Gradle isn't on the build servers of this repository, so a stand-in jar holds a class `org.gradle.wrapper.GradleWrapperMain`, compiled once by the test. It prints a file `gradle-says.txt` from the working folder, copies `TEST-*.xml` files that the test put aside into `build/test-results/test/`, and exits with the number in `gradle-exits.txt`.

- Passing build with two green tests: `ok`, `total: 2`. `mod.root` with a space and an `ü`.
- Compile error: file, line, message with the symbol. The same with a Windows path, passed in as text.
- Removal warning with exit 0: not `ok`. Use this text, measured with the real compiler on 0.8.3: `warning: [removal] <T>registerComponent(Class<? super T>,String,BuilderCodec<T>,boolean) in ComponentRegistryProxy has been deprecated and marked for removal`.
- `[deprecation]` and `[unchecked]` only: `ok`, with the note.
- A failing test, a test that throws, a skipped one, a message with `&lt;` and a line end. The result holds no `hostname`.
- An old `TEST-Old.xml` with a failure from an earlier run isn't counted.
- One test per row in step 7, and one for step 6.
- A mod without Java starts no process.
- The command holds `compileJava`, `--rerun`, in this order, and `--no-daemon` only with `CI`.
- `timeout: 1` with a stand-in that sleeps: the `SetupError`, and no process is left.

### Done when

- [ ] `node --test orbo/tests/build.test.mjs` passes without Gradle on the computer
- [ ] Where Gradle and network are at hand: a mod from the template builds, a missing semicolon and a call marked for removal each give one finding. Else the pull request says "not run on real Gradle", and T314 does it
- [ ] `node check.mjs` passes

### Watch out for

- The compiler prints errors in the computer's language. Set `JAVA_TOOL_OPTIONS` to `-Duser.language=en` for this process only. Java then prints a line `Picked up JAVA_TOOL_OPTIONS`, which must not become a finding.
- Kotlin files aren't compiled by `compileJava`, and `mod.hasJava` doesn't see them. When the output has a line that starts `e: file:`, take path, line and text from it as an error.
- Gradle's own wording was not measured here, only read in its docs. T314 compares it with a real run.

## T308 Evidence

| | |
| --- | --- |
| Story | As someone on a team, I want every run of the checks written down and tied to the exact files, so that "it passed" can be looked up and a teammate's result counts for me |
| Spec | Evidence; Working as a team |
| Needs | T104, T107 |
| Owns | `orbo/scripts/lib/evidence.mjs`, `orbo/tests/evidence.test.mjs` |
| Edits | `orbo/scripts/lib/files.mjs` (also exports `fileHashes(mod)`, the lines that `fingerprint` already makes) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **Three additions to the [evidence shape](contracts.md#evidence-t308)**, to be made in `contracts.md` in this branch, because the gates and the `Stop` hook can't work without them:
   - `"kinds": { "java": "sha256:...", "asset": "sha256:..." }`: one fingerprint for each kind of file. With these, Orbo can tell what changed since a green run without Git, also on a teammate's computer.
   - `"base": "moon-staff, 2026-12-28T18:00:00Z"`: what the changes were compared with, or `null` for a full run.
   - `"needed": true` in each gate. `ok` is true when every gate with `needed: true` is `pass`. Without it, a gate that has nothing to do could never be told from one that was left out.
2. **`fileHashes(mod)`** in `files.mjs` returns `[{ path, hash }]` for every file the fingerprint covers. `fingerprint` uses it. Read every file once.
3. **Exports:**

```js
kindsOf(mod, hashes)            // { java, gradle, config, tests, scenario, manifest, asset, lang, ui, model, animation, image, sound, common, other }, only those with files
kindOfPath(mod, path)           // the same words for one path, also for a file that is gone; null when the fingerprint doesn't cover it
newRun(mod, { gates, client, base, attachments })   // the full object, not saved yet
saveRun(mod, run)               // → { runFile, evidenceFile: null | '.orbo/evidence/moon-staff.json' }
allRuns(mod)                    // every readable run and evidence file, newest first, each with its own file name
latestGreen(mod)                // as in the contract
latestFor(mod)                  // the newest for exactly these files, green or not
gitState(root)                  // { git, branch, commit, dirty, main }
```

4. **`kindOfPath`**, first match wins: `.orbo/config.json` is `config`. Below `config.scenario` is `scenario`, below a folder in `config.tests` is `tests`. `*.gradle`, `*.gradle.kts`, `gradle.properties` and `gradle/` are `gradle`. Below a folder in `config.java`, everything is `java`. In a resource folder, the kind from the [mod file](contracts.md#the-mod-t104). For a file that is gone, work out the same kind from its path.
5. **`gitState`** runs `git` through `run` from `env.mjs`, with `-C <root>`, never through a shell:
   - `branch`: `symbolic-ref --short -q HEAD`. Empty with exit 1 means a detached head: `branch: null`.
   - `commit`: `rev-parse --short HEAD`, or `null` before the first commit.
   - `dirty`: whether `status --porcelain -- .` prints anything besides files in `.orbo/evidence/`.
   - `main`: the first that exists of `symbolic-ref --short refs/remotes/origin/HEAD`, `main`, `master`. Else `null`.
   - No Git, or not a repository: `git: false` and the rest `null`. That is allowed. Orbo works without Git, with less.
6. **`saveRun`**:
   - Every run goes to `.orbo/runs/<when>.json`, with `-` for `:` and `.` in the name, because Windows allows no colon: `2026-12-29T18-00-00-123Z.json`. Keep the newest 20 of these. Leave other files in that folder alone, such as `last-boot.log`.
   - With `ok: true` and a branch, also write `.orbo/evidence/<branch>.json`. Turn every character outside `A-Za-z0-9._-` into `-`, so `feature/moon` becomes `feature-moon`. Put `_` in front of the names Windows keeps for devices (`con`, `prn`, `aux`, `nul`, `com1` to `com9`, `lpt1` to `lpt9`).
   - On a detached head or without Git there is no evidence file. Return the note `Not on a branch, so there is no evidence file to commit`.
   - A run that isn't green never touches an older evidence file. Its fingerprint no longer matches, so it counts for nothing by itself, and it is still the last good state of the branch.
   - Pass every text through `neutral`, also in lists. Then write with `writeAtomic`, two spaces, keys in the order of the contract. No user name, no computer name, no email. `signedBy` is the only name, and the person typed it for this file.
7. **`allRuns`** reads both folders. A file that isn't JSON, has conflict marks from a merge, or has no `fingerprint` is left out. When it is an evidence file, add its name to a `broken` list on the result, so that `orbo gate` can say `.orbo/evidence/x.json could not be read. A green run writes it again`.
8. **`latestGreen`** needs `ok: true` and the same `fingerprint`. The branch, the computer and the Orbo version don't matter. The engine version is in `gradle.properties`, so it is part of the fingerprint already. A person who edits the file by hand can fool it. It is a record, not a lock. Say so in a comment.
9. Size: a run with 500 problems stays readable. Keep the first 100 problems of each gate and add the note `400 more`.

### Tests

In `evidence.test.mjs`, in temporary folders. Tests that need Git are left out, with a line that says so, when `git --version` fails.

- Save a green run on branch `feature/moon`: both files exist, `latestGreen` finds it. Change one letter in an item: `null`. Change it back: found again. Add `docs/x.md`: still found.
- A red run writes only to `runs/`. `latestFor` finds it, `latestGreen` doesn't, and the older evidence file is unchanged.
- 25 runs: 20 files are left, the oldest are gone, and `last-boot.log` is still there.
- `kindsOf`: change a `.png`, only `image` differs. Change `.orbo/config.json`, only `config` differs. The pack layout `['.']` works.
- `kindOfPath` for a deleted `Server/Item/Items/X.json`, a deleted `src/test/java/A.java` and for `README.md` (`null`).
- Text with `/Users/sam/mods/moon/src/a.json` in a problem comes out as `./src/a.json`. The whole file holds no `/Users/`.
- Detached head, no commit yet, no Git, and a mod in a subfolder of a repository. `dirty` stays false when only an evidence file changed.
- Branch names `con` and `mönd/1`.
- An evidence file with `<<<<<<<` in it: named in `broken`, and nothing throws.
- Two evidence files with the same fingerprint: the newer one wins.
- `fingerprint` gives the same value as before for the mods in `files.test.mjs`.

### Done when

- [ ] `node --test orbo/tests/evidence.test.mjs orbo/tests/files.test.mjs` passes
- [ ] `contracts.md` shows `kinds`, `base` and `needed`
- [ ] `node check.mjs` passes

### Watch out for

- `latestGreen` runs at the end of each of Claude's turns. Compare the fingerprint first, and start no `git` in it.
- Sort by the `when` inside the file. File dates change when someone clones the repository.
- After a merge, both `main.json` and the branch's file can be there. That does no harm. Never delete a file that another person committed.

## T309 `orbo gate`

| | |
| --- | --- |
| Story | As a modder, I want one command that runs just the checks my change needs and says plainly whether I'm done, so that I neither skip a check nor wait for one that can't tell me anything |
| Spec | Verification; What each gate checks; Evidence; The orbo command; Tool servers; Working as a team |
| Needs | T201, T219, T220, T303, T307, T308, T310 |
| Owns | `orbo/scripts/lib/gates.mjs`, `orbo/scripts/commands/gate.mjs`, `orbo/tests/gate.test.mjs` |
| Edits | `orbo/server/index.mjs` (the `gate` tool), `orbo/tests/orbo.test.mjs` (the number of tools in the server test, 8 to 9) |
| Size | L |
| Proof | real Hytale |
| Status | todo |

### Build

1. **`commands/gate.mjs`**: `order: 65`, flag `full`, usage `  orbo gate [--full]     run the checks that the changed files need`. `--only` and `--sign` take a value.
2. **`lib/gates.mjs`** exports `changes(mod, { full, only })`, `neededGates(kinds, { hasJava, clientChecks })`, `runGates(mod, { full, only, say })` and `formatRun(run)`. `runGates` saves the run (T308) and returns it.
3. **What changed**, first match wins. The answer is a set of kinds and a text for `base`:

| Situation | Compared with | First line printed |
| --- | --- | --- |
| `--full` | nothing: every kind the mod has | `Checking everything` |
| `latestGreen` exists, no `--full` and no `--only` | | `Nothing changed since the green run of 28 December 2026 on moon-staff`, exit 0, and no gate runs |
| Any green run for this mod id | the one with the fewest changed `kinds`, then the newest | `Changed since the green run of 28 December 2026 on moon-staff: asset, image` |
| None, but Git with a main branch, and `HEAD` isn't on it | `git merge-base HEAD <main>`: files from `git diff --name-only -z --relative <base> -- .` and `git ls-files --others --exclude-standard -z -- .` | `Changed since main: asset. main has no green run yet: run orbo gate --full there once` |
| None of these: main itself, no Git, a first run | nothing: every kind the mod has | `No green run to compare with, so everything is checked` |

   Files in Git output become kinds through `kindOfPath`, also deleted ones. On a detached head everything works the same, and only the evidence file is missing (T308).
4. **Which gates**, the union over the changed kinds:

| Kinds | Gates |
| --- | --- |
| `java`, `gradle` | 1, 2, 3, 4 |
| `asset`, `manifest` | 1, 3, 4, and 5 when the active spec has client checks |
| `lang` | 1, 3 |
| `ui` | 1, 3, 5 |
| `model`, `animation`, `image`, `sound`, `common` | 1, 5 |
| `tests` | 2 |
| `scenario` | 4 |
| `config`, `other` | 1, 3 |

   A gate with nothing to do has `needed: false`, `state: 'skipped'` and one note: gate 2 without Java, `This mod has no Java`; gate 4 until T503, `Nothing to run yet`; any other, `Nothing changed that it checks`. **A gap in Orbo is never a needed gate**, or nobody could ever get a green run.
5. **Run them in order**, 1 to 5:
   - Gate 1: `await lint(mod)`. Errors: `fail`. Else anything under `unchecked`: `unchecked`, with reason and fix as notes. Else `pass`. Warnings are kept in `problems` and don't fail.
   - Gate 2: `buildMod(mod)`. Its test counts go into a note, `12 tests`.
   - Gate 3: `bootMod(mod, { build: <gate 2 did not run>, validate: full })`. Keep its `file` for gate 4.
   - Gate 5: step 7.
   - A `SetupError` makes the gate `unchecked`, with message and fix as notes. Any other error is Orbo's own: also `unchecked`, with the note `Orbo made a mistake here: <message>`. The next gate still runs.
   - When gate 1 or 2 fails, both have run, and 3 and 4 become `skipped` with the note `gate 1 failed`. `needed` stays true. A boot takes 8 seconds and would report the same mistake in other words.
6. **After the last gate** work out the fingerprint again. Different: `ok` is false, with the line `The files changed while the checks ran. Run it again`.
7. **Gate 5 waits for a person.** Its checks are the `Client:` lines of the active spec (T310, `activeSpec`). Without any, one line per changed kind: `ui`: `Each changed screen opens, reads well and closes`; `model`, `image` and `common`: `The changed models and textures look right in the hand, on the ground and in the inventory`; `animation`: `Each changed animation plays and ends as it should`; `sound`: `Each changed sound plays at the right moment and loudness`. State `unchecked`, with the note `Waits for a person`.
   - **A signature stays good for exactly the files it was given for.** When `latestGreen(mod)` has gate 5 signed for the same checks, gate 5 is `pass` with the same `signedBy` and `date`, and the note `Signed by Kim on 28 December 2026`. Without this, `--full` could never be green again after a signature.
8. **`--only 1,3`** runs those, whatever changed. Gates that are needed and left out are `skipped` with `needed: true`, so the run can't be green. Another word than 1 to 5: `UsageError('--only takes gate numbers, such as --only 1,2')`.
9. **What it prints:**

```
Changed since the green run of 28 December 2026 on moon-staff: asset, image
1 Lint       pass       1.2 s
2 Build      skipped    Nothing changed that it checks
3 Boot       pass       7.9 s
4 Scenarios  skipped    Nothing to run yet
5 Client     unchecked  Waits for a person
             - The staff glows when it is ready
```

   Findings of a gate stand below its line, through `formatFinding`, at most 30, then `... and 12 more in .orbo/runs/<file>`. The last line and exit code:

| Result | Last line | Exit |
| --- | --- | --- |
| Green | `OK  All needed checks pass. Evidence: .orbo/evidence/moon-staff.json. Commit it with the mod.` | 0 |
| A gate failed | `FAIL  Gate 1 found 2 errors.` | 1 |
| Something couldn't be checked | `COULD NOT CHECK  Gate 3: Assets.zip was not found under ...` and a line with `-> <fix>` | 3 |
| Only gate 5 is open | `WAIT  Everything a computer can check passes. A person looks at the rest in the game, then runs: orbo gate --sign "<name>"` | 3 |
| `--only` and those pass | `PART  Gates 1 and 3 pass. Still needed: 5.` | 0 |

   A failure counts before "could not check". `--json` prints the saved run.
10. **`--sign "Kim"` makes sure that a person said it:**
    - `process.stdin.isTTY` and `process.stdout.isTTY` must both be true. Else exit 2: `Only a person can sign. Open a terminal in the mod's folder and run: orbo gate --sign "Kim"`. Commands that Claude Code runs have no terminal, so Claude can't sign, and the `gate` tool has no such option.
    - The name has 2 to 60 characters and no `@`: `Use a name or nickname, not an email address. It is saved with the mod`.
    - No run for exactly these files with gates 1 to 4 done: run what is needed first. A tester on another computer has no runs yet.
    - If those aren't green, stop with their result. If gate 5 isn't needed: `Nothing to sign: this change needs no look in the game`, exit 0.
    - Ask for each check, with `node:readline`: `1 of 2  The staff glows when it is ready  [y/n] `. Any other answer asks again. After `n`: `What was wrong? `, and that text becomes a finding, `rule: 'client'`, level error.
    - All yes: gate 5 is `pass`, `signedBy` and `date` are filled, and the run is saved again as green. Print `Signed by Kim.` and the green last line. Any no: gate 5 is `fail`, exit 1. Ctrl+C saves nothing.
11. **The `gate` tool** in `orbo/server/index.mjs`, after `lint`. Description: `Run every check the changed files need: lint, build, server boot, scenarios. Writes the evidence file. Use before you say that work on a mod is done. "Could not check" and "waits for a person" are not a pass.` Options `full` (true or false) and `only` (text). Not read only. Exit code 3 isn't a broken tool here, so give the tool a field for the highest calm code, 3 for `gate` and 1 for the others. A full run can take 3 minutes: say so in `full`'s description.

### Tests

In `gate.test.mjs`, with stand-ins for server and Gradle.

- `neededGates`, one test per row of step 4, and a mix (`image` and `lang` give 1, 3, 5).
- `changes`, one test per row of step 3. Also: a file deleted on a branch; a mod in a subfolder of its repository; a detached head; two green runs, where the one with fewer changed kinds wins; a green file made by a teammate, with no local runs.
- First run on a healthy pack: gates 1 and 3 pass, exit 0, evidence is there. Second run: `Nothing changed`, and no server starts.
- One error in an item: exit 1, gate 3 is `skipped`, the older evidence stays.
- No Hytale: gates 1 and 3 `unchecked`, exit 3, no evidence file. A changed `.png`: `WAIT`, exit 3, and the active spec's client checks are listed.
- `--only 1`: `PART`, exit 0, `ok` false. `--only 9`: exit 2.
- A signed run, then `--full` with no change: green, with the same name and date. After one changed `.png`: `WAIT` again.
- `--sign` without a terminal: exit 2 and nothing is saved. The dialogue itself is a function that takes an `ask`, tested with `y`, `n` and a wrong key.
- Files changed during the run, through a stand-in Gradle that edits one: not green. A rule that throws: `unchecked`, never `pass`.
- `tools/list` has nine tools, and `gate` with exit 3 has `isError: false`.

### Done when

- [ ] `node --test orbo/tests/gate.test.mjs` passes
- [ ] On real 0.8.3: a green run, a run with one wrong value, and one with a crash in `setup()` that fails. Paste all three
- [ ] The spec's "Verification" and "The orbo command" say how `--only` and `--sign` work
- [ ] `node check.mjs` passes

### Watch out for

- `--stop-hook` is T311, `--baseline` and `known` are T510, gate 4 is T503. Keep each gate in its own small function, so they can change one.

## T310 The session start message

| | |
| --- | --- |
| Story | As a modder, I want Claude to know at the start of a session what we are building, what passed last and which Hytale version counts, so that I don't have to explain it again each time |
| Spec | Hooks; Orbo’s voice; Working as a team; Feature spec template |
| Needs | T102, T107, T308 |
| Owns | `orbo/scripts/lib/feature.mjs`, `orbo/tests/context.test.mjs` |
| Edits | `orbo/scripts/commands/context.mjs` (the new message and the saved fingerprint) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **What arrives** on standard input, from [the hooks page](https://code.claude.com/docs/en/hooks): `session_id`, `cwd`, `source`, and other keys that aren't used. `source` is `startup`, `resume`, `clear`, `compact` or `fork`. Read it with `hookInput()`. Text goes back as JSON with `systemMessage` (the person sees it) and `hookSpecificOutput.additionalContext` (Claude sees it). Claude Code cuts each at 10,000 characters.
2. **Feature specs.** `lib/feature.mjs` exports:

```js
listSpecs(mod)     // [{ file: 'docs/specs/moon-staff.md', title, owner, reviewer, tester, engine, checks }], sorted
                   // checks: [{ kind: 'scenario' | 'client' | 'other', text, done, line }]
activeSpec(mod)    // { spec, why: 'branch' | 'only one open' }, or { spec: null, open: ['docs/specs/a.md', ...] }
```

   - Read `docs/specs/*.md`, not in subfolders, without `TEMPLATE.md` and `README.md`. `title` is the first `# ` line, else the file name.
   - `Owner:`, `Reviewer:`, `Tester:` and `Engine:` may share one line, as in the template. A value ends before the next of these words or at the line's end, without a last full stop. A value that is still the template's text (`who builds it`) is `null`.
   - Checks are the list items `- [ ]` and `- [x]` below the heading `## Acceptance checks`, up to the next `## `. `Scenario:` and `Client:` at the start give the kind and are cut off. Capitals don't matter. An item whose text is only `...` doesn't count, and neither does anything inside an HTML comment: the template keeps its examples there (T404). Windows line ends are fine.
   - `activeSpec`: the last part of the branch name, after `/`, equals the file name without `.md`, ignoring case and with `_` as `-`. Else the one spec that has an unticked check, when there is exactly one. Never guess between several.
   - A mod without that folder has no specs. That isn't an error, and adopted mods often look like that.
3. **`additionalContext`**, one paragraph per line, only the ones that apply:

```
This mod uses Orbo, a Hytale harness. It is pinned to Hytale 0.8.3 (release). Check every com.hypixel.hytale class, member and asset name with the orbo tools before using it. Never decompile or disassemble the engine.
Its engine jar is not synced yet: use the orbo sync tool.
Active feature: "Moon staff" in docs/specs/moon-staff.md (it has the branch's name). Read it before you change anything. Owner: Kim. 3 of 5 acceptance checks are open:
- Scenario: a cast costs 25 mana
- Client: the staff glows when it is ready
Several features are open and none has the branch's name: docs/specs/a.md, docs/specs/b.md. Ask which one this session is about.
Last check: green on 28 December 2026, and nothing has changed since.
These Orbo skills were checked on Hytale 0.8.3, not on this mod's 0.9.0: java-core, vfx. Look up what they say before you rely on it.
Work on this mod is done when orbo gate is green. A person signs what only the game can show.
```

   - At most 8 open checks, each cut at 200 characters, then `- and 4 more`. The text of a spec comes from files in the mod, so name the file and add nothing that sounds like an order.
   - **Last check**, from `latestGreen`, `latestFor` and `allRuns` (T308), first match wins: `green on <date>, and nothing has changed since`; for exactly these files, `failed on <date>: gate 1 (2 errors)`, or `everything a computer can check passed on <date>. A person still has to look: orbo gate --sign "<name>"`; an older run, `green on <date>, but files have changed since. Run orbo gate`; no run at all, `none yet. Run orbo gate`.
   - **Skill stamps:** read the line `Verified on <version>, <date>.` in each `skills/*/SKILL.md` of the plugin. Name the ones whose version differs from the pin. A skill without a stamp isn't named: `check.mjs` (T108) already refuses it.
   - The paragraph about the engine jar appears only when `engineInfo` finds none.
4. **`systemMessage`** stays as it is and comes only for `startup` and `clear`, so that Orbo says hello once. With an active feature add ` We are on "Moon staff": 3 of 5 checks to go.` Never put a failure in a cheerful line: when the last run for these files failed, the added text is ` The last check failed.`
5. **The starting fingerprint**, in `<dataDir>/sessions/<session_id>.json`, written with `writeAtomic`. Allow only letters, digits, `-` and `_` in the id. Without a usable id save nothing. Export `readSession(id)`, `updateSession(id, patch)` and `startSession(id, mod, source)` from `feature.mjs`, because the `Stop` hook uses them too.

```json
{ "mod": "/full/path", "fingerprint": "sha256:...", "started": "2026-12-29T18:00:00Z", "last": null, "edited": false, "asked": null }
```

| `source` | What happens to the file |
| --- | --- |
| `startup`, `clear`, `fork` | Written new |
| `compact` | Kept. The session goes on, and so does its duty to check what it changed. Written new only when it is missing |
| `resume` | Kept when `last` differs from `fingerprint`: the session had changed something and hadn't finished. Else written new, because what teammates changed in the meantime isn't this session's work |

   `resume` with another mod folder than the saved one counts as `startup`. Then remove files in that folder older than 30 days, also `<id>-lint.json` from T219. A session's file never leaves the computer, so the full path is fine there.
6. **Order and time.** The hook has 10 seconds. First write the session file, then build the text. Each part of step 3 stands alone in a `try`: when one fails, leave out that part and add `Orbo could not read <what>: <message>`. A broken `.orbo/config.json` gives one paragraph with the message and the fix.
7. Not a mod (`NO_MOD`, `NO_PIN`): exit 0 and say nothing, as today.
8. This runs again after compaction because `compact` is one of the sources. Then Claude gets the whole `additionalContext` again, which is the point: the summary may have lost the active feature.

### Tests

In `context.test.mjs`, running the real command with JSON on standard input.

- A mod with one spec on a branch of that name: the paragraph, 3 open checks, the owner. The same without Git: `only one open`.
- Two open specs and branch `main`: the question, and neither is called active.
- The template's own text as a spec: no owner, no checks. The same with `<!-- - [ ] Client: The staff glows -->` below the heading. `TEMPLATE.md` isn't listed.
- Each line for "Last check", with runs written by hand in `.orbo/runs/`.
- A copy of the plugin with one skill stamped 0.8.2: named. A pin of 0.8.3 with stamps of 0.8.3: no line.
- `startup`, then a change, then `compact`: the fingerprint is the first one. `resume` with `last` equal to `fingerprint`: new. `resume` with another `last`: kept. `fork`: new.
- `session_id` `../../x`: nothing is written outside the folder. No `session_id`: exit 0 and the text still comes.
- A file 31 days old goes, one 29 days old stays.
- A folder that isn't a mod, and empty input there: exit 0 and silent.
- A spec of 200 KB with 500 checks: the text stays under 9,000 characters.
- The output is one JSON object. `systemMessage` is missing for `resume` and `compact`.
- A mod with 2,000 files takes under 3 seconds.

### Done when

- [ ] `node --test orbo/tests/context.test.mjs` passes, and `orbo/tests/orbo.test.mjs` without a change to it
- [ ] In Claude Code: start a session in a mod with a spec, ask "what are we building?", then type `/compact` and ask again. Both answers name the feature
- [ ] `node check.mjs` passes

### Watch out for

- The matcher in `hooks.json` doesn't know `fork` yet. T311 adds it, because it edits that file.
- What is left to do for a handover, in more detail, is T515. The pin of Orbo's own version is T513.
- A status word in the greeting can be wrong a minute later. Say what was measured and when.

## T311 The Stop hook

| | |
| --- | --- |
| Story | As a modder, I want Claude to be sent back when it says "done" without having checked, and never to be held for something it can't change, so that I can trust the word and still end a session |
| Spec | Hooks; Verification |
| Needs | T219, T309, T310 |
| Owns | `orbo/tests/stop-hook.test.mjs` |
| Edits | `orbo/scripts/commands/gate.mjs` (adds `--stop-hook`), `orbo/scripts/commands/lint.mjs` (the hook notes in the session file that this session edited), `orbo/hooks/hooks.json` (adds `Stop`, and `fork` in the `SessionStart` matcher) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **`hooks.json`**: add `Stop` exactly as the spec prints it, without a matcher and without `onFailure`. Change the `SessionStart` matcher to `startup|resume|clear|compact|fork`, here and in the spec. `fork` is a source on [the hooks page](https://code.claude.com/docs/en/hooks), and without it a forked session starts with no message and no fingerprint.
2. **What arrives:** `session_id`, `cwd`, `stop_hook_active` (true when this stop comes right after the hook held Claude), `last_assistant_message`, and `background_tasks`, a list of `{ id, type, status, description, command }`. Use only these. `Stop` doesn't run when the person presses Escape.
3. **Who edited?** In `lint --hook` (T219), as soon as the edited file turns out to be one of the mod's files, call `updateSession(session_id, { edited: true })`, once per session. A subagent's edits arrive with the parent's `session_id`, so they count for the parent.
4. **`gate --stop-hook`** starts no gate, no `git` and no Java. It goes through this list and stops at the first line that fits:

| # | When | Exit |
| --- | --- | --- |
| 1 | `stop_hook_active` is true | 0 |
| 2 | Not a mod (`NO_MOD`, `NO_PIN`) | 0 |
| 3 | No `session_id`, no session file, or one with another `mod` | 0. Without a start to compare with, nothing can be claimed |
| 4 | The fingerprint now equals `fingerprint` in the session file: a session that only talked, or that undid its changes | 0 |
| 5 | `latestGreen(mod)` exists, also from another session or a teammate | 0 |
| 6 | `latestFor(mod)` exists, and no gate in it has `fail`, and gates 1 to 4 were not left out by `--only` | 0. What is open is a person's look, or a tool that Claude can't install |
| 7 | The fingerprint equals `asked` in the session file: Claude was already sent back for exactly these files | 0 |
| 8 | `edited` is false, and another session file with the same `mod`, changed in the last 12 hours, has `edited: true` | 0. Somebody else is working in this folder |
| 9 | A background task with status `running` whose `command` holds `orbo` and `gate`, or whose `type` is a subagent | 0. The work isn't finished, and Claude is told when that task ends |
| 10 | Everything else | 2 |

   Before every exit from line 4 on, save `last` with the fingerprint. For exit 2 also save `asked`. So Claude is held **once** for each state of the files, never in a circle. If it then changes something, the files have a new state, and that one has to be checked too.
5. **The text** on standard error with exit 2 goes to Claude as the reason. Nothing goes to standard output. Without a run for these files:

```
The mod's files changed in this session, and no check has run on them yet.
Run the orbo gate tool now. It picks the checks: 1 lint, 3 boot.
If it fails, fix it and run it again. If it can't check something, tell the person what is missing.
If you did not change these files, say so and stop.
```

   With a failed run for exactly these files:

```
The last check of these files failed: gate 1 (2 errors), .orbo/runs/2026-12-29T18-00-00-123Z.json.
ERROR  src/main/resources/Server/Item/Items/Moon_Staff.json:12  No RootInteraction is named "No_Such_Root"  [references]
Fix this, then run the orbo gate tool again. If you can't fix it, say plainly what is still broken.
```

   - At most 5 findings, errors only. The gates come from `neededGates` with the kinds that differ from the newest green run. When there is none, write `It checks everything.` Don't start `git` for this.
   - Keep the words `No such file` and `can't open` out of the text: by the hooks page, Claude Code then takes exit 2 for a missing script and doesn't hold. Replace them in findings with `Missing file` and `Could not open`.
6. **Orbo's own mistakes let go.** Catch every error in this branch of the command, print `Orbo could not look at this mod: <message>` as `systemMessage` JSON on standard output, and exit 0. A broken `.orbo/config.json` counts as such.
7. **Never held for a limit nobody can fix.** Line 6 of the table covers a missing Hytale, missing schemas, no network for Gradle and gate 5. Gates that Orbo doesn't have yet are `needed: false`. Known old problems in an adopted mod make gate 1 fail until T510 brings the baseline: line 7 then holds Claude once and no more.
8. **After compaction** the session id stays the same and T310 keeps the file, so changes from before still count.
9. Time: the hook has 30 seconds. The fingerprint of 2,000 files takes under a second (T107). Read the other session files only for line 8.
10. Change "Hooks" in the spec: the hook holds once per state of the files, lets go when only a person or a missing tool is left, and doesn't hold a session for someone else's edits. Change "Hooks" in `contracts.md` to match: `latestGreen` alone is not enough.

### Tests

In `stop-hook.test.mjs`. Each runs the real command with JSON on standard input, a mod in a folder with a space, and its own `ORBO_DATA`. A start is made by running `context` first.

- One test per line of the table, in both directions where one exists: with line 4, change a file and expect 2, then change it back and expect 0.
- A docs file or a file in `art/` changed: 0.
- Held once: the second call with the same files and `stop_hook_active: false` gives 0. After another edit it gives 2 again.
- A run with gate 1 `fail` for these files: 2, with the finding in the text. After the fix without a new run: 2 with the first text.
- A run where gate 5 is `unchecked`: 0. Gate 3 `unchecked` because Hytale is missing: 0. A run with `--only 1` that passed: 2.
- Two sessions in one mod: A edits through `lint --hook`, B only talks. B gets 0, A gets 2. When both edited, both get 2. After A's green run both get 0.
- `startup`, edit, `compact`, stop: 2.
- `startup` in one mod, `cd` into another: the fingerprint belongs to the other `mod`, so treat it as line 3.
- A finding that holds `No such file`: the text doesn't.
- Broken input, an unreadable session file, `lib/evidence.mjs` replaced by a line that throws: 0, and no stack trace.
- `hooks.json` equals the block in the spec, and `gate --stop-hook` starts no other process (`PATH` empty).

### Done when

- [ ] `node --test orbo/tests/stop-hook.test.mjs` passes
- [ ] In Claude Code, after `/reload-plugins`: a session that only asks questions ends at once. Ask for a change to an item and tell Claude to skip the checks: it is sent back once, runs `gate`, and then ends. Paste that part
- [ ] `node check.mjs` passes

### Watch out for

- Changes made with Blockbench, a script or the shell don't pass `lint --hook`, so `edited` stays false. Line 8 only matters with a second session in the same folder. Alone, line 10 still catches them.
- Claude Code itself stops holding after eight times in a row. Never rely on that.
- Exit code 1 shows an error to the person and doesn't hold. Use only 0 and 2 here.

## T312 The canary mod

| | |
| --- | --- |
| Story | As someone building Orbo, I want one small mod with every kind of content in it, so that a change in Hytale or in Orbo shows up here and not in somebody's project |
| Spec | Fantasy content and the systems behind it; How Orbo tests itself; Build order for the harness |
| Needs | T220, T304 |
| Owns | `orbo/tests/canary/mod/`, `orbo/tests/canary.test.mjs` |
| Edits | none |
| Size | L |
| Proof | real Hytale |
| Status | todo |

### Build

1. The mod lives in `orbo/tests/canary/mod/`. It holds only `gradle.properties` (pin 0.8.3, `patchline=release`), `.orbo/config.json` (`{ "prefix": "Canary" }`), `art/make-art.mjs` and `src/`. T313 makes a mod with `orbo new`, then copies these over it. So the canary also tests the template, and no wrapper or build file is kept twice.
2. Every file below was tried on real 0.8.3 in one jar: exit 0, ready, and only one line about the mod, which T302 leaves out (step 4 there). Write each file yourself from the fields in the table. Look at the vanilla reference with `orbo asset show <name>` when a field isn't clear, and copy none of its text.
3. **`manifest.json`**: `Group` `OrboCanary`, `Name` `Canary`, `Version` `0.1.0`, `ServerVersion` `>=0.8.0 <0.9.0`, `Main` `orbo.canary.hytale.CanaryPlugin`, `IncludesAssetPack` `true`.
4. **The files**, below `src/main/resources/`. `...` stands for the name of the file.

| Content | File | Closest vanilla | What it holds |
| --- | --- | --- | --- |
| Spell | `Server/Item/Items/Weapon/Canary_Staff.json` | `Weapon_Staff_Frost` | name key, icon, `Model`, `Texture`, `PlayerAnimationsId` `Staff`, `Interactions` `Primary` `Canary_Cast` and `Secondary` `Canary_Touch`, `Weapon` `{}`, tags, and the recipe |
| | `Server/Item/RootInteractions/Canary_Cast.json` | `Staff_Primary` | `Interactions` `["Canary_Cast_Cost"]`, `Cooldown` `{ "Id": "Canary_Cast", "Cooldown": 1 }` |
| | `Server/Item/RootInteractions/Canary_Touch.json` | the same | `Interactions` `["Canary_Touch_Curse"]` |
| | `Server/Item/Interactions/Canary_Cast_Cost.json` | `StatsCondition` under `Tests/` | `Type` `StatsCondition`, `Costs` `{ "Mana": 25 }`, `Next` `Canary_Cast_Launch` |
| | `Server/Item/Interactions/Canary_Cast_Launch.json` | `Staff_Cast_Launch` | `Type` `LaunchProjectile`, `RunTime` 0.25, `ProjectileId` `Canary_Bolt`, `Effects` with `WorldSoundEventId` `Canary_Chirp`, `ItemAnimationId` `CastSummonCharged` and `Particles` `[{ "SystemId": "Canary_Glow" }]` |
| | `Server/Item/Interactions/Canary_Touch_Curse.json` | `ApplyEffect` under `Tests/` | `Type` `ApplyEffect`, `EffectId` `Canary_Curse`, `Entity` `Target` |
| | `Server/Projectiles/Canary_Bolt.json` | `Ice_Ball` | `Parent` `Ice_Ball`, `Damage` 5 |
| | `Server/Particles/Canary/Canary_Glow.particlesystem`, `Canary_Glow_Core.particlespawner` | `Example_Simple` | one spawner; `RenderMode` `BlendAdd`, 20 particles at most, `SpawnRate` 10, `Particle` with `Texture`, `FrameSize` 32 x 32 and `Animation` keys `0` and `100` |
| | `Server/Audio/SoundEvents/Canary_Chirp.json` | any in `SoundEvents` | `Volume` -6, `MaxDistance` 16, one layer whose `Files` names the vanilla sound `Sounds/PlayerActions/Footsteps/Block_Steps/Footstep_Stone_03.ogg` |
| Elements | `Server/Abilities/Elements/Canary_Song.json` | `Fire` | `DamageCause` `Fire`, `OnHitEffect` `Canary_Curse`, `Reactions` `{ "Water": { "Effect": "Canary_Curse", "ConsumeState": true } }`. No vanilla element uses `Reactions`, so the schema is the only source |
| Curse | `Server/Entity/Effects/Canary_Curse.json` | `Poison` | `Duration` 4, `OverlapBehavior` `Overwrite`, `Debuff` true, `DamageCalculator` `{ "BaseDamage": { "Poison": 1 } }`, `DamageCalculatorCooldown` 1, `ApplicationEffects` with `Canary_Glow` |
| Creature | `Server/Models/Canary/Canary_Bat.json` | `Bat_Ice` | `Parent` `Bat`, `MinScale` and `MaxScale` 0.8 |
| | `Server/NPC/Roles/Canary/Canary_Bat.json` | `Bat` | `Type` `Variant`, `Reference` `Template_Birds_Passive`, `Modify` with `Appearance` `Canary_Bat`, `DropList` `Canary_Drop`, `MaxHealth` 12 and the name key |
| Merchant | `Server/BarterShops/Canary_Shop.json` | `Klops_Merchant` | title key, `RefreshInterval` `{ "Days": 1 }`, `RestockHour` 6, one `Fixed` slot: 5 `Canary_Dust` for 1 `Canary_Staff` |
| | `Server/NPC/Roles/Canary/Canary_Trader.json` | `Klops_Merchant` | `Type` `Generic`, `StartState` `Idle`, `Appearance` `Klops_Merchant`, `Invulnerable`, a `Walk` controller, one idle instruction that watches players within 8, and an `InteractionInstruction` with `SetInteractable`, then `HasInteracted` with `OpenBarterShop` |
| | `Common/UI/Custom/Canary/CanaryPage.ui` | `WorldEventTextRow.ui` | a `Group #Page` with a `Label #Title`, and no text for players |
| Altar | `Server/Item/Items/Block/Canary_Altar.json` | `Bench_Arcane`, `Deco_Lever` | a `BlockType` with `DrawType` `Model`, `CustomModel`, its texture, `HitboxType` `Full`, `Interactions` `{ "Use": "Canary_Altar_Use" }`, `BlockEntity` `{ "Components": { "CanaryAltarMemory": { "Version": 1, "UsesToday": 0 } } }`, and `State` `Definitions` `Lit` with animation and light |
| | `Server/Item/RootInteractions/Canary_Altar_Use.json` | `Trigger_Explosion_State_Generic` | one `ChangeState` with `UpdateBlockState` true and `Changes` from `default` to `Lit` and back |
| | `Common/Blocks/Canary/Canary_Altar.blockymodel`, `Canary_Altar_Lit.blockyanim` | `Mug_Full.blockyanim` | nodes `Base` and `Bowl`; 60 frames that lift `Bowl` by 2 |
| Dungeon | `Server/Prefabs/Canary/Canary_Room.prefab.json` | `Dungeon_Empty` | `version` 8, `blockIdVersion` 11, an anchor at 0, two `Rock_Stone` and one `Canary_Altar` |
| | `Server/PrefabList/Canary_Rooms.json` | `Trees_Dry` | one entry: `RootDirectory` `Asset`, `Path` `Canary/Canary_Room`, as `Coffer_Goblin_WorldEvent` is written in vanilla. All 242 vanilla entries say `Asset` |
| | `Server/Instances/Canary_Hollow/instance.bson` | `Default_Void` | JSON text: `WorldGen` `{ "Type": "HytaleGenerator", "WorldStructure": "Canary_World" }`, a `Global` spawn point at 0.5, 101, 0.5, `DeleteOnRemove` true, `Version` 2 |
| | `Server/PortalTypes/Canary_Hollow.json` | `Henges` | `InstanceId` `Canary_Hollow`, `TimeLimitSeconds` 300, `Description` with two keys, a colour and `DefaultArtwork.png` |
| | `Server/TriggerVolumes/Effects/Canary_Alarm.json` | `sample_bounce_pad` | on `ENTER`: `PlaySound` with `Canary_Chirp`, and `EntityEffect` with `Canary_Curse`; `TargetTypes` `["Player"]` |
| | `Server/EncounterManager/Canary/Canary_Encounter.json` | `Example_Encounter` | `Class` `EncounterManager`, `Type` `Generic`, a `Player` sensor within 8, then once: `TriggerSpawners` and `Log` |
| World event | `Server/WorldEvent/Event/Canary_Event.json` | `Hunt_Breach` | `Root` `Canary_Event_Start`, `Persistent` false, both counts 1 |
| | `Server/WorldEvent/Stage/Canary_Event_Start.json`, `Canary_Event_End.json` | `Hunt_Breach_Stage1` | one fork each with an `IntervalCondition`; the first has `Next` `Canary_Event_End` |
| Biome | `Server/HytaleGenerator/Biomes/Canary_Biome.json` | `Void` | `DAOTerrain` with a `CurveMapper` over `BaseHeight` `Base`, `Rock_Stone` as the material, `Env_Zone1_Plains`, one tint |
| | `Server/HytaleGenerator/WorldStructures/Canary_World.json` | `Default_Void` | `NoiseRange` with `DefaultBiome` `Canary_Biome` and `DecimalConstants` `Base` 100, `Water` 100, `Bedrock` 0 |
| Recipes and loot | `Server/Item/Items/Ingredient/Canary_Dust.json` | any ingredient | the staff's `Recipe` takes 2 of these at the `Workbench`, `Workbench_Crafting` |
| | `Server/Drops/Canary_Drop.json` | `Drop_Fox` | a `Single` container: 1 to 2 `Canary_Dust` |
| Shared | `Server/Languages/en-US/server.lang` | | eight keys, sorted: names of the three items and two creatures, the shop's title, and the portal's name and text |
| | `Common/Items/Canary/Canary_Staff.blockymodel` | `Icicle.blockymodel` | `Handle` 4 x 32 x 4 and `Gem` 8 x 8 x 8, `fullbright` |

5. **Art.** `art/make-art.mjs` writes the four PNG files with `node:zlib`: two 64 x 64 textures in a two-tone pattern, the 64 x 64 icon `Common/Icons/ItemsGenerated/Canary_Staff.png`, which all three items share, the 32 x 32 `Common/Particles/Canary/Canary_Glow.png`, and nothing else. Commit the PNG files too. The models and the animation are JSON written by hand, in the format from T211 and T212.
6. **Java**, below `src/main/java/orbo/canary/`: `core/AltarRules` (`canUse(int usesToday)`, three a day, no Hytale import); `hytale/AltarMemory`, a `Component<ChunkStore>` with a `BuilderCodec` for `Version` and `UsesToday`, and `clone()`; `hytale/CanarySangEvent`, which extends `EcsEvent`; `hytale/CanarySangSystem`, an `EntityEventSystem` over creatures; and `hytale/CanaryPlugin`. Its `setup()` calls `getChunkStoreRegistry().registerComponent(AltarMemory.class, "CanaryAltarMemory", AltarMemory.CODEC)`, `getEntityStoreRegistry().registerEntityEventType(CanarySangEvent.class)` and `registerSystem(new CanarySangSystem())`. `src/test/java/orbo/canary/core/AltarRulesTest` has two tests. Look up each signature with `orbo api`.

### Tests

In `canary.test.mjs`, without Hytale:

- For each of the ten rows of the spec's table "Fantasy content and the systems behind it" there is at least one file. The test reads the row names from the spec, so a new row there fails until the canary has it.
- `loadMod` works in the folder, `lint` gives no error and no warning, and `unchecked` holds only reasons about the missing game and schemas.
- Running `make-art.mjs` into a temporary folder gives the same pixels. Compare after inflating, because zlib versions differ.
- Every asset's name starts with `Canary`. Left out are the names that Hytale fixes: `manifest.json`, the `.lang` files, and `instance.bson`, whose folder starts with it.

### Done when

- [ ] `node --test orbo/tests/canary.test.mjs` passes
- [ ] On real 0.8.3, with schemas: `orbo lint` in the canary gives no error, and the pull request explains each warning. Compile it with `javac`, make the jar with `jar`, and boot that with the options from [engine facts](engine-facts.md). The gates come with T313, which has a wrapper
- [ ] `node check.mjs` passes, and `orbo terms orbo/tests/canary/mod` finds no copied file

### Watch out for

- When a lint rule reports something here that the real server accepts, the rule is wrong, not the canary. Tell the owner of that rule in the pull request.
- The altar's component must be registered under exactly the name in the JSON. 0.8.3 says nothing when it isn't.
- Nobody has seen these files in the game client. T314 asks the owner to look once.

## T313 Break the canary on purpose

| | |
| --- | --- |
| Story | As someone who trusts Orbo's green, I want to see it go red for every kind of mistake it claims to catch, on the real game, so that a check that went blind is noticed before a release |
| Spec | How Orbo tests itself; What each gate checks; Reading the boot log; Update 8 traps |
| Needs | T305, T309, T312 |
| Owns | `orbo/tests/canary/breaks/`, `orbo/tests/real/canary.mjs`, `orbo/tests/breaks.test.mjs` |
| Edits | none |
| Size | L |
| Proof | real Hytale |
| Status | todo |

### Build

1. **One JSON file per break**, `orbo/tests/canary/breaks/<name>.json`. JSON that is broken on purpose sits inside a text, so the file itself always parses:

```json
{ "title": "The plugin crashes in setup()",
  "edits": [{ "file": "src/main/java/orbo/canary/hytale/CanaryPlugin.java", "find": "protected void setup() {", "replace": "protected void setup() { if (true) throw new IllegalStateException(\"canary\");" }],
  "expect": [{ "gate": 3, "level": "error", "file": "CanaryPlugin.java", "message": "The plugin crashed in setup()" }],
  "silent": [1] }
```

   - An edit is one of: `find` and `replace` (must be there exactly once), `write` (the whole text), `delete: true`, `renameTo`, `copies` (a number: repeat the first node of a model that often, each with its own `id`), or `fromGame` (a path in the player's own `Assets.zip`, read when the script runs, because no vanilla file may be committed).
   - `expect` lists findings that must come. `file` and `message` may be parts of the real ones. `silent` lists gates that must find **nothing**. That is worth knowing: when 0.9 starts to report something, or a rule learns it, the script says so.
2. **The breaks.** The column "3" was tried on real 0.8.3 for the ones marked \*. "Says nothing" means exit 0, ready, and no line about it.

| Name | Edit | Gate 1 | Gate 2 | Gate 3 |
| --- | --- | --- | --- | --- |
| `setup-crash` \* | as above | silent | | `crashed in setup()` |
| `start-crash` \* | `start()` throws | silent | | `crashed in start()` |
| `event-crash` \* | a handler for `AllWorldsLoadedEvent` throws | silent | | `crashed in an event handler` |
| `no-asset-pack` \* | `IncludesAssetPack` removed | error | | `loaded none of the mod's assets` |
| `broken-manifest` \* | a comma too many | error, `json` | any error | error |
| `missing-dependency` \* | `Dependencies` names `Other:Library` | silent | | `Other:Library is missing` |
| `wrong-range` \* | `>=0.5.3 <0.6.0` | warning | | error from `pack` |
| `bad-value` \* | `MaxStack` `"lots"` in `Canary_Dust` | error, `schema` | | `could not be read` |
| `bad-reference` \* | `Primary` `No_Such_Cast` | error, `references` | | `No_Such_Cast` |
| `missing-parent` \* | `Canary_Bolt` has `Parent` `No_Such_Bolt` | error | | `No parent is named "No_Such_Bolt"` |
| `missing-icon` \*, `missing-texture` \*, `missing-sound` \* | the icon or texture deleted, a sound file that isn't there | error | | `Common Asset` |
| `missing-text` \* | one line of `server.lang` removed | error, `language` | | warning |
| `unknown-key` \* | `MaxStak` | warning | | warning |
| `small-letters` \* | `Canary_Dust.json` renamed to `canary_dust.json`, and its references | warning or error, `names` | | warning |
| `npc-parameter` \*, `npc-model` \*, `npc-shop` \* | `NoSuchParameter` in `Modify`, `Appearance` `No_Such_Model`, `Shop` `No_Such_Shop` | see step 3 | | `does not exist` |
| `encounter-action` \* | an action of `Type` `NoSuchAction` | see step 3 | | `NoSuchAction` |
| `loop` \* | `Canary_Cast_Launch` gets `Next` `Canary_Cast_Cost` | see step 3 | | `call each other in a circle` |
| `bad-projectile` \*, `bad-biome` \*, `bad-stage` \* | `ProjectileId`, `DefaultBiome` and a stage's `Next` name nothing | error, `references` | | says nothing |
| `model-nodes`, `broken-model` \*, `animation-node`, `icon-is-text`, `screen-bracket` | 256 nodes; a cut model file; `Bowl` renamed in the model; a text saved as `.png`; a `{` too many | error | | says nothing |
| `many-particles` | `MaxConcurrentParticles` 900 | warning | | says nothing |
| `unregistered-event` | the line with `registerEntityEventType` removed | error, `java` | | says nothing |
| `core-uses-hytale` | an import in `AltarRules` | error, `java` | | |
| `compile-error` | a missing semicolon | silent | error with the line | |
| `removal` | `registerComponent(AltarMemory.class, "CanaryAltarMemory", AltarMemory.CODEC, true)` | silent | `marked for removal` | |
| `broken-rule` | `<` becomes `<=` in `canUse` | silent | `AltarRulesTest` | |
| `vanilla-copy` | `fromGame`: any vanilla PNG under a new name | | | error from `pack` |
| `secret` | a file `Common/Canary/key.pem` | | | `looks like a secret` |

3. Where the table says "see step 3", run lint, look what it finds, and write that down as `expect` or `silent`. Don't change a rule in this task.
4. **Mistakes the game never mentions.** On 0.8.3 a normal boot says nothing about the seven below. Six of them were also tried with `--validate-assets --validate-prefabs --validate-world-gen`, with the same silence; the state in `ChangeState` wasn't. The schemas don't mark these fields, so only the lists in T205 and T221 catch them. Make a break for each, with gate 3 `silent`:

| Name | Edit | Gate 1 |
| --- | --- | --- |
| `instance-world` | `WorldStructure` in `instance.bson` names nothing | error, `unmarked` |
| `portal-instance` | `InstanceId` in the portal type names nothing | error, `unmarked` |
| `prefab-block` | an unknown block name in the prefab | error, `unmarked` |
| `prefab-path` | the prefab list leads nowhere | error, `unmarked` |
| `change-state` | `ChangeState` to a state that isn't there | error, `unmarked` |
| `reaction` | an unknown element in `Reactions` | error, `unmarked` |
| `block-component` | a name in `BlockEntity.Components` that nothing registers | warning, `schema` |

   A break may also have `"hole": "<why>"` with all its gates `silent`. That is for a mistake nobody can catch yet. There is none at the start. When you find one, list it in the spec under "How sure each part is", so that nobody thinks Orbo checks it.
5. **`orbo/tests/real/canary.mjs`** runs all of it. `node orbo/tests/real/canary.mjs [names...] [--no-gradle] [--keep]`:
   - First check for Hytale, engine, schemas and Gradle, with `SetupError` texts and exit 3.
   - In a temporary folder with a space in its name: `orbo new "Canary Mod" --group OrboCanary --name Canary --prefix Canary --package orbo.canary --engine <the canary's pin>`. Delete its `src/`, and copy the canary over it. With `--no-gradle`, pass `--no-java` in place of `--package` and leave out the check for Gradle, because `orbo new` needs Gradle for anything with Java. The canary brings its own Java and manifest.
   - The healthy canary goes first, through `runGates(mod, { full: true })`: gates 1 to 3 must pass, 5 must wait for a person. Red here ends the script, since no break would prove anything.
   - Then each break: put the mod back, apply the edits, and call `lint`, `buildMod` and `bootMod` directly, only the gates named in `expect` and `silent`. All gates of one break run, also after a failure. Else an early gate would hide that a later one went blind.
   - `--no-gradle` compiles with `javac` and packs with `makeZip`, so gates 1 and 3 can run on a computer without Gradle. Gate 2 is then `not run`, and the script exits 3.
   - Print one line per break, then the sum:

```
OK      setup-crash          3
MISSED  bad-biome            1: expected "Canary_Nope", got nothing
NEW     animation-node       3 now says: ...
HOLE    some-name            still nobody notices
44 breaks: 41 caught, 1 hole, 1 missed, 1 new. Hytale 0.8.3, macOS, 5 minutes
```

   - Exit 1 when one is `MISSED` or `NEW`, 0 otherwise.
6. In the spec's "How Orbo tests itself", say how to run it, and that it runs before each release and for each new Hytale version.

### Tests

`breaks.test.mjs` runs with `check.mjs`, without Hytale:

- Each break parses, has a title, at least one `expect` or a `hole`, and gates from 1 to 3 only. Its edits fit the canary as it is now: each `find` is there once, each file exists. Without this, a small change to the canary makes breaks useless unnoticed.
- Each error row of "Reading the boot log" and each row of "What each gate checks" up to gate 3 has a break. Keep the list of pairs in the test.
- The breaks for gate 1 that need neither game nor schemas are really caught: `model-nodes`, `broken-model`, `broken-manifest`, `unregistered-event`, `core-uses-hytale`, `screen-bracket`.

### Done when

- [ ] `node --test orbo/tests/breaks.test.mjs` passes
- [ ] The whole script ran on real 0.8.3, and its output is in the pull request, with the system. With `--no-gradle` if there is no Gradle: say which breaks were not run
- [ ] For each `MISSED` there is an issue that names the task that owns the check
- [ ] `node check.mjs` passes

### Watch out for

- A break that fails for another reason than the one meant proves nothing. Look at each finding once.
- Two boots of one break never run at the same time as another's: the server uses most of a laptop's cores. One after the other takes about 8 seconds each.
- Scenario breaks, such as a wrong mana cost, are T504. It uses this format.

## T314 Close step 3 as 0.5.0

| | |
| --- | --- |
| Story | As someone who uses Orbo, I want a version whose template and gate were run for real from an empty folder, so that my first mod doesn't become the first test |
| Spec | Build order for the harness; How sure each part is; The orbo command; Manifest; Tool servers; Build file |
| Needs | T301, T302, T303, T304, T305, T306, T307, T308, T309, T310, T311, T312, T313 |
| Owns | none |
| Edits | `orbo/.claude-plugin/plugin.json` (version), `orbo/package.json` (version), `orbo/server/index.mjs` (version), `orbo/README.md` (what this version has, the command list, what has been tested), `orbo/scripts/lib/build.mjs` (only wording that real Gradle proves wrong), `orbo/templates/mod/build.gradle.kts` (only what real Gradle refuses) |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Gradle has to be installed first.** On the Mac this plan was written on it wasn't. Ask the owner for a yes, then `brew install gradle` on a Mac, or the steps at gradle.org/install on Windows. `gradle --version` must say 9.1 or later. Without a yes this task stops here.
2. **Prove the step's promise** ([plan](README.md#steps)): the empty mod boots clean, and a deliberate `setup()` crash fails the gate. Set `O` to `node <this repository>/orbo/scripts/orbo.mjs`. In a new empty folder with a space in its name:

```
$O new moon-staffs --group Sam
cd moon-staffs && git init && git add -A && git commit -m "Start"
$O sync --schemas
$O gate --full
$O pack
```

   Expect: 15 files and the wrapper; the engine and 131 schemas; gates 1, 2 and 3 pass, 4 is skipped, 5 is not needed for a mod without art, exit 0 and an evidence file; one jar of a few KB. Then put `throw new IllegalStateException("on purpose");` into `setup()` and run `$O gate`: exit 1, and the finding names the file and line. Take it out: green again.
3. **Try what could only be read in Gradle's docs until now**, each in that mod, and compare with [T307](#t307-build-and-unit-tests). Correct `build.mjs`, its samples and the text of T307 where they differ:

| Do | Expect |
| --- | --- |
| `$O gate --only 2` twice in a row | pass both times, the second in a few seconds |
| Remove a semicolon | one error with file and line |
| Call the four-argument `registerComponent` that T307 quotes | an error, in the first run **and** in a second run without a change. That proves `--rerun` |
| Change `>=` to `>` in `Cooldown` | `CooldownTest` is named, with file and line |
| `rm gradle/wrapper/gradle-wrapper.jar` | `This mod has no Gradle wrapper` |
| Set `hytale_version=0.8.999` | could not check, and the text names the version |
| Turn off the network and run `./gradlew --stop`, then with an empty `GRADLE_USER_HOME` run `$O gate --only 2` | could not check, `Gradle could not download` |
| Set the computer's Java language with `JAVA_TOOL_OPTIONS=-Duser.language=de` | errors are still found |
| Look at the version in `build.gradle.kts` | the jar is called `moon-staffs-0.1.0.jar`, from `manifest.json` |

4. **The canary:** `node orbo/tests/real/canary.mjs`. No `MISSED`, no `NEW`. A break that is missed because of a mistake in one of this step's files is fixed in its own branch before this one goes on.
5. **In Claude Code**, after `/reload-plugins`, in that mod: the greeting; ask "what did the last check say?"; ask for a change to one item and see the edit linted, the `gate` tool used and the session end; ask only a question and see it end at once.
6. **Ask the owner** to put `moon-staffs-0.1.0.jar` and the canary's jar into the game's mod folder and to look once: does the game start, is "Canary Staff" in the creative list, does casting do something? Write down what was seen and by which version. This is the first time anyone sees Orbo's output in the client. It doesn't hold this release. Write "not looked at yet" if nobody has.
7. **The version.** `grep -rn "0\.4\.0" orbo docs/spec.md README.md CONTRIBUTING.md`, then change each to `0.5.0`: `version` in `orbo/.claude-plugin/plugin.json` and `orbo/package.json`, `serverInfo` in `orbo/server/index.mjs`, and the manifest printed in the spec.
8. **`docs/spec.md`:**
   - "Build order for the harness": a new first paragraph, `**Step 3 is built** as Orbo 0.5.0.`, above the one for step 2, because `check.mjs` reads the first such sentence. Say what it adds, the number of tests, what ran on real Hytale 0.8.3 and real Gradle and on which system, and what ran only on stand-ins.
   - "The orbo command": the rows for `new`, `boot`, `gate` and `pack` say what they do now. `orbo test` and `--baseline` still belong to step 5: say so.
   - "Tool servers": nine tools, `lint` and `gate` among them.
   - "Build file": the last sentences say which Gradle built it, and that the JUnit part ran.
   - "How sure each part is": "Build setup" and "Headless commands and log wording" get what was run. Add a row for the gates, with the holes from T313.
9. **`orbo/README.md`:** the first five minutes, from `orbo new` to a green gate, in five commands. What `orbo gate` checks and what only a person sees. The telemetry sentence from T303. What has been tested, from steps 2 to 6.
10. **`docs/plan/`:** set the Status of T301 to T314 to `done` where that was missed. Move what the builders wrote under "could not check" to [engine facts](engine-facts.md).
11. After the owner merges: `git tag -a v0.5.0 -m "Orbo 0.5.0"`. The owner does the tagging and pushing.

### Tests

- `node check.mjs` fails after the first file of step 7 and passes after the last.
- Each difference found in step 3 becomes a sample in `build.test.mjs` before `build.mjs` changes.

### Done when

- [ ] `node check.mjs` passes, and `grep` for `0.4.0` finds only history
- [ ] The pull request has the output of steps 2, 3 and 4, with folder names shortened, and names the system and the Gradle version
- [ ] `docs/spec.md` and `orbo/README.md` claim nothing that wasn't run

### Watch out for

- On Windows nothing of this has run unless T106 or someone else did it. Say so, and don't write "Windows and macOS".
- Remove the trial mods, and stop Gradle's helper with `./gradlew --stop`. Leave other Gradle processes alone.
- `./gradlew` in a fresh clone on a Mac needs its executable mark. Orbo doesn't use the script, but people do: `git ls-files -s gradlew` must start with `100755`.
