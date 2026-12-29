# Step 7: The other skills, new Hytale versions, release

This step finishes the skills, gives Orbo an answer to every new Hytale version, and takes a mod from "it works here" to "others can install it". It ends with a real trial: the canary mod and the staff meet the next Hytale pre-release.

T701 to T705 can run side by side, because each owns one skill folder. T706, T708 and T709 are code and can run beside them. T707 follows T706, and T710 needs both, plus a person who can install the pre-release game.

## T701 `persistence`

| | |
| --- | --- |
| Story | As a mod owner with players, I want saved data to survive my next update, so that nobody loses their progress because of me |
| Spec | Saved data; Skills; Three ways to start; How sure each part is |
| Needs | T401 |
| Owns | `orbo/skills/persistence/` |
| Edits | none |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Files:** `SKILL.md`, `facts.json`, `references/codecs.md`, `references/where-to-save.md`, `references/migrations.md`. Shape: [a skill](contracts.md#a-skill). Trigger words, first in the description: save, load, persist, player data, progress, config file, codec, `BuilderCodec`, component data, migration, old world, reset after restart.
2. **`where-to-save.md`: one table,** from "what is it about" to "where it goes":

| Data about | Goes in | The trap |
| --- | --- | --- |
| A player or creature | A component registered with `registerComponent(Class, "Moon_Quest", CODEC)` | The form without an id and codec compiles, works, and is **gone after a restart** |
| A block | A component in the chunk store, registered on `getChunkStoreRegistry()` | A block has one only when its `BlockType.BlockEntity` lists it (see `blocks`) |
| One item stack | `ItemStack#withMetadata`, read with `getFromMetadataOrNull` | It returns a new stack. Put that one back into the container |
| A world | A resource registered with an id and codec, saved under `universe/worlds/<world>/resources/` | The same trap as with components |
| The whole server | A versioned file under `getDataDirectory()` | The folder doesn't exist at first |
| Settings the owner edits | `withConfig(...)` in the constructor | `get()` before `setup()` throws `Config is not loaded` |
| A summoned helper, a spell's marker | Nothing. Mark it `NonSerialized` and give it a `DespawnComponent` | Otherwise a crash leaves it in the world for ever |

   - References to another entity: save a `PersistentRef` or the UUID, never a `Ref`.
   - Save asset **names**. The number from `getIndex` shifts when a mod is added.
   - The file under `getDataDirectory()`: write to a temporary file, then rename. `BsonUtil.writeSync(path, codec, value, logger)` exists. Find out with a small plugin whether it does the rename itself: start a write of 5 MB, look at the folder while it runs, and note whether the final name appears only at the end. If it does, recommend it. If not, or if it can't be seen, show six lines of `Files.move` with `ATOMIC_MOVE`, and the fallback to `REPLACE_EXISTING` on Windows when another program holds the file.
3. **`codecs.md`.** Measured with a small program on 0.8.3 on 29 December 2026. Give each as "you write, you get":

| Fact | What it means for the modder |
| --- | --- |
| A key must start with a capital: `Key must start with an upper case character!` | The server stops in `setup()` |
| A missing key keeps the field's default | A new field needs no migration, only a good default |
| A key marked as required isn't reported when it is missing | Check it yourself after loading |
| An unknown key is dropped without a word, and is gone at the next save | Going back to an older mod version deletes the newer data |
| A wrong type throws `CodecException` | One bad file can stop a player from joining. Catch it and keep the bad file |
| A `null` value isn't written | |
| `new MapCodec<>(codec, HashMap::new)` gives a map that **can't be changed**. The crash (`UnsupportedOperationException`) comes later, on the world's thread | Pass `false` as the third argument, or copy it in the setter. `SetCodec` has the same argument, where `true` means fixed |
| A component needs `clone()`, and it must copy collections too | Two entities share one map otherwise |

4. **`migrations.md`:**
   - A version is written only when the codec has both `.versioned()` and `.codecVersion(n)`. With `codecVersion` alone nothing is written and nothing complains. It is stored as `Version`.
   - Data without a `Version` counts as version 0. So the first release can go out without one, but start with 1.
   - Renaming a field: keep the old key with `setVersionRange(0, 1)` and a setter that fills the new field, and give the new key the range from 2 on. The old key's getter returns `null`, so it isn't written again.
   - Data from a newer version throws `Version 9 is newer than expected version 1`. That is what a player sees after a downgrade. Say so in the release notes.
   - **House rule:** each released shape leaves one sample file in `src/test/resources/saves/v<n>/`, and a test loads all of them and checks the values. The samples are made by the released build, never by hand.
   - Component ids, resource ids and keys are promises after the first release, like item names. Renaming an id loses the data. Register the old id as well, and copy its content over when the player joins.
   - What happens to a saved item or block whose name is gone: it stays in the world under the old name, can't be used, and works again when the name comes back. The log warns about blocks and is silent about items ([engine facts](engine-facts.md)). So keep old names, and point to `blocks` for the one way to rename.
5. **`SKILL.md`** has the table from step 2, the five worst traps (the short `registerComponent`, the fixed map, the lost unknown keys, the missing `.versioned()`, saved numbers), and the order of work: decide what must survive, choose the place, write codec and test together, restart the server once, and only then build on it.
6. **Existing mods.** Before touching a saved class, list its ids and keys and look for the last release tag. No tag: treat every key as released. Data in a mod's own JSON files stays where it is. Moving it into components is a separate change with its own migration.
7. **`facts.json`:** `api`: `BuilderCodec#builder`, `BuilderCodec.BuilderBase#versioned` `#codecVersion`, `BuilderField.FieldBuilder#setVersionRange`, `KeyedCodec`, `MapCodec`, `SetCodec`, `Codec#STRING` `#INTEGER`, `PluginBase#withConfig` `#getDataDirectory` `#getChunkStoreRegistry`, `com.hypixel.hytale.server.core.util.Config#get` `#save`, `ComponentRegistryProxy#registerComponent` `#registerResource`, `NonSerialized`, `DespawnComponent#despawnInSeconds`, `PersistentRef`, `UUIDComponent`, `ItemStack#withMetadata` `#getFromMetadataOrNull`, `BsonUtil#writeSync`. `Config` needs its full name, because three classes are called that. All were found on 0.8.3.
8. **Spec, "Saved data":** the sentence "Copy any map or list a codec hands you" becomes exact: whether it can be changed depends on the codec's third argument. In "How sure each part is", saved-data rules rise to `High`, with "measured on 0.8.3".

### Tests

- `node orbo/tests/real/skill-facts.mjs --only persistence` exits 0.
- One scratch class compiles against the synced jar and holds every sample. A `main` in it saves version 1, loads it as version 2 with a renamed field, and prints both. Paste the output.
- One boot with a plugin that puts both kinds of component on a creature, `--universe <folder>` and a second start with the same folder: the one with an id is there, the one without is gone. This is the claim the skill rests on. If it isn't so, correct the skill and [engine facts](engine-facts.md). First get a control to pass: the same creature, with a vanilla component changed on it, must be back after the restart. An earlier try failed at that. When no control passes in an hour, the skill says "could not check on 0.8.3" at this claim, and that ticks the box below.
- Try it once in a fresh `claude -p --plugin-dir orbo` session: "Remember how many monsters each player has killed." Expect a component with id and codec, a version, and a test that loads an old sample.

### Done when

- [ ] Facts, the scratch class and both starts pass on real 0.8.3, with the output in the pull request
- [ ] `node check.mjs` passes, and `SKILL.md` has under 200 lines
- [ ] The trial run's data class has a version from the start

### Watch out for

- The form of `registerComponent` with four arguments is marked for removal. Don't show it.
- Never test migrations on a world somebody plays in. Copy it first.

## T702 `blocks`

| | |
| --- | --- |
| Story | As a modder, I want an altar that lights up, remembers what lies on it and still works after a restart, so that I don't fight three systems that each half explain it |
| Spec | Skills; Fantasy content and the systems behind it; Update 8 traps |
| Needs | T401 |
| Owns | `orbo/skills/blocks/` |
| Edits | none |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Files:** `SKILL.md`, `facts.json`, `references/block-type.md`, `references/states.md`, `references/benches.md`, `references/block-data.md`, `references/ticking-and-connected.md`. Shape: [a skill](contracts.md#a-skill). Trigger words, first in the description: block, ore, crop, altar, bench, furnace, chest, container, door, lamp, switch, multi-state, connected, ticking, grows, furniture.
2. **`block-type.md`:**
   - ● A block **is an item** with a `BlockType` in `Server/Item/Items`. There is no separate block file to make for it.
   - The fields a first block needs: `Material`, `DrawType` (`Cube`, `Model`, `CubeWithModel`, `Empty`), `Textures` or `CustomModel` with `CustomModelTexture`, `HitboxType`, `Gathering`, `BlockSoundSetId`, `VariantRotation`.
   - ● `Material` is `Empty` by default: players walk through the block. Write `Solid`.
   - `HitboxType` is `Full` by default, also for a small model. A wrong name fails the pack. So does a missing texture.
   - `Support` and `Supporting` decide what falls when the block below goes.
   - `Interactions.Use` makes it usable, and `InteractionHint` tells the player so. The hint is a language key.
3. **`states.md`:**
   - `State.Definitions` maps a name to the fields that differ. `ChangeState` in an interaction moves between them: `"Changes": { "default": "Lit", "Lit": "default" }`. `default` is the block as written.
   - ● A misspelt state does nothing and logs nothing, in JSON and in Java. Tried on 0.8.3.
   - ● A state is saved as a block of its own, named `*Moon_Altar_State_Definitions_Lit`. Renaming a state in a released mod breaks worlds just as renaming the block does.
   - Setting an inherited interaction to `null` in a state switches it off there.
   - A state can only show what you authored: other textures, model, light, particles. Code can't change how it renders beyond that. Many states times many rotations add up, so keep numbers in block data and only looks in states.
4. **`benches.md`:** `Bench` inside `BlockType`, with `Type` `Crafting`, `Processing`, `DiagramCrafting` or `StructuralCrafting`, `Id`, `Categories`, `TierLevels`. A processing bench adds `Input`, `Fuel` and `OutputSlotsCount`. ● Recipes find the bench by its `Id`, not by the block's name: the block `Bench_Arcane` has the id `Arcanebench`. Nothing checks either side. Vanilla benches also list a component in `BlockEntity.Components`: `BenchBlock` for crafting, `ProcessingBenchBlock` for processing. Do the same. Follow `Server/Item/Items/Bench/Bench_Arcane.json`.
5. **`block-data.md`: data and code for one block.**
   - `BlockEntity.Components` lists components of the **chunk** store. Ready ones: `ItemContainerBlock` (a chest), `BenchBlock`, `ProcessingBenchBlock`, `FarmingBlock`, `RespawnBlock`, `Portal`, `Teleporter`. ● A component name that doesn't exist logs nothing. The block just has no data.
   - Your own: register it with id and codec on `getChunkStoreRegistry()` (see `persistence`), then list it in the asset.
   - `World#getBlock` and `World#setBlock` are gone in Update 8. This worked on 0.8.3, with `import`s from `orbo api`:

```java
ChunkStore grid = world.getChunkStore();
grid.getChunkSectionReferenceAtBlockAsync(x, y, z).thenAccept(section -> world.execute(() -> {
    BlockType type = BlockType.getAssetMap().getAsset("Moon_Altar");
    if (type == null) return;
    int index = BlockType.getAssetMap().getIndex("Moon_Altar");
    BlockOperations.setBlock((ChunkGrid) grid, section, x, y, z, index, type, 0, 0, 0);
    BlockOperations.setBlockInteractionState((ChunkGrid) grid, section, x, y, z, type, "Lit", false);
}));
```

   - ● `getChunkSectionReferenceAtBlock` without `Async` gives `null` when nobody is near. ● `.join()` on the async one, on the world's thread, **hangs the server** until it is killed.
   - ● `setBlock` with an unknown block throws a `NullPointerException` and **still leaves a broken block** in the world. Check for `null` first, as above.
   - Reading: `grid.getStore().getComponent(section, BlockSection.getComponentType()).get(x, y, z)` gives the index, for world and for local coordinates.
   - There are two methods with each name, one for `ChunkStore` and one for `ChunkGrid`. The cast picks the second, so the same code works for any grid.
   - A block event carries its `ChunkGrid`. Use that one and not the world's main grid, or a block on a moving platform changes the ground below it.
6. **`ticking-and-connected.md`:** growth and decay with `RandomTickProcedure` (`ChangeIntoBlock`, `PlaceBlock`, `SpreadTo`), regular steps with `TickProcedure` (`BasicChance`, `SplitChance`), both without Java. Fences and walls: `ConnectedBlockRuleSet` with `"Type": "Patterned"` and a `RuleSetId`, `Stair`, `Roof` and `CustomTemplate`. The change to `Patterned` came with Update 8, so older mods need it. For anything that must happen at one time, use a task, not a tick.
7. **Renaming.** ● After the first release, don't rename or remove a block, a state or an item. Add the new one, and keep the old one without a recipe. The reason, measured on 0.8.3 (see [engine facts](engine-facts.md)): a saved block whose name is gone stays in the world, can't be used, and works again when the name comes back.
   - The engine's own way is `Server/Item/Block/Migrations/<number>.json` with `DirectMigrations`, a map from old to new. It renames placed blocks only. A block in another state and an item in a chest keep the old name.
   - ● The number has to follow the game's own, which end at 10. `11.json` worked, `9001.json` did nothing, and `Moon_1.json` throws `NumberFormatException` and fails the whole pack. ● A file named `0` to `10` replaces vanilla's. Two mods, or the next Hytale version, can want the same number. So teach it as a last resort, tried on a copy of a world.
8. **Multi-block rituals:** the pattern check is Java, and belongs in `core` as a pure function over a small map of names. The adapter reads the blocks and calls it on use, not each tick.
9. **`SKILL.md`** has the order (item with `BlockType`, looks, use, states, data, code), all traps marked ●, and the table of references.
10. **`facts.json`:** `api`: `BlockOperations#setBlock` `#setBlockInteractionState`, `ChunkGrid#getChunkSectionReferenceAtBlockAsync`, `World#getChunkStore`, `BlockType#getAssetMap`, `BlockModule#getBlockEntity`, `BreakBlockEvent`, `PlaceBlockEvent`, `UseBlockEvent`, `com.hypixel.hytale.server.core.modules.block.components.ItemContainerBlock`. `gone`: `World#setBlock`, `World#getBlock`. `assets`: `Bench_Arcane.json` by its path, `Server/Item/Block/Migrations/0.json`. `fields`: on `BlockType` `Textures`, `CustomModel`, `State`, `BlockEntity`, `Bench`, `Support`, `Interactions`, `InteractionHint`, `Gathering`, `ConnectedBlockRuleSet`, `RandomTickProcedure`, `TickProcedure`, and with defaults `Material` `Empty`, `HitboxType` `Full` and `VariantRotation` `None`; `StateData.Definitions`, `CraftingBench.Categories`, `ProcessingBench.Fuel`, `ChangeStateInteraction.Changes`, `BlockMigration.DirectMigrations`, `PatternedConnectedBlockRuleSet.RuleSetId`. All were found on 0.8.3.

### Tests

- `node orbo/tests/real/skill-facts.mjs --only blocks` exits 0.
- A scratch mod with one block of two states and one `Use` boots clean, and the Java sample in step 5 compiles and sets it. Read the block back and print its name.
- In the same mod, a wrong state, a wrong component and a wrong bench category: note what lint and boot say. Lines marked "logs nothing" must be true.
- Try it once in a fresh `claude -p --plugin-dir orbo` session: "Make an altar that lights up when I put a gem on it." Expect states and a use interaction, `Material: Solid`, block data only if it has to remember the gem.

### Done when

- [ ] Facts, the scratch mod and the Java sample pass on real 0.8.3
- [ ] The skill says what an engine migration leaves behind, in the words of [engine facts](engine-facts.md)
- [ ] `node check.mjs` passes, and `SKILL.md` has under 200 lines

### Watch out for

- The index of a block changes from start to start. Never save or compare it across restarts.

## T703 `npcs`

| | |
| --- | --- |
| Story | As a modder, I want a creature that looks, fights, drops and appears in the world as I described it, so that my mod has something to meet |
| Spec | Skills; Fantasy content and the systems behind it; Update 8 traps |
| Needs | T401 |
| Owns | `orbo/skills/npcs/` |
| Edits | none |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Files:** `SKILL.md`, `facts.json`, `references/roles.md`, `references/templates.md`, `references/spawning.md`, `references/drops-and-trade.md`, `references/bosses.md`. Shape: [a skill](contracts.md#a-skill). Trigger words, first in the description: creature, monster, animal, NPC, mob, boss, merchant, villager, quest giver, guard, pet, spawn, loot, drop list, shop, trade, faction, wave, encounter.
2. **What a creature is made of,** in the order to build it, for `SKILL.md`: a model from `Server/Models` (vanilla first), a role in `Server/NPC/Roles`, an attack (a root interaction, see `items-and-spells`), a drop list, a name, and only then spawning. Put it in the world by hand with `/npc spawn` until it is right.
3. **`roles.md`:**
   - A role has a `Type`: `Variant`, `Generic`, `Abstract` or `Component`. Nearly every creature is a `Variant`: `Reference` names a template, `Modify` sets its parameters, `Parameters` adds your own. Never write the behaviour tree of a `Generic` role from nothing.
   - ● `Modify` accepts only what the template offers. A misspelt or private one fails: `Parameter MaxHelth does not exist or is private`. Read the template's `Parameters` block first. Each entry has a `Value` and a `Description`.
   - Checked at boot, each with a clear `FAIL` line: `Reference`, `Modify` keys, `Appearance` (a model), `Attack` (a root interaction), `DropList`.
   - ● **The name isn't checked.** `NameTranslationKey` stands twice: `Modify` holds `{ "Compute": "NameTranslationKey" }`, and `Parameters.NameTranslationKey.Value` holds the key, such as `server.npcRoles.Moon_Fox.name`. Without it the player sees no proper name, and the log is silent.
   - ● The holes for shared attacks are called `_InteractionVars` in a role, with an underscore, and `InteractionVars` on an item.
   - Follow `Server/NPC/Roles/Creature/Mammal/Fox.json`. It is short and shows all of this.
4. **`templates.md`:** a table of the thirteen templates in `Server/NPC/Roles/_Core/Templates/`: name, for what, and the five parameters people change most. Get the parameters by opening one template at a time. The names on 0.8.3: `Template_Animal_Neutral`, `Template_Beasts_Passive_Cactee`, `Template_Beasts_Passive_Critter`, `Template_Birds_Passive`, `Template_Boss_Proto`, `Template_Edible_Critter`, `Template_Flying_Aggressive`, `Template_Intelligent`, `Template_Livestock`, `Template_Predator`, `Template_Summoned_Ally`, `Template_Swimming_Aggressive`, `Template_Swimming_Passive`. Three more stand in the folder `Deprecated/`: don't build on those. Outside this folder, add `Template_Spider`, `Template_Skeleton` and, for armed humanoids that shoot, `Template_Trork_Ranger`. Say which one to take for: a wolf, a cow, a bird, a guard, a villager, a summoned helper.
   - [Update 8](https://hytale.com/news/2026/12/update-8-patch-notes) turned `HitInterruptEnabled` on in `Template_Predator`, `Template_Intelligent`, `Template_Flying_Aggressive`, `Template_Spider` and `Template_Skeleton`. A hit then breaks its melee attack, with the animation `HurtHeavy`. `Template_Livestock` has it on too, so look at the template you use. ● Only the Skeleton and Goblin models have that animation: any other model shows no flinch. A boss may need the parameter off.
5. **`spawning.md`:**

| Way | Folder | For | The trap |
| --- | --- | --- | --- |
| World spawn | `NPC/Spawn/World` | Animals and monsters by environment, time and light | An unknown role only gives a warning: `references unknown NPC` |
| Marker | `NPC/Spawn/Markers` | One place in a prefab, with a return time | ● An unknown role logs **nothing**. Here the list says `Name`, in a world spawn it says `Id` |
| Beacon | `NPC/Spawn/Beacons` | A steady supply around a point, such as a camp | ● `MaxSpawnedNPCs` is `1` by default, so a camp stays nearly empty. `MaxSpawnsScalingCurve` adds more when more players are near |
| Suppression | `NPC/Spawn/Suppression` | No monsters here, such as a town | Takes groups, not roles |
| Java | `NPCPlugin.get().spawnNPC(...)` | A summon, a ritual | ● An unknown role returns `null`. Check it. Give summons a `DespawnComponent` and mark them as not saved |

   - Test with `/spawning stats`, `/spawning markers add`, `/spawning beacons trigger` (only for beacons added as manual) and `/spawning populate`. A creature that never shows up is usually a wrong environment: name real ones from `Server/Environments`.
   - `DeactivationDistance` on a marker: creatures further from every player are put to sleep.
6. **`drops-and-trade.md`:** drop lists in `Server/Drops` with `Container` of `Type` `Multiple` (all), `Choice` (one, by weight), `Single` (an item with `QuantityMin` and `QuantityMax`), `Droplist` (another list) and `Empty`. ● An item that doesn't exist logs nothing and drops nothing. Test with `/droplist <list> --count 100`. Merchants: `Server/BarterShops` with `TradeSlots` of `Fixed` or `Pool`, `RefreshInterval`, `RestockHour` and `DisplayNameKey`. Wrong items there are silent too. Say that lint finds both, once you have tried it.
7. **`bosses.md`:** phases as far as role states and health thresholds go, waves with an `EncounterManager` that references `Template_Encounter_Waves`, and how to try one: `/encounter add <name>`. Friend and foe: `NPC/Groups` and `NPC/Attitude/Roles`, reputation in `NPC/Reputation`. Several players: decide who gets the drops and what the boss does when all have died. Java only for what no role state can express, and then as a system that watches one component, not as a timer.
8. **Java traps:** `NPCEntity` is marked for removal: use `NPCComponent`. `LegacySpawnBeaconEntity` is gone. Killing, despawning and unloading are three different ends: give the reward only on death.
9. **Quests:** 0.8.3 has `Server/Objective/Objectives`, with vanilla examples for bounty, craft, gather and kill. Look at `Objective_Kill` and write three sentences on what it can do without Java. If it covers a simple quest, say so in the spec's table, where the row "Merchant or quest giver" now says Java is needed for progress.
10. **`facts.json`:** `api`: `NPCPlugin#spawnNPC` `#hasRoleName` `#validateSpawnableRole`, `NPCComponent`, `DespawnComponent`. `gone`: `LegacySpawnBeaconEntity`. `assets`: `Fox.json` by its path, `Template_Predator.json`, `Template_Intelligent.json`, `Template_Livestock.json`, `Server/NPC/Spawn/Markers/Fox.json`, `Server/Drops/NPCs/Beast/Drop_Fox.json`, `Server/Models/Beast/Fox.json`, `Server/BarterShops/Kweebec_Merchant.json`, `Server/Objective/Objectives/Objective_Kill.json`. `fields`: `NPCRole` `Reference` `Modify` `Parameters`, `WorldNPCSpawn` `NPCs` `Environments`, `RoleSpawnParameters.Id`, `SpawnMarker` `NPCs` `DeactivationDistance`, `SpawnConfiguration.Name`, `BeaconNPCSpawn.MaxSpawnedNPCs`, `SpawnSuppression.SuppressedGroups`, `ItemDropList.Container`, `BarterShopAsset` `TradeSlots` `RefreshInterval`, `NPCGroup.IncludeRoles`, `AttitudeGroup.Groups`. All were found on 0.8.3.

### Tests

- `node orbo/tests/real/skill-facts.mjs --only npcs` exits 0.
- A scratch mod with one variant of `Template_Predator`, its name, a drop list and a marker boots without a line about it. With `BadAttack` as the root and `Apearance` as a key, boot gives the two `FAIL` lines.
- For each trap marked ●, one broken file: note what lint and boot say, and correct the skill where they say more.
- Try it once in a fresh `claude -p --plugin-dir orbo` session: "Add a frost fox that is faster than the normal one and drops ice essence." Expect a variant, a name key, a drop list and a hand spawn to test it. No Java.

### Done when

- [ ] Facts and the scratch mod pass on real 0.8.3, with the output in the pull request
- [ ] `templates.md` has all sixteen, each opened and not guessed
- [ ] `node check.mjs` passes, and `SKILL.md` has under 200 lines

### Watch out for

- How a creature moves and looks can't be seen in any gate. The client check watches it walk, hit, get hit and die.
- A mod that already has creatures may use its own templates. Follow those.

## T704 `ui-and-text`

| | |
| --- | --- |
| Story | As a modder, I want a shop screen that opens, answers and speaks the player's language, so that a typo of mine doesn't throw somebody out of the game |
| Spec | Text and screens; Skills; What Hytale modding allows today; Update 8 traps |
| Needs | T209, T216, T401 |
| Owns | `orbo/skills/ui-and-text/` |
| Edits | none |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Files:** `SKILL.md`, `facts.json`, `references/markup.md`, `references/pages.md`, `references/hud-and-messages.md`, `references/language.md`. Shape: [a skill](contracts.md#a-skill). Trigger words, first in the description: screen, page, menu, window, button, HUD, UI, `.ui`, shop screen, title, notification, chat message, translation, language file, `server.lang`, text a player reads.
2. **First choice, in `SKILL.md`:** does it need a screen at all? A chat message, a notification or a title above the screen takes ten lines and can't crash anyone. `Message`, `NotificationUtil` and `EventTitleUtil` come first. The versions of `EventTitleUtil` that take a `boolean` are marked for removal: use the ones with a style.
3. **`markup.md`:** the syntax table lives in T216 and its rule. Teach here what lint can't: files stand in `Common/UI/Custom/`, start with `$C = "../Common.ui";`, and build on `$C.@PageOverlay`, `$C.@DecoratedContainer` and `$C.@BackButton`. Look at `Pages/BlockLorePage.ui` for a small page, and at `Pages/WarpListPage.ui` with `Pages/WarpEntryButton.ui` for a list with a template per row. One own page as a sample.
4. **`pages.md`: the life of a page in Java.**

| Step | Use | The trap |
| --- | --- | --- |
| Choose the base | `BasicCustomUIPage` to show, `InteractiveCustomUIPage<T>` to answer | The second needs a codec for `T`, and its keys start with a capital |
| Build it | `build(ref, commands, events, store)`: `append` the file, then `set` values | ● A selector that matches nothing can crash the player's game. Lint compares them with the files |
| Fill a list | `clear` the list, `append` the row file, then set `#List[0] #Name.Text` | Rows count from 0. After a `clear`, old numbers point to nothing |
| Bind a button | `addEventBinding(CustomUIEventBindingType.Activating, "#Buy", data, false)` | ● Without the last `false`, the screen is locked until an update arrives. If the handler sends none, the player is stuck |
| Answer | `handleDataEvent(ref, store, data)`, then one `sendUpdate` | ● Everything in `data` comes from the player's computer. Check price, stock and distance again on the server |
| Open | `player.getPageManager().openCustomPage(ref, store, page)` | On the world's thread |
| From an item or block | the interaction `OpenCustomUI` with `Page`, registered by `OpenCustomUIInteraction.registerSimple` | Register in `setup()` |
| Close | `onDismiss`, with `CustomPageLifetime` deciding who may close it | Save here, and also when the player leaves |

   - Two players in one shop: read the stock when the button is pressed, not when the page opened.
   - **Own interface.** Hytale is moving its own screens to another system, Noesis, so `.ui` pages may not stay the only way. Keep the numbers and rules in `core`, and one class per page in `hytale` that knows the `.ui` file. `getUITypeRegistry` exists and is marked "do not use".
5. **Limits from the [Update 8 notes](https://hytale.com/news/2026/12/update-8-patch-notes):** 256 levels of nesting, 128 in an expression, 64 spreads inside each other. Past a limit the player gets a Custom UI error and is disconnected. So does `ItemGrid.SlotsPerRow` below 1, or below 3 with `InfoDisplay: Adjacent`. Lists that a loop fills with elements inside elements are how a mod gets there.
6. **`hud-and-messages.md`:** a `CustomUIHud` has a key. Add it with `HudManager#addCustomHud` when the player is ready, and remove it with the same key. A HUD that updates each tick floods the player: send only what changed, at most a few times a second. What a HUD may not cover: health, hotbar, chat. Look at it in two window sizes.
7. **`language.md`:**
   - ● In `server.lang` the line is `items.Moon_Staff.name=Moon Staff`. In JSON and Java the key is `server.items.Moon_Staff.name`. The file's name is the first part. Written with `server.` inside the file, the player sees the raw key.
   - One key once. ● The server keeps the **first** of two equal keys and logs a warning. A line without `=` is skipped with a warning.
   - Lines sorted by key, so two people adding text rarely clash. The same keys in every language file.
   - Values in text: `{amount}` in the file, `Message.translation("server.shop.price").param("amount", 25)` in Java. Never glue sentences together: word order differs between languages.
   - ● Text goes from Java into the page as a `Message`, not as words in the `.ui` file. Then it follows the player's language.
   - `Player#sendMessage` doesn't exist. Use `PlayerRef#sendMessage(Message)`.
   - Only add a language when somebody who speaks it has read it. Mark machine translations as such in the pull request.
8. **Tone,** as a short section in `language.md`: short words, no engine names, say what the player can do now ("You need 5 more ice essence"), the same word for the same thing everywhere, and errors that don't blame. Follow the mod's existing voice where there is one. Orbo's own voice never goes into the mod.
9. **What only a person can see.** The server reads neither `.ui` files nor image sizes: a page with a missing bracket boots clean. So the client checklist for a screen has these lines: open every tab, press every button twice, close with the back button and with Escape, open it with a second player, change the language, make the window small.
10. **`facts.json`:** `api`: `InteractiveCustomUIPage#handleDataEvent` `#sendUpdate`, `CustomUIPage#build` `#onDismiss`, `BasicCustomUIPage`, `CustomUIHud#build`, `UICommandBuilder#append` `#set` `#clear`, `UIEventBuilder#addEventBinding`, `EventData#of`, `CustomPageLifetime#CanDismiss`, `CustomUIEventBindingType#Activating`, `PageManager#openCustomPage`, `HudManager#addCustomHud` `#removeCustomHud`, `Player#getPageManager`, `OpenCustomUIInteraction#registerSimple`, `Message#translation` `#param`, `EventTitleUtil#showEventTitleToPlayer`, `NotificationUtil#sendNotification`, `PlayerRef#getLanguage` `#sendMessage`. `gone`: `Player#sendMessage`. `assets`: `Common/UI/Custom/Common.ui`, the three pages above, `Server/Languages/en-US/server.lang`, `Server/Languages/fallback.lang`. `fields`: `["OpenCustomUIInteraction","Page"]`, `["Item","TranslationProperties"]`. All were found on 0.8.3.

### Tests

- `node orbo/tests/real/skill-facts.mjs --only ui-and-text` exits 0.
- The sample page, its Java class and its language file pass `orbo lint`, compile, and boot clean.
- Take one bracket out of the sample page: lint reports it, boot doesn't. Write both into the skill.
- Try it once in a fresh `claude -p --plugin-dir orbo` session: "Show the player a screen with three spells to choose from." Expect a page and a row file, a check on the server, keys in `server.lang`, and no words in the `.ui` file.

### Done when

- [ ] Facts, lint, compile and boot pass on real 0.8.3
- [ ] The pull request asks the owner to open the sample page once and lists what to look at. Until then the skill says "not seen in the client" beside the claims about crashes and locks
- [ ] `node check.mjs` passes, and `SKILL.md` has under 200 lines

### Watch out for

- Changing a page's file name or its ids breaks the Java that uses them. Lint finds texts, not names put together at run time.
- `Message` also has `raw`. It is for player names and numbers, never for sentences.

## T705 `worldgen-and-structures`

| | |
| --- | --- |
| Story | As a modder, I want my dungeon and my biome to appear in a world I can walk into, so that I don't spend a week on files the game quietly ignores |
| Spec | Skills; What Hytale modding allows today; Fantasy content and the systems behind it |
| Needs | T401 |
| Owns | `orbo/skills/worldgen-and-structures/` |
| Edits | none |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Files:** `SKILL.md`, `facts.json`, `references/generator.md`, `references/prefabs.md`, `references/instances-and-portals.md`, `references/triggers-and-events.md`. Shape: [a skill](contracts.md#a-skill). Trigger words, first in the description: biome, world generation, terrain, cave, structure, building, prefab, dungeon, instance, portal, trigger, zone, ruin, tower, world event.
2. **What sets this area apart,** at the top of `SKILL.md`: ● most wrong names here log **nothing**. Tried on 0.8.3: a world structure with an unknown biome, a portal type with an unknown instance, a prefab list with a missing folder, a trigger effect with an unknown sound. All boot clean. So every reference is checked with `orbo lint` or by hand, and every result is walked through in the game.
3. **Two generators.** `Server/WorldGen/` belongs to V1, `Server/HytaleGenerator/` to V2. Orbo writes V2 only. ● [Update 8](https://hytale.com/news/2026/12/update-8-patch-notes) turned V1 into typed assets, and the older V1 JSON no longer loads. The game still ships about 6,200 V1 files, so a vanilla example from that folder looks alive and is the wrong one to follow. Guides from before Update 8 show the JSON that is dead.
4. **`generator.md`:**
   - The parts: a `WorldStructure` picks biomes by a noise value (`Biomes`, `DefaultBiome`, `Density`, `Framework`), and a `Biome` has `Terrain` (a density graph), `MaterialProvider` (which block where), `Props` (what stands on it), `EnvironmentProvider` and `TintProvider`.
   - Graphs are made in the in-game node editor. Claude edits numbers, names and small branches in the JSON, and doesn't write a large graph from nothing. Links: [the generator](https://docs.hytale.com/hytale-generator/), [editing biomes](https://docs.hytale.com/creating-content/world-generation/how-to-edit-and-create-biomes/).
   - Start from an example: `Server/HytaleGenerator/Biomes/Examples/` has thirty, one idea each. Then `Default_Flat` for the smallest complete world.
   - The order: own flat world structure with one biome, terrain, material, then props, then the environment. After each, a new world. An existing world keeps what it has already generated.
   - An unknown `Type` in a density graph does fail the boot: `Failed to decode asset`. It is the exception.
   - To find it: `/locate biome <name> --tp`.
5. **`prefabs.md`:**
   - A prefab is built **in the game**, in creative mode, and saved with `/prefab save <name> --pack=<pack>`. Look at `/prefab save --help` for entities and empty blocks. ● Claude doesn't write `.prefab.json` by hand: it is a list of thousands of blocks. The person builds, Claude places it.
   - A `PrefabList` names folders: `Prefabs` with `RootDirectory` (`Server`, `Asset` or `Worldgen`), `Path` and `Recursive`, which is `false` by default. A biome's `Props` use it to scatter them.
   - A block inside that no longer exists: the boot says nothing. Keep the list of blocks a prefab uses in its spec.
   - Creatures in a prefab are spawn markers (see `npcs`), chests get a drop list.
   - Only our own builds. Don't export a vanilla building into the mod: that is a copied game file.
6. **`instances-and-portals.md`:**
   - An instance is a folder, `Server/Instances/<name>/`, with `instance.bson` and the saved chunks. Make it with `/instances edit new <name> --pack=<pack>`, or copy with `/instances edit copy`. Try it with `/instances spawn <name>`, and leave with `/instances exit`.
   - `PortalType` in `Server/PortalTypes`: `InstanceId`, `TimeLimitSeconds` (`0` or less for none), `AllowedEntryCount`, `CloseWhenEmpty`, and `Description` with language keys. ● `AllowedEntryCount` counts how often **one player** may enter. It is `1` by default: whoever leaves, or comes out by dying, can't go back in. `0` means no limit. ● `CloseWhenEmpty` is `true`: when the last player is out, the world closes with everything in it. A `PortalKey` can override the time and the count. Decide both in the spec.
   - Decide for several people: one instance per player or per group, where they come out, and what happens to things left inside. `DeleteOnRemove` in the instance's settings belongs to this.
7. **`triggers-and-events.md`:**
   - A trigger volume is placed in the world or in a prefab with `/triggervolume create`, and points to a `TriggerEffectAsset` in `Server/TriggerVolumes/Effects` through `assigneffect`. The asset has `Effects` (each with `Type` and `Event`: `ENTER`, `TICK`, `SIGNAL_RECEIVED`), `Conditions` and `TargetTypes`. Follow `sample_bounce_pad`.
   - The server logs `Unused key(s) ... Effects.0.Type` for **every** trigger file, vanilla's too. It is the engine's own mistake.
   - A `TICK` effect runs for each target inside, all the time. Give it a cooldown or a condition.
   - Waves and traps: an `EncounterManager`, started by a trigger. World events: `Server/WorldEvent/Event` with stages in `Server/WorldEvent/Stage`, tried with `/worldevent start asset <name>`. Java only for scheduling and shared progress, or an own effect or condition type.
8. **`facts.json`:** `assets`: `Server/HytaleGenerator/WorldStructures/Default_Flat.json`, `Server/HytaleGenerator/Biomes/Default_Flat/Default_Flat.json`, `Server/HytaleGenerator/Biomes/Examples/Example_Prop.json`, `Server/PortalTypes/Taiga.json`, `Server/PrefabList/Trees_Amber.json`, `Server/TriggerVolumes/Effects/sample_bounce_pad.json`. `fields`: `BiomeAsset` `Terrain` `MaterialProvider` `Props` `EnvironmentProvider` `TintProvider`, `PrefabListAsset.Prefabs`, `PrefabReference` `RootDirectory` `Path`, `InstanceConfig` `WorldGen` `DeleteOnRemove`, `PortalType.InstanceId`, `TriggerEffectAsset` `Effects` `Conditions` `TargetTypes`, `WorldEventAsset.Root`, and with defaults `PrefabReference.Recursive` `false`, `PortalType.TimeLimitSeconds` `-1`, `PortalType.AllowedEntryCount` `1`, `PortalType.CloseWhenEmpty` `true`. `api` and `gone` stay empty. All were found on 0.8.3.
9. **Size.** Prefabs and instances are the largest part of most mods, and each player downloads the common assets. The budget rule (T218) counts them. Say it before the building starts, not after.
10. **A mod that already exists** with files in `Server/WorldGen/`: find out with `orbo lint` and `orbo boot` whether they are the typed kind. When they load, leave them alone and add new things in V2. When they are the older JSON, say that they do nothing on 0.8, and offer a rebuild on V2 as its own feature. Don't promise a conversion.

### Tests

- `node orbo/tests/real/skill-facts.mjs --only worldgen-and-structures` exits 0.
- A scratch mod with an own flat world structure and one own biome boots clean. Then break each reference named in step 2, one at a time: note what lint and boot say. Correct step 2 where one of them speaks up.
- All commands in the skill print their usage on a server with `--boot-command "<command> --help"`.
- Try it once in a fresh `claude -p --plugin-dir orbo` session: "I want a small ruin that appears in forests." Expect Claude to ask the person to build and save the prefab, then to place it through a list and props, and to use nothing from `Server/WorldGen/`.

### Done when

- [ ] Facts, the scratch mod and the commands pass on real 0.8.3
- [ ] Each reference file names one vanilla example that `orbo asset show` finds
- [ ] `node check.mjs` passes, and `SKILL.md` has under 200 lines
- [ ] The skill says which claims nobody has seen in the game client

### Watch out for

- `instance.bson` is binary. Don't edit it as text, and set it to `binary` in `.gitattributes`, as the template does.
- Never try world generation in a world that somebody plays in.

## T706 `orbo bump`

| | |
| --- | --- |
| Story | As a mod owner on the day of a Hytale update, I want a list of what in my mod breaks, so that I can plan an evening and not a week |
| Spec | The orbo command; Update 8 traps; Skills; How Orbo tests itself |
| Needs | T202, T203, T217, T306, T307, T314, T401 |
| Owns | `orbo/scripts/lib/bump.mjs`, `orbo/scripts/commands/bump.mjs`, `orbo/tests/bump.test.mjs` |
| Edits | `orbo/scripts/lib/engine.mjs` (`sync` takes `remember: false`), `orbo/scripts/lib/build.mjs` (exports the function that reads compiler lines) |
| Size | L |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Usage:** `  orbo bump <version|latest> [--patchline pre-release]    what in this mod breaks on another Hytale version`. `order: 90`. It compares the mod's pin (`from`) with `<version>` (`to`). It **changes nothing** in the mod: T707 does the moving. `to` equal to `from` is a `UsageError`: `This mod is already on 0.8.3`. An older `to` is allowed, with the note `0.7.7 is older than 0.8.3`.
2. **Get both engines.** `requireEngine` for `from`. For `to`, use `engineInfo`, else call `sync({ engine: to, patchline, remember: false })`. The new option leaves out the last `writeOptions` in `sync`: a look at a pre-release must not become the default for every lookup afterwards. `--patchline` is `pre-release` by itself when the version holds `-pre`.
3. **What it reads in the mod.** Nothing else, and this list goes into the help of the skill:

| Part of the mod | Read for |
| --- | --- |
| `.java` files in `config.java`, `config.tests` and `config.scenario` | imports, full names and member names that belong to Hytale |
| Data under `Server/`, `.ui` and `.lang` files | fields, references, parents, file paths, selectors |
| `manifest.json` | `ServerVersion` and dependencies |
| `gradle.properties` | the pin |

4. **Check A, the compiler.** For a mod with Java, ask `javac` twice: `-proc:none -Xlint:removal -Xmaxerrs 1000 -encoding UTF-8 -d <temporary folder> -cp <engine jar> @<file list>`, with the files of `config.java`, once per engine jar. This opens no engine code. Read the lines with the function from `build.mjs` (T307).
   - Errors with `to` that weren't there with `from`: **error**, `rule: 'bump-java'`, with file and line. Add the closest name in `to` as the fix: for a class, one with the same simple name in another package (`Moved to com.hypixel...`), else `nearest`.
   - New removal warnings: **warning**, `goes away in a later version`.
   - The mod doesn't compile with `from` alone, usually because it uses other libraries: don't show those errors. Put `The Java part was compared by name only, because it needs libraries Orbo does not have here` under `unchecked`, with the fix `Run orbo gate after changing the pin`, and let check B speak alone.
5. **Check B, public members by name.** `readJava` (T217) gives each file's imports and code. The **used classes** are those imported from the engine jar, written in full, or found through a `*` import by their simple name. Follow return types: when a used class has a member whose name stands in the file's code after `.` or `::`, or is declared in a class that extends it, add the class it returns. Three rounds, then stop. `probe` both jars, 80 classes at a time, and compare only those members:

| Change | Level when check A ran | Level when it couldn't |
| --- | --- | --- |
| Class or member gone | not shown, the compiler has it | error, ending `. Found by name, so check the line` |
| None of the old signatures is left | warning, with old and new | error, the same ending |
| Newly marked for removal, or deprecated | warning | warning |
| Gone, but its name is in a `gone` list or an Update trap that Orbo already teaches | add the lesson's text as the fix | the same |

   An added overload isn't a change. The file and line are those of the first use.
6. **Check C, assets.** Call `runRules` from `lint.mjs` (T201) with every rule twice: once with the schemas and game of `from`, once with those of `to`, each with a mod whose `pin` is that version (`Object.create(mod, { pin: { value } })`). Findings of the second run that aren't in the first, compared by `rule`, `file`, `at` and `message`, are what breaks. They keep their own rule, level, line and fix. This finds changed fields, renamed vanilla assets, moved folders and changed screens with no code of its own.
   - `typeFor(asset)` gives a type in `from` and `null` in `to`: **error**, `Hytale 0.9.0 no longer reads Server/Example/Things`, one per folder, `rule: 'bump-assets'`.
   - The schemas of `from` or `to` are missing: `unchecked`, `The schemas for Hytale 0.9.0-pre.2 are not here`, fix `Install that version with the launcher, then run: orbo sync --engine 0.9.0-pre.2 --patchline pre-release --schemas`. The server writes schemas only together with a matching `Assets.zip`, so the jar from Maven alone isn't enough.
7. **Check D, defaults that changed in silence.** The most useful part, because nothing else reports it. For each asset, `visit` the data with both schemas. For each object without `Parent`, look at the properties the schema gives a `default` and the file doesn't set. Different defaults: **warning**, `rule: 'bump-defaults'`, `DeactivationDistance is not set here, and its default changed from 40 to 60`, fix `Write the old value into the file to keep today's behaviour`. Compare defaults as JSON text. For an object with `Parent`, say nothing: its value comes from the parent.
8. **Check E, vanilla names and files.**
   - The game of `to` is the install on its patchline, when `installedVersion` says it is exactly `to`. Then check C compares the names by itself.
   - Not installed, or another version: run check C without a game for `to`, and put one line under `unchecked`: `34 vanilla names could not be compared: Hytale 0.9.0-pre.2 is not installed here`, with the fix `Switch the launcher to pre-release, let it finish, and run this again`. Count the names with `refs` that the mod uses and doesn't define.
   - Both games at hand, which works for release beside pre-release: for each vanilla file that the mod inherits from or replaces, compare the bytes. Different: **warning**, `Template_Predator changed in 0.9.0, and Moon_Fox inherits from it`.
   - For an NPC role with `Reference`, say more. A template's `Parameters` hold a `Value` each. Those are defaults too, and no schema knows them. A `Value` that differs, for a parameter the role doesn't set in `Modify`: **warning** at the role's `Modify`, `HitInterruptEnabled is not set here, and Template_Predator changed it from false to true`. Update 8 did exactly this to five templates.
   - Save nothing from either game.
9. **Check F, the rest.** `ServerVersion` leaves out `to` (`inRange` from `rules/manifest.mjs`): **warning**, with the new range as the fix, `>=0.9.0-pre.2 <0.10.0`. Each entry under `Dependencies` outside `Hytale`: a note, `Ask Other:Mod whether it runs on 0.9.0`. Orbo's skills: `checkFacts(readFacts(<plugin root>), { engine: to })`. Wrong ones give one note per skill: `Orbo's skill java-core names 2 things that are gone in 0.9.0: ... Don't follow those lines`.
10. **The result.**

```js
bump(mod, { to, patchline, say })
// → { from, to, patchline, ok, problems: Finding[], unchecked: [{ rule, reason, fix }], notes: [], checked: { java: 14, classes: 61, assets: 212 }, seconds }
```

```
Hytale 0.8.3 -> 0.9.0-pre.2, for Moon:Staffs
Read 14 Java files and 212 assets.

ERROR  src/main/java/com/example/moon/hytale/Altar.java:41  cannot find symbol: method getBlock()  [bump-java]
       -> Closest names: getChunkStore
WARN   src/main/resources/Server/NPC/Spawn/Markers/Moon_Boss.json:1  DeactivationDistance is not set here, and its default changed from 40 to 60  [bump-defaults]
       -> Write the old value into the file to keep today's behaviour

Not checked:
  34 vanilla names could not be compared: Hytale 0.9.0-pre.2 is not installed here
       -> Switch the launcher to pre-release, let it finish, and run this again

1 breaks, 1 to look at, 1 could not be checked. Also saved as .orbo/runs/bump-0.9.0-pre.2.json
```

    Exit 1 with an error among `problems`. Exit 3 without one, when something is `unchecked`. Exit 0 only when everything was checked and nothing breaks: `Nothing in this mod breaks on 0.9.0.` `--json` prints the object. Paths pass through `neutral`.
11. **Existing mods** are the main use. Findings that both versions share aren't repeated: end with `12 problems that are there today were left out. Run orbo lint to see them`.
12. **Spec,** "The orbo command": the row for `orbo bump` says what it compares and that it changes nothing. In "Update 8 traps", add one sentence: from now on such a table is made by this command.

### Tests

In `bump.test.mjs`, with two stand-in jars (`0.8.3` and `0.9.0`), two small schema folders and two stand-in games, all built from `fixtures.mjs`. The second jar lacks one method, moves one class, changes one signature and marks one method for removal.

- A mod that uses all four: one error per break with its line, the moved class with `Moved to`, one removal warning. A mod that uses none: exit 0.
- A comment and a text that name the lost method: nothing.
- A mod with an import from an unknown library: no error about it, the `unchecked` line, and the lost method found by name with `check the line`.
- An asset with a field that `to` renames, a reference to a vanilla item that `to` lacks, and a folder it no longer reads: three errors with lines. A finding that both versions have isn't shown, and is counted.
- A default that changes: a warning for the file that leaves it out, none for the file that sets it, none under a `Parent`.
- No schemas for `to`, and no game for `to`: `unchecked` with the reasons, exit 3, never `Nothing in this mod breaks`.
- A vanilla parent whose bytes differ: the warning names both. A template with one changed parameter `Value`: a warning for the role that leaves it out, none for the role that sets it.
- After a run with an unsynced `to`, the saved options file in `ORBO_DATA` still has the old engine. Read the file: `orbo config` without an option is a usage error. The mod's fingerprint is unchanged.
- No engine for `to` and no network: exit 3, with the message from `sync`.

### Done when

- [ ] `node --test orbo/tests/bump.test.mjs` and `node check.mjs` pass
- [ ] On real Hytale, `orbo bump 0.7.7` in the canary mod finishes in under two minutes and names at least one real difference. The pull request shows the output
- [ ] The pull request shows one run with exit 0, one with 1 and one with 3

### Watch out for

- `javac` prints full paths. On Windows they start with a drive letter and a colon, so match from the end of the line.
- Put file names for `javac` into an argument file, each in double quotes, with `\` written twice. A long command line fails on Windows.
- The game's own update replaces the old install. After it, `from` can't be compared with vanilla any more. Say this in the note, and never keep a copy of the old game.
- Return types hold generics. Take each `com.hypixel` name in the text, not the whole text.

## T707 `bump-engine`

| | |
| --- | --- |
| Story | As a mod owner, I want to be led through a Hytale update one step at a time, so that at each point I know what still works and can go back |
| Spec | Skills; Rules for writing the skills; Three ways to start; Update 8 traps; Working as a team |
| Needs | T407, T706 |
| Owns | `orbo/skills/bump-engine/` |
| Edits | none |
| Size | S |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Files:** `SKILL.md`, `facts.json`, `references/fix-order.md`. Shape: [a skill](contracts.md#a-skill), with `disable-model-invocation: true`, because it changes the pin. `argument-hint: "[version]"`.
2. **Decide first, with the person:**
   - A release or a pre-release? A pre-release is for finding out what is coming. Do it on a branch and don't publish from it.
   - Is everything green today? Run `orbo gate --full` on the old version. Red things get fixed, or noted as "red before the move", or nobody can tell later which break came from Hytale. Often the launcher has already replaced the game. Then schemas, vanilla names and boots of the old version can't be checked any more: fix what the gates still find, look whether `.orbo/evidence/` holds a green run for exactly these files, and write down "not known" when it doesn't.
   - Is anybody else working on the mod? Everyone needs the same version, so the move is one branch with nothing else in it, merged on one day. Say it to the others before starting.
   - Copy any test world that should survive. Worlds opened by a newer version don't go back.
3. **Read what changed** before touching anything: `orbo bump <version>`, then Hytale's patch notes for that version, opened at that moment. [Release docs](https://docs.hytale.com/) and [pre-release docs](https://pre-release.docs.hytale.com/) are two sites. Note what the command could not check and why. If it says that the game of the new version isn't installed, stop and let the person switch the launcher: without it, vanilla names and schemas stay unknown.
4. **The order of fixing,** in `references/fix-order.md`, each with why it stands there:

| No. | Do | Because |
| --- | --- | --- |
| 1 | New branch. In `gradle.properties` change `hytale_version`, and `patchline` if needed. Then `orbo sync --schemas` | Every lookup now answers for the new version |
| 2 | `manifest.json`: `ServerVersion` | A wrong range only gives a warning, so it is forgotten |
| 3 | Java that doesn't compile, one file at a time, only in `hytale`. `core` must not change | If `core` changes, the split between the two is broken |
| 4 | Removal warnings | They are the next update's errors |
| 5 | Data: gone fields, moved folders, renamed vanilla names | `orbo lint` shows them all at once |
| 6 | Changed defaults: write down the old value, or accept the new one, each time by asking | Nothing will ever report these again |
| 7 | `orbo gate --full`, then the scenarios | |
| 8 | The client check, over every feature, not only the changed ones | Looks and timing change without a finding |
| 9 | The world from the last release (T512) | Saved data is where an update hurts most |

   One commit per number. Look each new name up in the new version: a replacement remembered from training may be another old one.
5. **When the fix isn't clear:** `orbo api` for the class, then the patch notes, then the docs page. Still nothing: write the open point into the pull request and ask. Don't read engine source, and don't look for a decompiled copy.
6. **Orbo itself.** The command also names skills with facts that no longer hold. Tell the person which, don't follow those lines, and offer to open an issue at Orbo's repository with the skill's name, the fact and the version, and nothing about their mod.
7. **For people who work on Orbo** there is a second part, `## When Orbo moves`: run `node orbo/tests/real/skill-facts.mjs --engine <version>`; for each wrong name correct the skill and its `facts.json`; run its scratch samples again; only then write the new version and date into the stamp. ● **Never change a stamp without the check.** A stamp says that somebody looked. Then repeat the measurements in [engine facts](engine-facts.md) that the changed parts rest on, and run `node orbo/tests/real/canary.mjs`.
8. **Going back:** switch the branch. The old engine is still in `~/.orbo/engine/`, so `orbo sync` has nothing to download. The launcher may have replaced the game in the meantime: then `orbo boot` says that the versions differ, and boots wait until the mod has moved.
9. **`facts.json`:** engine, and empty lists. The skill names commands, not engine classes.
10. **Spec,** "Skills": the row stays. In "Rules for writing the skills", add that a stamp changes only after the facts check.

### Tests

- `node check.mjs` passes: `disable-model-invocation` is there, and the stamp fits.
- Walk through it once in an interactive session on a copy of `examples/moon-staff/`, from a pin of 0.8.2 to 0.8.3, or the two newest releases at that time. Both are on Hytale's Maven. Paste the list of steps with their results.
- Break one thing before the walk: give the copy a model with 300 nodes, which lint refuses without schemas or a game. "Could not check" for the rest is expected there. The skill must find the model in "Is everything green today?", not at the end.

### Done when

- [ ] The walk ended green, with one commit per step
- [ ] The skill stopped and asked when the installed game didn't fit the new version
- [ ] `node check.mjs` passes

### Watch out for

- The launcher keeps only the newest game of each patchline. A mod that must stay on an old version loses its boot gate when the game updates. Say so before the person starts the launcher.
- `~/.orbo` is written `%USERPROFILE%\.orbo` on Windows.

## T708 `release`

| | |
| --- | --- |
| Story | As a mod owner, I want to know before I press upload that my file, my text and my AI note are right for that site, so that my mod isn't taken down in its first week |
| Spec | Release; Legal and platform rules; Skills; What Hytale modding allows today; The orbo command |
| Needs | T306, T309, T407, T609 |
| Owns | `orbo/skills/release/`, `orbo/scripts/lib/release.mjs`, `orbo/tests/release.test.mjs` |
| Edits | `orbo/scripts/commands/pack.mjs` (adds `--release`) |
| Size | L |
| Proof | stand-in |
| Status | todo |

### Build

1. **`orbo pack --release`** builds and checks the file like `orbo pack`, then runs `checkRelease(mod, packed)` from `lib/release.mjs`. All findings have `rule: 'release'`. It uploads nothing and changes nothing. Usage line: `  orbo pack --release     the same, plus everything that must be true before others get it`.

```js
checkRelease(mod, packed)   // → { ok, problems: Finding[], unchecked, notes, disclosure, changelog }
```

2. **The checks:**

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| No green evidence for exactly these files (`latestGreen`) | error | `No green check fits these files` | `Run orbo gate --full` |
| That evidence left out a gate that the mod needs, or gate 5 isn't signed | error | `Gate 5 is not signed: nobody has played this build` | `orbo gate --sign "<name>"` |
| Changes that aren't committed | error | `3 files are not committed, so the tag would not hold this build` | `Commit them first` |
| `Version` isn't `a.b.c`, or `a.b.c-word` | error | `"1.0" is not a full version` | `Write 1.0.0` |
| A tag `v<Version>` exists on another commit | error | `v0.2.0 is already released` | `Raise Version in manifest.json` |
| `Version` isn't higher than the newest `v*` tag. A tag on this same commit doesn't count | error | `0.1.0 is not higher than 0.2.0, the last release` | the same |
| `ServerVersion` isn't one engine line, such as `>=0.8.0 <0.9.0` | error | `ServerVersion covers more than one Hytale version` | `Set it to ">=0.8.0 <0.9.0"`, from the pin |
| The pin is a pre-release | error | `This mod is built for a pre-release` | `Move to a release first: /orbo:bump-engine` |
| No `CHANGELOG.md`, or no heading `## <Version>` in it with text below | error | `CHANGELOG.md says nothing about 0.2.0` | `Write what players will notice` |
| No `LICENSE`, `LICENSE.md` or `LICENSE.txt` | error | `The mod has no licence, so nobody may share or change it` | `Choose one. Orbo does not choose for you` |
| `Description` or `Authors` empty | error | `manifest.json has no Description` | null |
| Any finding of the rule `credits` (T609), also a warning | error | its text | its fix |
| `other-work` in the credits without a licence that allows sharing (`CC0-1.0`, `CC-BY-4.0`, `MIT`, or `own`) | error | `<file> is under <licence>. Check that it may be in a public mod` | `Replace it, or write the permission into "note"` |
| `Hytale`, `Hypixel` or a logo name at the start of the mod's `Name`, or `official` in name or description | warning | `This can read as if Hypixel Studios made it` | `"for Hytale" is allowed, an endorsement is not` |
| Not a Git repository | `unchecked` | `Tags and changes could not be checked: this mod is not in Git` | `git init, then commit` |

   Git runs through `run` in `env.mjs`, reading only. In a repository with more than one mod, the tag is `<mod name>-v<Version>`: use that form when the mod's root isn't the root of the repository.
3. **The disclosure.** `disclosure` is text made from `credits(ctx)`: one sentence per kind of asset, in fixed words, such as `Models: 3 by a person, 2 by AI and a person (Claude Opus, Blockbench).`, and the list of other people's work with licence and link. Orbo keeps no record of who wrote the code and the text, so the last line is a question that must be answered before publishing: `Code and text: not recorded. Did an AI assistant help? Say so here.` The person can change the text, but not to say less than the record. When a mod has no record, it says `Not recorded` and never "no AI was used".
4. **Output:** the lines of `orbo pack`, the findings, then `READY  moon-0.2.0.zip for Hytale 0.8.x. Next: /orbo:release` or `NOT READY  2 things to fix`. Exit 0, 1 or 3 as [always](contracts.md#exit-codes-and-errors).
5. **The skill:** `SKILL.md`, `facts.json` (empty lists), `references/sites.md`, `references/store-page.md`. With `disable-model-invocation: true`. ● **The skill never uploads, tags or pushes without a yes for that one action.**
6. **The steps in `SKILL.md`:**
   1. `orbo gate --full` on the release build itself, the file from `orbo pack`, not on a folder. For a mod with a test world from the last release, check that it opens (T512).
   2. The person plays that file once, in a fresh world. It is the last chance to see it as a stranger will.
   3. `orbo pack --release` until it says READY.
   4. Choose the sites. For each, **open its current rules now**, by the links in `references/sites.md`, and read out what matters: AI in the mod, AI in pictures on the page, licences, names, file types. Never answer this from memory or from this skill. One of these pages was last changed in October 2026.
   5. Compare the rules with `disclosure`. Ask the person what they want to say where a site leaves a choice. Where a site forbids something the mod has, stop for that site.
   6. Write the page's text from `store-page.md`.
   7. Tag: `git tag -a v<Version> -m "<Name> <Version>"` on the commit of the evidence. The person pushes.
   8. Upload, by hand or with step 8. Afterwards look at the page signed out: the right game version, the file, the text.
   9. Keep the evidence file in the tagged commit. Save a small world made by this build for the next release (T512).
7. **`references/sites.md`:** a table with the links and what to look for. **No rule is written down as a fact.** Each row says "open and read".

| Site | Open at release time |
| --- | --- |
| CurseForge | [moderation policies](https://support.curseforge.com/en/support/solutions/articles/9000197279-moderation-policies). Look for: AI in showcase images, changelog, project name, links |
| Modifold | [rules](https://modifold.com/legal/rules) and [AI rules](https://modifold.com/blog/ai-rules). Look for: AI images in icon, cover, gallery and description |
| Modtale | [terms](https://modtale.net/terms). No page about AI was linked from its home page on 29 December 2026. If there is still none, ask their support and say so to the person |
| Hytale | [EULA](https://hytale.com/eula), [terms of service](https://hytale.com/terms-of-service). Look for: selling, names and logos |
| A contest | Its own terms, each time. One 2026 contest refused AI-made art |

   When a page can't be opened, that site is "could not check", and the person reads it themselves before uploading there.
   - **The game version tag.** Hytale's in-game browser installs only files from CurseForge that carry the player's major and minor version ([Update 8 notes](https://hytale.com/news/2026/12/update-8-patch-notes)). A file without the tag can be downloaded and never shows up in the game. Choose the version that `ServerVersion` names, and check it on the page after the upload.
8. **Uploading with [HytalePublisher](https://github.com/AzureDoom/HytalePublisher)** (MIT, a Gradle plugin, read on 29 December 2026): it covers CurseForge, Modtale and Modifold, and others. Open its README for the current version and setup. Keys stand in `key.properties`: check with `git check-ignore key.properties` that Git ignores it **before** the file exists. The person types the keys. Claude never reads, prints or asks for them. It needs a Gradle build, so a mod without Java is uploaded by hand on each site. Never run its task for all sites at once the first time: one site, look at the result, then the next.
9. **`references/store-page.md`:** an outline: what a player gets in one sentence, what is in it, how to install, which Hytale version, what it needs, what it can't do yet, credits, the AI note, licence, where to report a bug. "A mod for Hytale" is fine. No Hytale logo, no wording that suggests approval. No numbers that weren't measured. Pictures come from the game.
10. **Several people:** the owner releases. Ask before tagging whether open branches should wait. **A second release:** list what the player's world must survive, from the diff since the last tag: names that are gone (T511), saved shapes with a new version.
11. **Spec:** "Release" gets `orbo pack --release` as step 2 and says that HytalePublisher needs a Gradle build. In "Legal and platform rules", the row about mod sites loses its second-hand summary and says that the skill opens the rules each time, with the links from step 7.

### Tests

In `release.test.mjs`, with a mod without Java in a temporary Git repository. `git` gets its name and email through the environment, never from the computer. Without `git` on the path, the tests are skipped and say so.

- Everything right: exit 0, `READY`, and the disclosure word for word.
- One test for each row of step 2, each with its text.
- `ServerVersion` as `*`, `>=0.8.0`, `>=0.8.0 <0.10.0`: errors. `>=0.8.0 <0.9.0`: fine.
- Tag `v0.2.0` on this same commit: fine, a release may be packed again. On another one: error.
- Credits with one file of each `made` value: four different sentences. No credits and no art files: no error, and `Not recorded`.
- A mod in a subfolder of a repository: the tag is `Staffs-v0.2.0`.
- The working folder is unchanged after each run, and `orbo pack` without `--release` prints what it printed before.

### Done when

- [ ] `node --test orbo/tests/release.test.mjs` and `node check.mjs` pass
- [ ] `orbo pack --release` in `examples/moon-staff/` gives a true list of what is missing for a release. Nothing is uploaded
- [ ] Every link in `references/sites.md` opened on the day of the pull request, with the date in the text

### Watch out for

- Never put a site's rule into code or into the skill. Tomorrow it is wrong, and Orbo would have said it with confidence.
- A person's name on a tag or a page is public. Ask which name to use.
- Tags compare by number: `0.10.0` is higher than `0.9.0`.

## T709 Watch the server log during a playtest

| | |
| --- | --- |
| Story | As a modder with the game open, I want Claude to see an error from my mod the moment it happens, so that I can keep playing and don't have to copy log lines |
| Spec | Plugin files; Reading the boot log; Skills; The orbo command |
| Needs | T302, T405, T407 |
| Owns | `orbo/monitors/monitors.json`, `orbo/scripts/commands/watch.mjs`, `orbo/tests/watch.test.mjs` |
| Edits | `orbo/skills/playtest/` (one paragraph on the watcher) |
| Size | M |
| Proof | person |
| Status | todo |

### Build

1. **`orbo/monitors/monitors.json`.** The file is a list, and an unknown key stops the whole plugin from loading. The format is from the [plugin reference](https://code.claude.com/docs/en/plugins-reference), read on 29 December 2026. Open the page again before you write the file.

```json
[{ "name": "server-log",
   "command": "node \"${CLAUDE_PLUGIN_ROOT}/scripts/orbo.mjs\" watch",
   "description": "Problems of this mod in the world being played",
   "when": "on-skill-invoke:playtest" }]
```

   What the page says, and what follows from it:
   - Each line on standard output reaches Claude as a message. So a line must be worth interrupting for.
   - It starts when `playtest` is first used and runs until the session ends. It can't be stopped earlier. So it must cost nothing while nobody plays.
   - It runs only in interactive sessions, not with `claude -p`.
   - `${CLAUDE_PLUGIN_ROOT}` is filled into `command` and isn't in the environment. The quotes are for folders with spaces.
2. **`orbo watch`:** `order: 95`, usage `  orbo watch [--log <file or folder>]    say when the mod has a problem in a world you play`. The same command works in a terminal.
3. **Which log.** A world played alone runs its own server, which writes a new file at each start: `<Hytale folder>/UserData/Saves/<world>/logs/<date>_<time>_server.log`. The Hytale folder is the `home` that `hytaleInstall` returns. `--log` names a file, or a folder of `*_server.log` files, for a server run by hand.
   - Every 5 seconds look for the newest `*_server.log` in all `logs` folders. Follow it when it was written to in the last 60 seconds. A newer one replaces it.
   - Every second read what was added since the last time. Open the file, read, close it. Don't use `fs.watch`: it behaves differently on each system. Holding the file open can stop the game on Windows from removing it.
   - A file that is being followed for the first time is read from its start, since the mod's loading errors stand there. A file that got shorter starts again at 0.
   - A multi-byte character can be cut in half between two reads. Use `StringDecoder`.
4. **What counts.** Read the text with `readLog` and pass the result to `judge(read, mod, { expectReady: false })` (T302), so the rules are the same as at boot. Hold back the last entry until another one starts or 2 seconds pass, because a stack trace arrives in pieces. Never print a line that `judge` didn't return: chat and other people's names are in the log too.
5. **What it prints,** one line each, at most 300 characters, through `neutral`:

| When | Line |
| --- | --- |
| The world is ready, and the mod is in `packs` or `plugins` | `World "Test" started with Moon:Staffs` |
| The world is ready without it | `World "Test" started without Moon:Staffs. Is the pack switched on for this world, and is it the newest zip?` |
| A new finding | `ERROR in world "Test" at 14:03:22: The mod crashed while the world was running: NullPointerException (src/main/java/.../Altar.java:41)` |
| The same finding again | nothing |
| More than 5 lines within a minute | `12 more problems since 14:03. The log is <path from UserData on>`, once a minute at most |
| 40 lines in one session | `Too many problems to report one by one. Read the log`, and then nothing more |

   With `--json` each line is an object with `world`, `time` and the finding.
6. **Silence.** Outside a mod, without a pin, or without a Hytale folder: print nothing and exit 0. A monitor that complains about a missing game would do so in every session. In a terminal, where `process.stdout.isTTY` is true, say it as usual with exit 3.
7. **Ending.** Exit 0 on `SIGTERM`, `SIGINT` and when standard output is closed. Stop by itself after 12 hours. An own error prints `Orbo's log watcher stopped: <message>` once and exits 3. It never tries again by itself.
8. **The skill.** Add one paragraph to `playtest`: the watcher starts by itself; while the person plays, wait for its lines and don't ask "any errors?"; when a line comes, say what it means in one sentence and ask what they were doing. ● Silence doesn't prove that the mod works: most wrong names log nothing. In a session without monitors, run `orbo watch` in the background.
9. **Spec:** in "Plugin files" the line for `monitors.json` stays. "The orbo command" gets a row for `orbo watch`. Add to "Reading the boot log" where the log of a played world is, and what Orbo reads in it.
10. **Out of scope:** the client's own log in `UserData/Logs`. It has another format and holds account data. Nothing here touches the game itself.

### Tests

In `watch.test.mjs`, with a made-up `UserData/Saves/My World/logs/` below `HYTALE_HOME`, and logs written by the test itself. Export `watch({ mod, home, log, say, now, sleep, isTTY })`, so the test can turn the clock.

- `monitors.json`: a list, only the keys `name`, `command`, `description` and `when`, the script in `command` exists, and the skill after `on-skill-invoke:` exists. This fails when somebody renames the skill.
- A healthy start with 20 vanilla warnings: one line, `started with`.
- A start without the mod: the second line of the table.
- A crash whose stack trace arrives in three pieces: one line, with the file and line.
- The same task error 100 times: one line. Thirty different ones in 10 seconds: five lines and one summary.
- A second log file appears: the watcher moves to it. The first file is cut to zero: no error.
- `é` split between two reads comes out whole. A world called `Tëst & Co` is printed right.
- A chat line that holds `Moon:Staffs` as `INFO`: nothing.
- Outside a mod: no output, exit 0. With `isTTY`: exit 3 and the usual message.
- Ten minutes of the turned clock without any log: no output, and at most 130 folder reads.

### Done when

- [ ] `node --test orbo/tests/watch.test.mjs`, `claude plugin validate orbo --strict` and `node check.mjs` pass
- [ ] The owner started a world with a broken copy of the staff in one session, and the line reached Claude without anybody asking. The pull request has the line and the time it took
- [ ] In a session outside a mod, `/orbo:playtest` started nothing visible

### Watch out for

- If the owner's Claude Code refuses the file, the whole plugin is gone, with all its skills. Try it with `claude --plugin-dir orbo` before merging.
- The path was seen on macOS. On Windows only the part before `UserData` differs, which `hytaleInstall` handles. Say in the pull request whether anybody tried it there.

## T710 Prove it: a trial move to a pre-release

| | |
| --- | --- |
| Story | As someone who relies on Orbo, I want to see it handle a Hytale version it has never met, so that I know the next update won't leave me alone |
| Spec | Build order for the harness; What Hytale modding allows today; Update 8 traps; How sure each part is |
| Needs | T313, T407, T701, T702, T703, T704, T705, T706, T707 |
| Owns | `docs/plan/proof-bump.md` |
| Edits | `orbo/scripts/lib/bump.mjs` (fixes for breaks it missed), `orbo/tests/bump.test.mjs` (one test for each) |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Choose the target:** `orbo sync --engine latest --patchline pre-release` names the newest pre-release. On 29 December 2026 it was `0.9.0-pre.2`. If the newest pre-release is older than the newest release, take the newest **release** above the pin instead, and say so in the first line of the proof. The point is a version Orbo wasn't built on.
2. **Ask the owner for one thing, once:** switch the Hytale launcher to pre-release and let it finish. Then `install/pre-release/package/game/latest` exists beside `install/release`. Give them these lines: how much it downloads isn't known, the release stays playable, their worlds stay where they are, and they shouldn't open a world they care about with the pre-release.
   - When they say no, or it isn't possible: go on. Everything about schemas and vanilla names is then "could not check". The trial is only half a proof, and T711 has to say that.
3. **Prepare,** outside the repository: a copy of the canary mod (T312) and one of `examples/moon-staff/`. Add a third small mod with one file for each break that is already announced, so that the trial can't pass by finding nothing:

| File | Uses | Source |
| --- | --- | --- |
| `Net.java` | `QUICTransport` and `StreamManager.GAME_STREAM_PRIORITY`, both marked for removal on 0.8.3 | The netty transport leaves in 0.9.0, [Update 8 notes](https://hytale.com/news/2026/12/update-8-patch-notes) and the [migration page](https://docs.hytale.com/server/netty-transport-migration) |
| `Old.java` | `NPCEntity`, and one more member that `orbo api` marks for removal on 0.8.3 | `orbo api` |
| `Fine.java` | `io.netty.buffer.ByteBuf`, `com.hypixel.hytale.protocol.io.StreamPriority`, `getTaskRegistry` | must **not** be reported. The migration page keeps the first and names the second as the replacement |
| one item | a vanilla name that exists only in the older game. Find one by comparing the two installs | the two installs |

4. **Run and time it**, for each of the three mods: `orbo gate` on the old version, `orbo bump <target> --patchline pre-release`, then follow `/orbo:bump-engine` on a branch until the gate is green, or until something can't be fixed.
5. **Compare what was announced with what really broke.** Three lists: found by `orbo bump` and real; found by `orbo bump` and not real; missed by it, and noticed later by the compiler, lint, boot or a scenario. The third list is the important one.
   - Each missed break becomes a test in `orbo/tests/bump.test.mjs` with a fix in `bump.mjs`, when it takes under an hour. Otherwise an issue with the smallest case that shows it.
   - Each false one: the same.
6. **The skills:** `node orbo/tests/real/skill-facts.mjs --engine <target> --patchline pre-release`. List each wrong fact. **Don't correct the skills for a pre-release.** They describe the release. Write what will have to change into the proof file, so the day 0.9.0 comes out is a short one.
7. **The harness itself** on the new server: `orbo doctor`, `orbo sync --schemas`, `orbo lint` over the canary, `orbo boot`, `node orbo/tests/real/canary.mjs`, and `node orbo/tests/real/vanilla.mjs` with the pre-release. Note every changed option, exit code, log line, schema keyword and folder. These changes are the ones that would blind Orbo.
8. **Write `docs/plan/proof-bump.md`:** versions, system and date; the three lists; the table of facts that change; the changes to server and log; how long each part took; what could not be checked and why; and a list "On the day of 0.9.0", in order, with the command for each step.
9. **Clean up.** Set Orbo back to the release: `orbo sync --engine 0.8.3 --patchline release`. Tell the owner that they can remove the pre-release in the launcher.

### Tests

- The three mods are the test. `Net.java`, `Old.java` and the item must be reported with the right file and line. `Fine.java` must not.
- Run `orbo bump` a second time: the same findings in the same order.
- After the trial, `orbo api HytaleServer#SCHEDULED_EXECUTOR` without options still answers for 0.8.3.

### Done when

- [ ] `docs/plan/proof-bump.md` has every part of step 8, without personal paths
- [ ] At least one real break in the target version was named by `orbo bump` before the compiler ran in Gradle, and fixed by following the skill
- [ ] Every missed break has a test or an issue
- [ ] The file says plainly which parts were "could not check"

### Watch out for

- A pre-release can be broken by itself. Boot vanilla alone first. When that fails, note it, take the pre-release before it, and don't blame the mod.
- The netty transport may still be there in an early 0.9.0 pre-release. Then `Net.java` is no break yet but a removal warning. Write down what you see.
- Nothing from either game goes into the proof: names and counts only.

## T711 Close step 7 as 0.9.0

| | |
| --- | --- |
| Story | As someone who follows Orbo, I want one version that covers the whole life of a mod, from the first idea to the next Hytale update, so that what is left before 1.0 is only proof and polish |
| Spec | What Hytale modding allows today; Build order for the harness; How sure each part is; Skills; Manifest; The orbo command; Plugin files; Release; Legal and platform rules |
| Needs | T517, T613, T701, T702, T703, T704, T705, T706, T707, T708, T709, T710 |
| Owns | none |
| Edits | `orbo/.claude-plugin/plugin.json` (version), `orbo/package.json` (version), `orbo/server/index.mjs` (version), `orbo/README.md` (what this version has, the command list, what has been tested) |
| Size | S |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Find the places:** `grep -rn "0\.8\.0" orbo/.claude-plugin orbo/package.json orbo/server orbo/README.md docs/spec.md`. Take care: `0.8.0` is also a Hytale version. It stays in `orbo/requirements.json`, in `>=0.8.0 <0.9.0` and wherever Hytale is meant. Change only these to `0.9.0`:

| File | Where |
| --- | --- |
| `orbo/.claude-plugin/plugin.json` | `version` |
| `orbo/package.json` | `version` |
| `orbo/server/index.mjs` | `serverInfo` |
| `docs/spec.md` | the printed manifest under "Manifest" |
| `docs/spec.md` | the "is built" paragraph, step 2 |

2. **`docs/spec.md`, "Build order for the harness":** a new paragraph before the one about step 6. It starts `**Step 7 is built** as Orbo 0.9.0.` `check.mjs` reads the version from the first such sentence. Say: that all twenty skills exist; what `orbo bump`, `orbo pack --release` and the log watcher do; what the trial move found, in numbers from `docs/plan/proof-bump.md`; what ran on real Hytale, on which system, and what didn't. Write "Hytale 0.9.0" and "Orbo 0.9.0" in full wherever both could be meant.
3. **`docs/spec.md`, other places:**
   - "Skills": count the rows of the table and the folders in `orbo/skills/`. Both are 20, with five that only a person starts. The numbers in "Twenty skills" and "20 skills" must fit.
   - "The orbo command": rows for `orbo bump`, `orbo pack` with `--release`, and `orbo watch`.
   - "How sure each part is": a row for the version comparison and one for release checks, each with what it rests on.
   - "What Hytale modding allows today": the date at the top of the table, after opening each linked page again. The row "Networking" says what the trial saw.
   - "Legal and platform rules": open every link once. Correct what changed.
4. **`orbo/README.md`:** the paragraph "Orbo is being built in steps" says that everything planned is there, and that 1.0 follows after the evals and clean installs. Add the three commands, and `/orbo:release` and `/orbo:bump-engine`. Rewrite "What has been tested" from step 5.
5. **Prove the step's promise** ([plan](README.md#steps)): a trial move to a pre-release lists the real breaks. T710 did it. Here repeat only what later merges could have broken, on a computer with Hytale:

```
node check.mjs --no-skips
node orbo/tests/real/skill-facts.mjs
node orbo/tests/real/vanilla.mjs
node orbo/tests/real/canary.mjs
cd examples/moon-staff && node ../../orbo/scripts/orbo.mjs gate --full && node ../../orbo/scripts/orbo.mjs bump latest --patchline pre-release
```

   Expect: ready to merge; no wrong name in any skill; no new finding on vanilla; every break caught; green; and for the last one an answer with exit 0, 1 or 3 that you can explain. A newer pre-release than in T710 is welcome: add one line about it to the proof.
6. **Look at the whole set of skills once.** Start one interactive session in a mod with `claude --plugin-dir orbo` and look at `/context`. Note how much the list of skills takes. Two descriptions that would both load for the same request get their words separated: try "make a creature with a poison attack that drops a sword". Expect `npcs` and `items-and-spells`, and not all of them.
7. **`docs/plan/`:** set the Status of T701 to T711 to `done` where that was missed. Move what the builders wrote under "could not check" into [engine facts](engine-facts.md).
8. After the owner merges: `git tag -a v0.9.0 -m "Orbo 0.9.0"`. The owner does the tagging and pushing.

### Tests

- `node check.mjs` fails after the first file of step 1 and passes after the last.
- `orbo help` lists every command in the spec's table, and the table lists every command in `orbo help`.
- Search the repository for "coming in a later version" and "doesn't exist yet". Nothing that now exists may still be announced.

### Done when

- [ ] `node check.mjs` passes, and no `0.8.0` is left that means Orbo
- [ ] The pull request has the output of the commands in step 5 and names the system
- [ ] `docs/plan/proof-bump.md` is there, and the spec claims no more than it shows
- [ ] `docs/spec.md` and `orbo/README.md` claim nothing that wasn't run

### Watch out for

- If T710 ran without the pre-release game, say in the spec and the README that schemas and vanilla names across versions have not been compared yet.
- If Hytale 0.9.0 comes out before this closes, don't squeeze the move into this task. Close with the pin on 0.8.3, then move with "On the day of 0.9.0" as its own change.
