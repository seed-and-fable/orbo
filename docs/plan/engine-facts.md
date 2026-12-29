# Engine facts, measured on 0.8.3

Everything here was run on real Hytale 0.8.3 (release) on macOS with Java 25.0.1, on 29 December 2026, unless a line says otherwise. Nothing was decompiled. Windows is untested.

Build against these facts. If you find one that is wrong, correct it here in the same branch as your change, and say how you measured it.

## Server options that exist

`--assets <path>`, `--mods <path>`, `--bare`, `--auth-mode offline`, `--disable-sentry`, `--bind 127.0.0.1:0`, `--boot-command <command>` (repeatable), `--validate-assets`, `--shutdown-after-validate`, `--validate-prefabs`, `--validate-world-gen`, `--verify-worlds`, `--generate-asset-schema <folder>`, `--generate-config-schema <folder>`, `--ignore-broken-mods`, `--universe <path>`, `--world-gen <path>`, `--migrate-worlds`, `--disable-file-watcher`, `--early-plugins <path>`, `--log <spec>`, `--event-debug`, `--allow-op`, `--backup`, `--recovery-mode`, `--singleplayer`, `--transport` (default QUICHE), `--version`, `--help`.

`--generate-schema` does **not** exist. The option parser stops with exit code 1.

## Exit codes seen

| Run | Exit | Time |
| --- | --- | --- |
| Healthy plugin with assets, full boot, stopped by the plugin | 0 | 9 s |
| `setup()` throws | 9 | 3 s |
| `start()` throws | 9 | 7 s |
| `setup()` throws, with `--ignore-broken-mods` | 0 | 7 s |
| Content-only pack in a **jar** without `Main` | 9 | 2 s |
| Broken assets in a **zip** or a plugin **jar**, full boot | 6 | 8 s |
| Broken assets in a **folder**, full boot | **0** | 8 s |
| Broken assets, `--bare --validate-assets --shutdown-after-validate` | 6 | 7 s |
| Healthy mod, the same deep validation | 0 | 54 s |
| Vanilla alone, the same deep validation | 0 | 49 s |
| `--generate-asset-schema` without `Assets.zip` | 7 | 3 s |
| Content-only jar without `Main`, or a jar without `Group` | 9 | 2 s |
| A mod listed under `Dependencies` is missing | 6 | |
| A mod listed under `OptionalDependencies` is missing | 0, and no message | |
| `--generate-asset-schema` with an empty or broken `Assets.zip` | 7 | |
| `--generate-asset-schema` with a small made-up pack as `Assets.zip` | 6 | |
| Stopped with `SIGTERM` | 143 | under 1 s |
| `ServerVersion` range doesn't match | no effect of its own: one `WARN`, one `SEVERE`, and the plugin still loads | |

Without `--boot-command stop`, a broken **folder** pack boots and keeps running. So the exit code is a hint, and the log is the answer.

**Exit 0 and ready, and still broken:**

- Assets of a jar without `IncludesAssetPack: true` are ignored, and nothing is logged about it.
- A manifest that can't be read: the mod is skipped, with one `SEVERE` and one `WARN`. A bare `0.8.3` as `ServerVersion` counts as such.
- A crash in an event handler or in a scheduled task.
- A wrong NPC role or encounter action: `[NPC|P] FAIL: <path>: ...`.
- Interactions that call each other in a circle: `StackOverflowError` under `Failed to dispatch event LoadedAssetsEvent`. The later steps of loading are skipped. Vanilla has no such circle.
- An asset that replaces a vanilla one and names itself as `Parent` removes the vanilla one too. In one trial the server then didn't start at all.

A crash in a world's tick logs `Exception in thread ... potentially caused by <id>:`. The world loads again after 5 seconds, up to three times, and the exit code is 0 when the server is then stopped.

## What the server never mentions

Each was tried in a trial mod that booted clean. Only lint or a person can find these.

- Everything the client draws or plays: models, animations, textures and `.ui` files that are broken, too large or cut off. Also a particle, trail or effect on a model part that doesn't exist (`TargetNodeName`).
- Names in fields that the schemas don't mark: `WorldStructure` in an instance, `InstanceId` in a portal type, a block name in a prefab, `Path` in a prefab list, a component in `BlockEntity`, a state in `ChangeState`, an element in `Reactions`. All but the state were also tried with `--validate-assets --validate-prefabs --validate-world-gen`.
- Some names that the schemas do mark: `Interaction`, `EntityEffect`, `ItemDropList`, `ItemCategory`, an `Item` in a recipe or drop list, `ProjectileId`, `DefaultBiome`, and `Next` of an objective stage.
- Two files with the same asset name: one of them is loaded. Vanilla has 127 such pairs.
- `Effects.WorldParticles` in an interaction isn't a field. It gives only `Unused key(s)`, and vanilla makes this mistake too.
- `SoundEvent.getAssetMap().getIndex("unknown")` returns -2147483648. Playing it, or spawning an unknown particle system, throws nothing and logs nothing.
- An event that isn't registered, when Java sends it. Also a class from `...events.ecs` given to `registerGlobal`: it compiles without a warning and is never called. It needs a system.
- A spawn marker with an unknown role, a barter shop with an unknown item, and a missing `NameTranslationKey`.

