# Step 2: Lint, the core

This step delivers `orbo lint`: the runner, a reader that knows line numbers, a fast validator for the server's own schemas, live lookups in the installed game, and the rules every mod needs, for JSON, references, names, player text and the manifest. T202 and T204 can start at once, and T203 as soon as T101 and T103 are merged. After T201 the rules T205, T207, T208, T209 and T210 can all be built side by side, together with the rules in [step-2-rules.md](step-2-rules.md). T206 comes last and proves every rule on the real game.

## T201 The lint runner and `orbo lint`

| | |
| --- | --- |
| Story | As a modder, I want one command that reads my whole mod and lists what is wrong, so that I fix it before I start the game |
| Spec | The orbo command; Verification; What each gate checks; How Orbo tests itself |
| Needs | T102, T104, T108, T202, T203, T204 |
| Owns | `orbo/scripts/lib/lint.mjs`, `orbo/scripts/commands/lint.mjs`, `orbo/tests/lint.test.mjs` |
| Edits | `check.mjs` (the JSON check skips broken samples), `.gitattributes` (one line for samples) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **`loadRules(dir = new URL('./rules/', import.meta.url))`** reads the names in the folder, keeps those ending in `.mjs`, sorts them, and loads each with `await import(new URL(name, dir))`. Return `{ rules, broken: [{ id, message }] }`.
   - A rule has the shape in [contracts.md](contracts.md#a-lint-rule-t201). A rule with only `checkMod` needs no `applies` and no `check`.
   - A file that can't be loaded goes to `broken`. So does one whose `id` isn't its file name, that has no `title`, whose `needs` holds another word than `schemas` or `game`, or that has neither `check` nor `checkMod`. One broken rule must not switch the others off.
   - A missing folder gives two empty lists.
2. **`lint(mod, { files = null, quick = false, rules = null } = {})`** returns a promise for the result in the contract, because rules load with `import`. `rules` takes a ready list, for tests. The steps:
   - Without `rules`, call `loadRules()`. No rule and nothing broken: throw `SetupError('Orbo has no lint rules', 'Install the plugin again')`.
   - `files` is a list of paths relative to the mod's root, as in `ModFile.path`. A path that isn't in `mod.files()` throws `UsageError('"<path>" is not a file of this mod')`.
   - No file at all with an `asset` or of kind `java`: throw `SetupError('No mod files were found in src/main/resources', 'Set "resources" in .orbo/config.json to the folder that holds manifest.json')`, with the folders from `mod.config.resources`. An existing mod with another layout must not pass because nothing was read.
   - `schemas`: `loadSchemas(mod.pin.version)`. `game`: `withGame({ patchline: mod.pin.patchline ?? undefined }, (game) => runRules(...))`. Load the rules first, because `withGame` takes no async function.
   - When either throws a `SetupError`, use `null` and keep its message and fix for the `unchecked` lines.
3. **`runRules(rules, { mod, game, schemas, files, quick, reasons, read })`** isn't async, and is exported. T206 calls it with the whole game as the mod, and with its own `read(file)`. Without one it is `(file) => fs.readFileSync(file.abs)`. For each file in path order, for each rule in `id` order: `applies(file)`, then `check(file, ctx)`. Then every `checkMod(ctx)`, unless `quick`. With `files` given, keep a finding from `checkMod` only when its `file` is one of them.
4. **What can't be checked** goes into `unchecked`, once per rule and reason:

| When | Reason | Fix |
| --- | --- | --- |
| A rule needs `schemas`, and `loadSchemas` gave `null` | `The schemas for Hytale 0.8.3 are not on this computer` | `Run: orbo sync --schemas` |
| A rule needs `game`, and `withGame` gave `null` | `Hytale is not installed on this computer, so its names and files could not be compared` | `Install Hytale with the launcher, or point Orbo at it: orbo config --home "<folder that contains install>"` |
| Either threw | The message of that error | Its fix |
| A file can't be read | `Could not read <path>: <code>` | `Close the program that uses it, or check its permissions` |
| A rule throws | `Orbo's rule "<id>" could not lint <path>: <message>` | `This is a mistake in Orbo. Please report it` |
| A rule is in `broken` | `Orbo's rule "<id>" could not be loaded: <message>` | the same |

   The first two rows appear only when the rule applies to at least one of the files. Lint goes on after each of these.
5. **`ctx`** holds what the contract lists. `text(file)` gets the bytes from `read` and decodes them as UTF-8. It **keeps** a leading `\uFEFF`, because T205 has to see it. `json(file)` is `parseJson(text(file))`. Keep the newest 2,000 results of each and drop the oldest, so T206 can go through 60,000 files. `unchecked(reason, fix)` files the line under the rule that is running.
6. **The result.** Every finding gets `rule` from the runner. Missing `line`, `at` and `fix` become `null`. A finding without a `message`, or with a `level` other than `error` and `warning`, counts as "a rule throws". Drop exact repeats. Sort by level (errors first), `file`, `line`, `rule`, `at`. `files` is the number of files that at least one rule looked at. `seconds` has one decimal.
7. **Text.** Export `formatFinding(finding)`, the two lines from the [contract](contracts.md#a-finding-t201), with `ERROR` and `WARN` padded to 7 characters. Leave out `:12` when `line` is null, and the whole place when `file` is null. Leave out the second line when `fix` is null. Export `formatLint(result, { limit = 50 } = {})`:

```
2 errors and 1 warning in 42 files (0.8 s)

ERROR  src/main/resources/Server/Item/Items/Moon_Staff.json:12  No RootInteraction is named "No_Such_Root"  [references]
       -> Closest names: Root_Frost
...
... and 14 more. Add --limit 64 to see them all

Not checked:
  language, references: Hytale is not installed on this computer, so its names and files could not be compared
       -> Install Hytale with the launcher, or point Orbo at it: orbo config --home "<folder that contains install>"
```

   The first line without findings is `No problems in 42 files (0.8 s)`. When something wasn't checked it is `No problems found in 42 files (0.8 s), but not everything could be checked`. Rules with the same reason share one line.
8. **`commands/lint.mjs`**: `name: 'lint'`, `order: 60`, `numbers: ['limit']`, usage `  orbo lint [files]    check JSON, references, models and text`. T219 adds `--hook`.
   - Each word is a file or a folder. Try it from the working folder, then from the mod's root. Compare with `samePath` from `env.mjs`, so `\` and another letter case work on Windows. A folder means every file of the mod below it. No match: `UsageError('"<word>" is not a file or folder of this mod')`.
   - Print the whole result with `--json`, else `formatLint`. Return 1 when `ok` is false, else 0. Things that weren't checked don't change the code, as `ok` in the contract says, but the first line never calls that a pass. `orbo gate` (T309) is what refuses it.
9. **`check.mjs`:** the check `JSON files can be read` skips files under `orbo/tests/samples/`, except those named `expect.json`. Some samples are broken on purpose. Add a line to `BREAKS` for each half: a cut `expect.json` is named, and a cut file next to it isn't.
10. **`.gitattributes`:** add `orbo/tests/samples/** -text`. Line ends and byte order marks in samples are part of the test.
11. **The sample runner**, in `lint.test.mjs`, one test per sample, named `sample: <rule> good` or `sample: <rule> bad/<case>`. For each rule from `loadRules()`:
    - Copy the sample folder to a temporary folder with a space in its name, without `expect.json`. When it has no `gradle.properties`, write one with `hytale_version=0.8.3`.
    - **Schemas:** `ORBO_DATA` points at a temporary folder that holds `orbo/tests/samples/schemas/` (T203) as `engine/0.8.3/schemas/`. All rules share it.
    - **Game:** when `orbo/tests/samples/lint/<rule>/game/` exists, zip it with `writeZip` into a stand-in install, and point `HYTALE_HOME` there. It is laid out like `Assets.zip` and holds your own files. Without that folder, `HYTALE_HOME` is an empty folder, so Hytale isn't installed.
    - Run `lint(mod, { rules: [rule] })`, only the rule being tested.
    - `good/` must give no findings, not even a warning, and nothing under `unchecked`.
    - `bad/<case>/` must give exactly the findings in `expect.json`: the same number, each with equal `level`, `file` and `at`, and with `message` as a part of the text. Compare `line` when the expected one has it. On failure print both lists as JSON.
    - A rule without `good/`, without any `bad/<case>/`, or with a case that has no `expect.json` fails the test by name. So does a sample folder that has no rule, and anything in `broken`.
12. Add the `game/` folder, the promise and the `rules` option to [contracts.md](contracts.md#a-lint-rule-t201).

### Tests

Also in `lint.test.mjs`, with small rules written in the test:

- `loadRules` on a folder with a good rule, one with a syntax error, one whose `id` differs and one without `check`: one rule, three in `broken`.
- A rule that throws and one that reports an error: `ok` is false, the finding is there, and `unchecked` names the first rule, its file and its message.
- A rule with `needs: ['schemas', 'game']` in a mod without either: `check` is never called, there are two `unchecked` lines and `ok` is true. The text says `but not everything could be checked` and never `No problems in`.
- A damaged `Assets.zip`: the reason comes from T202, not "not installed".
- `quick: true` doesn't call `checkMod`. With `files` given, a `checkMod` finding on another file is dropped.
- A file with a byte order mark: `ctx.text` starts with `\uFEFF`, and `ctx.json(file).data` is there.
- Text: the exact output above, for the two forms without findings as well. 64 findings print 50 and the `--limit 64` line.
- The command, run in a copy of `orbo/` with one test rule: exit 0 and 1; a folder and a file as words; `--json` equals the result; an unknown word exits 2; outside a mod exits 3; a mod whose `resources` folder is empty exits 3 with `Set "resources"`.

### Done when

- [ ] `node --test orbo/tests/lint.test.mjs` passes. With an empty `rules` folder no sample test runs, and the test says so
- [ ] A trial rule with a wrong `expect.json` fails, and the message names rule and case. Paste it into the pull request, then remove the rule
- [ ] `node check.mjs` passes

### Watch out for

- `lint` returned a plain value in the first version of the contract. Callers need `await`: T206, T219 and T309.
- `ctx.game` and `ctx.schemas` can be `null` for a rule that doesn't list them under `needs`. That is on purpose: such a rule does its other checks and calls `ctx.unchecked` itself.
- Set `process.env` once per sample and put it back in `finally`. Sample tests can't run side by side.
## T202 Names and files in the game

| | |
| --- | --- |
| Story | As a modder, I want Orbo to know which names and files Hytale really has, so that a wrong name is found by looking and not by guessing |
| Spec | Plugin architecture; The orbo command; What each gate checks |
| Needs | none |
| Owns | `orbo/scripts/lib/game.mjs`, `orbo/tests/game.test.mjs` |
| Edits | none |
| Size | S |
| Proof | stand-in |
| Status | todo |

### Build

1. **`withGame(opts, fn)`** finds the install with `hytaleInstall({ patchline: opts.patchline || 'release' })`, opens its `Assets.zip` with the `Zip` class from `lib/zip.mjs`, calls `fn(game)`, closes the file in `finally`, and returns what `fn` returned.
   - No install: return `fn(null)`. The caller decides what "not installed" means for it.
   - The file is there but can't be opened or read: throw `SetupError("Hytale's Assets.zip could not be read: <reason>", 'Let the launcher finish updating or repair the game, then try again')`. This is not the same as "not installed". On Windows it also happens while the launcher holds the file.
   - `fn` must not be async, because the file closes when it returns. When the result has a `then` function, throw `Error('withGame needs a function that is not async')`.
2. **`game`** has these. Paths use `/` and start with `Server/`, `Common/` or `Cosmetics/`. Only `read` opens anything. The rest answers from the list of names in the archive, which takes 28 ms to load for 64,657 files.

| Call | Gives |
| --- | --- |
| `has(path)` | true only for the exact path, with exact case |
| `actual(path)` | the real path when only the case differs. `null` when the exact path exists or nothing is close. With several, the first in sorted order |
| `ids(folder, extension = null)` | a `Set` of names of all files under `Server/<folder>/`, at any depth. The name is the file name without its last ending. With `extension`, only files that end with it: particle systems and spawners share one folder |
| `pathOf(folder, id, extension = null)` | the full path of that asset, or `null`. The exact name first, then the name in another case, because Hytale looks asset names up without case. With several files of one name, the first in sorted order |
| `list(prefix)` | the full paths that start with `prefix`, sorted |
| `read(path)` | a `Buffer`. A path that isn't there throws `Error('Hytale has no file <path>')` |
| `file` | the path of `Assets.zip`, for messages |

3. Build the map for `actual`, and the lists for `ids` and `pathOf`, on first use, and keep them for as long as the archive is open. A `folder` with a leading `Server/` or a trailing `/` throws an error, so a wrong call doesn't come back as an empty set.
4. **Save nothing.** No index, no copy of a game file, no list of names on disk, not even as a cache. The terms allow reading your own install, and an old index would answer for a game that has since been updated.
5. Add `extension`, `list` and `file` to [contracts.md](contracts.md#game-and-schemas-t202-t203).
6. Leave `lib/assets.mjs` as it is. `orbo asset` searches the mod and the game together and prints for people. This file answers yes or no for rules.

### Tests

In `game.test.mjs`, with `temp` and `writeZip` from the fixtures and `HYTALE_HOME` set to the stand-in install. No Java needed. The archive holds `Server/Item/Items/Weapon/Moon_Staff.json`, `Server/Item/Items/Sun_Staff.json`, `Server/Particles/Glow.particlesystem`, `Server/Particles/Glow_Core.particlespawner`, `Common/Icons/Moon.png` and `Server/Drops/Moon_Staff.json`.

- `has('Common/Icons/Moon.png')` is true, `has('Common/icons/Moon.png')` is false, and `actual` of the second gives the first. `actual` of the exact path is `null`, and so is `actual('Common/Icons/Sun.png')`.
- `ids('Item/Items')` is `Moon_Staff` and `Sun_Staff`, and holds nothing from `Drops`.
- `ids('Particles', '.particlesystem')` is only `Glow`.
- `pathOf('Item/Items', 'moon_staff')` gives the full path with the real case. `pathOf('Item/Items', 'Glow')` is `null`.
- `ids('Server/Item/Items')` throws. `ids('Nope')` is an empty set.
- `read` gives the bytes. After `withGame` has returned, `read` on a kept `game` throws.
- An empty `HYTALE_HOME`: `fn` gets `null`, and its result comes back.
- An `Assets.zip` cut in half: `SetupError` with `could not be read`, and `fn` isn't called.
- `fn` throws: the same error comes out, and the file is closed. On Windows, prove it by deleting the archive afterwards.
- An async `fn` throws the error from step 1.
- 70,000 files, made with `filler`: opening and one `actual` take under a second together.
- After all of this, the folder in `ORBO_DATA` is still empty.

### Done when

- [ ] `node --test orbo/tests/game.test.mjs` passes
- [ ] `node check.mjs` passes

### Watch out for

- `HYTALE_HOME` and `orbo config --home` both choose the install. `hytaleInstall` already handles them. Don't read the environment again here.
- The archive doesn't say which version it is from: its `manifest.json` holds only `Group` and `Name`. The launcher updates the game by itself, so these are the names of the installed game, which may be newer than the pin. `orbo doctor` compares the two versions.
- Names compare as text here, so Windows, macOS and Linux give the same answer, whatever the disk thinks about case.
## T203 Schemas and a fast validator

| | |
| --- | --- |
| Story | As a modder, I want my files compared with the server's own description of them, so that a wrong field is named in a second and not after a start of the game |
| Spec | What each gate checks; Headless server commands; To settle next |
| Needs | T101, T103 |
| Owns | `orbo/scripts/lib/schema.mjs`, `orbo/tests/schema.test.mjs`, `orbo/tests/samples/schemas/` |
| Edits | none |
| Size | L |
| Proof | stand-in |
| Status | todo |

### Build

1. **`loadSchemas(version)`** looks in `<dataDir()>/engine/<version>/schemas/`. No `.vscode/settings.json` there: return `null`. A file that is there but can't be parsed: throw `SetupError('The saved schemas for Hytale <version> are damaged: <file>', 'Run: orbo sync --schemas')`. Read each `Schema/<Type>.json` only when it is first needed, and keep it for the process. The two big shared files load in 45 ms, so save nothing of your own to disk.
2. **`typeFor(path)`**: `settings.json` has 129 entries. Use the pattern with `/**/` of each: the part before it is the folder, the part after it the ending. Test the longest folder first, with exact case. An ending `*.json` means "ends with `.json`". `instance.bson`, without a star, means the whole file name. The type is the file name in `url`. No match: `null`.
3. **`folderFor(type)`** gives `{ path, extension, builtIn, namedBy }` from the `hytale` object at the top of the type's schema: `path`, `extension`, `internalKeys` (names defined in Java, or `[]`) and `idProvider` (another type whose names count too, or `null`). An unknown type gives `null`. **`types()`** gives the sorted names of all types in `settings.json`. Add it and the two new fields to [contracts.md](contracts.md#game-and-schemas-t202-t203).
4. **Split the work in two.** `passes(node, value, file)` only answers yes or no. `explain(node, value, file, path, out)` writes the messages, and is called only where `passes` said no. One function that does both ran for minutes on vanilla. The split checked 25,006 vanilla files in 1.3 seconds.
5. **`passes`:**
   - `true` or a missing schema is yes, `false` is no.
   - For an object or a list, look in a `WeakMap` from the value to a `Map` from the node to the answer. Write `true` there **before** testing, then the real answer. That stops circles. Text, numbers and `null` aren't remembered. The map lives for the whole process.
   - `$ref` replaces the node, and its siblings are ignored: none of the 7,695 real ones has a sibling that checks anything. `common.json#/definitions/Module` names another file, `#/definitions/X` the same file, `X.json` or `X.json#` a whole file. Undo percent signs, `~1` and `~0` in the pointer. Remember the target per node. A target that doesn't exist counts as `true` and goes into `schemas.missingRefs`, a `Set`.
   - Test each keyword in the table below, and `anyOf`, `allOf`, `not` and `if`/`then`/`else`, as the JSON Schema standard says.
   - **`oneOf` means "at least one".** Its real use is `[{required:["Type"]},{required:["Parent"]}]`, and the engine accepts a file with both.
   - **Minimum and maximum** also pass when they pass after `Math.fround` on both sides. The server writes 0.1 as `0.10000000149011612`, and accepts 0.1.
   - Keys that start with `$` get no special treatment. The schema lists the ones the engine knows, such as `$Comment`. It warns about any other.
   - `Parent` changes nothing by itself. No schema has `Parent` and `required` side by side: only the `oneOf` above ties them together.
6. **`explain`** uses these words. JSON types are written as `text`, `a whole number`, `a number`, `true or false`, `an object`, `a list`, `null`.

| `kind` | Message | `expected` |
| --- | --- | --- |
| `type` | `Should be text or null, not a whole number`. Report only this and stop | the types |
| `const` | `Should be "X"` | the value |
| `enum` | `"additive" is not one of the allowed values` | the allowed values |
| `variant` | `"Nope" is not a known Type`, at the key `Type` | the known names |
| `variant-missing` | `Needs a Type or a Parent`, without `or a Parent` when there is no `parentPropertyKey` | the known names |
| `unknown` | `Hytale has no key "MaxStak" here`, at that key | the known keys, without those that start with `$` |
| `key` | `"Primry" is not one of the allowed keys`, at that key | the allowed keys |
| `required` | `Needs "Thresholds"` | that key |
| `minimum`, `maximum` | `0.05 is below the minimum of 0.1`, `99 is above the maximum of 24`. Print limits with `Number(x.toPrecision(7))` | the limit |
| `exclusiveMinimum`, `exclusiveMaximum` | `0 is too low. It must be above 0`, `5 is too high. It must be below 5` | the limit |
| `pattern` | `"zzz" does not have the right form` | the patterns of all branches that take text |
| `minLength`, `maxLength` | `Can't be empty`, or `Needs at least 3 characters`; `Can have at most 32 characters` | the limit |
| `minItems`, `maxItems` | `Needs at least 1 entry, and has 0`, `Can have at most 4 entries, and has 5` | the limit |
| `uniqueItems` | `Holds the same entry twice` | `[]` |
| `not`, `never` | `"X" is not allowed here`, and for a `false` schema `Is not allowed here` | `[]` |
| `mismatch` | `Does not match the schema`. Only when everything else stayed silent | `[]` |

   `expected` is always a list. Cut a value in a message at 60 characters. `prefixItems` gives the schema for the first places of a list, `items` for the rest. Count characters, not UTF-16 units.
7. **Which branch to report.** When no branch of an `anyOf` or `oneOf` passes, `choose` picks one. Take the first of these that fits:
   - The node has `hytaleSchemaTypeField` and the value is an object. Take the name from `value[property]`, or from `defaultValue` when the key is missing. `anyOf[i]` belongs to `values[i]`: explain that branch. A name that isn't in `values` gives `variant`. No name, no default and no key named by `parentPropertyKey` gives `variant-missing`.
   - Every branch is `{ if, then, else: false }`, as for NPCs: keep those whose `if` passes. When such a node stands alone and has `hytaleSchemaTypeField`, a failed `if` gives `variant` or `variant-missing` in the same way.
   - Drop the branches that can't take this JSON type. A branch with the pattern `^(-?Infinity|NaN)$` counts as a number, because the server writes every decimal that way. None left: one `type` message with all types together.
   - Of the rest, explain each into a list of its own. Take the one with the fewest messages at this level, not counting `unknown`, then the fewest messages, then the deepest path, then the first.
8. **`check(type, data)`** returns `[]` or the messages, with `path` as a list. An unknown type throws `Error('No schema is called "X"')`.
9. **`visit(type, data, fn)`** calls `fn(node, value, path, isKey)` for every schema node that applies: the node, then the target of its `$ref`, properties, list entries, each branch of `anyOf` and `oneOf` that passes, all of `allOf`, and `then` or `else`. When no branch passes, go into the one `choose` picks, so one wrong field doesn't hide the references beside it. For `propertyNames`, call `fn` with the key as the value and `isKey` true. Remember each pair of object and node, and visit it once: without that, NPC files take over two minutes. With it all of vanilla takes 2.4 seconds.
10. **Notice a new kind of schema.** `schemas.unfamiliar()` walks every file and returns, sorted, each keyword that is neither checked here nor in this list: `hytale`, `description`, `markdownDescription`, `doNotSuggest`, `title`, `default`, `enumDescriptions`, `markdownEnumDescriptions`, `$id`, `definitions`, `hytaleAssetRef`, `hytaleParent`, `hytaleCommonAsset`, `hytaleSchemaTypeField`, `hytaleCosmeticAsset`, `hytaleCustomAssetRef`. On 0.8.3 the answer is `[]`. T206 fails on anything else, and T706 can report it for a new version.
11. **Sample schemas** in `orbo/tests/samples/schemas/`, laid out as the server does it: `.vscode/settings.json` and `Schema/`. Write them yourself, small, never from a real one. T205, T207, T208 and T209 build on exactly these. "→" means `hytaleAssetRef`:

| Type, folder | Holds |
| --- | --- |
| `Item`, `Item/Items` | `Parent` (`hytaleParent` Item), `Quality` (text or null → ItemQuality), `MaxStack` (whole, above 0), `Scale` (decimal), `ParticleColor` (patterns for `#rgb`, `#rrggbb` and `rgb(1,2,3)`), `Icon` (`hytaleCommonAsset`: roots `Icons/ItemsGenerated/` and `Icons/Items/`, `png`), `Categories` (list → ItemCategory), `TranslationProperties` with `Name` and `Description` (`hytale.uiEditorComponent` with `component: "LocalizationKey"` and `keyTemplate` `server.items.{assetId}.name` and `.description`), `Interactions` (keys Primary, Secondary, Use; each text or a RootInteraction in place → RootInteraction), `Weapon.StatModifiers` (keys → EntityStatType), `BlockType` (its own `Interactions`), `InteractionConfig.Priorities` (each an object) |
| `RootInteraction`, `Item/RootInteractions` | `Parent`, `Interactions` (at least 1; text or an Interaction in place → Interaction) |
| `Interaction`, `Item/Interactions` | Variants `Simple`, `ApplyEffect` (`EffectId` → EntityEffect) and `Condition` (`BlockId` → BlockType) by `Type`, or a `Parent`. All have `RunTime` (decimal), `Next` (text or in place → Interaction), `WorldSoundEventId` (→ SoundEvent). Variants in `common.json`, `Next` through `other.json`, so references cross files and go round |
| `ItemDropList`, `Drops` | `Container` with the variants `Single` (`Item.ItemId` → Item) and `Multiple`, no `Parent` |
| `EntityEffect`, `Entity/Effects` | `Duration` (from 0.1), `Overlap` (`Extend`, `Ignore`), `Shape` with the variants `Ball` (default) and `Box` |
| `ItemQuality`, `Item/Qualities` | `SlotTexture` (`isUIAsset`, root `UI/ItemQualities/`), `LocalizationKey`; built in: `Default` |
| `ItemCategory`, `Item/Category/CreativeLibrary` | `Children` (list of `Id` and `Children`) |
| `EntityStatType`, `BlockType`, `Fluid`, `SoundEvent`, `ModelAsset` | One field each. BlockType: `namedBy` Item, built in `Empty` |
| `ParticleSystem`, `ParticleSpawner`, `Particles` | Their own endings; `Spawners[].SpawnerId` → ParticleSpawner |
| `NPCRole`, `NPC/Roles` | `if`/`then`/`else: false` on `Type`: `Generic` (`Mode`: `Walk`, `Fly`) and `Variant` (`Reference` → NPCRole) |
| `InstanceConfig`, `Instances` | `**/instance.bson`; `Portal` (`hytaleCustomAssetRef: "Instance"`) |

   For text or an object in place, `hytaleAssetRef` sits on the `anyOf` node, as in the real files. Take the folder of each type from `orbo asset find`, for example `Item/Block/Blocks` for BlockType. Each type allows `$Comment` and no other `$` key.

### Tests

In `schema.test.mjs`, on the sample schemas in a temporary `ORBO_DATA`:

- One test per row of the table in step 6, checking `path`, `kind`, the exact message and `expected`. `{"MaxStack":"5","MaxStak":1}` gives two messages.
- `{"RunTime":"a"}` in a `Simple`: `Should be a number, not text`. `"NaN"` and `"-Infinity"` pass.
- `Duration: 0.1` passes against `0.10000000149011612`, and 0.05 fails with `minimum of 0.1`.
- `Type` and `Parent` together pass. `{ "Interactions": [{ "RunTime": 1 }] }` gives one `variant-missing` at `Interactions[0]`.
- `Shape: {}` uses the default variant. `Shape: { "Type": "Bal" }` gives `variant` with `Ball` in `expected`.
- `typeFor`: an item three folders deep; `Server/item/Items/X.json` is `null`; an `instance.bson`; both particle endings; a `.txt` is `null`.
- `visit`: an item with a wrong `MaxStack` and an interaction with a wrong `RunTime` still gives every reference beside them. Map keys arrive with `isKey`.
- **Fan-out:** a schema with 8 branches that each lead back to it, and data 14 levels deep, answers in under 100 ms. Take the memory out once and see it hang.
- A `$ref` to nowhere passes and is in `missingRefs`. An extra keyword `newThing` is in `unfamiliar()`.
- `loadSchemas('9.9.9')` is `null`. A cut `common.json` throws the `SetupError`.

### Done when

- [ ] `node --test orbo/tests/schema.test.mjs` passes
- [ ] `node check.mjs` passes

### Watch out for

- A key such as `constructor` or `__proto__` in a modder's file: use `Object.hasOwn`, never `in`, for data and for `properties`.
- A pattern may not compile in JavaScript. Try it with the `u` flag, then without. Else let the value pass and add the pattern to `unfamiliar()`.
- Rules that live only in Java aren't in the schemas. An `ItemQuality` with a `Parent` still needs its own `LocalizationKey`, and lint can't know. The boot (T303) finds those.
- The proof on the real schemas is T206. This task needs no Hytale.
## T204 Read JSON with line numbers

| | |
| --- | --- |
| Story | As a modder, I want an error to name the line, so that I can go straight to it instead of hunting through a long file |
| Spec | The orbo command; What each gate checks |
| Needs | none |
| Owns | `orbo/scripts/lib/json.mjs`, `orbo/tests/json.test.mjs` |
| Edits | none |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. Export `parseJson(text)` and `formatAt(path)` with the shapes in [contracts.md](contracts.md#json-with-line-numbers-t204).
2. Write a small recursive reader. Don't call `JSON.parse` for the result: it gives no positions and hides duplicate keys. Accept exactly what `JSON.parse` accepts, plus a leading byte order mark (`\uFEFF`), which is skipped.
3. Record the line of every key and list item while reading. `lineOf(path)` returns the line where that value's key starts, or for a list item the line where the item starts. For a path that doesn't exist it returns the line of the longest existing part. `lineOf([])` returns the line of the first character that isn't a space.
4. Lines and columns start at 1. `\r\n`, `\n` and a lone `\r` each count as one line end.
5. On the first syntax error, stop. Return `data: null` and `error: { line, column, message }`. Use these messages: `Extra comma before }`, `Extra comma before ]`, `Missing comma`, `Missing colon after "<key>"`, `Text is not closed`, `Comments are not allowed`, `Unexpected end of file`, and `Unexpected <character>` for everything else.
6. A key used twice in one object is not an error, because Hytale reads such files. Keep the last value and add `{ path, line }` of the second use to `duplicates`.
7. `formatAt(['Spawners', 0, 'SpawnerId'])` gives `Spawners[0].SpawnerId`. A key that holds a dot, a bracket or a space is written `["a.b"]`. `formatAt([])` gives an empty string.
8. Stop at 200 levels deep with the message `Nested too deeply`, so a hostile file can't crash the hook.

### Tests

- Good: every value type, escapes such as `\u00e9` and `\"`, `-0`, `1e3`, empty object and list. Each result deep-equals `JSON.parse` of the same text.
- Positions: a 12-line file with Windows line ends. `lineOf(['Interactions', 'Primary'])` is 7. `lineOf(['Interactions', 'Nope'])` is 6.
- Bad, one test per message in step 5, each checking line and column.
- Duplicates: `{"A":1,"A":2}` gives `data.A === 2` and one entry in `duplicates`.
- Speed: a generated 2 MB file reads in under 500 ms.

### Done when

- [ ] `node --test orbo/tests/json.test.mjs` passes, and the pull request shows it failing before the code existed
- [ ] `node check.mjs` passes

### Watch out for

- `Object.prototype` keys: `{"__proto__": 1}` must become an ordinary key, as `JSON.parse` does it. Use `Object.defineProperty` for that one name.

## T205 Rules: unreadable JSON and schema mismatches

| | |
| --- | --- |
| Story | As a modder, I want to hear about a missing comma or a misspelt field at once, so that I don't start the game to find that an item isn't there |
| Spec | What each gate checks; To settle next; The orbo command |
| Needs | T201, T203 |
| Owns | `orbo/scripts/lib/rules/json.mjs`, `orbo/scripts/lib/rules/schema.mjs`, `orbo/scripts/lib/schema-gaps.json`, `orbo/tests/samples/lint/json/`, `orbo/tests/samples/lint/schema/` |
| Edits | none |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **`rules/json.mjs`**: `id: 'json'`, `needs: []`. It applies to a file with an `asset` whose `ext` is `.json`, `.bson`, `.blockymodel`, `.blockyanim`, `.particlesystem` or `.particlespawner`, and to the manifest. It is the only rule that reports a file that can't be read. Every other rule returns nothing for such a file, so a gap here would make a broken file look clean.

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| `ctx.json(file).error` | error, with its line | The parser's message, such as `Extra comma before }` | `Comments are not allowed`: `Write a note as "$Comment": "..." instead`. Otherwise null |
| The text starts with `\uFEFF` | error, line 1 | `The file starts with a byte order mark, and Hytale refuses it` | `Save it as UTF-8 without BOM` |
| Each entry in `duplicates` | warning, at that key | `"MaxStack" is here twice, and only one of them counts` | `Remove one` |
| The text holds `\uFFFD` | warning, first line with one | `Some letters here are not saved as UTF-8` | `Save the file as UTF-8` |

   - Hytale 0.8.3 refuses a comma too many, comments, a byte order mark, single quotes, an empty file and a cut one. It accepts two things that JSON doesn't: text after the last `}`, and numbers such as `+1` and `05`. Those stay errors here, because no other tool reads such a file.
   - **Files under `Server/Prefabs/`** are written by the game and reach many megabytes. Test them only with `JSON.parse`, and report `Can't be read as JSON: <its message>` without a line.
2. **`rules/schema.mjs`**: `id: 'schema'`, `needs: ['schemas']`. It applies to files whose `asset` starts with `Server/` and whose `ext` is `.json`, `.bson`, `.particlesystem` or `.particlespawner`. Return `[]` when the file can't be read or `ctx.schemas.typeFor(file.asset)` is `null`. A file in a folder no type reads from is T208's.
3. Turn each result of `ctx.schemas.check(type, data)` into a finding: `message` as it is, `at` from `formatAt(path)`, `line` from `lineOf(path)`. **Level:** `unknown` is a warning, everything else is an error. That is what 0.8.3 does: it drops an asset with a wrong type, limit, spelling of an allowed value, map key or variant, and only logs `Unused key(s)` for an unknown key.
4. **Fixes**, from `kind` and `expected`:

| `kind` | Fix |
| --- | --- |
| `unknown` | A key that starts with `$`, `_` or `/`, or is `Comment` or `Note`: `Write a note as "$Comment"`. Otherwise `Closest names: MaxStack`, or null |
| `enum`, `key`, `variant`, `variant-missing` | `Closest names: Additive`. When nothing is close: `Allowed: Additive, Multiplicative`, at most 8, then `and 12 more` |
| `type`, when the text holds a number and a number is wanted | `Remove the quotation marks` |
| `pattern`, when a pattern in `expected` holds `rgb` | `Write a colour as #rrggbb or rgb(255, 128, 0)` |
| Everything else | null |

   Closest means `nearest(word, names, 3)` from `lib/api.mjs`. It ignores case.
5. **Whole numbers with a dot.** Hytale refuses `"MaxStack": 5.0` and `1e1` where it wants a whole number, but JSON reading turns both into plain 5 and 10. When the text matches `/\d\.0|\d[eE]/`, call `visit`. For a node of type `integer` whose path ends in a key, look at that line for `"<key>"\s*:\s*(-?[\d.eE+-]+)`. With a dot or an `e` in it: error `5.0 has to be written as 5 here`. No vanilla file does this.
6. **Types that come from code.** A mod can register its own interaction or effect type, which no schema lists. For a `variant` result, look for the name as a text in quotes in the mod's Java files, once per run. Found: a warning, `"Moon_Bolt" is not one of Hytale's own Types. Your Java names it, so its fields can't be checked here`. Not found, but the manifest lists a mod outside the group `Hytale` under `Dependencies` or `OptionalDependencies`: the same warning with `Is it from Other:Mod?`. Otherwise it stays an error. The same goes for a block's own parts: an `unknown` key directly below `Components` in `BlockEntity` is no finding when the mod's Java holds that name in quotes, because the mod registers it. Without it the warning stays, with ` Nothing registers it, and Hytale won't tell you` at its end.
7. **`schema-gaps.json`** lists where the server accepts what its own schema refuses. It holds field names and short allowed words, never a piece of a file:

```json
{ "engine": "0.8.3",
  "gaps": [
    { "type": "Item", "kind": "type", "at": "InteractionConfig.Priorities.*", "valueType": "integer", "why": "A single number is accepted. 9 vanilla items use one" }
  ],
  "vanilla": [] }
```

   - A result is dropped when one gap fits it. `type` and `kind` must be equal, or `*`. `at` is the path without list numbers, joined with dots. `*` stands for one name, `**` for any number of names, none included.
   - One more key narrows it down: `values` (a list the value must be in), `valueType` (its JSON type), `pattern` (a pattern for the text), or `"ignoreCase": true` (the value equals an allowed one apart from case).
   - `why` is required. `vanilla` belongs to T206 and this rule ignores it.
   - Export `findGap(type, result, data)`, which returns the entry that fits or `null`. T206 counts with it.
   - An unknown key in the file throws when the rule loads. A spelling mistake there would hide real errors.
8. **The gaps to start with.** Found by checking all of vanilla, which has 509 results in 131 files. The unknown keys among them are only warnings and need no gap.

| `type` | `kind` | `at` | Narrowed by |
| --- | --- | --- | --- |
| `BiomeAsset`, `GraphGeneratorAsset` | `enum` | `**.LayerContext` | `values`: `DEPTH_INTO_FLOOR`, `DEPTH_INTO_CEILING` |
| the same two | `enum` | `**.ContextToCheck` | `values`: `SPACE_ABOVE_FLOOR` |
| `NPCRole`, `EncounterManager` | `enum` | `**` | `ignoreCase` |
| `GameModeType` | `enum` | `LockedCameraView` | `values`: `null` |
| `Item` | `type` | `BlockType.**.Use`, `BlockType.**.CollisionEnter` | `values`: `null`. Directly under `Interactions` of the item, `null` is refused |
| `Item` | `type` | `InteractionConfig.Priorities.*` | `valueType`: `integer` |
| `*` | `pattern` | `**` | `pattern`: `^\s*#[0-9a-fA-F]{8}\s*$`. Colours with transparency load in fields whose schema allows only six digits |

9. Both rules look only at what the file holds. What a missing field would inherit from `Parent` is for the server.

### Tests

Samples for `json`. Each `bad` case has one item file with that one mistake, unless it says otherwise:

- `good/`: an item with `$Comment`, `\u00e9`, an umlaut and an empty list, with Windows line ends; a `.blockymodel` with `{"nodes": []}`; a `.particlesystem`; a small prefab.
- `bad/comma`: `Extra comma before }` on line 4. `bad/comment`: `//` on line 2. `bad/bom`, `bad/empty` (0 bytes), and `bad/twice` (a warning, line 5).
- `bad/model`, `bad/animation` and `bad/particles`: a file of each kind cut in the middle. Each names its file. `bad/manifest`: a manifest with a comma too many. `bad/prefab`: no line.

Samples for `schema`, on the types from T203:

- `good/`: an item with every field of the sample type right; one with `Type` and `Parent` in one interaction; `Duration: 0.1`; a shape that relies on the default variant; one file for each gap that the sample types can show: a colour with 8 digits, `null` under `BlockType`, a number under `Priorities`, `Mode: "walk"` for an NPC.
- `bad/type` (`"MaxStack": "5"`, with the fix about quotation marks), `bad/unknown` (`MaxStak`, a warning, closest `MaxStack`), `bad/note` (`_note`, a warning), `bad/enum` (`extend`), `bad/variant` (`Aply` in an interaction inside an item), `bad/no-type`, `bad/limit` (`MaxStack: 0`), `bad/colour` (`"zzz"`), `bad/key` (`Primry`), `bad/dot` (`5.0`), `bad/null-use` (`null` directly under `Interactions`), `bad/own-type` (named in a Java file: a warning).

### Done when

- [ ] The sample tests from T201 pass for `json` and `schema`, and the pull request shows each bad sample getting through before
- [ ] An unknown key in `schema-gaps.json` fails a test
- [ ] `node check.mjs` passes

### Watch out for

- Write samples with a script when the bytes matter: byte order marks, 0 bytes, Windows line ends. Editors change them.
- A gap that is too wide hides real mistakes. `ignoreCase` is only for the two NPC types: everywhere else 0.8.3 refuses `extend` for `Extend`.
- T206 adds gaps and removes dead ones. Don't guess more here.
## T206 Prove the rules on vanilla

| | |
| --- | --- |
| Story | As a modder, I want lint to accept everything Hytale's own files do, so that I can trust an error when I get one |
| Spec | To settle next; How Orbo tests itself; Verification |
| Needs | T104, T107, T205, T207, T208, T209, T210, T211, T212, T213, T214, T215, T216, T217, T218, T221 |
| Owns | `orbo/tests/real/vanilla.mjs` |
| Edits | `orbo/scripts/lib/schema-gaps.json` (its two lists), `orbo/scripts/lib/mod.mjs` (exports the function that describes one file) |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

1. **`node orbo/tests/real/vanilla.mjs [--patchline <name>] [--rule <id>] [--whole] [--json]`** treats Hytale's `Assets.zip` as if it were a mod, and runs every rule on every file. It is a script and not a test: its name has no `.test`, so `node --test` and `check.mjs` leave it alone.
2. **What has to be there.** Each of these ends with exit code 3, one line and what to do. None of them may look like a pass:
   - No install: `Hytale is not installed, so nothing was checked`.
   - `installedVersion` of the install gives no version: `Could not tell which version is installed`.
   - No schemas for **that** version, not for some pin: `Run: orbo sync --schemas in a mod pinned to 0.8.3`.
   - A rule in `broken` from `loadRules()`: its id and message.
3. **The mod object.** Build what [contracts.md](contracts.md#the-mod-t104) describes, without a folder:
   - `config` with the defaults and `resources: ['.']`; `prefix: null`; `manifest` from the archive's `manifest.json`; `manifestPath` `manifest.json`; `hasJava: false`; `pin` with the version from step 2; `root` a new temporary folder.
   - `files()` gives one entry for each name in the archive that starts with `Server/`, `Common/` or `Cosmetics/`, sorted with plain `<`. Leave the manifest out: the game's own has only two fields and isn't one of a mod. T104 has a function that finds `asset`, `ext`, `id` and `kind` for a path. Export it as `describeFile(path, config)` and use it, so both agree.
   - **`abs`** is a getter. Some rules open the file themselves to read its first bytes. The getter writes the bytes to one file in the temporary folder, `current` plus the ending, and returns its path. Rules run one file at a time, so the next call may overwrite it. All 18,244 images and sounds took 2.5 seconds this way.
   - `read(file)` for `runRules` takes the bytes from the archive, without the detour.
   - Remove the temporary folder in `finally`, also after an error.
4. **The game object** is an empty one: `has` gives false, `actual` and `pathOf` give `null`, `ids` an empty set, `list` an empty list, `read` throws. Everything is in the mod already. One exception: paths under `Cosmetics/` are no assets of a mod, so `has` and `read` answer them from the archive. With the real game, the `names` rule would report that all 25,000 assets replace themselves.
5. Call `runRules` with `quick: true`. This task proves the checks that look at one file. `--whole` also runs each `checkMod`, prints its counts, and never fails because of them: vanilla holds 127 pairs of assets with one name, most of them particles.
6. **Known gaps.** `schema-gaps.json` has two lists. `gaps` changes what lint says to everybody (T205). `vanilla` is only for this script: places where Hytale's own file is wrong and the rule is right.

```json
{ "rule": "references", "match": "^No ItemDropList is named", "count": 91, "why": "Drop lists that were removed. The game drops nothing and logs nothing" }
```

   - `match` is a regular expression for the message. `count` is the most findings it may cover.
   - More than `count`: the rest are errors. Fewer: print `This gap now covers 80 of 91. Lower its count`, and none at all: `This gap covers nothing. Remove it`. Both fail the script, or old gaps would hide new mistakes.
   - For `gaps`, call `schemas.check` on every asset yourself, ask `findGap` from T205 which gap fits each result, and count. A gap that never fits fails the script in the same way.
7. **What to do with an error on vanilla.** Look at one file of each group with `orbo asset show`, then decide in this order:
   - The server loads this file without a complaint and it works: **the rule is wrong**. For the `schema` rule add an entry to `gaps`, as narrow as possible. For another rule, fix the rule, and add a small file of your own with this case to its `good/` sample. This task may edit no rule: when the fix isn't in `schema-gaps.json`, stop, describe it in the pull request, and set the Status of the rule's task back to `todo`.
   - The server complains about it, or the name really doesn't exist: **vanilla is wrong**. Add an entry to `vanilla`.
   - The server's own log settles it. Boot an empty server with `orbo sync --schemas`, or read the last boot log, and search for the asset's name. Vanilla itself logs 18 names of a wrong form.
8. **What to expect.** Prototypes of the rules gave this on 0.8.3. A result far from it means the rule was built differently:

| Rule | On vanilla |
| --- | --- |
| `json` | 1 error: `Server/Prefabs/Mineshaft/Slope/BranchInfo.json` has text after its end |
| `schema` | No error with the gaps in T205. 218 warnings about unknown keys. The gaps cover 291 results |
| `references` | 39 drop lists, 7 categories, 3 entity effects, 1 interaction (`Effect`, 14 times), 1 block and a few single names that don't exist. 3 sounds with other capitals. No wrong `Parent` in 79,771, no wrong path in 41,808 |
| `unmarked` | No error. 151 warnings: 9 icons of effects, 14 animation names, 78 benches (such as `TODO`) and 50 bench categories that don't exist |
| `names` | 18 warnings about the form. 2 errors: `.json` files under `Server/Particles/`, which nothing reads |
| `language` | 1 error: a `%key.to.translation` in a screen. 3 names of benches written as plain words. Unsorted files |
| Models, animations, textures, particles, sounds, screens | No error. The warnings are named in the tasks T211 to T216 |
| `java`, `manifest`, `budget` | Nothing to look at |

9. **Also fail** when `schemas.unfamiliar()` or `schemas.missingRefs` isn't empty: the server now writes something the validator doesn't know, and would let mistakes through. And fail when `schemas.types()` has fewer than 100 entries, or fewer than 60,000 files were looked at. A rule that sees nothing also finds nothing.
10. **Output:**

```
Hytale 0.8.3 (release), 131 schemas, 64,656 files

rule          files   errors  known  warnings  seconds
json         45,934        0      1         0      7.1
schema       25,006        0      0       218      2.9
...
No error beyond the 52 known gaps, in 41 seconds
```

   The numbers are an example. Below the table, list each error that no gap covers, at most 20 for each rule, with `formatFinding`. Exit 0 or 1. Take the time per rule by calling `runRules` once per rule. Over 60 seconds in all: exit 1, `Took 74 seconds. The limit is 60`, and the slowest rule.
11. **Another version than `engine` in the gaps file:** print `The known gaps were measured on 0.8.3, and this is 0.8.4`, and carry on. New errors are then news about the engine, which T706 collects.

### Tests

There is no automatic test, because this needs the game. Do these by hand and paste the output into the pull request:

- The full run: exit 0, under 60 seconds, with system and processor named.
- Remove one entry from `gaps`: its errors appear and the exit code is 1. Put it back.
- Add an entry that fits nothing: `This gap covers nothing`, and exit code 1. Do it for both lists.
- Set one `count` one lower and one higher. Both fail.
- `HYTALE_HOME` on an empty folder: exit 3.
- Break one rule on purpose so that it reports every file. The run fails, and prints 20 lines and not 20,000.
- `--whole` ends without an exception, and its counts are in the pull request.

### Done when

- [ ] The script exits 0 on real 0.8.3 in under 60 seconds
- [ ] Every entry in both lists of `schema-gaps.json` has a `why` that says what the server does, and holds no piece of a vanilla file
- [ ] `node check.mjs` passes on a computer without Hytale too

### Watch out for

- A gap is the easy way out. For every new one, answer first: which real mistake of a modder does this now hide?
- Names of assets may be in the gaps file. Values, texts and whole objects from vanilla may not.
- 2 GB of the archive are prefabs, and reading them takes 3.5 seconds. Don't keep them in memory.
- On Windows a virus scanner may hold the temporary file for a moment. On `EBUSY` or `EPERM` try again up to 5 times, 50 ms apart.
## T207 Rule: references

| | |
| --- | --- |
| Story | As a modder, I want a name that leads nowhere to be found while I write, because the game often says nothing and the item just does nothing |
| Spec | What each gate checks; The orbo command; Plugin architecture |
| Needs | T201, T202, T203 |
| Owns | `orbo/scripts/lib/rules/references.mjs`, `orbo/tests/references.test.mjs`, `orbo/tests/samples/lint/references/` |
| Edits | none |
| Size | L |
| Proof | stand-in |
| Status | todo |

### Build

1. **`rules/references.mjs`**: `id: 'references'`, `needs: ['schemas']`. It applies to a file with an `asset` for which `ctx.schemas.typeFor` gives a type. Return `[]` when the file can't be read (T205 reports it). Call `ctx.schemas.visit(type, data, ...)` once per file. The schema node says what a text means. Skip values that aren't text.

| On the node | The text is |
| --- | --- |
| `hytaleAssetRef: "Item"` | the name of an asset of that type. Also as a map key (`isKey`) |
| `hytaleParent: { type }` | the asset this one inherits from |
| `hytaleCommonAsset: { requiredRoots, requiredExtension, isUIAsset }` | a file under `Common/` |
| `hytaleCustomAssetRef: "Instance"` | a folder under `Server/Instances/` that holds `instance.bson` |
| `hytaleCosmeticAsset: "GradientSets"` | an `Id` in `Cosmetics/CharacterCreator/GradientSets.json`, read with `ctx.game.read` |

   Skip any other value of the last two, and a type for which `folderFor` gives `null`. On 0.8.3 all 89 types under `hytaleAssetRef` have a folder. Some `hytaleParent` types, such as `ConditionAsset`, don't: name both limits in the rule's first comment.
2. **Which names exist.** Export `namesOf(ctx, type)`, because T221 uses it too. Build the answer once per run and type, in a `WeakMap` with `ctx.mod` as the key. For type `T` with `const { path, extension, builtIn, namedBy } = folderFor(T)`:
   - the `id` of each of the mod's files with `typeFor(asset) === T`;
   - `ctx.game.ids(path, extension)`;
   - `builtIn`: names that Hytale's Java defines. 28 types have some, for example `Empty` for BlockType;
   - all of the same for the type `namedBy`: every item with a block is also a BlockType.
   - For `BlockType` also the names of `Fluid`: vanilla uses `Water_Source` as a block.
   - **`ItemCategory`** is different. A name is a path: the file's id, then `.` and the `Id` of each nested entry of `Children`, such as `Blocks.Rocks`. Read the files of both the mod and the game for it.
   - A name that starts with `*` is made by Hytale from another one, such as `*Moon_Lamp_State_Definitions_On`. Remove every leading `*`. It exists when some name is equal to the rest, or is its beginning with `_` right after it.
3. **Is it there?** Hytale compares asset names without case. In this order:

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| Empty text | nothing | | |
| The exact name is there | nothing | | |
| Only the case differs | warning | `Hytale's name is "Root_Frost", with other capitals` | `Write "Root_Frost"` |
| The mod's Java holds the name as a text in quotes | warning | `No RootInteraction file is named "Moon_Root". Your Java names it, so check that it registers it` | null |
| The manifest lists a mod outside the group `Hytale` under `Dependencies` or `OptionalDependencies` | warning | `No RootInteraction is named "X" in this mod or in Hytale. Is it from Other:Mod?` | `Closest names: ...`, or null |
| Another type has the name | error | `"Root_Frost" is a RootInteraction, and this needs an Interaction` | `Closest names: ...`, or null |
| Otherwise | error | `No RootInteraction is named "No_Such_Root"` | `Closest names: Root_Frost`, or null |

   - An empty text is an error for `ItemQuality`, where the server refuses it: `Can't be empty`, with the fix `Remove the field, or write a name such as "Common"`.
   - For another type, go through `ctx.schemas.types()` in order and name the first that has it. Collecting the names of all 129 types takes under 100 ms, once.
   - Closest names are chosen as in T205: at most 3.
   - **Why always an error.** 0.8.3 refuses an asset with a wrong `ItemQuality`, `SoundEvent`, `ParticleSystem`, `ResourceType` or NPC `Reference`. For a wrong `Interaction`, `EntityEffect`, `ItemDropList`, `ItemCategory`, or an `Item` in a recipe or a drop list, it loads the asset and logs nothing. Then only lint can tell. For these five types add to the message: `. Hytale won't tell you`.
4. **`Parent`.** Test the name as in step 3, with these additions. Every one is an error, because the server then drops the asset with `Failed to find parent`:

| When | Message | Fix |
| --- | --- | --- |
| Empty text | `"Parent" can't be empty` | `Remove it` |
| Its own name, without case | `An asset can't be its own Parent` | When the game has that name: `This file replaces Hytale's own asset, so its Parent is gone. Give the file a name of your own`. Else `Remove it` |
| A loop through the mod's files | `These inherit from each other: Moon_A > Moon_B > Moon_A`, at every file in the loop | `Remove one Parent` |

   - Follow only the `Parent` at the top of each file, and stop at the first name that isn't one of the mod's files.
   - An asset that names itself while it replaces a vanilla one takes the vanilla one away too. In a trial that stopped the whole server from starting.
5. **Files under `Common/`.** Here case counts, on every system: a jar and a zip tell `icons` from `Icons`. The value is the path below `Common/`. `exists(p)` looks for `Common/<p>` in the mod, then in the game. Take the first that fits. All are errors:

| When | Message | Fix |
| --- | --- | --- |
| Empty | `Can't be empty` | `Remove the field` |
| Holds `\` | `Paths use / and not \` | `Write "Icons/ItemsGenerated/Moon.png"` |
| Starts with `/` or `Common/` | `The path starts below Common/` | `Write "Icons/..."` |
| Starts with none of `requiredRoots` | `Must be in Icons/ItemsGenerated/ or Icons/Items/` | `Move the file there, and write its new path` |
| Doesn't end with `.` and `requiredExtension`, in small letters | `Must be a .png file` | null |
| It isn't there, but a path that differs only in case is | `The file is Icons/ItemsGenerated/Moon.png, with other capitals` | `Write it like that` |
| It isn't there | `No file Common/Icons/ItemsGenerated/Moon.png` | `Closest names: ...` among the mod's files in that folder and the game's, or null |

   With `isUIAsset`, `A.png` is also there when only `A@2x.png` is. Tried on 0.8.3. All 41,808 paths in vanilla pass these tests.
6. **Interactions that go round** (`checkMod`). The server follows `Next` when it loads, and a loop ends in a `StackOverflowError`. Then the later steps of loading are skipped, and the log says only `Failed to dispatch event`.
   - For each Interaction file of the mod, collect the names at nodes with `hytaleAssetRef: "Interaction"`, and remember whether the last key of the path is `Next`. Search for loops through the mod's files.
   - All steps are `Next`: an error at each file, `This leads back to itself: Moon_A > Moon_B > Moon_A`, with the fix `End one of them, or use an interaction with "Type": "Repeat"`. That type is in the schemas of 0.8.3.
   - A loop with another key in it, such as `Failed`: a warning with the same message. Vanilla has no loop of either kind.
7. **Without Hytale.** Do what the mod's own files can answer: `Parent` loops, step 6, and in step 5 the first five rows and a difference in case. When a name or a file isn't in the mod or in `builtIn`, don't report it. Call `ctx.unchecked` once with T201's words for a missing game.
8. **What it can't see**, for the first comment: names inside Java, names Hytale builds while it runs, and fields that hold a name but aren't marked in the schemas: T221 has a list of those. T211 and T215 check what the file behind a name is like.

### Tests

Samples on the types from T203, with a `game/` folder of your own files: items, a root interaction `Root_Frost`, a quality `Common`, a sound, a category file with one child, an icon, `Common/UI/ItemQualities/Slot@2x.png`, and an instance.

- `good/`: an item with a vanilla `Parent`, `Quality`, `Icon`, category `Blocks.Rocks`, stat key and an interaction written in place; one with the mod's own names; a `BlockId` that names an item, one that names `Empty` and one that starts with `*`; an empty optional name; a quality whose `SlotTexture` exists only as `@2x`; an instance in a subfolder; two interactions that follow each other without a loop.
- `bad/missing` (`No_Such_Root`, the closest name `Root_Frost` not offered, as it is too far), `bad/close` (`Root_Frst`, offered), `bad/map-key`, `bad/category` (`Blocks.Nope`), `bad/other-type`, `bad/other-case` (a warning), `bad/in-java` (a warning), `bad/dependency` (a warning), `bad/instance`, `bad/star` (`*Nope_State_Definitions_On`), `bad/empty-quality`.
- `bad/parent-missing`, `bad/parent-self`, `bad/parent-replaces` (a file with the name of an item in `game/` that names itself), `bad/parent-loop` with three files, `bad/parent-type`.
- `bad/icon` with one item for each row of step 5. `bad/icon-own-case`: the mod holds `Common/Icons/ItemsGenerated/Moon.png` and the item says `moon.png`. This is the case that works from a folder on macOS and Windows and fails in the jar.
- `bad/next-loop` (errors) and `bad/failed-loop` (a warning).

### Done when

- [ ] The sample tests from T201 pass for `references`, and the pull request shows each bad sample getting through before
- [ ] `references.test.mjs` shows step 7 without a game, which a sample can't do: a `Parent` loop is reported, a missing name is not, and `unchecked` has one line
- [ ] `node check.mjs` passes

### Watch out for

- `visit` may reach one text through two branches. Report each path once.
- When one name is wrong in 50 places, there are 50 findings. Don't fold them: each has its own line.
- Never test a `Common/` file with `fs.existsSync`. On macOS and Windows it says yes to the wrong case. Compare with the paths in `mod.files()`.
## T208 Rule: names and paths

| | |
| --- | --- |
| Story | As a modder on a team, I want a name that clashes, or a file in a folder nobody reads, to be pointed out, because the game stays silent about both |
| Spec | Working as a team; What each gate checks; The orbo command |
| Needs | T201, T202 |
| Owns | `orbo/scripts/lib/rules/names.mjs`, `orbo/tests/samples/lint/names/` |
| Edits | none |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **`rules/names.mjs`**: `id: 'names'`, `needs: []`, applies to every file with an `asset`. Everything here follows from names and folders. Never open a file, except the mod's Java in step 5.
2. **An asset** in this task is a file with one of the endings `.json`, `.particlesystem` or `.particlespawner` under `Server/`, but not under `Server/Languages/`, `Server/Prefabs/`, `Server/Instances/` or `Server/AssetEditor/`. Its name is `file.id`.
3. **The form of the name** (`check`): a warning. The server logs `Asset key 'Moon_staff' ... has incorrect format! Expected: 'Moon_Staff'` and loads the asset anyway.
   - The expected name is `id.replace(/(^|_)(\p{Ll})/gu, (all, before, letter) => before + letter.toUpperCase())`. Only a small letter at the start or right after `_` is wrong. Digits, `-`, dots, spaces and a leading `_` are fine. This names exactly the 18 files that the server names in vanilla.
   - Skip `Server/NPC/Roles/` and `Server/EncounterManager/`. Another loader reads those and never complains.
   - Message: `Hytale expects the name "Moon_Staff"`. Fix: `Rename the file, and every place that uses the name. After a release keep it: worlds are saved with it`.
4. **The mod's prefix** (`check`), only when `ctx.mod.prefix` is set. An asset whose name doesn't start with it gives a warning: `"Frost_Staff" does not start with this mod's prefix "Moon_"`, with the fix `Moon_Frost_Staff can't clash with another mod`.
   - Add a `_` when the setting has none: `Moon` means `Moon_`. Compare with exact case.
   - Skip an asset that replaces one of the game's (step 6): it must have that name.
   - An adopted mod has no prefix in its config, so nothing is reported. `orbo new` (T305) sets it.
5. **Files nobody reads** (`check`). The server skips these without a word:

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| The top folder is `server` or `common` in another case | error | `Hytale does not read the folder "common"` | `Rename it to Common` |
| The ending isn't in small letters, such as `.JSON` or `.PNG`, under `Server/` or `Common/` | error | `Hytale reads only names that end in .json` | `Rename the file to Moon_Staff.json` |
| `ctx.schemas.typeFor(file.asset)` is `null` for an asset, and finds a type when the folders are compared without case | error | `Hytale does not read the folder Server/item/items` | `Rename it to Server/Item/Items` |
| It is `null` for another reason | error | `No asset type reads the folder Server/Item/Item` | `Closest folder: Server/Item/Items`, or null |

   - A mod on a Mac or on Windows may work from a folder and fail as a jar, because a jar tells `item` from `Item`. Tried with a zip on macOS.
   - The last row gives nothing when the mod may have its own asset type: the folder below `Server/`, or a part of it from its start, stands in quotes in the mod's Java, or the manifest lists a mod outside the group `Hytale` under a dependency field.
   - To compare without case, build a list of `folderFor(type).path` for each of `schemas.types()`.
6. **Replacing something of Hytale's** (`check`): a warning, because it can be what you want.
   - An asset whose name the game has in the same type, without looking at case: `ctx.game.pathOf(path, file.id, extension)` with the values from `folderFor(type)`. Message: `This replaces Hytale's own "Weapon_Staff_Frost" everywhere`. Fix: `Leave it if you mean it. Otherwise use a name of your own, such as Moon_Weapon_Staff_Frost`, with the prefix or `My`.
   - A file under `Common/` with the same full path as one in the game: `This replaces Hytale's own file Icons/ItemsGenerated/Staff.png`, with `fix: null`. The server only counts such files and names none.
7. **Two files with one name** (`checkMod`): an error at every file but the first in path order: `"Moon_Staff" is also in src/main/resources/Server/Item/Items/Old/Moon_Staff.json, and Hytale loads only one of them`, with the fix `Rename or remove one`.
   - Two assets clash when they have the same type and the same name without case, in whatever subfolder. The server picks one and logs nothing. NPC roles are the exception: there it logs `Replacing asset`.
   - Two resource folders that hold the same `asset` path clash too, for every kind of file.
8. **When something is missing.** Without schemas, do steps 3, 4 and the first two rows of step 5, and call `ctx.unchecked` once with T201's words for missing schemas. Without Hytale, skip step 6, and call it with T201's words for a missing game. In that case step 4 can't tell a replacement and reports it: say so in the first comment.

### Tests

Samples on the types from T203, with a `game/` folder that holds an item `Weapon_Staff_Frost` and an icon of your own:

- `good/`: config with `"prefix": "Moon"`; `Moon_Staff.json` in a subfolder; `Moon_Bolt.particlesystem` and `Moon_Bolt.particlespawner`, which share a name but not a type; an item and a drop list both named `Moon_Staff`; `Moon_1a-b.json`; an NPC role `Moon_guard.json`; a file in `Server/MoonSpells/`, named in a Java file; a prefab and a language file with small names.
- `bad/small-letter`: `Moon_staff.json`, a warning with `"Moon_Staff"`. Also `Moon_élan.json`, which has to become `Moon_Élan`.
- `bad/no-prefix`, `bad/folder-case` (`Server/item/items/`), `bad/common-case` (`common/Icons/x.png`), `bad/ending` (`Moon_Staff.JSON`), `bad/wrong-folder` (`Server/Item/Item/`).
- `bad/replaces-item`, with `weapon_staff_frost` in other case, which gives the warnings of steps 3 and 6. `bad/replaces-icon`.
- `bad/same-name`: `A/Moon_Staff.json` and `B/moon_staff.json`: one error at the second, and the warning about its name. `bad/two-folders`: two resource folders with one path.

### Done when

- [ ] The sample tests from T201 pass for `names`, and the pull request shows each bad sample getting through before
- [ ] `node check.mjs` passes

### Watch out for

- Git on Windows and macOS can't hold two names in one folder that differ only in case. Put such samples in different folders.
- `file.ext` is already in small letters. Use `file.path` to see the real ending.
- T511 adds the check on names that were released and are gone. Keep that out of here.
## T209 Rule: words the player reads

| | |
| --- | --- |
| Story | As a translator, I want every word to have a key and every language file to hold the same keys, so that nobody sees `server.items.Moon_Staff.name` on a screen |
| Spec | Text and screens; What each gate checks; Working as a team |
| Needs | T201, T203 |
| Owns | `orbo/scripts/lib/rules/language.mjs`, `orbo/scripts/lib/lang.mjs`, `orbo/tests/samples/lint/language/` |
| Edits | none |
| Size | L |
| Proof | stand-in |
| Status | todo |

### Build

1. **`lib/lang.mjs`** exports `parseLang(text)`, which returns `{ entries: [{ key, value, line }], problems: [{ line, kind, key }] }`. It reads `.lang` files as 0.8.3 does. This was measured with a test plugin that printed the server's own table: for all 30,000 entries of three languages the result was equal.
   - Lines end with `\n`, `\r\n` or `\r`. Cut spaces and tabs from both ends of each line. Skip empty lines and lines that start with `#`.
   - A line that ends with `\` goes on in the next one: drop the `\` and join the next line, with its own ends cut. Empty lines in between are skipped, but a line with `#` is joined as text. `\\` at the end does the same: only the last character counts.
   - The first `=` splits key and value. Cut the ends of both. Everything after the first `=` belongs to the value, also `=` and `#`.
   - A value in double quotes loses them. There is no text over several lines in quotes.
   - Then `\n` becomes a line end and `\t` a tab. Nothing else is special: `\"`, `\\` and `\u00e9` stay as they are written.
   - Keys keep their case. A colon doesn't split.
   - Don't use `trim()`: in JavaScript it also removes `\uFEFF`, and the server doesn't.
2. **`langFile(asset)`** gives `{ language: 'en-US', prefix: 'server' }` for `Server/Languages/en-US/server.lang`. The prefix is the path below the language folder without `.lang`, with dots for slashes: `shop/items.lang` gives `shop.items`. The full key is prefix, dot, key.
3. **`placeholders(value)`** gives `{ names, open }`: the names of `{name}`, `{name, upper}` and `{name, plural, one {1 bolt} other {{name} bolts}}`, also inside the branches, and `open: true` when the braces don't match. `'{'` in single quotes doesn't count.
4. **`rules/language.mjs`**: `id: 'language'`, `needs: []`. It applies to `.lang` files under `Server/Languages/`, to files of kind `asset`, `ui` and `java`. **One `.lang` file** (`check`):

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| No `=` | error | `Hytale skips this line, because it has no =` | With a `:` in it: `Write = and not :`. Else null |
| No key before `=`, or no value after it | error | `Hytale skips this line, because it has no text` | `Write a text, or remove the line` |
| A key used twice in one file | error, at the second | `"items.A.name" is already on line 4, and Hytale keeps that one` | `Remove one` |
| `\uFEFF` at the start, and the first line is an entry | error, line 1 | `The byte order mark becomes a part of the first key, so nothing finds it` | `Save the file as UTF-8 without BOM` |
| `\uFFFD` in the text | error | `This file is not UTF-8, so Hytale refuses all of it` | `Save it as UTF-8` |
| The file sits directly in `Server/Languages/` and isn't `fallback.lang` | error | `This file is in no language folder, so Hytale doesn't read it` | `Move it to Server/Languages/en-US/` |
| A joined line starts with `#` or looks like `word.word =` | warning | `This line belongs to line 12, because that one ends with \` | `Remove the \ at the end of line 12` |
| The last line ends with `\` | warning | `The file ends in the middle of a text` | `Remove the last \` |
| A `\` that isn't `\n` or `\t` | warning | `Players see "\u00e9" as it is written here` | `Write the letter itself. Only \n and \t are special` |
| `open` braces | warning | `A { or } here has no partner` | null |
| Keys out of order | one warning per file, at the first | `"items.A" belongs before "items.B"` | `Keep the keys sorted, so two people rarely change the same line` |

   Sorted means plain `<` between one key and the next, whatever comments stand between them.
5. **A text key in an asset** (`asset`). With `ctx.schemas`, `visit` the file. A text at a node whose `hytale.uiEditorComponent.component` is `LocalizationKey` is a key. An empty text means none. Test it in this order:

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| It is a full key of the mod's or the game's `en-US` files | fine | | |
| It has a space, or no dot | warning | `"Moon Staff" is written into the file, so it can't be translated` | `Write "server.items.Moon_Staff.name" here, and items.Moon_Staff.name = Moon Staff in Server/Languages/en-US/server.lang` |
| `server.` in front makes it a key that exists | error | `The key misses the name of its file` | `Write "server.items.Moon_Staff.name"` |
| A key that differs only in case | error | `Text keys are exact, and only the case differs` | `Write "..."` |
| Anything else | error | `No language file has "server.items.Moon_Staff.name"` | `Add items.Moon_Staff.name = ... to Server/Languages/en-US/server.lang`, or `Closest names: ...` when one is at most 3 letters away |

   The key in the first fix comes from the node's `keyTemplate`, with `{assetId}` and `{id}` replaced by the file's id. The server only warns about a missing key, and only for keys that start with `server.`. It is an error here because the spec's gate 1 says so: the player sees the raw key.
6. **Screens** (`ui`): outside of quotes and `//` comments, `%` after `:` or `=` starts a key of letters, digits, `_`, `-` and dots. Test it as in step 5, without the row about spaces. Skip keys that start with `client.`: their texts are inside the game, not in `Assets.zip`. Vanilla uses 541 keys of the first sort and 813 of the second.
7. **Java:** every `Message.translation("...")` with one whole text and nothing added to it is a key, tested as in step 6. Texts in `Message.raw("...")` that hold a word of three letters or more give one warning per file, at the first: `2 texts are written into the code, so they can't be translated`, with the fix `Use Message.translation and a key`. Tests and scenarios are left out: use only files in `config.java`.
8. **The whole mod** (`checkMod`). The languages are those in `config.languages` and every folder in the mod's `Server/Languages/`. `en-US` is the one to compare with, because the server uses it for every key another language lacks.

| When | Level | Message |
| --- | --- | --- |
| A language lacks keys | one warning per file | `3 keys are missing: server.items.A.name, ...`, at most 5 names. A file that doesn't exist: at the `en-US` file, `There is no fr-FR version of this file` |
| A language has keys that `en-US` lacks | one error per file | `2 keys are not in en-US, so other players see the key: ...` |
| Different names in the braces | warning, at that line | `Uses {count}, and en-US uses {amount}` |
| One full key in two files of a language | error | `"server.items.A.name" is also in Server/Languages/en-US/server/items.lang` |
| A key the game has in that language | warning | `Hytale keeps its own text for "server.items.X.name", so this line does nothing`. Measured with a folder pack |

9. **Without Hytale** the game's keys aren't known. When a key isn't in the mod, don't report it. Call `ctx.unchecked` once, with the reason and fix that T201 uses for a missing game. Without schemas do the same for step 5, with T201's words for that. Read the game's `en-US` files once per run: 11,896 keys.

### Tests

Samples, with a small `game/` folder that holds one `server.lang` of your own:

- `good/`: `server.lang` in `en-US` and `fr-FR` with spaces around `=`, a comment, a continued text, a text in quotes, a `#` inside a value, a plural and a `\n`; a file in a subfolder; an item with name and description from these keys, one key from `game/`, an empty description; a `.ui` file with `%server.shop.title`, `%client.anything` and a `%` inside quotes; a Java file with `Message.translation`. Config: `"languages": ["en-US", "fr-FR"]`.
- One `bad` case for each row of the tables in steps 4, 5 and 8, named after it, such as `bad/no-equals`, `bad/byte-order-mark`, `bad/not-sorted`, `bad/plain-words`, `bad/no-file-name`, `bad/wrong-case`, `bad/missing-in-french`, `bad/other-placeholder`, `bad/game-key`.
- `bad/screen` with a missing `%server.` key, and `bad/java` with a missing key on one line and two `Message.raw` texts.

### Done when

- [ ] The sample tests from T201 pass for `language`, and the pull request shows each bad sample getting through before
- [ ] `node check.mjs` passes

### Watch out for

- This table looks like a Java `.properties` file and isn't one: `!` and `:` have no meaning, and the **first** of two equal keys wins.
- `server.lang` may start with a byte order mark when line 1 is a comment. Eight vanilla files do.
- An adopted mod with unsorted files gets one warning per file. Don't sort for the person: that would touch every line.
- The `ui-and-text` skill (T704) teaches all of this. `orbo new` (T305) starts with a sorted file.
## T210 Rule: the manifest

| | |
| --- | --- |
| Story | As a modder, I want my manifest checked before I ship, so that one wrong line doesn't keep my mod, or the whole server, from starting |
| Spec | What each gate checks; The orbo command; Mod repository |
| Needs | T201 |
| Owns | `orbo/scripts/lib/rules/manifest.mjs`, `orbo/tests/samples/lint/manifest/` |
| Edits | none |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **`rules/manifest.mjs`**: `id: 'manifest'`, `needs: []`, applies to `kind` `manifest`. Return `[]` when the file can't be read: the `json` rule (T205) reports that. Server schemas don't describe the manifest, so the fields are written here. Each line below was measured on 0.8.3, by reading about 80 test manifests through the server's public `PluginManifest` class and by booting trial mods.
2. **The fields**, all at the top level. A wrong type is always an error, `Should be text, not a number`, in the words of [T203](#t203-schemas-and-a-fast-validator): the server then refuses the whole manifest and skips the mod.

| Field | Type | `null` allowed | Missing |
| --- | --- | --- | --- |
| `Group` | text | no | error: `Needs "Group". A jar without it stops the whole server` |
| `Name` | text | no | error: `Needs "Name", or Hytale skips the mod` |
| `Version` | text, a version | yes | warning: `Needs "Version". Other mods and Orbo's evidence refer to it` |
| `ServerVersion` | text, a range | yes | warning: `Needs "ServerVersion". Hytale 0.8.3 warns, and says it will refuse such mods later`. Fix: the range from step 5 |
| `Description`, `Website`, `Main` | text | yes | nothing, but see step 6 |
| `Authors` | list of objects with `Name`, `Email`, `Url`, each text or null | no | nothing |
| `Dependencies` | object from `Group:Name` to a range | no | nothing |
| `OptionalDependencies`, `LoadBefore` | the same | yes | nothing |
| `DisabledByDefault`, `IncludesAssetPack` | true or false | no | counts as false |
| `SubPlugins` | list of manifests | no | nothing |

   - The top level must be an object. An empty `Group` or `Name` counts as missing.
   - `Authors` as plain text, `["Sam"]`, is the usual mistake. Fix: `Write [{ "Name": "Sam" }]`.
   - Check each entry of `SubPlugins` the same way, but only `Name` may not be missing there: the rest comes from the outer manifest.
   - **Unknown fields** are ignored by the server without a word. A warning: `Hytale has no key "Autor" here`, with `Closest names: Authors`. `$Title`, `$Comment`, `$Author` and `$TODO` are fine. Field names are exact: `name` gives this warning, and the error that `Name` is missing.
3. **Names.** A `:` in `Group` or `Name` is an error: `"A:B" holds a colon, so no other mod can name this one under Dependencies`. Spaces are fine.
4. **Versions** are `1.2.3`, with `-beta.1` or `+build` after it. `0.1` and `v0.1.0` load too, as `0.1.0`: no finding. Anything else, such as `latest`, `1.0.0.0` or an empty text, is an error: `"latest" is not a version`, with the fix `Write three numbers, such as 0.1.0`.
5. **Ranges**, for `ServerVersion` and every value under the three dependency fields. Export `readRange(text)`, which returns `{ ok, reason, fix, allows(version) }`.

| Text | Means |
| --- | --- |
| `*`, or empty | any |
| `>=0.8.0 <0.9.0` | both. Also `>`, `<=`, `=`. No space after the sign |
| `^0.8.0`, `~0.8.0`, `0.8`, `0.8.x`, `0.8.*` | 0.8.0 up to 0.9.0, without it |
| `=0.8` | only 0.8.0 |
| `0.8.0 - 0.9.0` | both ends included |
| `A \|\| B` | either |

   - Errors, because the server refuses them: a bare `0.8.3` (`Hytale refuses a bare version`, fix `Write "=0.8.3", or ">=0.8.0 <0.9.0"`), a space after a sign, a comma or `&&` between two parts (fix `Put only a space between them`), and words such as `latest`.
   - `2026.01.13-abc`, the old form, counts as `*` and is a warning: `This old form allows every version`.
   - A text in a form that isn't listed gives no finding. The boot judges it.
   - `ServerVersion` that doesn't allow the mod's pin (`ctx.mod.pin.version`, when it is exact): a warning, `The mod is pinned to 0.8.3, and ">=0.5.3 <0.6.0" leaves that out`. The server warns as well and loads the mod. `orbo pack` (T306) makes it an error for a release.
   - The suggested range for a pin of `0.8.3` is `>=0.8.0 <0.9.0`.
   - A key under the three fields that isn't exactly `Group:Name` is an error. Fix for a list: `Write { "Hytale:NPC": "*" }`.
6. **The manifest and the files together:**

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| The mod has Java, and `Main` is missing or empty | error | `Needs "Main". A jar without it stops the whole server` | `Name the class that extends JavaPlugin, such as "dev.moon.MoonStaffs"`, found by looking for `extends JavaPlugin` |
| The mod has Java, and no file fits `Main` | error | `No Java file for "dev.moon.Moon"` | `Closest names: dev.moon.MoonStaffs` |
| `Main` is set, and the mod has no Java | warning | `This mod has no code, so "Main" does nothing` | `Remove it` |
| The mod has Java, a file under `Server/` or `Common/`, and `IncludesAssetPack` isn't `true` | error | `Hytale will not load this jar's Server and Common folders, and says nothing about it` | `Add "IncludesAssetPack": true` |
| The mod has no Java, and has `build.gradle` or `build.gradle.kts` | warning | `A jar without code stops the whole server` | `Ship this mod as a zip. orbo pack makes one` |

   - "Has Java" is `ctx.mod.hasJava`. The file for `a.b.C$D` is `a/b/C.java` in a folder of `config.java`. With any `.kt` or `.scala` file in the mod, skip the first two rows.
   - The last row is the trap of the content-only jar: exit code 9, `NullPointerException`, while the same files in a zip or a folder load.
7. **Filled in by the build.** An existing mod may hold `"Version": "${version}"`. Skip every check of a value that holds `${`.
8. **No manifest** (`checkMod`), when `ctx.mod.manifestPath` is null: an error without a file, `This mod has no manifest.json, so Hytale skips it`, with the fix `Create src/main/resources/manifest.json with Group, Name, Version and ServerVersion`, using the first folder in `config.resources`. A file named `Manifest.json` there changes the fix to `Rename Manifest.json to manifest.json`. When a Gradle file in the mod holds the text `manifest.json` or `hytale-tools`, the build may write it: then a warning, `No manifest.json here. Check that the build makes one`.
9. Write in the rule's first comment what it can't know: whether a mod named under `Dependencies` exists. The server then refuses a jar (`could not be found!`) and loads a pack anyway.

### Tests

Samples. Each is a mod of its own, with `gradle.properties` pinned to 0.8.3:

- `good/`: Java with `Main`, `IncludesAssetPack: true`, an item, two authors, `Dependencies` with `*` and with a range, a `SubPlugins` entry with only `Name` and `Main`, and `$Comment`.
- `bad/content-jar`: no Java, `build.gradle.kts` and no `Main`: one warning.
- One case each for: no `Group`, no `Name` (`name` in small letters, two findings), no `Version`, no `ServerVersion`, `Version` as a number, `latest`, authors as text, `Dependencies` as a list, a key without a colon, a bare `0.8.3`, `>= 0.8.0`, a comma, a range without the pin, the old form, `IncludesAssetPack` missing with an item and Java, `"true"` in quotes, `Main` without a file, `Main` missing, `Main` without Java, an unknown field, no manifest, `Manifest.json`, and no manifest with a Gradle file that names it.
- `readRange` is covered by those, and by one more good value for each row of the table in step 5: use them as `Dependencies` in `good/`.

### Done when

- [ ] The sample tests from T201 pass for `manifest`, and the pull request shows each bad sample getting through before
- [ ] `node check.mjs` passes

### Watch out for

- Two mods with one `Group:Name` in a server's folder stop it with exit code 9. Lint sees one mod and can't notice.
- `bad/capital-m` holds `Manifest.json` and must not hold `manifest.json`: on Windows and macOS that is one file.
- `ctx.mod.manifest` is parsed without line numbers. Use `ctx.json(file)` for `lineOf`.
