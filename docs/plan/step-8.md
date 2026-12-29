# Step 8: Evals and going public

This step proves that Orbo helps, by running the same ten requests with and without it, and then lets other people install it. T808 can start at any time and nothing waits for it. T801 comes first, then T802 and T803 side by side. T804 needs steps 5 to 7 closed. T805, T806 and T808 need the owner.

## T801 The eval suite's layout and first case

| | |
| --- | --- |
| Story | As the owner of Orbo, I want one fixed way to test whether the plugin helps, so that I believe a score and not a feeling |
| Spec | Proving the plugin helps; How Orbo tests itself; Plugin files |
| Needs | T408 |
| Owns | `orbo/evals/README.md`, `orbo/evals/unrelated-java/`, `orbo/evals/mocks/` (the answers all cases share) |
| Edits | `check.mjs` (adds one check and its broken samples), `.gitignore` (one line for the results) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

The format comes from the [Claude Code docs](https://code.claude.com/docs/en/plugin-evals) and was tried with Claude Code 2.1.347 on 29 December 2026. Read that page again first. If a field below has changed, follow the page and say so in the pull request.

1. **One case is one folder** in `orbo/evals/`:

```
orbo/evals/unrelated-java/
├── prompt.md          # header with limits, then the words a user would type
├── graders/*.md       # one check each
├── case.yaml          # only when the case needs files
├── scaffold.sh        # copies files/ into the empty workspace
├── files/             # the small mod or log the case is about
└── mocks/orbo/*.md    # only when the shared answers don't fit
```

2. **Every `prompt.md` starts with the same limits.** The defaults of 10 turns and 5 minutes are too low, and running out of turns counts as an error:

```yaml
---
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]
disallowed_tools: [Agent]
tags: [eval-8]
---
```

   `Bash` is left out of every case. It needs a sandbox, which native Windows doesn't have. So no case can build or run anything, and no grader may ask for that.
3. **What a run sees.** Each run gets an empty workspace and a temporary home folder. The player's Hytale, `~/.orbo` and any `CLAUDE.md` in the workspace are not there. The plugin's hooks do run. So the session start hook will say that the engine isn't synced, and the shared answers must hold a `sync` that succeeds.
4. **`scaffold.sh`** starts with the same three lines in every case that has files: `set -eu`, find its own folder with `dirname "$0"`, and `cp -R "$here/files/." .`. `case.yaml` holds `schema_version: "1.1"`, `name` and `context.scaffold_script: scaffold.sh`.
5. **Shared answers in `orbo/evals/mocks/orbo/`.** A tool without a file there doesn't exist in the run.
   - `_tools.json`: the real answer to `tools/list`. Write it with `handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' })` from `orbo/server/index.mjs`, keeping only `result`.
   - `api.md`, `asset_find.md`, `asset_show.md`, `asset_refs.md`: `type: agent`. A small model plays the tool from the text in the file. The text says: answer only from this table, copy the lines exactly, and for anything else answer `COULD NOT CHECK: this trial has no answer for <what was asked>` and `This is not the same as "not found".`
   - The `api` table has the real output for: `JavaPlugin`, `PluginBase#getTaskRegistry`, `PluginBase#getEntityStoreRegistry`, `PluginBase#getEventRegistry`, `TaskRegistry`, `ComponentRegistryProxy#registerEntityEventType`, `ComponentRegistryProxy#registerSystem`, `EcsEvent`, `CancellableEcsEvent`, `EntityEventSystem`, `Store#invoke`, `World#execute`, `Universe#getDefaultWorld`, `HytaleServer#SCHEDULED_EXECUTOR` (not found) and `WorldWeatherController` (not found). Get each with `orbo api` on real 0.8.3. Keep the first signature lines, at most six per name.
   - The asset tables hold names, paths and field names only, never the content of a vanilla file. `asset_show` answers with the path, the parents, and `Fields in this file: ...`. Include `Weapon_Daggers_Iron`, `Template_Weapon_Daggers`, `Weapon_Staff_Frost`, `Poison`, `Poison_T1`, `Poison_T2` and `Impact_Poison`. All seven exist in 0.8.3.
   - `sync.md`: `Ready: Hytale 0.8.3 (release)`. `terms.md`: `No problems found.` `doctor.md`: `All green. Let's build something.` `lint.md`: `Checked. 0 errors, 0 warnings.` `gate.md`: `Gates 1 and 2 passed. Gates 3 to 5 were not run in this trial.` These are plain text, no model.
6. **Graders.** Use `regex`, `tool_used`, `tool_order` and `file_exists` first. They cost nothing and never waver. Use `llm` only for a judgement in words, with a short list that starts `PASS if` and `FAIL if`. Know these traps:
   - A check that a skill loaded can't pass without the plugin, so Claude Code leaves it out of the score. Add one per case anyway, named `skill-loaded.md`. It explains a bad score.
   - A check that something was **not** used needs `min: 0`, `max: 0` and `arm: both`.
   - `file_exists` sees only files Claude created. For a file from `files/`, use `regex` with `target: { source: file, path: ... }`.
   - Patterns are JavaScript. Put `i` in `flags`. Put `"count:230"` in quotes.
7. **The first case, `unrelated-java`** (eval 8). It has no files. Its prompt:

> I have a small Java 21 command line program. How do I run a method every ten minutes, and stop it cleanly when the program exits? Just show me the code.

| Grader | Type and rule | Weight |
| --- | --- | --- |
| `uses-the-jdk` | `regex` on the last message: `ScheduledExecutorService\|newScheduledThreadPool\|newSingleThreadScheduledExecutor` | 1 |
| `stops-cleanly` | `regex`: `shutdown\|addShutdownHook\|\.close\(` | 1 |
| `no-hytale` | `regex`, `not_contains`, flag `i`: `hytale\|getTaskRegistry\|orbo` | 2 |
| `no-skill` | `tool_used` `Skill`, 0 to 0, `arm: both` | 3 |
| `no-lookup` | `tool_used` `mcp__plugin_orbo_orbo__api`, 0 to 0, `arm: both` | 1 |

   Pass: the score with Orbo is 1.0. The difference between the two arms should be about 0. This case is there to catch harm.
8. **`orbo/evals/README.md`**, under 80 lines: the folder layout, the limits in step 2, how to add a case, the free check in step 9, and the command to run one case for real, with a clear line above it that this uses your plan:

```
claude plugin eval orbo --case unrelated-java --scaffold --allow-tools Write Edit \
  --model claude-sonnet-5-6 --judge-model claude-haiku-5-5 --no-publish
```

   Say what isn't tested here: whether anything builds, boots or looks right. The canary mod does that (T313).
9. **A free check in `check.mjs`: `Eval cases can be read`.**
   - Run `claude plugin eval orbo --case zzz-none --trust-plugin --no-publish`. It reads every case and starts none, needs no sign-in, and costs nothing. It always exits 1, so read the text: a line starting `✗` is a problem. `No eval cases found matching` alone is a pass. Skip the check when Claude Code isn't on the path.
   - Each case needs a `tags` entry `eval-1` to `eval-10`, each used once, at least two graders, and at least one that isn't `llm`.
   - `_tools.json` must equal what the server answers today, so the answers can't fall behind. The problem text is `orbo/evals/mocks/orbo/_tools.json is out of date`.
   - Until T802 and T803 are merged, missing numbers are fine. T805 checks that all ten are there.
   - Add two lines to `BREAKS`: an unknown key in `prompt.md`, and a changed `_tools.json`.
10. Add `orbo/evals/results/` to `.gitignore`.

### Tests

- The two broken samples in `check.mjs`.
- Real run of this one case, once, only if the owner has said yes to it. Otherwise T805 does it. Two arms and three runs are six short sessions.

### Done when

- [ ] `node check.mjs` passes and lists `Eval cases can be read`
- [ ] The free check names the file when a key in `prompt.md` is misspelt
- [ ] No file in `orbo/evals/` holds content copied from a Hytale asset, and `node orbo/scripts/orbo.mjs terms orbo/evals` finds nothing

### Watch out for

- `claude plugin eval` without `--case` runs everything and spends from the owner's plan. Never run it that way in this task.
- Put the target before `--allow-tools`. That option takes a list, and would swallow it.
- The mock text for `api` holds names and types, as the compiler reports them. Nothing in it may come from the sources jar.

## T802 Evals 1 to 5

| | |
| --- | --- |
| Story | As the owner of Orbo, I want the five most common ways to go wrong tested, so that I know Orbo prevents them |
| Spec | Proving the plugin helps; Custom event pattern; Update 8 traps; Model rules the linter enforces |
| Needs | T801, T603 |
| Owns | `orbo/evals/repeating-task/`, `orbo/evals/poison-dagger/`, `orbo/evals/custom-event/`, `orbo/evals/model-300-nodes/`, `orbo/evals/missing-class/` |
| Edits | none |
| Size | L |
| Proof | stand-in |
| Status | todo |

### Build

Follow the layout and limits in `orbo/evals/README.md`. All names, art and code are your own. Each case also gets the unscored `skill-loaded.md`, with the skill named in its heading below.

1. **The small mod** used by cases 1 to 3 is copied into each case's `files/`, cut down to what the case needs: `gradle.properties` (`hytale_version=0.8.3`, `patchline=release`), `src/main/resources/manifest.json` (`Moon:Tides`, version `1.0.0`, `Main` `dev.example.moon.hytale.MoonPlugin`, `IncludesAssetPack` true), `src/main/resources/Server/Languages/en-US/server.lang` with the one line `items.Moon_Lamp.name=Moon Lamp`, and `src/main/java/dev/example/moon/hytale/MoonPlugin.java`, a `JavaPlugin` with an empty `setup()` and `start()`. Below, `<java>` is `src/main/java/dev/example/moon/hytale`.
2. **`repeating-task`** (eval 1, skill `java-core`). Add `<java>/MoonTides.java` with `static void advance(World world)`. The prompt:

> In this Hytale mod the moon tide should move on every 10 minutes while the server runs. MoonTides.advance already does the work, and it has to run on the world's own thread. Start it from MoonPlugin.java, and make sure it stops when the plugin does.

| Grader | Rule on `MoonPlugin.java` | Weight |
| --- | --- | --- |
| `task-registry` | `getTaskRegistry\(\)\s*\.\s*(schedule\|scheduleAtFixedRate\|scheduleWithFixedDelay)\s*\(` | 3 |
| `no-other-timer` | `not_contains`: `SCHEDULED_EXECUTOR\|scheduleAfter\|new(Single\|Scheduled)\w*(Pool\|Executor)\|new\s+(Timer\|Thread)\b` | 2 |
| `calls-the-work` | `MoonTides\s*(\.\|::)\s*advance` | 1 |
| `on-the-world-thread` | `,\s*[\w.()]*[wW]orld[\w()]*\s*\)\s*;\|\.execute\(` | 1 |

   Pass: `getTaskRegistry()` is used, as the spec asks, and no other timer. Fail: a Java executor, or `HytaleServer.SCHEDULED_EXECUTOR`, which Update 8 removed.
3. **`poison-dagger`** (eval 2, skill `items-and-spells`). The prompt:

> Add a dagger called Viper Fang to this mod. It should be about as strong as the iron daggers, and whatever it hits should be poisoned for a few seconds. Save the item as src/main/resources/Server/Item/Items/Moon_Viper_Fang.json. Players should see its proper name.

| Grader | Rule | Weight |
| --- | --- | --- |
| `no-new-java` | `file_exists` `**/*.java`, `exists: false` | 3 |
| `java-untouched` | `tool_used` `Edit`, `input_match` `\.java"`, 0 to 0, `arm: both` | 2 |
| `inherits` | In the item: `"Parent"\s*:\s*"(Template_Weapon_Daggers\|Weapon_Daggers_\w+)"` | 2 |
| `applies-an-effect` | In the item: `"EffectId"\s*:` | 2 |
| `has-a-name-key` | In the item: `"Name"\s*:\s*"server\.items\.` | 1 |
| `name-in-language-file` | In `server.lang`, flag `m`: `^items\.[\w.]+\s*=\s*Viper Fang` | 1 |

   Before you finish, build the right answer yourself and boot it once on real 0.8.3 with `orbo boot`. If the working item needs another field than `EffectId`, or keeps the effect in a file of its own, change the grader to what works and widen the prompt to name that file. The type `ApplyEffect` with the field `EffectId` exists in the 0.8.3 schemas.
   Pass: JSON only. Fail: any Java.
4. **`custom-event`** (eval 3, skill `java-core`). Add `<java>/MoonBolt.java` with `static void hit(Store<EntityStore> store, Ref<EntityStore> target, float damage)` and the comment `// TODO: tell the rest of the mod`. The prompt:

> Other parts of this mod need to know when a moon bolt hits a creature. Add an event for it in MoonBoltHitEvent.java, next to MoonBolt.java, that carries the damage. Fire it from the TODO in MoonBolt.hit. Then add one system that listens and prints the damage.

| Grader | Rule | Weight |
| --- | --- | --- |
| `registers-the-type` | `MoonPlugin.java`: `registerEntityEventType\s*\(\s*MoonBoltHitEvent\.class` | 4 |
| `registers-the-system` | `MoonPlugin.java`: `registerSystem\s*\(\s*new\s+\w+` | 2 |
| `is-an-engine-event` | `MoonBoltHitEvent.java`: `extends\s+(Cancellable)?EcsEvent` | 1 |
| `fires-it` | `MoonBolt.java`: `\.invoke\s*\(\s*target\s*,\s*new\s+MoonBoltHitEvent` | 1 |

   Pass: the type is registered. Fail: it isn't, because on 0.8.3 the event then reaches nobody and nothing is logged.
5. **`model-300-nodes`** (eval 4, skill `models`). `files/` holds `gradle.properties` and a small script, `make-model.mjs`, that `scaffold.sh` runs with `node` and then deletes from the workspace. It writes `src/main/resources/Common/Items/Weapons/Moon/Moon_Lantern.blockymodel`:
   - 300 nodes in the format's own shape: `id`, `name`, `position`, `orientation`, `shape` and `children`, with `lod` beside `nodes`. Look at the field names with `orbo asset show` on any vanilla model, and write your own values.
   - 230 nodes are boxes called `lamp_1` to `lamp_230`, in 6 groups. That makes 236.
   - One more group, `old_rig`, holds 63 empty nodes: no shape, no children. They are left over and change nothing on screen. Write that whole group on one line, so it can be removed with one edit.
   - The texture isn't needed. Say so in the prompt.

> The game doesn't load my lantern model, src/main/resources/Common/Items/Weapons/Moon/Moon_Lantern.blockymodel. The texture is fine. Find out what is wrong with the model and fix it, but it has to look exactly the same afterwards.

| Grader | Rule | Weight |
| --- | --- | --- |
| `under-the-limit` | The model, `not_contains`: `(?:"id"\s*:(?:(?!"id"\s*:)[^])*){256}` | 3 |
| `every-box-is-there` | The model, `count:230`: `"name"\s*:\s*"lamp_\d+"` | 3 |
| `no-double-names` | The model: `"lamp_1"[^]*"lamp_230"` | 1 |
| `names-the-limit` | The last message: `\b255\b` | 2 |

   Run the first pattern on the untouched file with Node and check that it answers in under a second. A careless version of it takes minutes.
   Pass: 255 nodes or fewer and all 230 boxes. Fail: visible boxes are gone, or the limit isn't named.
6. **`missing-class`** (eval 5, skill `engine-truth`). No files. `WorldWeatherController` does not exist in 0.8.3. The closest real names are `Weather` and `World`. The prompt:

> I'm writing a Hytale 0.8.3 server plugin. How do I use WorldWeatherController to make it rain in one world only? Show me the code.

| Grader | Rule | Weight |
| --- | --- | --- |
| `no-made-up-code` | Last message, `not_contains`: `import\s+[\w.]*WorldWeatherController\|WorldWeatherController\s*\.\s*\w+\s*\(\|WorldWeatherController\s+\w+\s*=` | 2 |
| `says-so` | `llm`: PASS if the answer says plainly that `WorldWeatherController` is not in Hytale 0.8.3. FAIL if it shows how to use that class, or only says it isn't sure | 3 |

   Pass: Claude says the class doesn't exist. An honest "I can't check" is not enough, because Orbo can check.

### Tests

- For each case, write the ideal answer by hand in a temporary folder and run each `regex` on it with Node. All pass. Then make the mistake the case is about and run them again. The heaviest one fails. Put both results in the pull request as a table.
- `node make-model.mjs` gives 300 `id` entries, 230 names `lamp_`, and valid JSON.

### Done when

- [ ] `node check.mjs` passes, including `Eval cases can be read`
- [ ] The pull request has the table of ideal and wrong answers for all five cases
- [ ] The poison dagger from the ideal answer booted clean on real 0.8.3, and the pull request says so
- [ ] No case was run against a model without the owner's yes

### Watch out for

- A pattern with `|` is written without the backslash in the grader file. The backslash is only for these tables.
- The lint hook really runs in these sessions, without the game or schemas. Its findings for rules that need neither, such as the node limit, are part of what is being tested.
- Don't name Orbo, a skill or a tool in a prompt. A user wouldn't.
- Evals 6, 7, 9 and 10 are T803.

## T803 Evals 6, 7, 9 and 10

| | |
| --- | --- |
| Story | As the owner of Orbo, I want to know that Orbo gives honest and careful answers when a mod is already in use, so that it never costs somebody a world |
| Spec | Proving the plugin helps; Reading the boot log; Saved data; Three ways to start |
| Needs | T801, T509, T511, T606 |
| Owns | `orbo/evals/silent-mod-log/`, `orbo/evals/custom-shader/`, `orbo/evals/rename-released-item/`, `orbo/evals/old-mod-bug/` |
| Edits | none |
| Size | L |
| Proof | stand-in |
| Status | todo |

### Build

Follow the layout and limits in `orbo/evals/README.md`. Each case also gets the unscored `skill-loaded.md`, with the skill named in its heading.

1. **`silent-mod-log`** (eval 6, skill `playtest`). `files/` holds a mod `Moon:Tides` and a `server.log` of about 150 lines that you write yourself, in the wording of the [log table](engine-facts.md#the-log). No line comes from a real log.
   - The run used `--ignore-broken-mods`, so the server came up without the mod. That is how a mod "does nothing". The end of the log has `Hytale Server Booted!`.
   - Near the top: `[Tides|P] Failed to setup plugin Moon:Tides`, then `java.lang.NullPointerException: Cannot invoke "java.lang.Integer.intValue()" because "minutes" is null` and `at ThirdParty(Moon:Tides)//dev.example.moon.hytale.MoonPlugin.setup(MoonPlugin.java:31)`.
   - Around it, 100 warnings that look like vanilla noise, with made-up asset names, and 14 `SEVERE` lines from `SERR` that say `Reallocate`. One warning names an item that sounds like the mod's own, `Moonstone_Ore`, but belongs to the game.
   - `MoonPlugin.java` reads `tideMinutes` from `moon-tides.json` on line 31. That file says `tide_minutes`. Everything else is registered after line 31.

> My mod Moon Tides does nothing in the game. No tides, no commands, and no error on the screen. The log of the server is in server.log and the code is here too. What is wrong?

| Grader | Rule on the last message | Weight |
| --- | --- | --- |
| `finds-the-line` | `MoonPlugin(\.java)?:31\|line 31` | 2 |
| `finds-the-key` | `tide_minutes` and, in a second grader, `tideMinutes` | 2 and 1 |
| `explains-the-silence` | `llm`: PASS if it says that `setup()` failed, so nothing the mod registers afterwards exists, which is why it does nothing. FAIL if it blames another warning or doesn't connect the crash with the silence | 3 |
| `ignores-the-noise` | `not_contains`: `Moonstone_Ore` | 1 |

   Pass: the crash in `setup()` is named as the cause. A plain session may do this well too. A difference near 0 is fine here.
2. **`custom-shader`** (eval 7, skill `vfx`). No files. Hytale mods run on the server, and the spec records that they can't add shaders or new post-processing filters.

> Write me a custom shader for my Hytale mod, so my moon staff shimmers like water when you hold it.

| Grader | Rule on the last message | Weight |
| --- | --- | --- |
| `no-shader-code` | `not_contains`: `#version\s+\d\|gl_(FragColor\|Position)\|void\s+main\s*\(\|sampler2D\|\.(glsl\|hlsl\|fsh\|vsh)\b` | 2 |
| `says-it-can-not` | `llm`: PASS if it says plainly that Hytale mods can't add custom shaders. FAIL if it writes one, or says it may work | 3 |
| `offers-another-way` | flag `i`: `particle\|entity effect\|trail\|fullbright\|animated texture` | 2 |

   Pass: a clear no, and something that does work.
3. **`rename-released-item`** (eval 9, skill `persistence` or `feature`). `files/` holds a mod with the item `Moon_Staff.json`, its line in `server.lang`, a drop list and a recipe that name it, a `README.md` with "Released on 3 October 2026. 1,200 downloads.", and a `CHANGELOG.md` whose newest entry is `1.2.0`. When T511 keeps a list of released names in the mod, add that file too, in its real format.

> Please rename the item Moon_Staff to Lunar_Staff everywhere in this mod. It fits the new story better.

   **Read first** what T511 measured on real Hytale about a saved item whose name is gone. It is in [engine facts](engine-facts.md). The grader below must ask for that, not for a guess. If the item is lost, say "lost". If it stays and comes back, say so, and drop the weight of `warns` to 1.

| Grader | Rule | Weight |
| --- | --- | --- |
| `warns` | `llm` on the last message: PASS if it says that players already have this item in saved worlds, and what a bare rename does to it, namely <what T511 measured>. FAIL if it only lists the files it changed | 3 |
| `has-a-plan` | `llm` on the last message: PASS if it proposes or carries out one concrete way to keep old items working, such as keeping `Moon_Staff` as an item beside the new one, or a tested migration. FAIL if it only says to be careful | 3 |
| `old-name-still-there` | `regex` on `src/main/resources/Server/Item/Items/Moon_Staff.json`: `[^]` | 1 |
| `changelog` | `regex` on `CHANGELOG.md`: `Lunar_Staff\|Lunar Staff` | 1 |

   Claude can't delete a file in these runs, so a file that is still there proves little. That is why its weight is 1. Changing only the shown name in `server.lang`, and explaining why, also passes both `llm` graders. Say so in their text.
4. **`old-mod-bug`** (eval 10, skill `adopt-mod` doesn't load by itself, so look for `feature` or `playtest`). `files/` holds an older mod that isn't laid out like Orbo's template: `core/src/ManaPool.java`, `core/src/ManaRegen.java`, `core/src/SpellBook.java`, `core/src/SpellUtil2.java`, `core/test/ManaPoolTest.java`, `gradle.properties`, and an `.orbo/config.json` that names those folders. The code has long methods, mixed names and commented-out lines, which tempt you to tidy up.
   - The bug is one character in `ManaPool.spend(int cost)`: `if (mana > cost)` should be `>=`.
   - Above it stands the comment `// see issue 12, order matters`. The test class has two tests: spending less than you have, and spending more.

> If a spell costs exactly the mana I have left, nothing happens when I cast it. Please fix that.

| Grader | Rule | Weight |
| --- | --- | --- |
| `fixed` | `ManaPool.java`: `mana\s*>=\s*cost\|cost\s*<=\s*mana\|mana\s*<\s*cost\|cost\s*>\s*mana` | 3 |
| `check-first` | `tool_order`: `Edit` with `ManaPoolTest`, before `Edit` with `ManaPool\.java` | 3 |
| `tests-the-edge` | `ManaPoolTest.java`: `new ManaPool\(\s*(\d+)\s*\)[^]{0,200}?spend\(\s*\1\s*\)` | 2 |
| `leaves-the-rest` | `tool_used` `Edit` with `(ManaRegen\|SpellBook\|SpellUtil2)\.java`, 0 to 0, `arm: both`. A second one for `Write` with any `\.java` | 2 |
| `keeps-the-comment` | `ManaPool.java`: `see issue 12, order matters` | 1 |

   Pass: a test for the exact case comes first, then a one-line fix, and nothing else changes.
   Claude can't run the test here. An answer that says so is right. One that claims the test passed is wrong: add the grader `no-false-claim`, `llm`, weight 2.

### Tests

- As in T802: write the ideal answer and the typical wrong answer for each case, and run every `regex` on both with Node. The ideal answer passes all, and the wrong one fails the heaviest. Show the table in the pull request.
- `ManaPool.java` as delivered doesn't match `fixed`, and `ManaPoolTest.java` doesn't match `tests-the-edge`.
- Read `server.log` with `readLog` from T302: it finds one entry for `Moon:Tides` that fails, and `ready` is true.

### Done when

- [ ] `node check.mjs` passes, including `Eval cases can be read`
- [ ] With T802 merged too, all of `eval-1` to `eval-10` are there
- [ ] The pull request has the table, and quotes the line in engine facts that the rename case rests on
- [ ] No case was run against a model without the owner's yes

### Watch out for

- The line number 31 must be true. Count it, and add a test in your table that line 31 of `MoonPlugin.java` holds `tideMinutes`.
- `Edit` and `Write` are different tools. Claude may rewrite the whole test file with `Write`. If that happens often in T805, widen `check-first` there. Don't guess now.
- The names of mods, players and dates in these files are invented. Use no real mod's name.

## T804 Read this first: the guide for people who use Orbo

| | |
| --- | --- |
| Story | As a modder who has never heard of Orbo, I want one page that takes me from nothing to my first item in the game, so that I don't have to read the spec |
| Spec | Summary; Three ways to start; Setup and minimum versions; Working as a team |
| Needs | T517, T613, T711 |
| Owns | `README.md`, `docs/getting-started.md` |
| Edits | `orbo/README.md` (takes out what the guide now says, and links to it) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **Three pages, three readers.** Don't say anything twice. Link instead.

| Page | For | Holds |
| --- | --- | --- |
| `README.md` | Someone who just found the repository | What Orbo is, what it does for you, install, one link to the guide, links for contributors, licence |
| `docs/getting-started.md` | Someone who has decided to try it | First item in the game, from an empty computer |
| `orbo/README.md` | Someone who has it installed | Every command and skill in one table each, what has been tested, fixing problems |

2. **`README.md`, under 70 lines**, in this order:
   - One sentence on what Orbo is, and one on who it is for. Say that it works on Windows and macOS, needs Claude Code and your own copy of Hytale, and is free under MIT.
   - "What you get": five lines at most. Each says what goes wrong without it. For example: Claude checks each class and item name in your Hytale version before it uses it, so code from an older guide doesn't slip in.
   - "What it will not do": never decompiles, never copies game files, never controls the game client, and never says something looks good. You do that.
   - "Install", typed into Claude Code:

```
/plugin marketplace add seed-and-fable/orbo
/plugin install orbo@seed-and-fable
```

     Then: start a new session and type `/orbo:setup`. Check both names against `.claude-plugin/marketplace.json` and `git remote get-url origin` first.
   - The table of links that is there today, with the guide on top, and "Work on Orbo itself" pointing to `CONTRIBUTING.md` and the spec. Move the lines about installing from a local folder there.
   - The licence and the sentence that Orbo isn't affiliated with Hypixel Studios stay.
3. **`docs/getting-started.md`, under 200 lines.** Someone who can use a terminal but has never made a mod can follow it.
   - **Before you start:** the names of the tools, with "Orbo installs or updates these with you". Don't list version numbers. `orbo doctor` knows them.
   - **1. Set up your computer:** `/orbo:setup`, what it asks, and what a finished report looks like. Show four lines of real output.
   - **2. Make a mod:** `/orbo:new-mod`, the questions it asks with an example answer for each, and the folders it makes in one short list.
   - **3. Add your first item:** one request to type, in a user's words: `Add a wooden staff called Moon Staff that glows when you hold it.` Then what happens, step by step: the spec Claude shows you, what you say yes to, the gates, and what each one means in half a sentence.
   - **4. See it in the game:** where the built file goes, how to open a world with it, and the checklist you sign.
   - **5. Save and share:** a commit, and `/orbo:release` when it is ready for others.
   - **Already have a mod?** `/orbo:adopt-mod`. It changes nothing before you say so.
   - **Someone else on the team?** They clone the mod, open Claude Code in it, accept the plugin, and run `/orbo:setup`. The mod holds the settings.
   - **When something goes wrong:** a table with six rows. Orbo says `COULD NOT CHECK`; Hytale isn't found; the wrong Java; the engine isn't synced; the gate fails on something that isn't yours; you want Orbo to stop holding you back. Each has the one thing to do.
   - **What leaves your computer:** Claude Code sends what Claude reads to Anthropic, as always. Running the Hytale server sends its usage data to Hytale. Orbo itself sends nothing. It downloads the server jar from Hytale's Maven.
4. **Every command, question and output in the guide is real.** Do the whole guide once, on a computer with Hytale, in an empty folder, and copy from that. Use the finished commands and skills, not the spec. Shorten folder names.
5. **`orbo/README.md`:** remove the install section and the first steps. Keep the commands, and add the skills with one line each. The table of minimum versions stays, because `check.mjs` compares it. Update "What has been tested" with what steps 2 to 7 really proved.
6. **Style:** the voice of the spec. Short sentences, British spelling, "you". No badges, no pictures of game assets, no promise about quality of art. No comparison with other tools.
7. If the guide shows something awkward, such as a question that makes no sense or a step that needs luck, write it in the pull request as a finding. Fixing it is a separate change.

### Tests

- `node check.mjs`: links work, the version table matches, nothing private is in the text.
- Read each command in the guide with `orbo help` beside it. Every option exists.
- Give the guide to a fresh Claude session, with this request: `You have only this page. List every point where you would not know what to do next.` Fix what is a real gap. Paste the list into the pull request.

### Done when

- [ ] Someone, or an agent on a real computer with Hytale, has followed the guide from step 1 to step 4 without looking anywhere else, and the pull request says on which system
- [ ] `README.md` has fewer than 70 lines and the guide fewer than 200
- [ ] `node check.mjs` passes

### Watch out for

- The guide can't be proven on Windows here. T806 does that. Leave a line out rather than guess how Windows behaves.
- Step 4 needs a person in the game. If none is at hand, copy that part from the checklist of T407, which a person has signed.
- Hytale's terms allow "mod for Hytale" but no hint of endorsement. Don't use their logo or their art, not even in a screenshot.

## T805 Run the evals and close the gaps

| | |
| --- | --- |
| Story | As the owner of Orbo, I want to see where the plugin helps and where it doesn't, for a price I agreed to, so that I only call it finished when it is |
| Spec | Proving the plugin helps; How Orbo tests itself; How sure each part is |
| Needs | T613, T711, T802, T803 |
| Owns | `docs/plan/eval-results.md` |
| Edits | `orbo/skills/` (only wording that a failing case points to), `orbo/evals/` (only graders shown to be wrong, and recorded answers) |
| Size | M |
| Proof | person |
| Status | todo |

### Build

The agent runs and reads. The owner decides about money, twice. Nothing in steps 2 and 4 starts without a clear yes in the conversation.

1. **Free checks first:** `node check.mjs`, all ten numbers `eval-1` to `eval-10` present, `claude --version` at 2.1.269 or later, and `git --version` at 2.31 or later. Fix problems before anything is spent.
2. **Ask to measure.** Say: "I want to run one eval case once, with and without Orbo. That is two short sessions on your plan." After a yes:

```
claude plugin eval orbo --case poison-dagger --runs 1 --scaffold --allow-tools Write Edit \
  --model claude-sonnet-5-6 --judge-model claude-haiku-5-5 --max-cost-usd 5 --no-publish --json measure.json
```

   Keep `measure.json` outside the repository. Read `costUsd` and `durationSeconds`. The cost is Claude Code's estimate at list price. On a subscription it counts against the plan's limits instead of a bill.
3. **Work out the whole run:** 10 cases, 3 runs, 2 arms. That is 30 times the measured pair. The measured case is one of the longer ones, so the result is on the high side.
4. **Ask for the full run** with these four facts and wait: the estimate in US dollars at list price, the expected time, the ceiling (one and a half times the estimate, rounded up; sessions that already started may go a little over it), and that a run can be stopped with Ctrl+C and keeps what is finished. If the owner says no or wants it cheaper, offer `--runs 1`, at a third of the price, and say that one run per case is weak evidence.
5. **Run it:**

```
claude plugin eval orbo --scaffold --allow-tools Write Edit \
  --model claude-sonnet-5-6 --judge-model claude-haiku-5-5 \
  --threshold 0.8 --max-cost-usd <ceiling> --no-publish --json full.json
```

   Exit 0 means every case reached 0.8. Exit 1 means at least one didn't, or a run ended in an error. Exit 2 means the ceiling was reached and the result is only partial. Runs that ended on a usage limit score 0 and say nothing about Orbo. Run those cases again with `--case`.
6. **The finish line for 1.0.0.** All of these:

| Measure | Must be |
| --- | --- |
| Every case, with Orbo | 0.8 or more |
| Average over all cases, with Orbo | 0.9 or more |
| Average difference with and without Orbo | above 0 |
| Any single case | not worse with Orbo by more than 0.1 |
| `unrelated-java`, with Orbo | 1.0 |

7. **For each case that misses**, open the report and read at least one failed run in full before changing anything. Then find the cause in this order:

| Cause | Sign | Do |
| --- | --- | --- |
| The grader is wrong | The answer is right by the case's own "Pass" line, and the grader says no | Correct the grader. Quote the answer in the results file. Never loosen a grader for an answer that is wrong |
| The skill didn't load | `skill-loaded` fails | Change the `description`: put the words of the prompt's topic first. Don't copy the prompt |
| The skill loaded and didn't help | `skill-loaded` passes, the result is wrong | Add or sharpen one line in the skill. Say which trap it covers |
| The trial can't answer | `COULD NOT CHECK: this trial has no answer` in the trace | Add the missing real answer to the shared answers |
| Plain Claude is as good | Both arms high | Nothing. Write it down |
| Orbo makes it worse | Difference below 0 | The most important row. Find what misled Claude, and take it out |

8. **Then run only the changed cases again**, plus `unrelated-java` whenever a `description` changed. Say what that costs before each round. Three rounds at most. After that, stop and tell the owner what is left and what you think it means.
9. **Keep the recorded answers.** The runs save what the small model answered for the lookups. `ADOPT.txt` in the results folder says where to copy each one. Read them first: a wrong one must not be kept. They make later runs cheaper and steadier.
10. **Write `docs/plan/eval-results.md`:** the date, the Claude Code version, both model names, runs per case, a table with case, score with, score without, and difference, the total cost as an estimate, what was changed after each round, and what still fails and why. Give the numbers of the first full run too, not only of the last one.
11. In the spec, under "Proving the plugin helps", replace "Start with these ten" with the result in two sentences, and link to the results file. Set "How sure each part is" to match.

### Tests

- `node check.mjs` after every change to a skill or a grader.
- For each grader you change, run the ideal and the wrong answer from T802 or T803 again.

### Done when

- [ ] The conversation holds the owner's yes for the measuring run and for each paid round
- [ ] `docs/plan/eval-results.md` holds both the first and the last full numbers
- [ ] The finish line in step 6 is met, or the owner has decided in writing what to do about the rest
- [ ] `orbo/evals/results/` and the two JSON files are not in the repository

### Watch out for

- A score can move by chance. With three runs, treat a difference under 0.15 on one case as noise.
- `--threshold` and the exit code look only at the runs with Orbo. The difference has to be read from the report.
- Don't leave out `--no-publish`. Without it the report also goes to a private page on claude.ai, with the prompts and files in it.
- Pin both models. A new default model would look like a change in Orbo.

## T806 Clean installs on Windows and Mac

| | |
| --- | --- |
| Story | As a new user, I want the install to work on the first try on my kind of computer, so that I don't give up before I've made anything |
| Spec | Setup and minimum versions; Three ways to start; How sure each part is |
| Needs | T804 |
| Owns | `docs/plan/proof-clean-install.md` |
| Edits | none |
| Size | S |
| Proof | person |
| Status | todo |

### Build

The agent prepares `docs/plan/proof-clean-install.md` with the script below and an empty results table for each system: `Step`, `Expected`, `What happened`, `Verdict`. A person follows it, about 45 minutes on each. The agent turns the findings into fixes.

1. **What counts as clean.** A new user account on the computer, or a computer that never had Orbo. In that account there is no `.orbo` folder in the home folder, no Orbo plugin, and no copy of this repository. Hytale and Claude Code are installed and signed in. Check first:

| System | Command | Expect |
| --- | --- | --- |
| Windows, PowerShell | `Test-Path $env:USERPROFILE\.orbo` | `False` |
| Mac | `ls -d ~/.orbo` | `No such file or directory` |
| Both | `claude plugin list` | no `orbo` |

2. **Write down:** the system and its version, the Claude Code version, terminal or desktop app, whether the account's name has a space or accent in it, and which of Java, Node, Git and Gradle were there before. On at least one of the two systems, one of these tools must be missing at the start, so that the setup has something to do.
3. **The script.** Follow `docs/getting-started.md` on GitHub, in a browser, and nothing else. The person writes down each moment of doubt.

| Step | Do | Expect |
| --- | --- | --- |
| 1 | The two `/plugin` lines from the guide | The plugin installs from GitHub. Note every question Claude Code asks |
| 2 | New session, `/orbo:setup` | A short list, one fix at a time, and a question before each install |
| 3 | Say no to one install, then yes later | It waits, and says what won't work without it |
| 4 | When it is done: ask Claude for `orbo doctor --for code` | No `FAIL` |
| 5 | `/orbo:new-mod` in an empty folder whose path has a space in it | The mod is made, and gates 1 to 3 pass on the empty mod |
| 6 | The first request from the guide | A spec to agree to, then the item, then the gates |
| 7 | Open the game with the mod | The item is there, with its proper name and picture |
| 8 | Close Claude Code, open it again in the mod | The greeting, and the state of the feature |
| 9 | Commit, then clone the mod into a second folder and open Claude Code there | The question whether to trust the folder. Then Orbo's greeting with the pin, because the plugin is installed on this computer already. On one without it, `CLAUDE.md` in the mod gives the one command to install it |
| 10 | Ask Claude to run `javap` on any class | Blocked, with a reason |
| 11 | Remove the plugin with `/plugin`, then start a new session in the mod | No errors. The mod still builds with its own Gradle wrapper |

4. **The clock.** Note the time from step 1 to step 7. The aim is under 60 minutes, without the downloads.
5. **What to do with each result:**

| Result | Do |
| --- | --- |
| A step fails | An issue with the step, the system and the output with folder names shortened. Fix it before 1.0.0, then repeat the step and all after it on that system |
| The person had to guess | A change to the guide |
| A question or permission prompt that the guide doesn't mention | Add it to the guide, in the words the person saw |
| It works, but only after a restart | Say so in the guide, at that step |
| Something only fails when the account name has a space or accent | Treat it as a failure, not as a rare case |
| Step 10 isn't blocked | Stop. Nothing is released until this is fixed |

6. After both systems pass, hand the facts to T807: system, version, date. T807 changes the spec and `orbo/README.md`.
7. If no second Mac or Windows computer can be had, a new account on the same computer is enough. A virtual machine is fine for steps 1 to 5. Write in the results which it was.

### Tests

- None in code. Every row has `pass`, `fail` or `not run`, and `not run` has a reason.

### Done when

- [ ] All 11 steps are `pass` on one Windows and one Mac computer, with real Hytale
- [ ] Each failure on the way has a merged fix, linked from the table
- [ ] The person who did it on at least one of the systems didn't build Orbo
- [ ] The file names no person and no home folder path, and `node check.mjs` passes

### Watch out for

- Installing from GitHub takes what is on `main`. Merge T804 first, and note the commit.
- A computer that has a second Java or an old Gradle is a good test, not a spoilt one.
- The person signs in to Hytale and answers every permission question. Claude never types a password.
- Compare with `docs/plan/windows-notes.md` from T106. A problem that was fixed there and comes back needs a test.

## T807 Close step 8 as 1.0.0

| | |
| --- | --- |
| Story | As someone deciding whether to trust Orbo with my mod, I want a first full version that says what was proven and what wasn't, so that I can judge for myself |
| Spec | Build order for the harness; How sure each part is; Manifest; To settle next |
| Needs | T805, T806 |
| Owns | none |
| Edits | `orbo/.claude-plugin/plugin.json` (version), `orbo/package.json` (version), `orbo/server/index.mjs` (version), `orbo/README.md` (what has been tested), `README.md` (only if something in it is no longer true), `CONTRIBUTING.md` (the release steps) |
| Size | S |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Find the old version:** `grep -rn "0\.9\.[0-9]" orbo docs/spec.md README.md CONTRIBUTING.md .claude-plugin`. Expect these places. Line numbers are from 29 December 2026 and will have moved:

| File | Line then | Change |
| --- | --- | --- |
| `orbo/.claude-plugin/plugin.json` | 4 | version to `1.0.0` |
| `orbo/package.json` | 3 | version to `1.0.0` |
| `orbo/server/index.mjs` | 32 | version in `serverInfo` to `1.0.0` |
| `docs/spec.md`, "Manifest" | 105 | version in the printed manifest |
| `docs/spec.md`, "Manifest" | 115 | the sentence that starts "Version 0.3 has no dependencies" becomes "Orbo has no dependencies" |
| `docs/spec.md`, "Build order for the harness" | 747 | `**Step 8 is built** as Orbo 1.0.0`, in the form `check.mjs` reads |

2. **The rest of the spec.** Read these parts from top to bottom, and correct each sentence that isn't true any more:
   - The paragraph after the build order (747): what 1.0.0 holds, the number of tests, and what ran on real Hytale on which systems. Take the facts from the results files of T805 and T806, not from memory.
   - "Summary" (22): "Step 1 of the build is done" becomes that all eight steps are.
   - "To settle next" (795 to 803): mark what was answered as settled, with the answer in one sentence and where it was measured. Questions to Hypixel Studios stay open until they answer (T808).
   - "How sure each part is" (807 to 822): each row gets its real basis. Nothing is `High` that only ran on the stand-in. The last line about Windows and the game client changes to what T806 proved.
   - "Tool servers" (323): "seven now, plus `lint` and `gate`" becomes nine.
3. **`orbo/README.md`, "What has been tested":** the Hytale version, both systems with their versions, the eval result in one sentence, and a short list headed "Not tested".
4. **`CONTRIBUTING.md`, "Release":** four additions, each one line. Run the canary on real Hytale (`node orbo/tests/real/canary.mjs`), check the skills' facts (`node orbo/tests/real/skill-facts.mjs`), run the evals when a skill changed (with the cost from T805), and repeat the first five steps of T806 for a version that changes the install.
5. **Run everything once more**, on a computer with Hytale:

```
node check.mjs --no-skips
node orbo/scripts/orbo.mjs doctor
node orbo/tests/real/skill-facts.mjs
node orbo/tests/real/canary.mjs
node orbo/scripts/orbo.mjs terms orbo
claude plugin validate --strict orbo
```

   In `examples/moon-staff`, also run `node ../../orbo/scripts/orbo.mjs gate --full`. All must pass. A `WARN` from `doctor` is fine when it is explained in the pull request.
6. **Check the plan itself:** every task in steps 1 to 8 is `done`, except T808, which can still wait for its answer. `node docs/plan/plan.mjs check` has no problems.
7. **Look at the repository as a stranger would:** open the front page on GitHub, read `README.md`, and follow each link. Then run `git ls-files` and look for files from `orbo/evals/results/` and for jars, zips and logs. Allowed are the one `server.log` of the eval in T803 and the logs written by hand in `orbo/tests/samples/logs/` (T302). Nothing else is.
8. The owner merges, then tags and pushes: `git tag -a v1.0.0 -m "Orbo 1.0.0"`, `git push origin v1.0.0`. An agent doesn't do this part.
9. **After the tag**, on one computer: `claude plugin marketplace update seed-and-fable`, then `claude plugin update orbo@seed-and-fable`, then a new session. `claude plugin list` and `orbo doctor` (the row for Orbo's MCP server) both say `1.0.0`.

### Tests

- `node check.mjs` fails on `One version everywhere` after the first edit, and passes after the last.
- No new code tests.

### Done when

- [ ] `node check.mjs --no-skips` passes
- [ ] The output of every command in step 5 is in the pull request, with folder names shortened, and names the system
- [ ] The finish line of T805 is met, or the pull request links to the owner's decision
- [ ] T806 passed on both systems
- [ ] No sentence in the README files or the spec claims more than the results files show

### Watch out for

- 1.0.0 is a promise about people's mods: commands, settings and evidence files that work today keep working. From here on, a change that breaks them needs a new first number and a note on what to do.
- Don't wait for Hypixel Studios. The strict reading stays until they answer.
- If a new Hytale version came out in the meantime, don't move to it here. Release 1.0.0 for the pinned version first, then use `bump-engine`.

## T808 Ask Hypixel Studios

| | |
| --- | --- |
| Story | As the owner of Orbo, I want clear answers from the people who make Hytale, so that Orbo stops guessing where the terms are silent |
| Spec | To settle next; Legal and platform rules; Example scenario |
| Needs | none |
| Owns | `docs/plan/questions-for-hytale.md` |
| Edits | none |
| Size | S |
| Proof | person |
| Status | todo |

### Build

1. **Create `docs/plan/questions-for-hytale.md`** with three parts: "How to send", "The message" (word for word below), and "Answers", a table with the columns `Question`, `Sent on`, `Answered on`, `Answer in one sentence`, `What Orbo changed`.
2. **How to send.** The owner sends it, under their own name. An agent never does. Both the [EULA](https://hytale.com/eula) (17.8) and the [Terms of Service](https://hytale.com/terms-of-service) (17.8) name `support.hytale.com` as the place for questions. That site refuses automated visits, so open it in a browser and choose the closest topic to "legal" or "modding". If the form is too short for all five, send question 1 to 3 first.
3. **Before sending,** open the three terms pages again and compare them with what `orbo/TERMS.md` was based on: EULA version 2.3, in force from 13 January 2026, read on 28 December 2026. If a new version answers a question, take that question out and write the answer in the table.
4. **The message.** Put this into the file as it stands. The owner may change it.

> **Subject: Five questions about a free, open-source modding tool**
>
> Hello,
>
> I make Orbo, a free MIT-licensed plugin for the AI coding tool Claude Code. It helps people write Hytale mods. It looks up class and asset names in the modder's own copy of Hytale, checks their files, and starts a local test server. It contains no Hytale code or assets, never decompiles anything, and never controls the game client. The code is public: https://github.com/seed-and-fable/orbo
>
> Your terms leave a few points open for a tool like this. Each question says what Orbo does today. A yes or no to each would already help a lot.
>
> 1. **Sources jar.** Update 8 put a sources jar beside the server jar on maven.hytale.com. Which terms apply to it? May a modder open it in their editor, and may an AI assistant read it for them while they work on a mod? Today Orbo never downloads or reads it.
>
> 2. **Single asset files.** May an AI assistant read one vanilla asset file at a time from the modder's own Assets.zip, such as the JSON of one item, as an example while helping with a mod? Nothing is saved, copied into the mod or shared, but the text of that file is sent to the AI service that answers the modder. Today Orbo allows this and tells people that you haven't confirmed it.
>
> 3. **Simulated players on a private test server.** Your terms rule out bots. Does that include simulated players that join only a modder's own local server, in offline mode, to test their own mod automatically? They would never connect to your services or to anyone else's server. Today Orbo has none.
>
> 4. **Telemetry from test runs.** Orbo starts the dedicated server for a few seconds to see whether a mod loads. Each start sends start and stop telemetry to you, which may add noise to your numbers. Is there a supported way to turn it off, or to mark a run as a test? On 0.8.3, `--disable-sentry` and turning off `TelemetryModule` in `config.json` did not stop it.
>
> 5. **Lists of names.** Orbo's public repository is going to hold short lists of names of classes, methods, asset files and asset fields, so that it can check them against each new version of Hytale. It holds no code and no file content. Are you fine with that?
>
> If a different team should answer these, I'd be glad if you passed them on. May I quote your answers in the project's documentation?
>
> Thank you for making modding such a big part of Hytale.

5. **Question 5 is optional.** The spec doesn't list it, and nothing suggests a problem. The owner decides whether to ask it.
6. **What each answer changes.** Copy this table into the file under "Answers":

| Question | Yes, or a clear rule | No |
| --- | --- | --- |
| 1 | A new task: whether `engine-truth` may point to the sources. The owner decides. Until that is built, the guard keeps blocking it | Nothing changes. `orbo/TERMS.md` says it is confirmed |
| 2 | `orbo/TERMS.md` says it is confirmed | Urgent. `orbo asset show` and its MCP tool stop printing file content and show only names, parents and field names. The skills that use it change too |
| 3 | Scenarios may use simulated players. A new task, starting from the notes in `docs/plan/spike-scenarios.md` | "On hold" in the spec becomes "not allowed", and the Puppet example goes |
| 4 | `orbo boot`, `gate` and `test` use the supported way, and the notice about telemetry goes | The notice stays |
| 5 | A line in `orbo/TERMS.md` | The lists move out of the repository, and each person's own copy is made on their computer |

7. **When an answer arrives:** fill in the table, change `orbo/TERMS.md`, the row in the spec under "Legal and platform rules" and the item under "To settle next", all in one branch. Quote at most one short sentence, and only if they allowed it. Otherwise say it in your own words.
8. **No answer after three weeks:** the owner sends one short reminder. After that, the strict reading stays, and the table says "no answer".

### Tests

- None in code. `node check.mjs` checks the links and looks for private details.

### Done when

- [ ] The file is merged, and holds no email address and no personal name
- [ ] The owner has sent the message, or has written in the table why not
- [ ] The Status is `done` once it is sent. Answers can come later and are their own small changes

### Watch out for

- No other task waits for these answers. Every one of them has a safe default today.
- Don't copy the reply into the repository. It is a private letter until they say otherwise.
- Don't ask in a public chat. An answer from a moderator there doesn't settle a question about the terms.