`Unused key(s) in '<id>' ... Effects.0.Type` from `AssetStore|TriggerEffectAsset` comes for vanilla's own files too. It is noise.

## The log

- An entry starts with `[2026/12/29 18:10:09   WARN] [Source] message`. Levels seen: `INFO`, `WARN`, `SEVERE`. The level is padded on the left.
- `INFO` and `WARN` go to standard output, `SEVERE` to standard error. The number of spaces before `[Source]` varies.
- The reason in the `Shutting down...` line can go on in the next line, as with exit code 6.
- `Shutting down...` and `Hytale Server Booted!` can come in either order when `--boot-command stop` is used.
- `--bare` prints no `INFO` lines, so such a log can't prove that a mod was loaded. It works together with `--bind`.
- Colour codes wrap the line: `ESC[33m` for `WARN`, `ESC[31m` for `SEVERE`, `ESC[m` at the end. Strip `/\x1b\[[0-9;]*m/g` first.
- Later lines without that prefix belong to the entry above: stack traces, `Id:`, `Path:`, `Key:`, `Results:`.
- `System.out` from a plugin appears as `INFO` from source `SOUT`, and `System.err` as `SEVERE` from `SERR`.
- Vanilla alone logs about 700 `WARN` and `SEVERE` entries, mostly from `NPC|P` and `BlockSetModule|P`, including 14 `SEVERE` lines from `SERR` that say `Reallocate`.

| Wording | Example |
| --- | --- |
| Plugin found | `[PluginManager] - Group:Name from path file.jar` |
| Pack found | `[AssetModule\|P] Loaded pack: Group:Name from file.jar` |
| Plugin enabled | `[PluginManager] Enabled plugin Group:Name` |
| Ready | `[HytaleServer] Hytale Server Booted! [Multiplayer, Fresh Universe] took 5sec 986ms 445us 208ns` |
| Stopping | `[HytaleServer] Shutting down... 6  '<reason key>'` |
| Stopped | `[HytaleServer] Shutdown completed!` |
| Crash in `setup()` | `[Name\|P] Failed to setup plugin Group:Name`, then a stack trace |
| Crash in `start()` | `[Name\|P] Failed to start Group:Name`, then a stack trace |
| Plugin can't load | `[PluginManager] Failed to load plugin <full path>`, then a stack trace |
| Bad value | `[AssetStore\|Item] Failed to decode asset: My_Item, <path>:`, then the reader position and `Failed to decode 'MaxStack'` |
| Bad reference | `Failed to decode asset: ...` or `Failed to validate asset: ...`, then `Key: Interactions`, `Results:` and `FAIL: Asset 'No_Such_Root' of type ...RootInteraction doesn't exist!` |
| Missing file | the same heading, then `FAIL: Common Asset 'Icons/ItemsGenerated/Nope.png' doesn't exist!` |
| Missing text | `WARN ... Failed to validate asset!`, then `WARNING: [LOC] Key 'server.items.X.name' does not exist in server.lang!` |
| Missing parent | `Failed to find parent 'X' for asset: My_Item,  <path>` |
| Unknown key | `WARN ... Unused key(s) in 'My_Item' file <path>: NotAKey` |
| Badly formed name | `WARN ... Asset key 'My_item' for file '<path>' has incorrect format! Expected: 'My_Item'` |
| The mod's assets failed | `WARN [AssetRegistryLoader] Asset pack Group:Name failed to load` |
| Wrong version range | `WARN [PluginManager] Plugin 'Group:Name' targets server version range '>=0.5.3 <0.6.0' which does not match the running server version '0.8.3'.` |

## Schemas

