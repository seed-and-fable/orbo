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
| `ServerVersion` range doesn't match | no effect of its own: one `WARN`, one `SEVERE`, and the plugin still loads | |

Without `--boot-command stop`, a broken **folder** pack boots and keeps running. So the exit code is a hint, and the log is the answer.

## The log

- An entry starts with `[2026/12/29 18:10:09   WARN] [Source] message`. Levels seen: `INFO`, `WARN`, `SEVERE`. The level is padded on the left.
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
- Comment keys allowed everywhere: `$Title`, `$Comment`, `$Author`, `$TODO`, `$Position` and other names that start with `$`.

| Extra keyword | Says |
| --- | --- |
| `hytale.path`, `hytale.extension` | Which folder and file ending the type uses |
| `hytale.inheritsProperty`, `hytale.mergesProperties` | How `Parent` fills in missing values |
| `hytaleParent.type` | Which type `Parent` must name |
| `hytaleAssetRef` | This string names another asset of that type. 89 types |
| `hytaleCommonAsset` | This string is a path under `Common/`. Holds `requiredRoots`, `requiredExtension`, `isUIAsset` |
| `hytaleSchemaTypeField` | Which property (usually `Type`) picks the variant, its allowed values and its default |
| `hytaleCosmeticAsset`, `hytaleCustomAssetRef` | References into other registries |

- **Vanilla against its own schemas:** 24,938 files, 134 with at least one mismatch, in 4.4 seconds. The mismatches repeat in about 30 forms, for example an unknown `Type` in `BiomeAsset`, and `InteractionConfig.Priorities.Secondary` not being an object in `Item`.
- **A simple validator is too slow.** Trying every `anyOf` branch in full ran for over three minutes without finishing. Remembering the answer for each pair of schema node and data object brought it to 4.4 seconds. Collect error text only for a branch already known to fail.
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
- `HytaleServer.get().shutdownServer()` ends the run with exit code 0.

## Manifest

Fields: `Group`, `Name`, `Version`, `Description`, `Authors`, `Website`, `Main`, `ServerVersion`, `Dependencies`, `OptionalDependencies`, `LoadBefore`, `SubPlugins`, `DisabledByDefault`, `IncludesAssetPack`. The mod's id is `Group:Name`. A plugin jar needs `IncludesAssetPack: true` for its `Server/` and `Common/` folders to load. The line `items.X.name=...` in `Server/Languages/en-US/server.lang` has the key `server.items.X.name`.

## What a run leaves behind

The working folder gains `config.json`, `permissions.json`, `bans.json`, `logs/`, `mods/`, `telemetry/`, `universe/` and `.cache/`. The server sends start and stop telemetry to Hytale. Neither `--disable-sentry` nor `"Modules": {"TelemetryModule": {"Enabled": false}}` in `config.json` stopped it.

## Still unknown

- Anything on Windows.
- What happens to a saved item or block whose name is gone.
- Whether a test plugin can cast a spell or spend mana without a player.
- Whether one plugin can use another's classes when it lists it under `Dependencies`.
- How long a server takes to stop when a plugin blocks its world thread.
