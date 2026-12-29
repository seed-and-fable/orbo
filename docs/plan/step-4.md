# Step 4: Skills for a first feature

This step teaches Claude to take a modder from an idea to something they can hold in the game. It writes six skills, a check that keeps their facts true on the real engine, and one finished example: a staff made of JSON alone.

T401 comes first. After it T402, T403, T404 and T405 can run side by side, because each owns its own folder. T406 follows T404, and T407 follows all of them. T407 needs the owner for about ten minutes in the game.

## T401 `engine-truth` and checked facts

| | |
| --- | --- |
| Story | As a modder, I want every engine name in Orbo's skills checked against the real game, so that Claude never teaches me a call that is gone |
| Spec | Skills; Rules for writing the skills; How Orbo tests itself |
| Needs | T108, T220 |
| Owns | `orbo/skills/engine-truth/`, `orbo/scripts/lib/facts.mjs`, `orbo/tests/facts.test.mjs`, `orbo/tests/real/skill-facts.mjs` |
| Edits | `check.mjs` (an entry in `fields` may have a third value), `orbo/scripts/lib/assets.mjs` (`refs` also finds names used as keys) |
| Size | L |
| Proof | real Hytale |
| Status | todo |

### Build

1. **A third value in `fields`.** `["ApplyEffectInteraction", "Entity", "User"]` also says what the default is. A default that changes breaks a mod without any message, so it must be checked. Values are text: `"false"`, `"1"`, `"User"`. Change the shape in [contracts.md](contracts.md#a-skill) and the rule in `check.mjs` ("pairs" becomes "two or three texts"), with a good and a bad line in its `BREAKS`.
2. **`lib/facts.mjs`** exports:

```js
readFacts(root)      // [{ owner: 'items-and-spells', file, engine, api, gone, assets, fields }], sorted by owner
findField(dir, type, key)   // { found: true, default: 'User' | undefined } | { found: false, missing: 'type' | 'field' }
checkFacts(list, { engine, patchline })   // { engine, results: [{ owner, kind, name, state, detail }], ok, unchecked }
formatFacts(result)
```

   - `readFacts` reads `orbo/skills/*/facts.json`, and `export const facts` of each file in `orbo/scripts/lib/rules/` that has one (T217). A rule's owner is `rule <id>`. A list that is left out counts as empty.
   - `kind` is `api`, `gone`, `asset` or `field`. `state` is `ok`, `wrong` or `unchecked`.
3. **`api`.** Use `classNames`, `matchClasses`, `parseQuery` and `probe` from `api.mjs`. Collect all classes first and probe them 80 at a time: each `probe` starts Java, so one by one would take minutes.

| Case | State | Detail |
| --- | --- | --- |
| One class has it | `ok` | the full class name |
| No class or no member | `wrong` | `NOT FOUND. Closest names: ...`, from `nearest` |
| Two or more classes have it | `wrong` | `3 classes match. Write the full name: ...` |
| Every match is marked for removal | `wrong` | `is marked for removal` |

4. **`gone`** is `ok` when no class has it, else `wrong` with `exists again in <class>`.
5. **`assets`**: `withGame` and `game.has`. First compare the installed game's version (`installedVersion`) with the engine asked for. Different or not installed: every asset is `unchecked` with `the installed game is 0.9.0, not 0.8.3` or `Hytale is not installed`.
6. **`fields`**: read the raw schemas in `~/.orbo/engine/<version>/schemas/Schema/`. A type is `<type>.json`, or `definitions.<type>` in `common.json`, then in `other.json`. Look for the key under `properties`, following `$ref` (also into another file), `anyOf`, `oneOf`, `allOf`, `then` and `else`, at most 8 deep, and never twice into one node. The default is the first `default` on that node or in its `anyOf` or `oneOf`, turned into text with `String`. A wrong default gives `default is Ignore, the skill says Extend`. No schemas: `unchecked`, `Run: orbo sync --schemas`.
7. **`node orbo/tests/real/skill-facts.mjs [--engine <version>] [--patchline <name>] [--only <owner>] [--json]`.** Without `--engine`, each file is checked against the version it names. Output:

```
Hytale 0.8.3 (release)
OK     engine-truth       6 names
WRONG  items-and-spells   83 names, 2 wrong
       api    World#getBlock        NOT FOUND. Closest names: getBlockType
       field  EntityEffect.Duraton  NOT FOUND in EntityEffect
OK     rule java          12 names
2 of 101 names are wrong.
```

   Exit 1 when anything is wrong. Exit 3 when nothing is wrong and something is `unchecked`, with a last line `COULD NOT CHECK 14 names: <reason>`. Exit 0 otherwise. No facts at all is exit 3.
8. **Fix `orbo asset refs`.** It compares only values, so `refs Mana` misses every `"Costs": {"Mana": 10}` and answers `NOT FOUND`. Make it also match keys below the top level. Such a use is shown as `Costs.Mana (as a key)`. Start with the failing test.
9. **The skill.** Keep what `engine-truth/SKILL.md` says today, since its order of work and terms are right. Add these points, each in one or two sentences:

| Teach | The trap | Source |
| --- | --- | --- |
| One simple name can be several classes. Ask with the full name when the answer lists more than one | `CommandRegistry` also exists in a bundled terminal library, and `System` in Hytale's own `component.system` package | `orbo api CommandRegistry` |
| An inner class is written `Outer.Inner#member` | `Outer$Inner` in a stack trace looks like something else | `api.mjs` |
| `NOT FOUND` for a file is final. "Boot said nothing" is not | The server ignores many wrong names in silence. Put the table from step 10 in `references/what-boot-misses.md` | measured on 0.8.3 |
| Read one field in the docs page of its type, or through `orbo lint`. Never open `common.json` or `other.json` from the schemas | They are 12 and 7 MB and fill the conversation | [engine facts](engine-facts.md#schemas) |
| Server options and commands change too | `/give --help` in the game, or `--boot-command "give --help"` on a test server, prints the real usage | measured on 0.8.3 |
| docs.hytale.com describes one version. Check which one the page names. Pre-release has its own site | A page for another version looks the same | the docs |
| How to cite: `FOUND in 0.8.3`, the asset's path, or a docs link with the date. "Could not check" is written down as such | A guess without a source looks like a fact to the next reader | house rule |

10. **`references/what-boot-misses.md`.** Wrong names tried on real 0.8.3 on 29 December 2026:

| The server says | For a wrong |
| --- | --- |
| Error, the pack fails | Item animation set, damage cause, stat name in `Costs` or `StatModifiers`, particle, sound, projectile model, slot name in `Interactions`, block texture, hitbox, a key in `Charging.Next` that isn't a number |
| Warning, the field is dropped | Any unknown key, for example `Behavior` for `Behaviour`, or `Effects.WorldParticles` for `Effects.Particles` |
| Nothing at all, exit 0 | `Projectile.Config`, `ApplyEffect.EffectId`, `ItemAnimationId`, a recipe's `ItemId`, bench id or category, a key in `InteractionVars`, `StatusEffectIcon`, a particle's `TargetNodeName`, an element named in `Reactions`, a `StatsCondition` without `Costs`, a chain of more than 128 steps |
| A `StackOverflowError` under `Failed to dispatch event LoadedAssetsEvent`, and still exit 0 | A chain that loops through `Next` or `Failed` |

    After it, say which of the silent ones `orbo lint` catches. Find out by linting one sample of each. For each it misses, write "nobody catches this: check it by hand".
11. **`facts.json`:** `api` `PluginBase#getTaskRegistry`; `gone` `HytaleServer#SCHEDULED_EXECUTOR`; `assets` `Server/Item/Items/Weapon/Staff/Weapon_Staff_Frost.json`, `Server/Entity/Stats/Mana.json`; `fields` `["Item","MaxStack"]`, `["EntityEffect","OverlapBehavior","Ignore"]`.
12. **Correct the spec:** the row `engine-truth` stays. Under "How Orbo tests itself", say that one command checks every skill's facts and that it runs before each release.

### Tests

`orbo/tests/facts.test.mjs`, with the stand-in jar and game from `fixtures.mjs` and a small schema folder made in the test:

- One file with one right entry of each kind: all `ok`, exit 0.
- Missing member, missing class, a member marked for removal, and a simple name that two classes share: four `wrong`, each with its text.
- A `gone` entry that exists: `wrong`.
- `findField`: a direct property, one behind `$ref` into another file, one inside `anyOf`, one inside `then`, a type that isn't there, a schema that refers to itself.
- A default that differs: `wrong`. A pair without a default never compares one.
- No schemas, no game, and a game of another version: `unchecked` with the reason, exit 3. With one `wrong` as well: exit 1.
- `refs` finds a stat used only as a key, and still finds a value.

### Done when

- [ ] `node --test orbo/tests/facts.test.mjs` and `node check.mjs` pass
- [ ] `node orbo/tests/real/skill-facts.mjs` exits 0 on real 0.8.3, in under 60 seconds
- [ ] After `orbo sync --engine 0.7.7`, the same command with `--engine 0.7.7` reports wrong names, which shows that it can fail. Then `orbo sync --engine 0.8.3`, because Orbo remembers the last version
- [ ] The pull request says which silent mistakes lint catches

### Watch out for

- `installedVersion` starts Java and takes seconds. Call it once.
- Windows limits a command line to about 32,000 characters. 80 class names of 90 characters stay below it. Don't raise the batch.
- `disable-model-invocation` must not be on this skill. Claude has to load it alone.

## T402 `java-core`

| | |
| --- | --- |
| Story | As a modder who knows a little Java, I want Claude to put code on the right thread and in the right event, so that my plugin doesn't crash a world in front of players |
| Spec | Plugin lifecycle; Threads and the entity store; Choosing an event route; Custom event pattern; Update 8 traps; Skills |
| Needs | T305, T401 |
| Owns | `orbo/skills/java-core/` |
| Edits | none |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Files:** `SKILL.md`, `facts.json`, and `references/` with `lifecycle.md`, `events.md`, `commands.md`, `threads-and-timers.md` and `update-8.md`. Shape: [a skill](contracts.md#a-skill). Trigger words, first in the description: Java, plugin class, `JavaPlugin`, ECS, system, component, event, command, permission, timer, scheduled task, world thread.
2. **`SKILL.md`** holds the order of work: JSON first (link to `items-and-spells`), then game rules in `core`, then the smallest adapter in `hytale`. After that a table "I want to ... / use / read", one row per reference file, and the ten traps marked ● below. Signatures stay out. Say "look it up with `orbo api`".
3. **`references/lifecycle.md`.** Everything here was measured on 0.8.3 on 29 December 2026.

| Teach | The trap |
| --- | --- |
| ● Constructor: only `withConfig(...)`. Nothing else | `getTaskRegistry().schedule` throws `RejectedExecutionException: The plugin null is not enabled!`. `config.get()` throws `Config is not loaded` |
| `setup()`: components, systems, event types, commands, interactions, codecs. It runs for every plugin before any `start()` | Reading what another plugin registers belongs in `start()` |
| ● An exception in `setup()` or `start()` stops the whole server with exit 9 | With `--ignore-broken-mods` the server goes on without the plugin, exits 0, and only the log tells |
| `shutdown()`: save. Tasks stop by themselves when the plugin unloads | Work that must finish needs its own save, not a last task |
| `getDataDirectory()` is `mods/<Group>_<Name>` and doesn't exist until you create it | A first write fails |
| Every id is registered once: `id 'Moon_Mark' already exists!` | Start each id with the mod's prefix |
| A pack without Java ships as a zip or folder, never as a jar | The server looks for `Main` and stops with exit 9 |

4. **`references/threads-and-timers.md`:**

| Teach | The trap |
| --- | --- |
| Each world has its own thread. Hop with `world.execute(...)` | From any other thread even reading throws `Assert not in thread!` |
| ● In a system, change data directly. Add and remove components and entities through the `CommandBuffer` | `store.addComponent` there throws `Store is currently processing!` |
| `addComponent` for something already there throws `Entity already contains component type`. `putComponent` adds or replaces | Two effects at once hit this only sometimes |
| ● Never keep a `Ref` over time. Keep the `PlayerRef` or a UUID, and check `isValid()` | A removed entity throws `Invalid entity reference!` |
| ● Never wait on the world's thread: no `.join()`, no `.get()`, no file or network | Joining a chunk load there hung the server until it was killed. The load needs the same thread |
| Heavy work goes to `getWorkScope()`, then back with `world.execute(...)` | |
| ● An exception inside a system's tick **crashes the world**. The server removes it, reloads it after 5 seconds and tries 3 times. The exit code stays 0. The log says `potentially caused by <Group:Name>` | Check for missing components before use |
| ● A repeating task that throws once never runs again. The log has one line: `Scheduled task ... failed` | Catch inside the task, log, and go on |
| Pass the `World` as the last argument when the task touches it | Without it the task runs on another thread |
| Exceptions in a listener, in a command and in `world.execute` are logged, and the server goes on | The feature is silently half done |
| Narrow queries. A `DelayedEntitySystem` for anything that needn't run each tick | |

5. **`references/events.md`.** Start with the spec's table "Choosing an event route", one line of "why" per row. Then:
   - ● Two families that look alike. Classes in `...event.events.ecs`, such as `BreakBlockEvent`, need a system. The others use `getEventRegistry()`. The trap: `registerGlobal(BreakBlockEvent.class, e -> ...)` **compiles without a warning and is never called**. Tried on 0.8.3 with an own event: the system ran, the bus listener didn't.
   - Events with a key, such as `PlayerReadyEvent`, need `registerGlobal`. `register` doesn't compile for them, and its error doesn't say why.
   - `PlayerConnectEvent` hands over a `Holder`, because the player isn't in a world yet. Anything that needs a `Ref` waits for `PlayerReadyEvent`.
   - ● Your own event: extend `EcsEvent`, or `CancellableEcsEvent` when a listener may veto. Register it with `registerEntityEventType` or `registerWorldEventType`. Then a system, then `store.invoke`. Unregistered, it reaches nobody and logs nothing. Lint reports that.
   - Send a cancellable event before you act, then read `isCancelled()`. Sent afterwards, there is nothing left to veto.
   - Carry ids and results, not your internal objects. Other mods compile against this class, so its name is a promise once released.
   - Print the pattern from the spec with your own names. It compiled and ran with a creature as the target. With a player it is untested. Say so.
   - Whether another mod can use the class through `Dependencies`: copy the answer from [engine facts](engine-facts.md). If it still stands under "Still unknown", write "not known on 0.8.3".
6. **`references/commands.md`:**

| Teach | The trap |
| --- | --- |
| Base classes: `AbstractPlayerCommand` when it needs a player, `AbstractWorldCommand` for a world, `CommandBase` for the console too, `AbstractCommandCollection` for groups | `CommandBase` runs on a pool thread, seen in a 0.8.3 stack trace. Hop before touching entities |
| ● Every command needs a permission by itself: `<group>.<name>.command.<command>`, all lower case | It works for the author, who is an operator, and for no one else. Decide: `requireNoPermission()`, a named permission, or operators only. Test it as a normal player |
| `setPermissionGroup(GameMode)` is marked for removal. Use `setPermissionGroups(...)` | |
| Arguments have types: `withRequiredArg`, `withOptionalArg`, `withDefaultArg`, `withFlagArg` with `ArgTypes` | Reading words by hand breaks tab completion and `--help` |
| Descriptions and answers are language keys, sent with `PlayerRef#sendMessage(Message)` | `Player#sendMessage` doesn't exist |
| `/<command> --help` prints the usage of any command | |

7. **`references/update-8.md`:** the nine rows of the spec's table, corrected as T217 left them, plus these from the [Update 8 notes](https://hytale.com/news/2026/12/update-8-patch-notes): tasks run on virtual threads; `World#getBlock` and `World#setBlock` are gone (see `blocks`); saved metadata nests at most 64 deep; a plugin jar built for an older version can fail with `NoSuchFieldError` until it is rebuilt; Netty goes in 0.9.0. For each: what the compiler, lint or the log says when you get it wrong.
8. **`facts.json`:**
   - `api`: `JavaPlugin`, `JavaPluginInit`, `PluginBase#` `setup` `start` `shutdown` `getTaskRegistry` `getWorkScope` `getEventRegistry` `getCommandRegistry` `getEntityStoreRegistry` `getBasePermission` `getDataDirectory` `withConfig`, `TaskRegistry#schedule` `#scheduleAtFixedRate`, `World#execute` `#stopIndividualWorldAsync`, `Universe#removeWorld`, `EcsEvent`, `CancellableEcsEvent#setCancelled`, `EntityEventSystem#handle`, `WorldEventSystem#handle`, `EntityTickingSystem#tick`, `DelayedEntitySystem`, `RefSystem#onEntityAdded`, `CommandBuffer#addComponent` `#putComponent` `#tryRemoveComponent`, `Store#invoke`, `Query#and`, `Ref#isValid`, `ComponentRegistryProxy#registerEntityEventType` `#registerWorldEventType` `#registerSystem`, `EventRegistry#registerGlobal`, `PlayerReadyEvent`, `PlayerConnectEvent`, `AbstractPlayerCommand#execute`, `AbstractWorldCommand`, `CommandBase#executeSync`, `AbstractCommandCollection`, `AbstractCommand#requireNoPermission` `#setPermissionGroups` `#withRequiredArg`, `PermissionProvider#getUsersInGroup`, `PlayerRef#sendMessage` `#getWorldMapTracker`, `NPCComponent`, `Intangible`, `Targetable`, `ChunkGrid`.
   - `gone`: `HytaleServer#SCHEDULED_EXECUTOR`, `World#scheduleAfter`, `World#getBlock`, `World#setBlock`, `Player#getWorldMapTracker`, `Player#sendMessage`, `Entity#isCollidable`.
   - All were found, or not found, as listed on real 0.8.3.
9. **Existing mods:** the skill follows the mod's own packages. It offers the `core` and `hytale` split for new code only.

### Tests

- `node orbo/tests/real/skill-facts.mjs --only java-core` exits 0.
- Every Java sample in the skill compiles: put them in one scratch file, run `javac --release 25 -cp <the synced jar>`, and paste the result.
- Try the skill once per prompt, in a fresh `claude -p --plugin-dir orbo` session, in a scratch mod made by `orbo new`. Each run counts against the plan, so don't repeat them.
  - "Heal every player by 1 each second." Expect `getTaskRegistry()` with the world, or a delayed system. No `ScheduledExecutorService`, no `Thread`.
  - "Give 10 mana when a block is broken." Expect an `EntityEventSystem` for the block event, not `registerGlobal`.
  - "Sort this list in Java", in a folder without a mod. No Hytale skill may load.

### Done when

- [ ] `node check.mjs` passes, and `SKILL.md` has under 200 lines
- [ ] Facts and samples pass on real 0.8.3
- [ ] The three trial runs are in the pull request, with what Claude did

### Watch out for

- `import com.hypixel.hytale.component.system.*` hides `java.lang.System`. Samples import classes one by one.
- Name a trap by what the player or the log shows. A modder searches for the message, not for the rule.

## T403 `items-and-spells`

| | |
| --- | --- |
| Story | As a modder who can't write Java, I want Claude to build my spell from JSON and get cost, charge, hit and slow right, so that I have something to cast on the first evening |
| Spec | Fantasy content and the systems behind it; Skills; Update 8 traps |
| Needs | T303, T305, T401 |
| Owns | `orbo/skills/items-and-spells/` |
| Edits | none |
| Size | L |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Files:** `SKILL.md`, `facts.json`, and in `references/`: `anatomy.md`, `steps.md`, `cost-and-charge.md`, `damage-and-effects.md`, `projectiles.md`, `items-and-recipes.md`, `runes-and-elements.md`, `vanilla.md`. Shape: [a skill](contracts.md#a-skill). Trigger words, first in the description: weapon, staff, wand, sword, bow, tool, spell, ability, rune, enchantment, potion, food, curse, blessing, poison, buff, debuff, projectile, mana, cooldown, charge, recipe.
2. **`SKILL.md`** holds, in this order: the one-minute model (step 3), the order of work (step 4), the twelve traps marked ●, and a table that says which reference file to open for what. Everything below was read from the 0.8.3 schemas, seen in vanilla files, or measured on a server on 29 December 2026.
3. **`anatomy.md`: how a click becomes a hit.** Teach this chain with one drawing in text:

```
Item  -> Interactions.Primary  -> RootInteraction (cooldown, new click)
      -> Interaction, step by step through Next and Failed
      -> Projectile step -> ProjectileConfig (model, speed, gravity)
      -> its ProjectileHit / ProjectileMiss RootInteraction
      -> DamageEntity, ApplyEffect -> EntityEffect, then RemoveEntity
```

   - Folders: `Server/Item/Items`, `Server/Item/RootInteractions`, `Server/Item/Interactions`, `Server/ProjectileConfigs`, `Server/Entity/Effects`. The file name is the id. Two files of one type with one name replace each other, whatever the subfolder.
   - ● **Root and step are two types with their own folders**, and vanilla often uses one name for both. `Interactions.Primary` and `Selector` hit chains want a root. `Next`, `Failed` and `Charging.Next` want a step. `orbo asset show` lists both, so ask by path.
   - A step can stand inside another file or in its own. Rule of the house: one file per step that is reused or tuned, inside for the rest.
   - Slots on an item: `Primary`, `Secondary`, `Ability1` to `Ability4`, `Use`, `Pick`, `SwapTo`, `SwapFrom`, `Held`, `Equipped`, `Dodge`, and for projectiles `ProjectileSpawn`, `ProjectileHit`, `ProjectileMiss`, `ProjectileBounce`. An unknown slot name fails the pack.
   - `InteractionVars` on the item fill the holes that `Replace` steps leave in a shared chain. ● The names of the holes aren't assets: `orbo asset show Staff_Cast_Summon_Launch` finds nothing. A misspelt hole does nothing and logs nothing. Copy the names from the vanilla item you follow.
4. **Order of work.** Numbers and failure cases in the spec first. Then the closest vanilla item (`vanilla.md`). Then item, root, charge or cost, projectile, hit, effect, text, in that order, with `orbo lint` after each file and `orbo boot` after the first cast works. Vanilla looks until gates 1 to 4 are green.
5. **`steps.md`: the types that do the work.** 136 types exist. These cover nearly every spell. For each give its purpose, its key fields with defaults, and one sample of our own:

| Purpose | Types |
| --- | --- |
| Structure | `Simple`, `Serial`, `Parallel` (two or more, each entry `{ "Interactions": [...] }`), `Repeat`, `Condition`, `FirstClick`, `Replace`, `RunRootInteraction` |
| Hold and combo | `Charging`, `Chaining` |
| Pay | `StatsCondition`, `ChangeStat`, `ModifyInventory`, `DurabilityCondition` |
| Wait | `TriggerCooldown`, `CooldownCondition`, `ResetCooldown`, `IncrementCooldown` |
| Aim | `Selector` with `AOECircle`, `AOECylinder`, `Donut`, `Horizontal`, `Raycast` or `Stab` |
| Act | `DamageEntity`, `ApplyEffect`, `ClearEntityEffect`, `EffectCondition`, `Projectile`, `Explode`, `RemoveEntity`, `SendMessage` |

   - Every step also takes `Effects`, `RunTime`, `HorizontalSpeedMultiplier`, `Next`, `Failed` and `Rules`.
   - ● `Effects` on a step uses `Particles`. `DamageEffects` uses `WorldParticles`. Written the other way round, the server logs `Unused key(s)` and shows nothing. Vanilla itself has this mistake in its projectile files, so copying them copies it.
   - `RunTime` is how long the step holds the chain. A step without `RunTime` or `WaitForAnimationToFinish` ends at once, and its animation is cut off by the next.
   - ● A chain must never lead back to itself, and holds at most 128 steps when all names are followed. A loop gives a `StackOverflowError`, takes other roots of the pack down with it, and still exits 0. More than 128 logs nothing.
   - A custom step type in Java extends `SimpleInstantInteraction` and is registered through `getCodecRegistry` in `setup()`. Only for new targeting or a state that lasts.
6. **`cost-and-charge.md`:**
   - ● **Testing and paying are two steps.** `StatsCondition` with `Costs` only looks. `ChangeStat` with a negative number pays. So the number stands in two places. Order: condition, then pay, then cast. `Failed` leads to a refusal the player can hear: vanilla's `Staff_Cast_Fail` is ready to use.
   - ● `StatsCondition` without `Costs` always fails, in silence.
   - ● Don't build on vanilla's `Staff_Primary` for a staff that must refuse. Its chain spends mana and never tests it. The spellbook chain does both.
   - `ChangeStat` spells it `Behaviour`. With `Behavior` the server only warns, and the value is added instead of set.
   - Stats: `Mana` runs from 0 to 100, starts full and refills about 1 every 0.3 s. In creative it is full again at once, so costs are tested in adventure. Also `Stamina`, `Health`, `Ammo`, `MagicCharges`, `SignatureEnergy`.
   - Other prices: an item through `ModifyInventory` (`ItemToRemove`, `AdjustHeldItemQuantity`, `AdjustHeldItemDurability`, `RequiredGameMode`).
   - **Cooldown** stands on the root: `{ "Id": "Moon_Staff", "Cooldown": 0.5 }`. The same `Id` on two items shares it. `Charges` allows several casts in a row.
   - ● `RequireNewClick` is `false` by default, so a held button casts again and again.
   - **Charging:** `Next` maps seconds, written as text, to steps: `{ "0": tap, "0.8": full }`. Any key that isn't a number fails the pack. The highest number reached should win, and with `AllowIndefiniteHold` left at `false` a full charge should fire by itself. Both are read from names and vanilla files, not from the schema: mark them "to be seen in the game" until T407 has. `CancelOnOtherClick` is `true`. `FailOnDamage` is `false`. `HorizontalSpeedMultiplier` slows the walk while holding.
   - `Chaining` walks through a list on each click, and starts over after `ChainingAllowance` seconds.
7. **`damage-and-effects.md`:**
   - `DamageEntity`: inherit from `DamageEntityParent`, or from `DamageEntityParent_Hit_Interrupt` to break the target's action. ● Your own `Next` replaces the parent's, which drives the usual hit reaction. Put the extra step beside it in the root's list.
   - `DamageCalculator`: `BaseDamage` maps a cause to a number (`Physical`, `Ice`, `Fire`, `Poison`, ...), `Class` is `Light`, `Charged` or `Signature`. `RandomPercentageModifier` spreads it.
   - Knockback `Type`: `Force`, `Angled`, `Point`, `Radial`. `Directional` and `Point` are being phased out: use `Force`.
   - ● `ApplyEffect` acts on `User` by default. For a hit write `"Entity": "Target"`, or the caster gets the curse.
   - `EntityEffect`: `Duration` in seconds, `OverlapBehavior`. ● Its default is `Ignore`: a second hit does nothing until the first ends. `Overwrite` starts again, `Extend` adds. Stacks are separate effects (`Ability_Poison_Stack_A`).
   - Slow: `ApplicationEffects.HorizontalSpeedMultiplier`. Poison: `DamageCalculator` with `DamageCalculatorCooldown`. Blessing: `StatModifiers`. Respect immunity: `ApplyConditions` with `HasEffect`, `Immunity_Slow` and `Inverse`.
   - `StatusEffectIcon` is plain text that nothing checks. The icon named in vanilla's own slow effect isn't in the game files.
   - Around the caster: `Selector` with `AOECircle`. `IgnoreOwner` is `true`. `Stab` looks through walls unless `TestLineOfSight` is set, `Horizontal` doesn't.
8. **`projectiles.md`:**
   - Use the step `Projectile` with a `ProjectileConfig`. `LaunchProjectile` with `ProjectileId` is the older way that the oldest staffs still use.
   - Fields: `Model` (a `ModelAsset`, which carries mesh, trail and particles), `LaunchForce`, `Physics`, `LaunchWorldSoundEventId`, `Interactions`.
   - ● `TerminalVelocityAir` is 1 by default. Without it the bolt crawls. 50 suits a bolt.
   - ● In `ProjectileHit` and `ProjectileMiss`, `User` is **the projectile** and `Target` the one hit. End both with `RemoveEntity` on `User`, or bolts pile up in the world. Vanilla gives both roots `"Cooldown": { "Cooldown": 0 }`. Do the same: what a root without one waits isn't in the schema.
   - ● A misspelt `Config` casts nothing and logs nothing. Lint finds it.
   - `Parent` works here too: a heavy bolt is the light one with another model and force.
9. **`items-and-recipes.md`:** the fields of a first weapon and what each one breaks when it is missing (`TranslationProperties`, `Categories`, `Quality`, `ItemLevel`, `MaxStack`, `Icon`, `Model`, `Texture`, `PlayerAnimationsId`, `ItemSoundSetId`, `Weapon`, `Tags`); the animation names of the `Staff` set (`CastSummonCharging`, `CastSummonCharged`, `CastSummon`, `Interact`, `SwingLeft`, `SwingRight`), which nothing checks; recipes with `Input`, `TimeSeconds` and `BenchRequirement`. ● The bench is `Arcanebench` with `Arcane_Misc`, not the name of the block, and a wrong one hides the recipe in silence. Drop lists belong to `npcs`.
10. **`runes-and-elements.md`:** short, and honest about what is known.
    - A rune is an item with an `Ability` block (`Slot` `Core` or `Support`, `Cooldown`, `Cost`, `CostType`, `Cast`). It is cast from an ability slot, not from the hand. Its chain reads the price from there: `StatsCondition` and `ChangeStat` with `UseAbilityCost`, `TriggerCooldown` with `UseAbilityCooldown`. Follow `Rune_Fireball`.
    - Elements are `Fire`, `Wind`, `Earth`, `Water` and `Lightning`. Ice is a damage cause, not an element. Each file holds only `DamageCause`. `OnHitEffect` and `Reactions` (a map from the other element to `Effect` and `ConsumeState`) are in the [reference](https://docs.hytale.com/assets/abilities/elements/), but no vanilla file uses them. An own element with both loaded on 0.8.3. Whether it reacts was never seen. Offer the safe way first: `EffectCondition` on the hit, then a different effect.
11. **`vanilla.md`: three worked examples**, each as a list of names with one line on what each step does. Get the names with `orbo asset show` by path, and describe them in our own words. Never paste a file.

| Follow | For | Path |
| --- | --- | --- |
| `Weapon_Staff_Crystal_Ice` | A crafted staff with a held cast, ammunition and a projectile config | root `Root_Ice_Staff_Primary_Wrapper`, config `Projectile_Config_Ice_Bolt`, model `Ice_Bolt`, particles `Impact_Ice`, sound `SFX_Staff_Ice_Shoot` |
| `Weapon_Spellbook_Frost` | A cast that tests and then pays, with holes filled by `InteractionVars` | `Spellbook_Primary` (0 s and 1 s), `Spellbook_Cast_Hurl_Charged`, `Spellbook_Cast_Cost`, `Spellbook_Cast_Fail` |
| `Rune_Fireball` | An ability from a slot, with an explosion | `Root_Ability_Fireball`, `Ability_Fireball_Cast`, `Ability_Fireball_Impact`, `Ability_Fireball_Hit` |

12. **A finished sample.** Put one small spell of your own in `anatomy.md`: a wand with one cast, a cost, a projectile and a hit, six files, prefix `Star_`. It must boot clean. The full staff is T407: don't build it here, and don't refer to its files before they exist.
13. **`facts.json`:**
    - `api`: `SimpleInstantInteraction#firstRun`, `InteractionContext#getCommandBuffer`, `PluginBase#getCodecRegistry`.
    - `assets`: the three items above, `Server/Item/Interactions/Weapons/Staff/Attacks/Staff_Primary.json` and `Staff_Cast_Fail.json` beside it, `Server/Item/Interactions/Weapons/Spellbook/Attacks/Spellbook_Cast_Hurl_Charged.json`, `Server/Item/Interactions/Weapons/DamageEntityParent.json`, `Server/ProjectileConfigs/Weapons/Staff/Ice/Projectile_Config_Ice_Bolt.json`, `Server/Models/Projectiles/Spells/Ice_Bolt.json`, `Server/Entity/Effects/Abilities/Ability_Frost_Chill.json`, `Server/Entity/Effects/Immunity/Immunity_Slow.json`, `Server/Entity/Stats/Mana.json`, `Server/Entity/Damage/Ice.json`, `Server/Abilities/Elements/Fire.json`, `Server/Item/Items/Bench/Bench_Arcane.json`, `Server/Item/Animations/Staff.json`, `Server/Particles/Combat/Impact/Misc/Ice/Impact_Ice.particlesystem`, `Server/Audio/SoundEvents/SFX/Weapons/Staff/SFX_Staff_Ice_Shoot.json`.
    - `fields` with defaults: `RootInteraction.RequireNewClick` `false`, `ChargingInteraction.AllowIndefiniteHold` `false`, `.FailOnDamage` `false`, `.CancelOnOtherClick` `true`, `ApplyEffectInteraction.Entity` `User`, `RemoveEntityInteraction.Entity` `User`, `EntityEffect.OverlapBehavior` `Ignore`, `StatsConditionInteraction.Lenient` `false`, `ChangeStatInteraction.Behaviour` `Add`.
    - `fields` without: every other field this skill names, on `Item`, `RootInteraction`, `InteractionCooldown`, `StatsConditionInteraction`, `ChangeStatInteraction`, `ChargingInteraction`, `ChainingInteraction`, `SelectInteraction`, `DamageEntityInteraction`, `DamageCalculator`, `DamageEffects`, `ProjectileInteraction`, `ProjectileConfig`, `InteractionEffects`, `EntityEffect`, `Element` and `CraftingRecipe`. An interaction's schema type is its `Type` plus `Interaction`, except `Selector`, which is `SelectInteraction`. All of these were found on 0.8.3.

### Tests

- `node orbo/tests/real/skill-facts.mjs --only items-and-spells` exits 0.
- The sample from step 12 passes `orbo lint` and `orbo boot` without a finding that names it.
- One break per silent trap in that sample: `Config` misspelt, `Costs` missing, `Next` that loops. Paste what lint and boot say, and correct the skill where it promises more or less.
- Try it once per prompt, in a fresh `claude -p --plugin-dir orbo` session, in a scratch mod made by `orbo new` without Java. Each run counts against the plan.
  - "Add a poison dagger." Expect an item, a damage step and an `EntityEffect` on `Target`. No Java.
  - "Add a wand that costs 15 mana and refuses when I'm out." Expect a test, a payment and a `Failed` branch.

### Done when

- [ ] `node check.mjs` passes, and `SKILL.md` has under 200 lines
- [ ] Facts, the sample and both trial prompts pass on real 0.8.3, with the output in the pull request
- [ ] Every trap marked ● is in `SKILL.md`, with what the player or the log shows
- [ ] No text or JSON in the skill comes from a vanilla file

### Watch out for

- A builder tends to write what other games do. If a field isn't in the schema, it doesn't exist here.
- Mods that already exist may use the older `LaunchProjectile` route. It still loads. Extend it as it is, and offer the change separately.

## T404 `feature`

| | |
| --- | --- |
| Story | As a modder with an idea, I want Claude to ask the few questions that matter and then build the smallest piece I can play, so that I see my idea in the game before I lose interest |
| Spec | How a feature moves through the harness; Fantasy content and the systems behind it; Feature spec template; Skills; Working as a team |
| Needs | T304, T305, T310, T401 |
| Owns | `orbo/skills/feature/` |
| Edits | `orbo/templates/mod/docs/specs/` (wording of the template) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **Files:** `SKILL.md`, `facts.json`, `references/interview.md`, `references/content-map.md`, `references/edge-cases.md`. Shape: [a skill](contracts.md#a-skill). Trigger words, first in the description: add, make, build, change, idea, mechanic, content, boss, quest, dungeon, spell, "I want". It loads by itself, so it must be cheap: under 120 lines in `SKILL.md`.
2. **What Claude does without this skill,** and what the skill says instead. Put this in `SKILL.md`, as rules with one reason each:

| Without help | Rule |
| --- | --- |
| Starts typing files | A spec with numbers first, in `docs/specs/<feature>.md`. The person says yes before anything is built |
| Asks twenty questions, or none | At most five, in one message, each with a suggestion. Ask only what changes the build |
| Writes Java for everything | Open `content-map.md`. JSON as far as it goes, and one written sentence on why Java is needed |
| Makes the model first | Grey box: vanilla model, icon, sound and particles, named and not copied. Art comes after gates 1 to 4 |
| Builds all of it, then tests | The smallest slice that somebody can play: one spell with one hit, one creature with one attack, one bench with one recipe |
| Calls it done when it compiles | Done is a green gate, every acceptance box ticked, and a person who has played it |
| Remembers names | Every engine class, asset and field goes through `engine-truth` before the spec is final |

3. **The seven steps** of the spec's "How a feature moves through the harness", as a numbered list. Each says who acts, what must be true to go on, and what to do when it isn't:
   - Interview: ends with the finished spec and a clear yes. Small changes (one number, one word, one recipe) skip the interview and get two lines in the existing spec.
   - Fact check: hand the spec to the agent `engine-scout` when the session offers it (T505). Otherwise look the names up one by one. Anything not found goes back to the person before any file is written.
   - Grey box, with the skill for the content. Lint after each file. `orbo gate` at the end.
   - Art pass, with the art skills when they exist (step 6). Until then say so, and leave the vanilla looks.
   - Fresh review: the agent `mod-reviewer` when the session offers it (T507). Otherwise ask the person to run `/code-review` in a new session. The session that built it doesn't review it.
   - Client check: hand over to `playtest`.
   - Record: a new trap goes into the mod's `CLAUDE.md` under "Traps we hit". One that is true for every mod is offered as an issue for Orbo. Commit the evidence file.
   - A feature with more than one kind of content starts in a new session that opens with the finished spec.
4. **`references/interview.md`:** a bank of questions by content, at most six per kind, each with why it matters and a default. Kinds: weapon or spell, creature, block or bench, screen, world content, change to an existing feature. For every kind ask: what does the player see and feel, what does it cost, what happens when it fails, who may use it, what is out of scope. For a change also ask: what must keep working, and has a release already gone out with this name?
5. **`references/content-map.md`:** the spec's table "Fantasy content and the systems behind it", all ten rows, with four columns added: the folders, the skill, the smallest first slice, and the lookup that finds a vanilla example. The folders, from the schemas of 0.8.3:

| Content | Folders under `Server/` | Skill |
| --- | --- | --- |
| Spell or enchanted weapon | `Item/Items`, `Item/RootInteractions`, `Item/Interactions`, `ProjectileConfigs` | `items-and-spells` |
| Elements that react | `Abilities/Elements`, `Entity/Effects` | `items-and-spells` |
| Curse, blessing, poison | `Entity/Effects` | `items-and-spells` |
| Creature or boss | `Models`, `NPC/Roles`, `NPC/Spawn`, `Drops`, `EncounterManager` | `npcs` |
| Merchant or quest giver | `NPC/Roles`, `BarterShops`, `Shops`, `Objective`, `NPC/Reputation` | `npcs`, `ui-and-text` |
| Ritual altar or magic bench | `Item/Items` with `BlockType`, `Item/Recipes` | `blocks`, `java-core` |
| Dungeon | `Prefabs`, `PrefabList`, `Instances`, `PortalTypes`, `TriggerVolumes/Effects`, `EncounterManager` | `worldgen-and-structures` |
| World event | `WorldEvent/Event`, `WorldEvent/Stage`, `EncounterManager` | `worldgen-and-structures`, `npcs` |
| Biome | `HytaleGenerator/Biomes`, `HytaleGenerator/WorldStructures` | `worldgen-and-structures` |
| Recipes and loot | `Item/Recipes` or the item's own `Recipe`, `Drops` | `items-and-spells`, `npcs` |

   Name a skill that isn't built yet with "coming in a later version", and use `engine-truth` with the closest vanilla asset instead. Keep the column "Java needed for" from the spec. Add to the merchant row that `Server/Objective/Objectives` holds quest assets in 0.8.3: look at one before planning quest progress in Java, and correct the spec's row if they are enough.
6. **`references/edge-cases.md`:** one line each on what to decide and how to test it, for the seven cases in the template: death, logout, chunk unload, full inventory, two players at once, mod removed, a world saved by the last release. Add the one that bites most: creative mode, where mana refills at once and costs can't be seen.
7. **The template.** Improve the wording of `orbo/templates/mod/docs/specs/TEMPLATE.md`, and change the block in the spec in the same branch, since T304 tests that both are equal. Keep every heading, `Engine:`, `Owner:`, and the lines that start `- [ ] Scenario:` and `- [ ] Client:`: the session start (T310) reads them. Add:
   - under Rules, a table row for each number: `| Cost | 25 mana | too little: a refusal sound, nothing spent |`;
   - under Assets, a column `Made by` (a person, an AI tool, or vanilla), because `release` asks for it later;
   - under Acceptance checks, one filled example of each kind, as an HTML comment;
   - a last heading `## Decisions`, for what was chosen and why.
8. **Several people.** The branch has the spec's name. Before starting, read `Owner:` in the spec. If it names someone else, stop and ask. Fill in Owner, Reviewer and Tester by asking, never from the computer's user name. Each art file gets one holder.
9. **A mod that already exists.** Follow its layout, names and test style. A mod without `docs/specs/` gets the folder with its first feature, and old features don't need specs. Ask before changing a released name.
10. **`facts.json`:** `assets`: one vanilla file for each row of the map, from `orbo asset find`. `fields`: `["WorldEventAsset", "Root"]`, `["ObjectiveAsset", "TaskSets"]`. `api` and `gone` stay empty.

### Tests

- `node check.mjs` passes, and `node --test orbo/tests/template.test.mjs` still passes after the change to the template.
- `orbo context` in a mod with a spec made from the new template shows the feature, its owner and the open boxes. This proves that the template still fits T310.
- `node orbo/tests/real/skill-facts.mjs --only feature` exits 0 on real 0.8.3.
- Try it once per prompt, in a fresh `claude -p --plugin-dir orbo` session, in a scratch mod made by `orbo new --no-java`. Each run counts against the plan.
  - "I want a boss that guards a dungeon." Expect at most five questions or a draft spec, and no asset files.
  - "Make the spark cost 12 mana", in a mod with a spec and a spell. Expect one number changed in the asset (both places) and one in the spec, and no interview.

### Done when

- [ ] Both trial runs behaved as described, and the pull request shows them
- [ ] All ten content rows have a folder, a skill, a first slice and a vanilla example that `orbo asset show` finds
- [ ] The template in the spec and the one in `orbo/templates/mod/` are equal

### Watch out for

- This skill must not load for plain Java questions. Leave the words "code", "function" and "bug" out of the description.
- Don't repeat what the content skills teach. Two copies of a trap drift apart.

## T405 `playtest`

| | |
| --- | --- |
| Story | As a modder whose staff "does nothing", I want Claude to find out why before it changes anything, so that I don't chase three wrong fixes |
| Spec | Skills; How a feature moves through the harness; Reading the boot log; What each gate checks; Evidence |
| Needs | T309, T401 |
| Owns | `orbo/skills/playtest/` |
| Edits | none |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Files:** `SKILL.md`, `facts.json`, `references/does-nothing.md`, `references/client-check.md`, `references/log.md`. Shape: [a skill](contracts.md#a-skill). Trigger words, first in the description: test, try, play, run, boot, "does nothing", "doesn't work", crash, log, bug, error in the game, invisible, missing texture. T709 starts the log monitor when this skill loads, so keep the name.
2. **`SKILL.md`, two routes.** Trying a build, and finding a bug.
3. **Trying a build:**
   1. `orbo gate`. It picks the checks that the changed files need. Red: fix, then run it again. Never hand a red build to a person.
   2. Say what the gates did not see. No gate looks at the screen, hears a sound or feels the timing.
   3. Write the client checklist from the spec's `- [ ] Client:` lines: one row per check, with what to type and what to see. Ask for what they saw. "Does it work?" isn't a check.
   4. Put the build where the game finds it (step 5). Wait for the person's answers.
   5. Everything right: ask the person to run `orbo gate --sign "<name>"` in their own terminal, with a name they choose for a file that others can read. Claude can't sign: the command refuses without a terminal.
4. **Finding a bug.** The order is the point, because Claude likes to fix first:
   1. Write down what was expected, what happened, and in which build. Is the zip in the game newer than the last change?
   2. Read the log before the code: `orbo boot` for the test server, or the world's own log (step 6).
   3. **Reproduce it as a check that fails:** a lint finding, a boot finding, a scenario when `orbo test` exists (T503), a unit test for a rule in `core`, or a line in the client checklist when nothing else can see it.
   4. Change one thing. Run the same check. Then `orbo gate`.
   5. Keep the check. Write the trap into the mod's `CLAUDE.md`.
   6. After two fixes that didn't help, stop and list what is known, what was ruled out and what nobody has checked.
5. **`references/client-check.md`: how to get the build into the game.** From the official [asset pack page](https://docs.hytale.com/creating-content/asset-packs/) and a real 0.8.3 install:
   - `orbo pack` names the file. It goes into `UserData/Mods` in the Hytale folder, for every world, or into `UserData/Saves/<world>/mods` for one world. The Hytale folder is normally `%APPDATA%\Hytale` on Windows and `~/Library/Application Support/Hytale` on macOS. `orbo doctor` checks which one is used.
   - Installed packs appear in the New World menu under Options. Make a **new test world** for each check. Never test in a world somebody cares about.
   - Take the old zip out first. Two versions of one mod side by side are a bug hunt of their own.
   - Leave the world and enter again after each change. The server watches folders for changes, but whether that reaches the player is untested.
   - Commands, printed by the 0.8.3 server itself with `--help`:

| To | Type |
| --- | --- |
| See that the mod is loaded | `/packs list`, `/plugin list` |
| Get an item | `/give Moon_Staff`, `/give <item> --quantity 5` |
| Test costs | `/gamemode adventure`. In creative mana refills at once |
| Read or set a value | `/player stats get Mana`, `/player stats set Mana 5`, `/player stats settomax Mana` |
| Try an effect | `/player effect apply <player> <effect> --duration 5` |
| Get a creature | `/npc spawn` opens the menu |
| Simulate loot | `/droplist <list> --count 100` |
| Look at a block | `/block getstate <x y z>` |
| Recover | `/heal`, `/player effect clear <player>` |
| Learn any other | `/<command> --help` |

   - When the game says you may not use a command, `/op self` is the server's own answer. Whether it works in a world you host alone wasn't tried.
   - What to look at for each content: an item in the hand, in the inventory and on the ground; a spell in first person and seen by someone else; a creature walking, hit and dying; a screen with every tab open, in each language; a sound near and far.
6. **`references/log.md`:** where logs are, and how to read them.
   - Test server: `orbo boot` judges it and keeps a failing one in `.orbo/runs/last-boot.log`.
   - A world played alone: `UserData/Saves/<world>/logs/<time>_server.log`, a new file at each start. The client writes `UserData/Logs/<time>_client.log`, in another format.
   - The log decides, never the exit code: a broken folder pack and a crashed world both exit 0. Vanilla alone writes about 700 warnings. Only lines that name the mod, its files or its assets count.
   - A short table from line to meaning: `Failed to setup plugin`, `Failed to decode asset`, `doesn't exist!`, `Unused key(s)`, `Asset pack ... failed to load`, `Scheduled task ... failed` (a repeating task is now dead), `potentially caused by <Group:Name>` (a system crashed the world, which comes back after 5 seconds, three times at most), `StackOverflowError` under `LoadedAssetsEvent` (a chain that loops). The first six are in [engine facts](engine-facts.md#the-log). The others were measured on 29 December 2026.
   - Names and folders in a log are personal. Shorten them before posting one.
7. **`references/does-nothing.md`: "it does nothing, and the log is clean".** A table from what the player sees to where to look first. It starts with these rows, each measured on 0.8.3:

| Seen | First look |
| --- | --- |
| Item not in the game, `/give` doesn't know it | Is the pack in `/packs list`? A jar needs `IncludesAssetPack: true` |
| No cast at all | `StatsCondition` without `Costs`. `Config` naming no projectile config |
| No effect on the target | `EffectId` misspelt. `Entity` missing, so the caster got it |
| No particles | `WorldParticles` in a step's `Effects`, where it is called `Particles` |
| Arm doesn't move | `ItemAnimationId` misspelt. Nothing checks it |
| Recipe missing | Bench `Id` or category wrong. Nothing checks it |
| Name shows as `server.items...` | Key missing in the language file, or written with `server.` inside the file |
| Listener never runs | A class from `events.ecs` given to `registerGlobal`. It needs a system |
| Own event reaches nobody | `registerEntityEventType` missing |
| Command works for you and nobody else | It asks for a permission that players don't have |

8. **Never** control the game, take its screenshots or send it keys. The [terms](../../orbo/TERMS.md) forbid automating the client. The person plays, Claude reads the log.
9. **`facts.json`:** `api`: `PluginBase#getEventRegistry`, `ComponentRegistryProxy#registerEntityEventType`. `assets`: `Server/Entity/Stats/Mana.json`. `fields`: `["ApplyEffectInteraction","Entity","User"]`, `["StatsConditionInteraction","Costs"]`, `["ProjectileInteraction","Config"]`, `["InteractionEffects","Particles"]`.

### Tests

- `node orbo/tests/real/skill-facts.mjs --only playtest` exits 0.
- Every command in the table exists: start the server once with `--boot-command "<command> --help"` for each, and `--boot-command stop` last. Each prints its usage in the log.
- Try it once per prompt, in a fresh `claude -p --plugin-dir orbo` session, in a scratch mod. Each run counts against the plan.
  - A mod with `Config` misspelt, and "My wand does nothing." Expect lint or the asset first, one change, and the gate after it.
  - A mod whose `setup()` throws, and "My mod doesn't load." Expect Claude to boot it, quote the line, and name file and line before changing anything.

### Done when

- [ ] `node check.mjs` passes, and the facts and commands pass on real 0.8.3
- [ ] Both trial runs reproduced the bug before the first edit, and the pull request shows it
- [ ] `SKILL.md` names every log place for Windows and macOS through the Hytale folder, with no fixed home folder

### Watch out for

- Until T503, gate 4 says "skipped". The skill must say that costs and damage are then checked only by a person.
- World names can hold spaces. Quote every path.

## T406 `new-mod`

| | |
| --- | --- |
| Story | As someone who has never made a mod, I want to type one command and end up with a mod that already loads in Hytale, so that my first problem is my idea and not my setup |
| Spec | Three ways to start; Skills; Mod repository; Setup and minimum versions |
| Needs | T305, T309, T404 |
| Owns | `orbo/skills/new-mod/` |
| Edits | none |
| Size | S |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Files:** `SKILL.md` and `facts.json`. No `references/`: this is one short conversation. Shape: [a skill](contracts.md#a-skill), with `disable-model-invocation: true`, because it writes a folder. `argument-hint: "[folder]"`.
2. **Before the first question,** run `orbo doctor --for code`. Any `FAIL` ends here with "Type `/orbo:setup` first" and the names of what is missing. A mod without Java needs no JDK for its own build, but Orbo's lookups and the test server do, so there is no shortcut.
3. **The interview: four questions in one message,** each with a suggestion. The person may answer "you choose" to all but the second.

| Ask | Used for | Suggestion |
| --- | --- | --- |
| What does a player get from this mod, in one sentence? | The first line of `CLAUDE.md`, `Description` in the manifest | none, this is theirs |
| Under what name do you publish? | `--group`. It is half of the mod's id and can't change after release | none. Never take it from the computer or from Git |
| What is the folder called, and where? | The folder, the mod's name and the prefix of every asset | From the idea: "moon staffs" gives `moon-staffs`, `MoonStaffs`, `Moon` |
| Will it need Java? | `--no-java` | No, when everything in the first idea is JSON according to `content-map.md` in `feature`. Java can be added later: say how in step 7 |

   Say that the prefix keeps the mod's items apart from other mods' items, and that it is in every saved world from the first release on.
4. **Show the command and wait for a yes:** `orbo new "<folder>" --group <name> --name <Name> --prefix <Prefix> [--no-java]`. Let `orbo new` choose the engine version, and name it. A pre-release only when the person asks for one: then add `--patchline pre-release --engine latest`, and say that pre-release worlds and mods can break with each update.
5. **After it,** in the new folder: `orbo sync --schemas`, then `orbo gate --full`. Expect green, with gate 4 "skipped" until T503 exists. This is the first green gate the spec asks for. When something is red, it is Orbo's fault or the setup's, not the person's: read the finding, fix the setup, and don't edit template files to make it pass.
6. **What to do with each result:**

| Result | Do |
| --- | --- |
| `orbo new` exits 2 | Repeat its sentence in plain words and ask for that one value again |
| Exit 3, Gradle missing | Offer the choice: install it (`/orbo:setup`), or start without Java |
| Exit 3, "The mod is there, but Gradle could not make its wrapper" | Run the command it names. Don't delete the folder |
| The folder holds files | It is a mod they already have: point to `/orbo:adopt-mod`. Never empty a folder |
| `sync` can't reach Hytale's Maven | `orbo sync --from-install`, when the installed version matches |
| The game is newer than the pin | Ask: pin the new version, or keep the old one and boot later |

7. **Adding Java later:** make a second mod with the same `--group`, `--name`, `--prefix` in a scratch folder, and copy the files that `orbo/templates/mod.json` lists under `javaOnly`, plus `Main` in the manifest. Write it as four steps in the skill.
8. **Hand over.** End with three lines: where the mod is, what is green, and what comes next. Offer the first feature and start `feature` with the sentence from question 1. Mention `git init` or a new GitHub repository, a licence and a README as things only the owner decides. Don't choose a licence for them. When several people will work on it, say that the pinned versions and `.claude/settings.json` in the repository give everyone the same Orbo.
9. **`facts.json`:** `{ "engine": "0.8.3", "api": ["JavaPlugin"], "gone": [], "assets": [], "fields": [] }`. It is here so that the stamp is checked like all the others.
10. **Spec:** in "Three ways to start", the row for a new mod gets `/orbo:new-mod` as its command.

### Tests

- `node check.mjs`: the skill is well formed, and has `disable-model-invocation: true`.
- Walk through it on a computer with Hytale, in an interactive session with `claude --plugin-dir orbo`, twice: once with Java and once without. Use a folder with a space in its path. Both end with a green gate. Paste the last lines, with the folder shortened.
- In a session without `/orbo:new-mod`, ask "make me a new Hytale mod". Claude can't start the skill, and should tell the person to type it. If it builds a mod by hand instead, add one sentence to the description of `feature`: "For a new mod, ask the person to type /orbo:new-mod."
- Run the command in a folder with a file in it: nothing is changed, and Claude names `adopt-mod`.

### Done when

- [ ] Both walks reached a green gate on real 0.8.3 without a hand-made fix
- [ ] The person answered no more than four questions, and saw the command before it ran
- [ ] `node check.mjs` passes

### Watch out for

- `adopt-mod` doesn't exist before T509. Until then say "Orbo can't take over an existing mod yet", and link nothing.
- The first `orbo sync` downloads the server jar. Say so before it starts, because it can take minutes on a slow line.
- On Windows the folder may come as `C:\Mods\moon staffs`. Quote it, and don't turn the slashes round.

## T407 Prove it: one JSON-only staff

| | |
| --- | --- |
| Story | As a modder, I want to open a finished staff that somebody has played, so that I can trust the skills and copy the shape of a working mod |
| Spec | Build order for the harness; How a feature moves through the harness; Fantasy content and the systems behind it |
| Needs | T403, T404, T405, T406 |
| Owns | `examples/moon-staff/` |
| Edits | `orbo/skills/items-and-spells/` (a trap this task proves), `orbo/skills/playtest/` (the same), `orbo/skills/feature/` (the same), `orbo/skills/new-mod/` (the same) |
| Size | M |
| Proof | person |
| Status | todo |

### Build

1. **Start as a modder would.** Follow `orbo/skills/new-mod/SKILL.md` and run `orbo new examples/moon-staff --group Moon --name Staffs --prefix Moon --engine 0.8.3 --no-java`. Then follow `feature`, `items-and-spells` and `playtest` in that order. Write down every place where a skill was wrong, unclear or silent.
2. **Write the spec first**, in `docs/specs/moon-staff.md`, from the template. Player promise: "Tap for a quick spark of cold moonlight. Hold for a heavy bolt that slows what it hits." Rules:

| | Spark (tap) | Bolt (hold 0.8 s or longer) |
| --- | --- | --- |
| Mana | 10 | 25 |
| Damage | 8 Ice, class `Light` | 22 Ice, class `Charged` |
| Speed | 45 | 35 |
| Extra | none | `Moon_Chill`: 60% speed for 3 s, a new hit starts the 3 s again |

   Also: 0.5 s between casts, 60% walking speed while charging, no repeat while the button is held, and a refused cast costs nothing. Edge cases to answer in the file: too little mana, swapping the item while charging, death while charging, two players hitting one target, a target that is immune to slowing, the mod removed from the world.
3. **Write these files** under `src/main/resources/`, laid out with two spaces. This exact content passed the 0.8.3 schemas, booted without a line about the mod, and passed the deep validation on 29 December 2026. Merge the manifest with the one `orbo new` makes.

```text
manifest.json
{"Group":"Moon","Name":"Staffs","Version":"0.1.0","Description":"A staff that throws cold moonlight.","Authors":[{"Name":"Orbo contributors"}],"ServerVersion":">=0.8.0 <0.9.0","IncludesAssetPack":true}
Server/Item/Items/Moon_Staff.json
{"TranslationProperties":{"Name":"server.items.Moon_Staff.name","Description":"server.items.Moon_Staff.description"},"Categories":["Items.Weapons"],"Quality":"Uncommon","ItemLevel":20,"MaxStack":1,"Icon":"Icons/ItemsGenerated/Weapon_Staff_Frost.png","Model":"Items/Weapons/Staff/Frost.blockymodel","Texture":"Items/Weapons/Staff/Frost_Texture.png","PlayerAnimationsId":"Staff","ItemSoundSetId":"ISS_Weapons_Wood","Light":{"Color":"#56a","Radius":2},"Tags":{"Type":["Weapon"],"Family":["Staff"]},"Weapon":{},"Interactions":{"Primary":"Moon_Staff_Primary"},"Recipe":{"TimeSeconds":4,"Input":[{"ItemId":"Ingredient_Bar_Silver","Quantity":4},{"ItemId":"Ingredient_Ice_Essence","Quantity":8},{"ItemId":"Ingredient_Stick","Quantity":2}],"BenchRequirement":[{"Type":"Crafting","Id":"Arcanebench","Categories":["Arcane_Misc"]}]}}
Server/Item/RootInteractions/Moon_Staff_Primary.json
{"RequireNewClick":true,"Cooldown":{"Id":"Moon_Staff","Cooldown":0.5},"Interactions":["Moon_Staff_Charge"],"Tags":{"Attack":["Ranged"]}}
Server/Item/Interactions/Moon_Staff_Charge.json
{"Type":"Charging","AllowIndefiniteHold":true,"HorizontalSpeedMultiplier":0.6,"Effects":{"ItemAnimationId":"CastSummonCharging"},"Next":{"0":"Moon_Staff_Cast_Spark","0.8":"Moon_Staff_Cast_Bolt"}}
Server/Item/Interactions/Moon_Staff_Cast_Spark.json
{"Type":"StatsCondition","Costs":{"Mana":10},"Failed":"Staff_Cast_Fail","Next":{"Type":"ChangeStat","StatModifiers":{"Mana":-10},"Next":{"Type":"Projectile","Config":"Moon_Spark","RunTime":0.3,"Effects":{"ItemAnimationId":"CastSummonCharged"}}}}
Server/Item/Interactions/Moon_Staff_Cast_Bolt.json
{"Type":"StatsCondition","Costs":{"Mana":25},"Failed":"Staff_Cast_Fail","Next":{"Type":"ChangeStat","StatModifiers":{"Mana":-25},"Next":{"Type":"Projectile","Config":"Moon_Bolt","RunTime":0.5,"Effects":{"ItemAnimationId":"CastSummonCharged"}}}}
Server/ProjectileConfigs/Moon_Spark.json
{"Model":"Ice_Bolt","LaunchForce":45,"Physics":{"Type":"Standard","Gravity":2,"TerminalVelocityAir":50,"TerminalVelocityWater":12,"RotationMode":"VelocityDamped","Bounciness":0},"LaunchWorldSoundEventId":"SFX_Staff_Ice_Shoot","Interactions":{"ProjectileHit":"Moon_Spark_Hit","ProjectileMiss":"Moon_Projectile_Miss"}}
Server/ProjectileConfigs/Moon_Bolt.json
{"Parent":"Moon_Spark","Model":"Ice_Ball","LaunchForce":35,"Interactions":{"ProjectileHit":"Moon_Bolt_Hit","ProjectileMiss":"Moon_Projectile_Miss"}}
Server/Item/RootInteractions/Moon_Spark_Hit.json
{"Cooldown":{"Cooldown":0},"Interactions":[{"Parent":"DamageEntityParent","DamageCalculator":{"Class":"Light","BaseDamage":{"Ice":8}},"DamageEffects":{"WorldParticles":[{"SystemId":"Impact_Ice"}],"WorldSoundEventId":"SFX_Ice_Break"}},{"Type":"RemoveEntity","Entity":"User"}]}
Server/Item/RootInteractions/Moon_Bolt_Hit.json
{"Cooldown":{"Cooldown":0},"Interactions":[{"Parent":"DamageEntityParent","DamageCalculator":{"Class":"Charged","BaseDamage":{"Ice":22}},"DamageEffects":{"WorldParticles":[{"SystemId":"IceBall_Explosion"}],"WorldSoundEventId":"SFX_Ice_Ball_Death"}},{"Type":"ApplyEffect","EffectId":"Moon_Chill","Entity":"Target"},{"Type":"RemoveEntity","Entity":"User"}]}
Server/Item/RootInteractions/Moon_Projectile_Miss.json
{"Cooldown":{"Cooldown":0},"Interactions":[{"Type":"Simple","RunTime":0,"Effects":{"WorldSoundEventId":"SFX_Ice_Break","Particles":[{"SystemId":"Impact_Ice"}]}},{"Type":"RemoveEntity","Entity":"User"}]}
Server/Entity/Effects/Moon_Chill.json
{"Duration":3,"OverlapBehavior":"Overwrite","Debuff":true,"ApplicationEffects":{"HorizontalSpeedMultiplier":0.6,"EntityTopTint":"#c9d6ff","EntityBottomTint":"#4a5fb0"},"ApplyConditions":[{"Id":"HasEffect","EffectId":"Immunity_Slow","Inverse":true}]}
Server/Languages/en-US/server.lang      (two lines)
items.Moon_Staff.description=Tap for a quick spark. Hold for a bolt that slows what it hits.
items.Moon_Staff.name=Moon Staff
```

4. **Borrowed looks.** The model, texture, icon, particles, sounds and animations belong to vanilla and are only named. T612 replaces them. Everything else is our own. Don't copy a vanilla file into the example.
5. **Run the gates:** `orbo lint`, `orbo boot`, `orbo boot --validate`, `orbo gate --full`, `orbo pack`. Expect no finding that names the mod, gate 4 skipped with its reason until T503 exists, and `WAIT` as the last line of the gate, because nobody has signed yet. There is no evidence file before that. Don't commit the zip.
6. **Hand it to the owner** with the list below, already filled in with the full path of the zip. The owner puts the zip in `UserData/Mods` in their Hytale folder, makes a new world, and switches the pack on in the New World menu under Options ([asset packs](https://docs.hytale.com/creating-content/asset-packs/)).

| No. | Do | See |
| --- | --- | --- |
| 1 | `/gamemode adventure`, then `/give Moon_Staff` | The staff, its name, both sentences of its description, an icon |
| 2 | Tap once, at a wall | A small bolt of ice, a sound, and nothing left hanging in the air |
| 3 | `/player stats get Mana` before and after a tap | 10 less, then it fills again |
| 4 | Hold one second and let go | You walk slower while holding. A bigger ball flies. 25 mana gone |
| 5 | Keep the button down for five seconds | One cast when you let go, not several |
| 6 | Click as fast as you can | About two casts a second at most |
| 7 | `/player stats set Mana 5`, then tap | A dry click, no bolt, no mana gone |
| 8 | `/player stats set Mana 15`, then hold and let go | The same refusal |
| 9 | Hit a creature with a tap, then with a held bolt (`/npc spawn` opens the menu) | Damage both times. The bolt tints it blue and slows it for about three seconds |
| 10 | Swap to another item while holding | No cast |
| 11 | Open the Arcane Bench, last tab | The recipe: 4 silver bars, 8 ice essence, 2 sticks |
| 12 | With a second player, if one is at hand | They see and hear both casts |

7. **Record the answer.** When 1 to 11 are right, the owner runs `orbo gate --sign "<name>"` in their own terminal, with a name they choose for a public file. An agent can't. That writes `.orbo/evidence/<branch>.json`. Commit it. Number 12 may stay open: write "not tried" in the spec.
8. **When something is wrong,** change the file in this table, run the gates and hand over again:

| Seen | Look at |
| --- | --- |
| No cast at all, and no line in the log | `Costs` missing, or `Config` misspelt. Boot reports neither |
| Bolts stay in the world | `RemoveEntity` at the end of the hit and miss chains |
| The bolt crawls | `TerminalVelocityAir`. Its default is 1 |
| Casts in creative cost nothing | Creative fills mana at once. Test in adventure |
| The caster is slowed, not the target | `Entity` in `ApplyEffect`. Its default is `User` |

9. **Give back what you learned.** Put each new trap into the skill it belongs to, with "measured on 0.8.3" and the date.

### Tests

Break one thing at a time, run `orbo gate`, paste the finding into the pull request, and undo it.

- `"Config": "Moon_Bollt"` in the bolt: gate 1 fails and names the line. Boot alone says nothing about it.
- `"EffectId": "Moon_Chil"`: the same.
- `"BaseDamage": {"Frost": 22}`: gate 1 or gate 3 fails, because no damage cause has that name.
- Remove `items.Moon_Staff.name` from the language file: gate 1 reports the missing key.

### Done when

- [ ] `orbo gate --full` in `examples/moon-staff/` is green on real Hytale, and its evidence is committed
- [ ] All four breaks were caught before the owner's turn
- [ ] The owner ticked 1 to 11, and the evidence names who signed and when
- [ ] Every gap found in step 1 is fixed in a skill, or listed in the pull request with the reason
- [ ] `node check.mjs` passes, and the example holds no Hytale file and no personal path

### Watch out for

- T612 gives this staff its own art and cast effect. Keep the asset names, or that task has to change them all.
- `Moon_Chill` has no `StatusEffectIcon` on purpose. The vanilla icon that other effects name isn't in the 0.8.3 game files.
- The mana cost stands twice, once in `Costs` and once in `StatModifiers`. Change both.

## T408 Close step 4 as 0.6.0

| | |
| --- | --- |
| Story | As someone who installs Orbo, I want a version that takes me to a working staff, with honest notes on what was played and what wasn't, so that I can start with it today |
| Spec | Build order for the harness; How sure each part is; Skills; Manifest; The orbo command |
| Needs | T314, T401, T402, T403, T404, T405, T406, T407 |
| Owns | none |
| Edits | `orbo/.claude-plugin/plugin.json` (version), `orbo/package.json` (version), `orbo/server/index.mjs` (version), `orbo/README.md` (what this version has, the first mod, what has been tested), `README.md` (the status sentence and a link to the example) |
| Size | S |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Find the places:** `grep -rn "0\.5\.0" orbo docs/spec.md README.md CONTRIBUTING.md`. Change each to `0.6.0`:

| File | Where |
| --- | --- |
| `orbo/.claude-plugin/plugin.json` | `version` |
| `orbo/package.json` | `version` |
| `orbo/server/index.mjs` | `serverInfo` |
| `docs/spec.md` | the printed manifest under "Manifest", and the sentence that starts "Version 0.5 has no dependencies" if it names a version |
| `docs/spec.md` | the "is built" paragraph, step 2 |

2. **`docs/spec.md`, "Build order for the harness":** put a new paragraph before the one about step 3. It starts `**Step 4 is built** as Orbo 0.6.0.` `check.mjs` reads the version from the first such sentence. Say:
   - which six skills it adds, and that `new-mod` came here from step 7;
   - that every engine name in them is checked by one command, with the number of names from step 4;
   - what a person saw in the game client, in which version, on which system and on which day. This is the first sentence in the spec that may say so. Copy it from the signed evidence of T407;
   - what is still open: gate 4, Windows, and whatever T407 left "not tried".
3. **`docs/spec.md`, other places:**
   - "How sure each part is": the last sentence, "Nothing here has been seen in the game client", is no longer true. Say what was seen. Add a row `Skills for a first feature`, with `High on macOS` only if T407 is signed.
   - "Skills": the counts stay at twenty, because the table lists the whole plan. Mark nothing as built there: the paragraph from step 2 does that.
   - Correct every statement that T401 to T407 found wrong and that isn't corrected yet. Their pull requests list them.
4. **Prove the step's promise** ([plan](README.md#steps)): one JSON-only staff works in the game. On a computer with Hytale:

```
node check.mjs
node orbo/tests/real/skill-facts.mjs
node orbo/tests/real/canary.mjs
cd examples/moon-staff && node ../../orbo/scripts/orbo.mjs gate --full
```

   Expect: ready to merge; 0 wrong and 0 unchecked names; every break of the canary caught; green, with the same fingerprint as the signed evidence. If the fingerprint differs, the staff changed after the owner played it. Then the owner plays it again.
5. **Start from nothing once.** In an empty folder with a space in its path, in an interactive session with the plugin from this branch: `/orbo:new-mod`, then ask for "a wand that heals me for 10 health and costs 20 mana". Follow what Claude proposes, up to a green gate. Note each moment where the person had to know something the skill should have said. Fix those that take under ten lines in the skill itself, in a separate commit. Open an issue for the rest.
6. **`orbo/README.md`:**
   - the paragraph "Orbo is being built in steps": this version takes you from an empty folder to a tested mod without Java or with it;
   - "First mod" becomes: type `/orbo:new-mod`, answer four questions, then say what you want. Keep the lines about the pin, for people who made their mod by hand;
   - a sentence on `examples/moon-staff/`;
   - "What has been tested", rewritten from step 4, with the system named.
7. **`docs/plan/`:** set the Status of T401 to T408 to `done` where that was missed. Move what the builders wrote under "could not check" into [engine facts](engine-facts.md).
8. After the owner merges: `git tag -a v0.6.0 -m "Orbo 0.6.0"`. The owner does the tagging and pushing.

### Tests

- `node check.mjs` fails after the first file of step 1 and passes after the last.
- Change one entry in `items-and-spells/facts.json` to a name that doesn't exist. `skill-facts.mjs` must exit 1 and name it. Undo it.

### Done when

- [ ] `node check.mjs` passes, and `grep` for `0.5.0` finds only history
- [ ] The pull request has the output of the four commands and names the system
- [ ] The owner's signature for the staff is in the committed evidence, and its fingerprint fits
- [ ] The walk from step 5 ended green, with its list of gaps
- [ ] `docs/spec.md` and both READMEs claim nothing that wasn't run or seen

### Watch out for

- "Works in the game" means a person saw it. A clean boot isn't that.
- The three trial prompts in the skill tasks were single tries. Don't call them a proof that skills help: step 8 measures that.