- `--generate-asset-schema <folder>` writes `<folder>/Schema/*.json` (131 files) and `<folder>/.vscode/settings.json`, 20 MB in all, in about 6 seconds. It needs `--assets`.
- `settings.json` holds `json.schemas`: 129 entries such as `{"fileMatch": ["/Server/Item/Items/*.json", "/Server/Item/Items/**/*.json"], "url": "./Schema/Item.json"}`. Particle files use their own extensions.
- `common.json` (12 MB) and `other.json` (7 MB) hold shared definitions. `$ref` looks like `common.json#/definitions/Module`.
- Standard keywords used: `type`, `anyOf`, `oneOf`, `allOf`, `properties`, `additionalProperties`, `required`, `$ref`, `items`, `const`, `enum`, `if`/`then`/`else`, `pattern`, `minimum`, `maximum`, `exclusiveMinimum`, `minItems`, `maxItems`, `uniqueItems`, `minLength`, `propertyNames`, `default`. A schema can also be `true` or `false`.
- Also used: `not`, `maxLength`, `prefixItems`, `exclusiveMaximum`.
- Comment keys allowed everywhere: `$Title`, `$Comment`, `$Author`, `$TODO`, `$Position`, `$FloatingFunctionNodes`, `$Groups`, `$WorkspaceID`, `$NodeId`, `$NodeEditorMetadata`, and in some places `$Label`. Any other name with `$` is an unknown key.

| Extra keyword | Says |
| --- | --- |
| `hytale.path`, `hytale.extension` | Which folder and file ending the type uses |
| `hytale.inheritsProperty`, `hytale.mergesProperties` | How `Parent` fills in missing values |
| `hytaleParent.type` | Which type `Parent` must name |
| `hytaleAssetRef` | This string names another asset of that type. 89 types |
| `hytaleCommonAsset` | This string is a path under `Common/`. Holds `requiredRoots`, `requiredExtension`, `isUIAsset` |
| `hytaleSchemaTypeField` | Which property (usually `Type`) picks the variant, its allowed values and its default |
| `hytaleCosmeticAsset`, `hytaleCustomAssetRef` | References into other registries |

- **Vanilla against its own schemas:** 25,006 files, 131 of them with a mismatch, 509 mismatches in all. 218 are unknown keys. The other 291 are places where the server accepts what its schema refuses. T205 lists them.
- **Stricter than JSON:** the server refuses `5.0` where a whole number is wanted, and a byte order mark at the start of a file. **Looser than the schemas:** it accepts colours with eight digits.
- Asset names ignore case. Paths under `Common/` don't.
- Defaults worth knowing: `PortalType.AllowedEntryCount` counts entries **per player**, is 1, and 0 means no limit. `BeaconNPCSpawn.MaxSpawnedNPCs` is 1. `HitInterruptEnabled` is a parameter of a template and no default in a schema.
- **A simple validator is too slow.** Trying every `anyOf` branch in full ran for over three minutes without finishing. Remembering the answer for each pair of schema node and data object brought it to 4.4 seconds, and splitting "does it fit" from "say why" to 1.3. Collect error text only for a branch already known to fail.
- `--generate-config-schema <folder>` writes the schemas for server, world and plugin config files.

## Java that compiled and ran

- A plugin class extends `com.hypixel.hytale.server.core.plugin.JavaPlugin` and has a constructor that takes `JavaPluginInit`. `setup()`, `start()` and `shutdown()` are protected.
- `EntityEventSystem.handle(int, ArchetypeChunk, Store, CommandBuffer, Event)` and `getQuery()` as printed in the spec.
- `import com.hypixel.hytale.component.system.*` clashes with `java.lang.System`. Import the classes one by one.
- `getEventRegistry().registerGlobal(AllWorldsLoadedEvent.class, e -> ...)` runs before the `Booted!` line. `Universe.get().getDefaultWorld()` is ready there, and its name is `default`.
- `getTaskRegistry().schedule(task, 2, TimeUnit.SECONDS, world)` runs the task on the thread `WorldThread - default`.
- `Item.getAssetMap().getAsset("Name")` returns `null` for an unknown item.
- `NPCPlugin.get().spawnNPC(store, "Sheep", null, new Vector3d(0, 120, 0), new Rotation3f())` returns a pair whose first value is the entity's `Ref`. `Vector3d` comes from `org.joml`.
- `store.invoke(ref, event)` reaches a registered system at once. With an unregistered event it does nothing and logs nothing.
- Registering a system late, on the world thread, worked.
- Reading a component from another thread throws `IllegalStateException: Assert not in thread!`.
- `HytaleServer.get().shutdownServer()` ends the run with exit code 0. While a plugin blocks the world thread, it never finishes: the server still ran 75 seconds later. A task on that thread that only sleeps was interrupted by `--boot-command stop`, with exit 0.
- A repeating task that throws once never runs again.
- `.join()` on a chunk load, on the world's own thread, hangs the server until it is killed. `setBlock` with an unknown block throws and still leaves a broken block.
- `spawnNPC` with an unknown role returns `null`.
- A codec writes a version only with `.versioned()`. It drops unknown keys without a word, and throws on data from a newer version.
- One plugin can use another's classes when it lists it under `Dependencies`. It worked once without that line too, but then nothing promises the order.
- `World#stopIndividualWorld` without arguments is gone. The one that takes a map is still there.

## Without a player

A plugin can test a mod with creatures. No player and no bot is needed. T501 has the details.

- A spawned creature can hold an item, cast it, charge it, spend mana, hit, use a block and get an effect.
- **A cost counts twice.** A `ChangeStat` of -25 takes 50 from a creature, and -75 takes 150. Damage, effects and projectiles count once.
- A `StatsCondition` with `Costs` only looks. It spends nothing.
- Creatures need a chunk that ticks, and vanish after about 8 seconds unless chunk unloading is off.

## Art and sound

- **Refused particles:** a missing `Particle`, `Texture` or `Animation`, an empty `Animation`, a key above 100, empty `Spawners`. One refused spawner takes down every system, model, effect and interaction that names it. **Accepted:** 900 particles, 300 groups.
- `LifeSpan` is a number in a particle system, and `{ "Min", "Max" }` in a spawner and in an entry of `Spawners`. An attractor's `DampingMultiplier` is a vector. The wrong shape fails to decode.
- **Refused sounds:** a file that isn't Ogg Vorbis, looping where the field forbids it or the other way round, and the wrong number of channels. Fields that play in the world need mono. The sounds of dragging and dropping an item (`Audio/ItemSounds`) need **stereo**.
- `RandomSettings.MinPitch` above 0 is refused. A mod's sound event may name vanilla's `.ogg` files, so it adds nothing to the download.
- Vanilla's own art: at most 239 nodes in a model, 24 % of models with a stretch outside 0.7 to 1.3, 3 textures that break the size rules, and all 4,547 item icons 64 by 64.
- Vanilla's prefab lists always say `"RootDirectory": "Asset"`, 242 times.
- Language files: the first of two equal keys wins, `\n` and `\t` are the only escapes, and vanilla's text beats a mod's for the same key. 813 of 1,355 `%keys` in vanilla screens start with `client.` and aren't in `Assets.zip`.

## Saved worlds

- A saved block or item whose name is gone isn't deleted. It stays under its old name, can't be used, and works again when the name comes back. The log warns about blocks and says nothing about items.
- `Server/Item/Block/Migrations/11.json` renamed a placed block. It didn't rename the same block in another state, or the item in a chest. `9001.json` did nothing. Only `DirectMigrations` was tried.
- **Privacy:** with the default storage, a saved world holds the computer's network name, in `LOG` and in every `.sst` file. Don't commit one before T512 has settled this.

## Claude Code

Tried with version 2.1.347.

- `claude plugin validate --strict` accepts made-up keys in a skill, and agents with `hooks` or `mcpServers`, which Claude Code then ignores.
- `claude plugin eval` runs the plugin's hooks in its trials. The game, `~/.orbo` and the workspace's `CLAUDE.md` aren't there.
- A skill with `paths` loads only while Claude works on a matching file.
- `.claude/settings.json` in a repository doesn't install a plugin. Each person trusts the folder and then runs `claude plugin install orbo@seed-and-fable --scope project`.
- `SessionStart` also comes with the source `fork`.
- From its documentation, not tried: monitors run only in interactive sessions and until the session ends. An unknown key in `monitors.json` stops the whole plugin from loading.

## Manifest

Fields: `Group`, `Name`, `Version`, `Description`, `Authors`, `Website`, `Main`, `ServerVersion`, `Dependencies`, `OptionalDependencies`, `LoadBefore`, `SubPlugins`, `DisabledByDefault`, `IncludesAssetPack`. The mod's id is `Group:Name`. A plugin jar needs `IncludesAssetPack: true` for its `Server/` and `Common/` folders to load. The line `items.X.name=...` in `Server/Languages/en-US/server.lang` has the key `server.items.X.name`.

## What a run leaves behind

A world played alone has its own server log, in `UserData/Saves/<world>/logs/<time>_server.log` inside the Hytale folder.

The server ignores a closed standard input, and keeps running after the process named in `--client-pid` has ended.

The working folder gains `config.json`, `permissions.json`, `bans.json`, `logs/`, `mods/`, `telemetry/`, `universe/` and `.cache/`. The server sends start and stop telemetry to Hytale. Neither `--disable-sentry` nor `"Modules": {"TelemetryModule": {"Enabled": false}}` in `config.json` stopped it.

## Still unknown

- Anything on Windows.
- Whether a component that a mod saves on a creature survives. The control run failed too, so that test proved nothing.
- What a world does when a whole mod is removed.
- Whether the other chunk storage keeps the computer's name out of a saved world.
- Whether `Runtime.halt` ends a server whose world thread is blocked.
- Gradle 9's exact output. It wasn't installed, so T307 and T314 are written from its documentation.
- How many blocks a particle frame covers in the client.
