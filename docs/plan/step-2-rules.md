# Step 2: Lint, art and Java rules, the hook

This half of step 2 gives `orbo lint` its rules for models, animations, textures, particles, sounds, screens, Java and download size, then runs lint on every file Claude edits. T211, T214, T215, T217 and T218 can run at once as soon as the runner (T201) is merged; T212 and T213 follow T211, T216 follows T217, and T221 follows T207. Levels in every rule: an **error** is something the engine rejects, a limit Hytale documents, or a value the format doesn't have; anything that vanilla itself does is at most a **warning**.

## T211 Rule: models

| | |
| --- | --- |
| Story | As an artist, I want to hear that a model breaks a limit when I export it, so that I don't find out from an invisible staff in the game |
| Spec | Model rules the linter enforces |
| Needs | T201 |
| Owns | `orbo/scripts/lib/rules/models.mjs`, `orbo/scripts/lib/blocky.mjs`, `orbo/tests/samples/lint/models/` |
| Edits | none |
| Size | L |
| Proof | stand-in |
| Status | todo |

### Build

1. **Why this rule matters:** the server reads no models. A 300-node model, a made-up shape and a broken file all booted on 0.8.3 without one line in the log. Lint is the only check before a person looks.
2. **The format**, measured on all 3,252 vanilla models. A `.blockymodel` is JSON:

| Key | Holds |
| --- | --- |
| `nodes` | List of nodes. Always there |
| `format` | `character` (64 px per block) or `prop` (32). Missing in 2,227 vanilla files |
| `lod` | `auto`, `off`, `disappear` or `billboard`. May be missing. Not checked |
| node | `id` and `name` (text), `position` `{x,y,z}`, `orientation` `{x,y,z,w}`, `shape`, and optional `children` (more nodes) |
| `shape.type` | `box`, `quad` or `none` (a group) |
| `shape.settings.size` | Pixels: `{x,y,z}` for a box, `{x,y}` for a quad |
| `shape.stretch` | `{x,y,z}`. 1 is normal, below 0 is a mirror |
| `shape.shadingMode` | `flat`, `standard`, `fullbright` or `reflective`. Missing in 3 vanilla nodes |
| `shape.textureLayout` | Per face (`front`, `back`, `left`, `right`, `top`, `bottom`; a quad uses `front`): `offset` `{x,y}`, `mirror` `{x,y}` booleans, `angle` |

3. **`lib/blocky.mjs`** is shared with T212 and T213. Export:

```js
modelNodes(data)          // [{ node, path }] for every node, parents first. path: ['nodes', 0, 'children', 2]
faceSize(shape, face)     // [w, h] in pixels, or null
faceRect(face, [w, h])    // { x0, y0, x1, y1 } on the texture
assetObjects(ctx)         // [{ file, path, value }]: every JSON object inside the mod's `asset` files that can be read
readCommon(ctx, name)     // name is a path under Common/. { data: Buffer, file } from the mod, then ctx.game (file: null), else null
readModel(ctx, name)      // the parsed model from readCommon, or null. Cached per ctx in a WeakMap
```

4. **Checks for one file** (`check`, `needs: []`, applies to `kind` `model`). When `ctx.json(file).error` is set, return `[]`: the `json` rule (T205) reports it. `line` comes from `lineOf(path)`, `at` from `formatAt(path)`.

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| `nodes` missing or not a list | error | `This model has no list of nodes, so there is nothing to draw` | `Export it again from Blockbench with the Hytale Models plugin` |
| `modelNodes` gives more than 255 | error, at `nodes` | `This model has 256 nodes. The limit is 255` | `Every group counts, and so does every extra cube in a group. Merge cubes, or remove groups that only hold groups` |
| `shape.type` isn't one of the three | error | `Node "Blade" has the shape "sphere". Only box, quad and none exist` | `Build it from boxes and flat quads` |
| `shadingMode` is there and isn't one of the four | error | `Node "Rune" has the shading "shiny"` | `Use flat, standard, fullbright or reflective` |
| `angle` isn't 0, 90, 180 or 270 | error | `Face "front" of node "Blade" is turned by 45. Only 0, 90, 180 and 270 exist` | null |
| A box or quad has a size that is missing or not a number | error | `Node "Blade" has no size` | `Export it again from Blockbench` |
| A size isn't a whole number | warning | `Node "Blade" has the size 4 x 2.5 x 1. Sizes are whole numbers` | `Round it, and use stretch for the difference` |
| A stretch is 0 | warning | `Node "Blade" is stretched to 0, so nobody can see it` | `Remove the node, or set visible to false` |
| Any stretch, without its sign, is outside 0.7 to 1.3 (allow 0.0005) | one warning per file, at the worst node | `3 nodes are stretched outside 0.7 to 1.3. The worst is "Blade" at 2.4` | `Change the size instead. Stretch smears the painted pixels` |

   The worst is the one with the largest `Math.abs(Math.log(value))`. Leave zeros out of this count.
5. **The rectangle a face reads** (`faceRect`). The file holds no size for it, because the format has no free scaling: a face always shows its own size in pixels.
   - Size: `front` and `back` are x by y, `left` and `right` are z by y, `top` and `bottom` are x by z.
   - Start with `u = (w, 0)` and `v = (0, h)`. Make `u` negative when `mirror.x` is true, and `v` when `mirror.y` is.
   - Turn both by `angle`: 90 makes `(x, y)` into `(-y, x)`, 180 into `(-x, -y)`, 270 into `(y, -x)`.
   - The rectangle spans `offset` and `offset + u + v`. Y goes down.
   - Measured on 147,481 vanilla faces: 266 fall outside their texture. Without the turn it would be 8,998, and without the mirror 8,103.
6. **Checks for the whole mod** (`checkMod`), over `assetObjects`:
   - A **pair** is an object with a text `Model` ending `.blockymodel` and a text `Texture` ending `.png` (items, models, attachments), or an object with `CustomModel` and a list `CustomModelTexture`, once per entry's `Texture` (blocks). Skip an object that has only one half: the other comes from its `Parent`.
   - Skip a pair when both files are vanilla, or when either is in neither place. T207 reports missing files.
   - The texture's width is the big-endian number at byte 16 of the PNG, its height the one at byte 20. Skip it when the first 8 bytes aren't `89 50 4E 47 0D 0A 1A 0A`.
   - A rectangle outside `0,0` to `width,height`: one **warning** per pair, on the model file at the face when it is in the mod, else on the JSON file at its texture: `2 faces read outside Moon_Staff.png (64 x 64). The first is "front" of node "Blade", which reads 40,0 to 72,16`. Fix: `A face shows exactly its own size in pixels. Move it, enlarge the texture, or check that this texture belongs to this model`.
   - Density, for a model file in the mod with a `format`. A `character` model as `CustomModel`: **warning** on the JSON file, `This block uses a model made at 64 pixels per block. Blocks and props use 32`. A `prop` model as `Model`: `This uses a model made at 32 pixels per block. Characters, cosmetics, weapons, tools and food use 64`. Fix for both: `Convert the project in Blockbench and paint it at the right size`. Vanilla does the first in 107 of 2,256 pairs and the second in 7 of about 1,570, so these stay warnings.
   - **Effects on a part that isn't there.** Take each object with a text `Model` or `CustomModel` and at least one list named `Trails` or ending in `Particles` (items, models, blocks, deployables). For each entry with a text `TargetNodeName`, and with `TargetEntityPart` missing or `Self`, look for a node with that exact name in the model. Look also in the models under `DefaultAttachments` and `RandomAttachmentSets` of the same object. Not found: **warning** on the JSON file at `TargetNodeName`, `The model Moon_Staff.blockymodel has no part called "Tip", so this effect is not attached to it`, with the fix `Its parts are: Blade, Grip, Rune` (the first 10, sorted). Skip it when the model can't be read. The real server says nothing about this. Vanilla does it in 28 of 355 uses, so it is no error.
   - When `ctx.game` is null and at least one pair needs a vanilla file: `ctx.unchecked('Hytale is not installed, so 3 uses of vanilla models or textures were not compared', 'Install Hytale with the launcher, then run orbo lint again')`, once.
7. **"One texture per model, plus one per attachment"** can't be broken in this format: a model names no texture. A model painted on two textures shows up as faces outside the texture, which step 6 reports.
8. In the spec's table, add a column `Level` with the levels above, and change the row "Face area on the texture" to say that the area must lie inside the texture.

### Tests

Each sample is a small mod with `gradle.properties` (`hytale_version=0.8.3`). Write every model yourself. Make the PNG files with a throwaway script (`zlib.deflateSync` and `zlib.crc32`), and commit the files, not the script.

- `good/`: a model with exactly 255 nodes. A staff with a box, a quad and a `none` group, `format` `character`, used by an item with a 32 x 32 texture. Its four 8 x 16 faces touch the edge of the texture: `angle` 90 at offset 32,24; 180 at 32,32; 270 at 16,32; and `mirror.x` at 32,0. Leaving out the turn or the mirror makes this sample fail. A `prop` model used as a block. A node with stretch -1.
- `bad/too-many-nodes`: one root with 255 children gives the error at `nodes`, `256 nodes`.
- `bad/no-nodes` (`{}`), `bad/unknown-shape`, `bad/unknown-shading`, `bad/odd-angle` and `bad/no-size`: one error each.
- `bad/size-not-whole` and `bad/stretch-zero`: one warning each. `bad/stretch`: stretches 0.5, 1.4 and 2.4 give one warning that says `3 nodes` and `2.4`.
- `bad/face-off-texture`: an 8 x 16 face at offset 28,0 on 32 x 32 gives `1 face reads outside`, `28,0 to 36,16`.
- `bad/wrong-density`: a `character` model as `CustomModel`.
- `bad/effect-off-part`: an item whose `Particles` names the part `Tip`, and whose model has `Blade` and `Grip`. One warning with `no part called "Tip"` and `Blade, Grip`. In `good/`, one entry names a real part, one names a part of a default attachment, and one has `TargetEntityPart` `PrimaryItem` with a made-up part.
- `game/` holds one small model of your own. `bad/face-off-game-model` paints it with a texture from the mod that is too small: one warning, on the item's JSON file at `Texture`.

### Done when

- [ ] The sample test from T201 passes for `models`, and the pull request shows each bad sample passing lint before the check existed
- [ ] On a computer with Hytale, a throwaway script runs `check` over every vanilla model and prints no error. Expect about 12 files with a size warning and 767 with a stretch warning
- [ ] `node check.mjs` passes

### Watch out for

- Use `ctx.unchecked` only for something the person can fix. A gate with an `unchecked` entry never passes, so an entry that can't go away would hold every session.
- Names repeat inside 2,203 vanilla models. Don't report duplicates.
- One warning per kind and file keeps an adopted mod readable.
- A model plus its attachments reaches 326 nodes in vanilla. The limit is per file.

## T212 Rule: animations

| | |
| --- | --- |
| Story | As an animator, I want to know that a bone name doesn't match, so that I don't stare at a golem that won't move |
| Spec | Animation rules |
| Needs | T211 |
| Owns | `orbo/scripts/lib/rules/animations.mjs`, `orbo/tests/samples/lint/animations/` |
| Edits | none |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **The format**, measured on all 7,236 vanilla animations. A `.blockyanim` is JSON. The server doesn't read it, so nothing shows in a boot log.

| Key | Holds |
| --- | --- |
| `formatVersion` | 1. Missing in 4 vanilla files |
| `duration` | Length in frames, 60 a second. Whole and above 0 (9 to 600 in vanilla) |
| `holdLastKeyframe` | `true` stops on the last key, `false` loops |
| `nodeAnimations` | `{ "<node name>": { channels } }` |
| channels | Lists of keys, always all five: `position`, `orientation`, `shapeStretch`, `shapeVisible`, `shapeUvOffset` |
| key | `time` (whole frame), `delta`, `interpolationType` (`smooth` or `linear`, may be missing) |
| `delta` | `{x,y,z}`; `{x,y,z,w}` for `orientation`; a boolean for `shapeVisible`; `{x,y}` for `shapeUvOffset` |

2. **Checks for one file** (`needs: []`, `kind` `animation`). Return `[]` when `ctx.json(file).error` is set. At most one finding per kind, node and channel, on the first key that breaks it.

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| `nodeAnimations` missing or not an object | error | `This animation moves nothing: it has no nodeAnimations` | `Export it again from Blockbench with the Hytale Models plugin` |
| `duration` missing, not a number, or 0 and below | error | `This animation has no length` | `Set duration in frames. 60 frames is one second` |
| `interpolationType` is there and isn't one of the two | error | `The curve type "bezier" does not exist` | `Use smooth or linear` |
| `formatVersion` isn't 1 | warning | `formatVersion is missing` or `formatVersion is 2. The game's own files use 1` | null |
| `duration` or a `time` isn't whole | warning | `Frame 10.5 is not a whole frame` | null |
| `time` below 0 or above `duration` | warning | `The key at frame 70 is outside the animation, which ends at 60` | null |
| Two keys of one channel at one `time`, or a later key with an earlier time | warning | `Two keys share frame 10`, `The keys are out of order at frame 10` | null |
| A channel with an unknown name | warning | `"rotation" is not a channel` | `The channels are position, orientation, shapeStretch, shapeVisible and shapeUvOffset` |
| A channel missing | warning | `Node "Blade" has no shapeStretch list. The exporter always writes all five` | `Add "shapeStretch": []` |
| Two neighbouring `orientation` keys 179 degrees or more apart | warning | `Node "Blade" turns 180 degrees between frames 10 and 20, so it may turn either way` | `Add a key in between. A turn always takes the shortest way` |

   The angle is `2 * acos(min(1, |a·b|))` of the two quaternions, each divided by its length first, in degrees.
3. **Which models use an animation** (`checkMod`), from `assetObjects` in `blocky.mjs`:

| Where | Model | Animation |
| --- | --- | --- |
| `Server/Models/` | `Model`, plus each `Model` inside `DefaultAttachments`, `RandomAttachmentSets` and `ConditionalAttachments` | `AnimationSets.<name>.Animations[].Animation` |
| Any object with both | `Model` | `Animation` |
| Any object with both | `CustomModel` | `CustomModelAnimation` |
| `Server/Item/Animations/` | `Characters/Player.blockymodel` | `ThirdPerson`, `ThirdPersonMoving`, `ThirdPersonFace`, `FirstPerson` and `FirstPersonOverride`, in any object |

   - For `Server/Models/`, fill missing top-level keys from `Parent` when the parent is in the mod, up to 20 steps. Skip the file when the model still isn't known.
   - Keep a link only when the model or the animation is the mod's own.
   - Collect the node names of all models of one animation in one set. A shared animation moves bones that some of its models don't have.
   - "Moved names" are the keys of `nodeAnimations` with at least one key in any channel.
4. **Checks on the links:**

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| No moved name is in the set | error, on the animation when it is the mod's, else on the JSON file | `None of the 6 nodes this animation moves exist in Moon_Golem.blockymodel` | `Its nodes are: Body, Head, L-Arm` (first 8, then `...`) |
| A moved name is missing, but matches one without case, `-`, `_` and spaces | warning | `"R_Hand" is not a node of Moon_Golem.blockymodel, but "R-Hand" is` | `Names must match exactly` |
| Keys in `shapeStretch`, `shapeVisible` or `shapeUvOffset` for a name whose nodes all have the shape `none`, in every model | warning | `"Arm" is a group without a shape, so its shapeStretch keys do nothing` | `These channels change only the node's own cube, not its children. Move the keys to the child` |

   Measured on vanilla: the first happens in 0 of 4,113 animations, the second in 67, the third in 193 of 11,456 pairs. A name that is simply missing happens in 59 of 100 pairs, so don't report it.
   - When `ctx.game` is null and a link needs a vanilla file, call `ctx.unchecked` once, worded as in T211.
5. **No rule for these, on purpose.** Write them as a comment in the file:
   - The loop seam: 516 vanilla loops end away from where they start. The `animation` skill (T605) has a step for looking at it.
   - A turn exported as a full circle: both keys hold the same quaternion, so the file shows no turn at all.
   - The hit frame: it lives in the feature spec (T404).
6. In the spec's "Animation rules", add that `.blockyanim` has exactly two curve types, and name the five channels as the file spells them.

### Tests

Samples as in T211, with `gradle.properties` and your own files. The model has the nodes `Body`, `Head`, `L-Arm`, `R-Arm`, `R-Hand` and the empty group `Root`.

- `good/`: a loop of 60 frames that moves `Body` and `Head`, with turns of 90 and 170 degrees, a negative stretch, one name that the model doesn't have, and a key without `interpolationType`. A second animation used by two models, each with half its names.
- `bad/no-node-animations`, `bad/no-duration` and `bad/curve-type`: one error each.
- `bad/keys`: frame 70 of 60, two keys at 10, a key at 10.5 and `rotation` as a channel name. One warning each.
- `bad/half-turn`: quaternions `0,0,0,1` and `0,1,0,0` at frames 10 and 20 give `180 degrees`.
- `bad/no-bone-matches`: the names `Bone1` and `Bone2` give the error, and the fix lists `Body`.
- `bad/bone-spelling`: `R_Hand` gives a warning that names `R-Hand`.
- `bad/dead-channel`: `shapeVisible` keys on `Root`.
- `game/` holds your own small `Common/Characters/Player.blockymodel`. In `good/`, an animation of the mod is used from `Server/Item/Animations/` and moves one of its nodes.

### Done when

- [ ] The sample test passes for `animations`, and the pull request shows each bad sample getting through before
- [ ] On a computer with Hytale, a throwaway script runs `check` over every vanilla animation and prints no error
- [ ] `node check.mjs` passes

### Watch out for

- `q` and `-q` are the same turn. That is why the dot product loses its sign.
- Rounding can give a dot product of 1.0000001. `acos` then returns `NaN`, which is never above 179. Keep the `min`.
- A node may be called `constructor`. Use `Object.keys` and a `Set`, never `name in object`.

## T213 Rule: textures and icons

| | |
| --- | --- |
| Story | As an artist, I want to know that a texture or icon has the wrong size or isn't really a PNG, so that I fix the export and not the game |
| Spec | Model rules the linter enforces; Texture rules |
| Needs | T211 |
| Owns | `orbo/scripts/lib/rules/images.mjs`, `orbo/scripts/lib/png.mjs`, `orbo/tests/samples/lint/images/` |
| Edits | `orbo/scripts/lib/blocky.mjs` (reads the texture's size through `png.mjs`) |
| Size | S |
| Proof | stand-in |
| Status | todo |

### Build

1. **`lib/png.mjs`** exports `pngInfo(buffer)`, which returns `{ width, height, depth, colour, interlaced }`, or `null` when it isn't a PNG. It reads the first 33 bytes by hand:

| Byte | Holds |
| --- | --- |
| 0 to 7 | `89 50 4E 47 0D 0A 1A 0A` |
| 12 to 15 | The letters `IHDR` |
| 16 and 20 | Width and height, 4 bytes each, big-endian |
| 24, 25, 28 | Bit depth, colour type, interlace (0 or 1) |

   Fewer than 33 bytes, other letters, or a side of 0 give `null`. Source: the PNG specification, section 11.2.2.
2. Also export `imageKind(buffer)` for a file that isn't a PNG: `FF D8 FF` is `JPEG`, `GIF8` is `GIF`, `RIFF` with `WEBP` at byte 8 is `WebP`, `DDS ` is `DDS`, 0 bytes is `empty`, everything else `null`.
3. **The rule** has the id `images`, `needs: []`, and applies to `kind` `image`. Open the file and read 33 bytes with `fs.readSync`. Don't use `ctx.text`, which reads the whole file as text. A file that can't be opened: `ctx.unchecked('<path> could not be opened: <code>', 'Close the program that uses it, then run orbo lint again')`. On Windows a painting program can lock a file and give `EBUSY` or `EPERM`.

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| Not a PNG | error | `This is not a PNG file. It is a JPEG`, `This file is empty`, or `This is not a PNG file` | `Open it in your painting program and export it as PNG. Renaming does not convert it` |
| Under `Common/Icons/ItemsGenerated/` and not 64 x 64 | warning | `This icon is 48 x 48. Item icons are 64 x 64` | `Export it again at 64 x 64` |
| Under `Common/Icons/ModelsGenerated/` and not 128 x 128 | warning | `This icon is 64 x 64. Model icons are 128 x 128` | the same with 128 |
| Under `Common/BlockTextures/` and not 32 x 32 | warning | `This block texture is 64 x 64. Blocks use 32 pixels per block` | `Paint it at 32 x 32` |
| Under one of the model folders, with a side that isn't a multiple of 32 | warning | `This texture is 30 x 64. Each side must be a multiple of 32` | `Enlarge the canvas. Don't scale the painting, or the faces move` |
| Interlaced | warning | `This PNG is interlaced. None of the game's are` | `Turn off interlacing (Adam7) when you export` |

   Model folders: `Blocks/`, `Items/`, `NPC/`, `Characters/`, `Cosmetics/`, `Resources/`, `Consumable/` and `VFX/`, under `Common/`.
4. **What vanilla does**, measured on its 11,974 PNG files, so you can judge a complaint: all are real PNG and none is interlaced. Of the model folders, 2 of 1,526 files in `Blocks/` break the rule of 32, and none elsewhere. One of 1,007 block textures isn't 32 x 32. All 4,547 item icons are 64 x 64, and all 270 model icons 128 x 128.
5. **Folders without a size rule:** `Icons/` outside the two above, `UI/`, `Sky/`, `ScreenEffects/`, `TintGradients/` (256 x 16), `Particles/` and `Trails/`. They only get the PNG and interlace checks.
6. In `blocky.mjs`, replace the two numbers read by hand with `pngInfo`. Behaviour stays the same.
7. **What the file can't say.** Light painted into the texture, pure black and white, grain, small glow and one palette per faction or element are for eyes. The `textures` skill (T604) teaches them, and its screenshot loop checks them. Whether an item's icon exists is T207.

### Tests

Samples with `gradle.properties` and your own tiny PNG files of one colour, made as in T211.

- `good/`: a 64 x 64 item icon, a 128 x 128 model icon, a 32 x 32 block texture, a 32 x 96 texture in `Common/Items/`, a 256 x 16 file in `Common/TintGradients/`, a 20 x 20 file in `Common/UI/Custom/`, and `Moon.PNG` in capitals.
- `bad/not-a-png`: `Moon.png` starting with `FF D8 FF E0` gives the error with `It is a JPEG`.
- `bad/empty`: a file of 0 bytes. `bad/cut-short`: the first 20 bytes of a real PNG.
- `bad/icon-size`: 48 x 48 and 64 x 64 in the two icon folders, two warnings. `bad/block-size`: 64 x 64.
- `bad/not-32`: 30 x 64 in `Common/Items/`. `bad/interlaced`: byte 28 is 1.

### Done when

- [ ] The sample test passes for `images` and still passes for `models`
- [ ] On a computer with Hytale, a throwaway script runs `check` over every vanilla PNG: no error, and 3 size warnings
- [ ] `node check.mjs` passes

### Watch out for

- Git must not change line ends in these files. `.gitattributes` already marks `*.png` as binary.
- Report one size problem per file. A 30 x 30 block texture gets the block message only.
- The server doesn't look at image sizes: a 48 x 48 icon and a 30 x 30 texture booted without a word. So these stay warnings.

## T214 Rule: particles

| | |
| --- | --- |
| Story | As a modder making a spell, I want to hear that an effect is broken or too heavy before I start the game, so that my friends' frame rate survives it |
| Spec | Visual effects |
| Needs | T201, T203 |
| Owns | `orbo/scripts/lib/rules/particles.mjs`, `orbo/tests/samples/lint/particles/` |
| Edits | none |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. The rule has the id `particles`, `needs: []`, and applies to `.particlespawner` and `.particlesystem` under `Server/Particles/`. It works without schemas on purpose: its limits are fixed numbers. Types, unknown keys and allowed words come from the `schema` rule (T205). Names of spawners and textures come from `references` (T207).
2. Return `[]` when `ctx.json(file).error` is set. When a file has a `Parent`, skip every check marked with a star: the missing part may come from there.
3. **Spawner checks.** The three starred errors and the key above 100 were refused by the real 0.8.3 server, with `Can't be null!`, `Map can't be empty!` and `Must be less than or equal to 100`.

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| `Particle` missing \* | error | `This spawner has no Particle, so the server refuses it` | `Add "Particle" with a Texture and an Animation` |
| `Particle.Texture` missing or empty \* | error | `Particle has no Texture` | `Name a PNG under Common/Particles/` |
| `Particle.Animation` missing or `{}` \* | error | `Particle has no Animation keys. It needs at least one` | `Add a key such as "0". Keys are percentages of the particle's life` |
| An `Animation` key above 100 | error | `Animation has the key "120". Keys are percentages of the particle's life, from 0 to 100` | null |
| `MaxConcurrentParticles` above 512 | warning | `MaxConcurrentParticles is 900. The client stops at 512` | `Use fewer and larger particles` |
| The same, from 257 to 512 | warning | `MaxConcurrentParticles is 300. 97 of 100 vanilla spawners stay at 256 or less` | the same |
| `MaxConcurrentParticles` below 0 | warning | `MaxConcurrentParticles is -5. It can't be below 0` | null |
| `RenderMode` is `Erosion` and `LightInfluence` is above 0 | warning | `LightInfluence takes the glow away from an Erosion particle` | `Set LightInfluence to 0, or use BlendLinear for something that should not glow` |
| `ParticleCollision.BlockType` is there and isn't `None`, and `Action` is missing or `Expire` | warning | `Every particle is tested against blocks, only to be removed on contact` | `A shorter ParticleLifeSpan costs less` |
| `VelocityStretchMultiplier` isn't 0, and `ParticleRotationInfluence` isn't `Velocity` or `BillboardVelocity` | warning | `VelocityStretchMultiplier does nothing here` | `Set ParticleRotationInfluence to BillboardVelocity and ScaleRatioConstraint to None` |

4. **System checks:**

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| `Spawners` missing or `[]` \* | error | `This particle system has no Spawners, so the server refuses it` | `Add at least one entry with a SpawnerId` |
| More than 255 `Spawners` | warning | `This system has 300 spawners. The field reference allows 255` | null |
| A group's `MaxConcurrent` above 10 | warning | `MaxConcurrent is 50. The client stops at 10` | null |
| `CullDistance` above 0 and below 1 | warning | `CullDistance is 0.5. Below 1 the client uses 40` | null |
| `CullDistance` above 200 | warning | `This effect is still drawn from 500 blocks away` | `Leave CullDistance out for 40, or choose the distance at which it stops mattering` |

5. **The whole effect** (`checkMod`), for each system in the mod: add up, for each group, `min(512, MaxConcurrentParticles of its spawner)` times the number of spawners that live at once. That number is `min(10, MaxConcurrent or 1)` when the group has a `SpawnRate`, else 1. Look spawners up by `id` among the mod's own files, and count a vanilla one as 0. Above 1,000 gives a **warning** on the system: `At least 1,536 particles can be alive at once in this effect. 99 of 100 vanilla effects stay under 1,000`, with the fix `The largest is Moon_Sparks with 512`.
6. **Where the limits come from.** The caps of 512 and 10, the default of 40, the lost glow and the useless stretch are in the field descriptions of the real schemas. The rest was counted in vanilla, which has 2,470 spawners and 802 systems by name. `MaxConcurrentParticles` has a median of 8, 90 of 100 stay at 100 or less, and 3 are above 512. Vanilla breaks each warning above somewhere: 299 of 1,429 `Erosion` spawners have light, 44 spawners collide only to expire, 19 systems are drawn past 200. So none of them can be an error.
7. **Don't report a missing `CullDistance`.** The schema's default is 40, and 472 of 802 vanilla systems leave it out. Correct the bullet in the spec: "`CullDistance` is 40 unless you set it".
8. **Not rules:**
   - `SpawnRate` times lifetime above the maximum: 26 of 100 vanilla spawners do it, to keep a steady number alive.
   - The layer table, using `Distortion` rarely, and firing effects from the interaction's `Effects` block first. The `vfx` skill (T606) teaches those.

### Tests

Samples with `gradle.properties` and your own files. They need neither Hytale nor schemas.

- `good/`: a system with three groups and `CullDistance` 60. Its spawners: an `Erosion` core with `LightInfluence` 0 and keys `0`, `50` and `100`; a `BlendAdd` spark with `BillboardVelocity` and a stretch; and one with only a `Parent` and 200 particles. A second system without `CullDistance`.
- `bad/no-particle`, `bad/no-texture`, `bad/no-animation`, `bad/empty-animation`, `bad/key-over-100` and `bad/no-spawners`: one error each.
- `bad/too-many`: 900 and 300 give two warnings with different texts.
- `bad/erosion-lit`, `bad/collision-expire`, `bad/useless-stretch`, `bad/group-max` and `bad/cull-distance` (one system with 0.5, one with 500).
- `bad/heavy-effect`: three groups of 512 give `At least 1,536`. Each of the three spawners also gets the warning for 257 to 512, so `expect.json` lists four findings.

### Done when

- [ ] The sample test passes for `particles`, and the pull request shows each bad sample getting through before
- [ ] On a computer with Hytale, a throwaway script runs `check` over all vanilla particle files and prints no error
- [ ] `node check.mjs` passes

### Watch out for

- Write large numbers with `toLocaleString('en-US')`, so every computer prints `1,536`.
- `Particle` can be there and be `null`. Treat that as missing.
- The server accepts 900 particles and 300 groups without a word. Only the client has those limits, so the boot gate never finds them.

## T215 Rule: sounds

| | |
| --- | --- |
| Story | As a sound designer, I want to know that a stereo file is used in the world, so that the server doesn't refuse my whole pack |
| Spec | Sound |
| Needs | T201, T202, T203 |
| Owns | `orbo/scripts/lib/rules/sounds.mjs`, `orbo/scripts/lib/ogg.mjs`, `orbo/tests/samples/lint/sounds/` |
| Edits | none |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **`lib/ogg.mjs`** exports `oggInfo(buffer)`, which returns `{ channels, rate }`, or `null` when it isn't Ogg Vorbis. It needs only the first 320 bytes:
   - Bytes 0 to 3 are `OggS`. Byte 26 is the number of segments, `n`. The first packet starts at `27 + n`.
   - In the packet: byte 0 is `1`, bytes 1 to 6 are `vorbis`, byte 11 is the number of channels, and bytes 12 to 15 are the sample rate, little-endian.
   - Too short, other letters, 0 channels or a rate of 0 give `null`. Source: the Vorbis I specification, section 4.2.2. All 6,270 vanilla files read this way.
   - Export `soundKind(buffer)` for the message: `RIFF` with `WAVE` at byte 8 is `WAV`, `ID3` or `FF Fx` is `MP3`, `fLaC` is `FLAC`, `OpusHead` at the start of the packet is `Opus`, 0 bytes is `empty`.
2. **Files** (`check`, `needs: []`, `kind` `sound`). Read 320 bytes with `fs.readSync`, as T213 does. Not Ogg Vorbis is an **error**: `This is not an Ogg Vorbis file. It is a WAV`. Fix: `Export it as Ogg Vorbis. Renaming does not convert it`. The server says `is not a valid Ogg Vorbis file` and refuses the pack.
3. **How a sound is wired.** `Server/Audio/SoundEvents/<name>.json` has `Layers`, each with `Files` (paths under `Common/`, starting `Sounds/`) and an optional `Looping`. 1,353 of 1,576 vanilla events take parts from a `Parent`. Use `Layers` from the event itself or its nearest ancestor that has them, up to 20 steps.
4. **Where a vanilla event is:** `game.pathOf('Audio/SoundEvents', 'SFX_X')` from T202 gives its path in the archive, or `null`.
5. **What an event is** (`eventInfo(ctx, name)`): look in the mod first, then in the game. Return `{ channels: Set, looping }`, where `looping` is true when any layer has `Looping: true`. Return `null` when the event or one of its files can't be found or read. T207 reports missing names.
6. **What each field needs** (`checkMod`). Measured by booting 0.8.3 with one wrong sound per field. Vanilla uses these fields 4,212 times and breaks none.

| File under `Server/` | Field | Needs |
| --- | --- | --- |
| anywhere | `WorldSoundEventId` | mono |
| `Item/Items/` | `AmbientSoundEventId` | mono, looping |
| `Item/Items/` | `InteractionSoundEventId` | mono, not looping |
| `Item/Items/` | `Bench.CompletedSoundEventId`, `Bench.FailedSoundEventId`, `Bench.BenchUpgradeSoundEventId`, `Bench.BenchUpgradeCompletedSoundEventId` | mono, not looping |
| `Item/Items/` | `Bench.LocalOpenSoundEventId`, `Bench.LocalCloseSoundEventId` | not looping |
| `Item/Items/` | `Tool.HitSoundLayer`, `Tool.IncorrectMaterialSoundLayer`, `Tool.Specs[].HitSoundLayer` | mono |
| `Item/Block/Sounds/` | each value in `SoundEvents` | mono, not looping |
| `Audio/ItemSounds/` | each value in `SoundEvents` | **stereo**, not looping |
| `Projectiles/` | `HitSoundEventId`, `MissSoundEventId`, `BounceSoundEventId`, `DeathSoundEventId` | mono |
| `ProjectileConfigs/` | `LaunchWorldSoundEventId` | mono, not looping |
| `ProjectileConfigs/` | `LaunchLocalSoundEventId` | not looping |
| `ProjectileConfigs/` | `ProjectileSoundEventId` | mono |
| `Models/` | `AnimationSets.<name>.Animations[].SoundEventId` | mono |

   Keep this as one table in the code. Walk the JSON of each `asset` file under these folders and match the last keys of the path. A value that isn't text is an event written in place: skip it.
7. **Findings**, on the JSON file and field:

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| Needs mono, all files stereo | error | `"Moon_Hum" is stereo, and WorldSoundEventId plays in the world, so it must be mono` | `Mix Sounds/Moon/Hum.ogg down to one channel` (or `Choose a mono event`, when it is vanilla) |
| Needs stereo, all files mono | error | `"Moon_Click" is mono, and item sounds must be stereo` | `Export the file with two channels` |
| Needs either, and the files are mixed | warning | `"Moon_Hum" mixes mono and stereo files, and WorldSoundEventId needs mono` | the first file that is wrong |
| Must loop and doesn't | error | `"Moon_Hum" has no looping layer, and AmbientSoundEventId needs one` | `Set "Looping": true on a layer` |
| Must not loop and does | error | `"Moon_Hum" loops, and InteractionSoundEventId needs a sound that ends` | `Use an event without "Looping"` |

   The server refuses the pack for the errors, with `is Stereo instead of Mono` and the like. What it does with a mixed event wasn't measured, so that is a warning.
8. **`WorldRemovalSoundEventId` accepts stereo**, and so do all the `Local...` and `Player...` fields and an item's own `SoundEventId`. Don't report them.
9. When `ctx.game` is null and a field names an event that isn't in the mod: `ctx.unchecked('Hytale is not installed, so 4 vanilla sounds were not checked for mono', 'Install Hytale with the launcher, then run orbo lint again')`, once.
10. **No rule for sound names in Java.** An unknown name fails silently there, but as text it looks like any other word. The `audio` skill (T607) teaches looking the index up once and checking it, and reusing vanilla events first.
11. In the spec, correct the bullet "World sounds must be mono" to name `WorldSoundEventId` and block, tool, projectile and creature sounds, and add that item drag and drop sounds must be stereo.

### Tests

Samples with `gradle.properties` and your own files. An Ogg file for a sample is only its first page, 58 bytes, which is enough for this rule: `OggS`, 0, 2, eight zeros, four bytes of serial number, eight zeros, 1, 30, then `1`, `vorbis`, four zeros, the channels, the rate in 4 bytes, 12 zeros, `0xB8`, 1. Write them with a throwaway script. Say in `orbo/tests/samples/lint/sounds/README.md` that they hold no sound.

- `good/`: a mono event with `Looping` as `AmbientSoundEventId`, a mono event as `WorldSoundEventId`, a stereo event as `LocalSoundEventId` and as `WorldRemovalSoundEventId`, a stereo event in `Audio/ItemSounds/`, and an event that takes `Layers` from its `Parent`.
- `bad/not-ogg`: a file that starts with `RIFF....WAVE` gives the error with `It is a WAV`.
- `bad/stereo-in-world`: one stereo event in `WorldSoundEventId`, a block sound set, `Tool.Specs[0].HitSoundLayer` and a model's animation. Four errors, each with its `at`.
- `bad/stereo-through-parent`: the child has no `Layers`, the parent is stereo.
- `bad/mono-item-sound`, `bad/ambient-not-looping`, `bad/interaction-loops` and `bad/mixed`.
- `game/` holds one stereo event of your own with its file. `bad/stereo-game-sound` uses it as `WorldSoundEventId`: one error with the fix `Choose a mono event`. This also proves `pathOf`.

### Done when

- [ ] The sample test passes for `sounds`, and the pull request shows each bad sample getting through before
- [ ] On a computer with Hytale, a throwaway script runs both parts over the vanilla files with the game as the mod: no findings
- [ ] `node check.mjs` passes

### Watch out for

- T201 marks the samples as `-text`, so Git leaves the bytes of an `.ogg` alone. Check with `git diff --stat` that it says `Bin`.
- Parent loops exist in broken mods. Stop at 20 steps and return `null`.
- Vanilla's own sounds come with the game. Never suggest copying one into the mod to change it.

## T216 Rule: screens

| | |
| --- | --- |
| Story | As a modder with a shop screen, I want a mistyped element name caught at my desk, so that it doesn't crash a player's game |
| Spec | Text and screens |
| Needs | T201, T217 |
| Owns | `orbo/scripts/lib/rules/ui.mjs`, `orbo/tests/samples/lint/ui/` |
| Edits | none |
| Size | L |
| Proof | stand-in |
| Status | todo |

### Build

1. **The syntax**, from the official custom UI pages (`hytalemodding.dev/en/docs/official-documentation/custom-ui`, with `/markup`) and all 166 vanilla files. Files live under `Common/UI/Custom/`.

| Form | Example |
| --- | --- |
| Element | `Label #Title { Text: "x"; }`, where `#Title` is its id |
| Another file, at the top level | `$C = "../Common.ui";`, relative to this file |
| Named value or template | `@Gap = 8;`, `@Row = Group { ... };` |
| Use of a template | `$C.@Button #Buy { @Label = "x"; }`, or `@Row #First {}` |
| Spread | `Style: (...$C.@TitleStyle, FontSize: 20);` |
| Property values | numbers, `true`, `"text"`, `(A: 1, B: 2)`, `Name(A: 1)`, `[1, 2]`, `#rrggbb`, `#rrggbb(0.5)`, `#rrggbbaa`, `%language.key`, and sums of these |
| Comment | `// to the end of the line` |

   Text is in double quotes with `\"` and `\\`, and **may run over several lines**, as in 10 vanilla files.
2. **`readUi(text)`**, exported from `ui.mjs`, returns `{ error, files, ids, declared, uses, texts }`. Each entry carries its line. Split the text into tokens first. Read a colour (`#` and exactly 6 or 8 hex digits, then no letter or digit) before an id, or `#ffffff` becomes an element.
3. **Checks for one file** (`kind` `ui`, `needs: []`):

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| A bracket or a text isn't closed, or closes the wrong one | error | `The { on line 12 is never closed`, `This ) closes the { on line 12`, `The text that starts here is never closed` | null |
| `$X` is used but not declared | error | `$C is not declared in this file` | `Add $C = "../Common.ui"; at the top` |
| `$X = "..."` names a file that is in neither the mod nor the game | error | `No screen file at Common/UI/Custom/Comon.ui` | closest path in the mod with the same file name, else null |
| `@Name` is used, but declared neither here nor as a parameter | warning | `@Gapp is not declared in this file` | closest declared name |
| `$X.@Name` isn't declared in that file | warning | `Common.ui has no @Buton` | closest declared name |
| An image path fits neither the file nor its `@2x` form | warning | `No image at Common/UI/Custom/Moon/Bg.png` | null |
| Words in `Text`, `TooltipText`, `PlaceholderText` or `NoItemsText` that hold a letter | warning | `"Buy now" is written into the screen, so it can't be translated` | `Set it from Java with a Message, or use %server.<key>` |
| `SlotsPerRow` of an `ItemGrid` below 1, or below 3 with `InfoDisplay: Adjacent` | error | `SlotsPerRow is 0. The client disconnects below 1` | null |

   - After a bracket or text error, report that one and stop with this file.
   - `Bg.png` is fine when only `Bg@2x.png` exists: 211 vanilla images do that.
   - Vanilla breaks none of the errors. It has 3 undeclared `@` names, 1 missing template, 12 missing images and 34 literal texts, which is why those are warnings. The two limits for `ItemGrid` come from the Update 8 notes.
   - When `ctx.game` is null and a `$` file isn't in the mod, don't report it. Call `ctx.unchecked` once, worded as in T211.
4. **Selectors in Java** (`checkMod`). Use `readJava` from `java-text.mjs` (T217). Look only at Java files that import from `com.hypixel.hytale.server.core.ui.builder`, and only at the calls below. This keeps `map.remove("#x")` out.

| Call | Selector is |
| --- | --- |
| `set`, `setNull`, `setObject`, `clear`, `remove`, `insertBefore`, `insertBeforeInline`, `appendInline` | argument 1 |
| `append(path)` | none: argument 1 is a file |
| `append(selector, path)` | argument 1. Argument 2 is a file |
| `addEventBinding(type, selector, ...)` | argument 2 |

   - From each text in that argument, take every `#` followed by a letter and more letters, digits or `_`. `"#List[0] #Title.TextColor"` gives `#List` and `#Title`.
   - When the text is joined to something with `+`, leave out an id that touches the join: `"#Slot" + i` gives nothing, and `"#List[" + i + "] #Title"` gives both.
   - A file argument such as `"Pages/Shop.ui"` is relative to `Common/UI/Custom/`. In neither the mod nor the game: **error**, `No screen file "Pages/Shp.ui"`.
5. **What a selector is compared with:** the ids in every `.ui` file of the mod, in every vanilla file these files or the Java files name (follow `$` through both), and any `#Name` inside the texts given to `appendInline` and `insertBeforeInline`.

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| The id is in none of them | error, on the Java line | `No screen has an element "#Titel". A selector that matches nothing can crash the player's game` | `Closest names: #Title` |
| It exists, but in no file that this Java file appends, and this file appends at least one, all by literal path | warning | `"#Title" is in Pages/Shop.ui, which this file never appends` | null |

   Closest names: at most 3, with an edit distance of 2 or less, ignoring case. When `ctx.game` is null and a named file isn't in the mod, leave this Java file's selectors out and count them in the `unchecked` line.
6. **Say what this can't see**, in a comment at the top of `ui.mjs` and in the spec's "Text and screens":
   - Selectors built at run time or held in a constant, elements added or removed while the screen is open, and whether the element has the property that is set.
   - How it looks. The client check still opens every tab.
   - Whether an event handler sends an update. `addEventBinding` without the last `boolean` locks the screen until one arrives. The `ui-and-text` skill (T704) teaches that.
   - Whether a `%key` exists is for the language rule (T209).

### Tests

Samples with `gradle.properties` and your own files. The game's files come from `game/`, as T201 describes.

- `good/`: `Pages/Shop.ui` with one of each form in step 1, a text over two lines, the colours `#ffffff` and `#112233(0.5)`, and a `%server.shop.title`. `Common.ui` beside it. `ShopPage.java` that appends the page, sets `#Title.Text`, `#List[0] #Price.Text` and `"#List[" + i + "] #Price.Text"`, appends inline markup with `#Extra` and then sets it, and calls `names.remove("#nothing")` on a map in a file without the import.
- `bad/unclosed`, `bad/wrong-bracket` and `bad/unclosed-text`: one error each, with the line of the opening.
- `bad/missing-file`: `$C = "Comon.ui"`, and `append("Pages/Shp.ui")` in Java. Two errors. The rule can only say this with a game to look in, so add `game/` with your own `Common/UI/Custom/Shared.ui`, which `good/` also uses.
- `bad/undeclared`: `$D.@Button` is an error, `@Gapp` a warning.
- `bad/selector`: `#Titel` in `set` and in `addEventBinding`. Two errors with the fix `Closest names: #Title`.
- `bad/other-page`: the class appends `Pages/A.ui` and sets an id that is only in `Pages/B.ui`.
- `bad/literal-text` and `bad/slots-per-row`.

### Done when

- [ ] The sample test passes for `ui`, and the pull request shows each bad sample getting through before
- [ ] On a computer with Hytale, a throwaway script runs `check` over the 166 vanilla screens and prints no error
- [ ] `node check.mjs` passes

### Watch out for

- The server doesn't read these files either. An unbalanced screen booted without a line in the log.
- Paths in `.ui` files use `/`. Join them with `path.posix`, or Windows gives `\` and nothing matches.
- Names compare with exact case. Windows and macOS open `common.ui` for `Common.ui` in a folder, but never inside a jar.

## T217 Rule: Java

| | |
| --- | --- |
| Story | As a modder using Claude, I want old Hytale habits caught in the line that has them, so that I learn the new call before the build fails |
| Spec | Update 8 traps; Custom event pattern; Threads and the entity store; Saved data; What Hytale modding allows today |
| Needs | T201 |
| Owns | `orbo/scripts/lib/rules/java.mjs`, `orbo/scripts/lib/java-text.mjs`, `orbo/tests/samples/lint/java/` |
| Edits | none |
| Size | L |
| Proof | stand-in |
| Status | todo |

### Build

1. **`lib/java-text.mjs`** reads Java as text, without a compiler. Export `readJava(text)`:

```js
{ code,        // as long as the text. Comments, and what is inside quotes, are spaces. Line ends stay
  strings,     // [{ start, end, value }], including text blocks in """
  package, imports,   // [{ name, star, isStatic, start }]
  classes,     // [{ name, abstract, parent, interfaces, start, end }], also inner classes and records
  line(offset), args(offset) }   // args: [{ start, end }] of the call whose ( is at offset, split at top-level commas
```

   Every pattern below runs on `code`, so a comment or a text can't match. Handle `//`, `/* */`, `'"'`, `"\""` and `"""`.
2. **What a name means.** `isType(file, 'EcsEvent', 'com.hypixel.hytale.component.system')` is true when the file imports that class or that package with `*`, or writes the full name. Every check on a Hytale class uses it, so a mod's own class with the same name isn't touched.
3. The rule has the id `java`, `needs: []`, and applies to `kind` `java` inside the folders in `config.java`. Tests and scenarios are left out: they may do strange things on purpose.
4. **Update 8 traps** (`check`). Each was looked up on 0.8.3 with `orbo api`.

| Pattern | Level | Message | Fix |
| --- | --- | --- | --- |
| `HytaleServer.SCHEDULED_EXECUTOR`, or its static import | error | `HytaleServer.SCHEDULED_EXECUTOR is gone since 0.8` | `getTaskRegistry().schedule(task, delay, unit, world)` |
| `.scheduleAfter(` on a name declared as `World` in this file, or on `getWorld()` | error | `World.scheduleAfter is gone since 0.8` | the same |
| `.stopIndividualWorld()` with nothing between the brackets | error | `stopIndividualWorld() without arguments is gone since 0.8` | `stopIndividualWorldAsync(), or Universe.get().removeWorld(name)` |
| `.getWorldMapTracker()` on a name declared as `Player` in this file | error | `Player.getWorldMapTracker() is gone since 0.8` | `Call it on the PlayerRef` |
| A class that isn't abstract, implements `PermissionProvider` directly, and has no `getUsersInGroup(` | error | `PermissionProvider needs getUsersInGroup(String) since 0.8` | `orbo api PermissionProvider` |
| A method `interactWithBlock` or `simulateInteractWithBlock` is declared without a `ChunkGrid` parameter, in a class with a parent | error | `Block interactions carry a ChunkGrid since 0.8` | `orbo api SimpleBlockInteraction#interactWithBlock` |
| `.isCollidable(` in a file that imports from `com.hypixel.hytale`, when no Java file in the mod declares that method | warning | `isCollidable is gone since 0.8` | `Use the Intangible component, and Targetable if it can still be selected` |
| The type `NPCEntity` from `com.hypixel.hytale.server.npc.entities` | warning | `NPCEntity is marked for removal` | `NPCComponent and the entity's own components` |
| `getUITypeRegistry(` in a file that imports from `com.hypixel.hytale` | warning | `The docs mark getUITypeRegistry as not for use` | `Keep screens behind your own interface` |

   **"Interaction chains that loop back"** is a trap in JSON, not in Java. The real server logs a `StackOverflowError` for `Failed to dispatch event LoadedAssetsEvent` and then boots. T207 finds a loop through `Next`, and the boot gate (T302) reports the rest.
5. **Networking that goes in 0.9.0** (`check`, warning): `<name> goes away in 0.9.0, when Netty is replaced`, with the fix `See docs.hytale.com/server/netty-transport-migration`. The spec says Orbo blocks new code that uses it: lint says so at once, and gate 2 (T307) fails, because the compiler sees these as marked for removal. Match imports and full names:
   - packages `com.hypixel.hytale.server.core.io.netty` and `com.hypixel.hytale.protocol.io.netty`;
   - `QUICTransport`, `TransportType.QUIC` (both in `com.hypixel.hytale.server.core.io.transport`), `PendingStreamHandler`, `StreamConnectionHandlerAdapter` (in `...core.io.stream`);
   - `StreamManager.GAME_STREAM_PRIORITY`, `StreamManager.DEFAULT_AUXILIARY_PRIORITY`, `getStreamPriority(`, `PacketHandler.DEFAULT_STREAM_PRIORITIES`, and `io.netty.handler.codec.quic.QuicStreamPriority`.
   - **`io.netty.buffer.ByteBuf` is fine**, and so is the rest of `io.netty`. The migration page keeps it.
6. **Other checks on one file:**

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| `import com.hypixel.hytale.component.system.*`, a bare `System.` in the code, and no import of `java.lang.System` | error | `System is ambiguous here: Hytale's package has a class with that name` | `Import the Hytale classes one by one` |
| Any `com.hypixel.` name in a file whose package has a part equal to `corePackage`, when the check in step 7 applies | error | `core must not use Hytale, so that its tests run without a server` | `Move this to the hytale package and pass plain values in` |
| `Thread.sleep(`, `.join()` with nothing in it, or `Files.` with a read or write method, inside a class whose parent is a system (step 8), and not after a `->` | warning | `This blocks the world's thread` | `Do it in getWorkScope(), then return with world.execute(...)` |
| `registerGlobal(` gets `X.class`, where `X` comes from a package that ends in `.events.ecs`, or is an event of the mod itself (step 9) | error | `registerGlobal never delivers BreakBlockEvent, and nothing is logged` | `Write an EntityEventSystem for it, and register that in setup()` |
| `.getIndex(` inside the arguments of a `KeyedCodec`, or a field set from `.getIndex(` that is later read in an `.append(` with `Codec.INTEGER` | warning | `This saves an asset's number, which changes when mods are added` | `Save the asset's name` |

7. **`core` in mods that Orbo didn't make.** Many mods have a package `core` that means something else. Check it only when the folder of that package has a sister folder `hytale` with Java in it, or when `config.corePackage` isn't `null`. When it is set and no Java package has a part with that name, that is an error on `.orbo/config.json`: `corePackage is "domain", and no package has that name`. Otherwise the check would be off without a word. With `null`, look for a package named `core`.
8. **Systems** are classes whose parent is `EntityEventSystem`, `WorldEventSystem`, `EntityTickingSystem`, `DelayedEntitySystem`, `ArchetypeTickingSystem`, `ArchetypeChunkSystem`, `TickingSystem`, `DelayedSystem`, `RefSystem`, `RefChangeSystem`, `HolderSystem`, `StoreSystem` or `EntityHolderEventSystem`, or another such class in the mod.
9. **Events and systems over the whole mod** (`checkMod`):
   - An **event** is a class that isn't abstract and whose parent is `EcsEvent`, `CancellableEcsEvent` or another event of the mod.
   - It is **registered** when `registerEntityEventType(` or `registerWorldEventType(` gets `<Name>.class`.
   - An event that is made with `new <Name>(` or named in a system, and isn't registered: **error** on the class, `RitualCompletedEvent is never registered, so it reaches nobody and nothing is logged`. Fix: `In setup(): getEntityStoreRegistry().registerEntityEventType(RitualCompletedEvent.class)`. Confirmed on real 0.8.3.
   - When any of those calls gets something else than `X.class`, the message becomes a **warning** that ends `. <file>:<line> registers a class this check can't read`.
   - A system that isn't abstract and whose name appears nowhere else in the mod's Java: **warning**, `RitualRewardSystem is never registered`. Fix: `In setup(): getEntityStoreRegistry().registerSystem(new RitualRewardSystem())`.
10. **Export `facts`** in the shape of [facts.json](contracts.md#a-skill), with every engine name this file relies on: `gone` for `HytaleServer#SCHEDULED_EXECUTOR`, `api` for `NPCComponent`, `Universe#removeWorld`, `World#stopIndividualWorldAsync`, `PlayerRef#getWorldMapTracker` and the others. `orbo bump` (T706) and the facts check (T401) can then tell when a trap is out of date.
11. **Left out, because text can't tell:** `.get()` on a future (it looks like `Optional.get()`), entities touched from another thread, a codec's map that is changed later, versions in saved shapes, missing despawn times, and Kotlin files. The compiler, the scenarios and `mod-reviewer` (T507) cover the first three. Write this list as a comment in `java.mjs`.
12. **Correct the spec's table:** `World#stopIndividualWorld()` without arguments is gone, but `stopIndividualWorld(Map)` still exists. In "What Hytale modding allows today", the Netty row names the transport classes, so that nobody bans `ByteBuf`.

### Tests

Samples with `gradle.properties` and Java files that are never compiled.

- `good/`: the event and system from the spec, registered. The words `SCHEDULED_EXECUTOR` and `NPCEntity` in a comment, a text and a text block. The mod's own class `Player` with `getWorldMapTracker()`, and its own `EcsEvent` in another package. `stopIndividualWorld(players)`. `ByteBuf`. `Thread.sleep` inside a lambda in a system. A package `core` without a sister `hytale`.
- One bad sample for each row in step 4, named after the row: `bad/scheduled-executor` to `bad/ui-type-registry`.
- `bad/netty`: an import of `...io.netty.*` and `TransportType.QUIC`, two warnings.
- `bad/global-ecs-event`: `registerGlobal(BreakBlockEvent.class, e -> {})`. It compiles against 0.8.3 without a warning. In `good/`, `registerGlobal(AllWorldsLoadedEvent.class, e -> {})`.
- `bad/system-import`, `bad/core-uses-hytale` (once by import, once by full name, with a sister `hytale`), `bad/blocking` and `bad/saved-index`.
- `bad/core-missing`: `corePackage` names a package that isn't there.
- `bad/unregistered-event`, `bad/unregistered-event-unsure` (one call gets a variable) and `bad/unregistered-system`.
- An event that extends the mod's own abstract event is found, and the abstract one isn't reported.

### Done when

- [ ] The sample test passes for `java`, and the pull request shows each bad sample getting through before
- [ ] On a computer with the engine synced, `orbo api` finds every name in `facts.api` and none in `facts.gone`
- [ ] `node check.mjs` passes

### Watch out for

- Keep offsets equal: replace each character in a comment by one space, or every line number after it is wrong.
- A generic parent such as `EntityEventSystem<EntityStore, RitualCompletedEvent>` has a comma. Match `<` and `>` before splitting `implements`.
- Files on Windows end lines with `\r\n`. Count `\n` only.

## T218 Rule: download budget

| | |
| --- | --- |
| Story | As a server owner, I want to know when the mod's download grows too large, so that my players can still join |
| Spec | Asset budget |
| Needs | T201 |
| Owns | `orbo/scripts/lib/rules/budget.mjs`, `orbo/tests/samples/lint/budget/` |
| Edits | none |
| Size | S |
| Proof | stand-in |
| Status | todo |

### Build

1. The rule has the id `budget`, `needs: []`, and only a `checkMod`: no `applies` and no `check`. So it never runs while Claude edits.
2. **Count** every file in `ctx.mod.files()` whose `asset` starts with `Common/`, in all resource folders together, whatever its kind. Add up `fs.statSync(file.abs).size`. A file that has gone in the meantime counts as nothing. Vanilla's own `Common/` files come with the game, so they don't count.
3. **One megabyte is 1,000,000 bytes.** Windows Explorer and the Mac's Finder disagree about this, and the smaller unit is the careful one.
4. **Compare** with `ctx.mod.config.budget`, which `loadMod` always fills in (8,000 files and 200 megabytes unless `.orbo/config.json` says otherwise):

| When | Level | Message |
| --- | --- | --- |
| More files than the budget | error | `Common/ holds 8,412 files. The budget is 8,000` |
| More megabytes than the budget | error | `Common/ is 231.4 MB. The budget is 200` |
| Above 80 of 100 of either, and not over | warning | `Common/ holds 6,900 files, 86% of the budget of 8,000` or `Common/ is 172.0 MB, 86% of the budget of 200` |

   `file`, `line` and `at` are `null`. Exactly the budget is allowed. Percentages are rounded down.
5. **The fix names where it went:** `Largest folders: Common/Sounds/Moon (120.3 MB, 40 files), Common/Items/Staffs (60.0 MB, 300 files)`. Take the three largest folders at two levels below `Common/`, by megabytes for that finding, and by files for the other. Then add `. Every player downloads all of it on joining. If this is what you want, raise "budget" in .orbo/config.json`.
6. **Why an error and not a warning:** the server doesn't refuse this, but the budget is the mod's own promise, and one line in a shared file changes it. The team sees that change in a pull request. An adopted mod that is over its budget goes into the baseline (T510) or gets a higher budget.

### Tests

Samples with `gradle.properties`, a `.orbo/config.json` with a tiny budget, and small text files under `Common/`.

- `good/`: budget of 10 files and 1 megabyte, 8 files in `Common/`, and 20 files in `Server/` that must not count. Exactly 80 of 100 gives no warning.
- `bad/too-many-files`: budget 3, 4 files, two of them in a second resource folder that the config names. One error with `4 files` and `The budget is 3`.
- `bad/too-large`: `"megabytes": 0.001` and one file of 2,000 bytes. One error with `The budget is 0.001`. The size prints as `0.0 MB`, so for anything under 0.1 print three decimals: `0.002 MB`.
- `bad/nearly-full`: budget 10, 9 files. One warning with `90%`.

### Done when

- [ ] The sample test passes for `budget`, and the pull request shows each bad sample getting through before
- [ ] `node check.mjs` passes

### Watch out for

- Use `toLocaleString('en-US')` for numbers, so the text is the same on every computer.
- Folder names compare with exact case. `common/` isn't `Common/`, and T208 reports that.
- `orbo pack` (T306) uses the same budget for the finished file. Export `measure(mod)`, which returns `{ files, bytes, folders }`, so it needn't count again.

## T219 Lint while Claude edits

| | |
| --- | --- |
| Story | As a modder, I want a mistake pointed out the moment Claude writes it, so that it is fixed before anything is built on top |
| Spec | Hooks; Tool servers; The orbo command |
| Needs | T109, T205, T207, T213 |
| Owns | `orbo/tests/lint-hook.test.mjs` |
| Edits | `orbo/scripts/commands/lint.mjs` (adds `--hook`), `orbo/hooks/hooks.json` (adds `PostToolUse`), `orbo/server/index.mjs` (adds the `lint` tool), `orbo/tests/orbo.test.mjs` (the number of tools in the server test, 7 to 8) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **`hooks.json`:** add this beside the two that are there, exactly as the spec prints it. Don't add `onFailure`: this hook must never block on its own bug.

```json
"PostToolUse": [
  {
    "matcher": "Edit|Write",
    "hooks": [
      { "type": "command", "command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/scripts/orbo.mjs", "lint", "--hook"], "timeout": 20 }
    ]
  }
]
```

2. **What arrives** on standard input, from [the hooks page](https://code.claude.com/docs/en/hooks), read with `hookInput()` from T102. Only these are used:

```json
{ "session_id": "abc", "hook_event_name": "PostToolUse", "tool_name": "Edit",
  "tool_input": { "file_path": "/path/to/my-mod/src/main/resources/Server/Item/Items/Moon_Staff.json" } }
```

   `file_path` is a full path, with `\` on Windows. The hook runs only after the edit has worked, and can't undo it. Don't read `tool_response`: its shape differs per tool.
3. **The steps** of `lint --hook`:
   - No text in `tool_input.file_path`: exit 0, print nothing.
   - `loadMod(path.dirname(file_path))`. The codes `NO_MOD` and `NO_PIN`: exit 0, print nothing. Someone is working on something else.
   - Take `fs.realpathSync` of the file and of `mod.root` once, make the path between them relative with `/`, and find it in `mod.files()`. Ignore case on Windows and macOS. Not `samePath` per file, which asks the disk each time. A deleted file, or one that isn't in the list: exit 0, print nothing.
   - A file whose `kind` is `other`, such as a doc or a picture in `art/`: exit 0, print nothing.
   - `await lint(mod, { files: [entry.path], quick: true })`. Paths are relative to the mod root. `quick` skips every `checkMod`.
4. **What goes back:**

| Result | Exit | Where | Text |
| --- | --- | --- | --- |
| Errors | 2 | standard error | as below |
| Only warnings | 0 | standard output | the JSON from [contracts.md](contracts.md#hooks), with the same text in `additionalContext` |
| Nothing | 0 | | nothing |
| Broken `.orbo/config.json` | 2 | standard error | the message and fix of the `SetupError` |
| Anything else goes wrong | 0 | standard output | the JSON, with `Orbo could not lint <path>: <message>. That is not a pass. Run orbo doctor.` |

```
Orbo found 2 problems in src/main/resources/Server/Item/Items/Moon_Staff.json. Fix the errors before you go on.
ERROR  src/main/resources/Server/Item/Items/Moon_Staff.json:12  No RootInteraction is named "No_Such_Root"  [references]
       -> Closest names: Root_Frost
WARN   ...
```

   - Use `formatFinding` from T201 for each finding. Errors first. For warnings alone the first line ends `. These are warnings.`
   - At most 20 findings, then `... and 14 more. Run: orbo lint <path>`. Claude Code cuts `additionalContext` at 10,000 characters, so cut the text at 9,000 as well.
   - Catch every error inside `run`. An error that escapes would exit 3, which Claude Code shows to the person as a failed hook.
5. **"Could not check" once per session.** When `unchecked` isn't empty, add `Not checked: <reason>. -> <fix>` to the text, but only for reasons this session hasn't heard. Remember them in `~/.orbo/sessions/<session_id>-lint.json` as `["reason"]`, written with `writeAtomic`. Allow only letters, digits, `-` and `_` in the id. Without an id, say it each time. T310 removes old files in that folder.
6. **The `lint` tool** in `orbo/server/index.mjs`, after `terms`:
   - Description: `Check the current mod's JSON, references, models, animations, textures, particles, sounds, screens, language files and Java against the pinned Hytale version. Use after changing files and before building. Errors must be fixed. "Not checked" is not a pass.`
   - `files`: a list of texts, `Paths relative to the mod's root. Leave out to check everything`. `{ type: 'array', items: { type: 'string' } }`, not required.
   - It calls `['lint', ...files]`, read only. Exit code 1 means findings, not a broken tool, so `isError` stays false: the server already does that for codes up to 1.
   - Update `instructions` with one sentence: `Run lint after changing a mod's files.`
7. In the spec's "Tool servers", nothing changes yet: the count in "seven now" belongs to T220.

### Tests

Run the real command with the hook's JSON on standard input, against a small mod in a folder with a space in its name. Use `ORBO_DATA` for the data folder.

- A valid item: exit 0, both outputs empty.
- An item with a trailing comma: exit 2, standard error names the file and line, standard output is empty.
- A texture with 30 x 30 in `Common/Items/`: exit 0, and the output is one JSON object with `additionalContext`.
- `README.md` in the mod, a file outside any mod, a mod without a pin, a file that no longer exists, `{}`, `not json` and empty input: exit 0 and silent.
- An unknown key in `.orbo/config.json`: exit 2 with the fix.
- A rule that throws, by adding a rule file to a copy of `orbo/`: exit 0, and the JSON says `could not lint`.
- 30 findings: 20 are shown, then `... and 10 more`.
- Without schemas: the first call says `Not checked`, the second with the same `session_id` doesn't, and another `session_id` does.
- An unregistered event in Java isn't reported here, because it needs the whole mod.
- Windows path: the same edit with `\` and a drive letter in another case finds the file. Run it only on Windows.
- Speed: in a mod of 2,000 files the hook takes under 3 seconds.
- `hooks.json` has the entry above, and `lint` is in `tools/list`.

### Done when

- [ ] `node --test orbo/tests/lint-hook.test.mjs` passes, and the pull request shows it failing first
- [ ] In Claude Code, after `/reload-plugins`, ask for an item with a wrong reference. Claude sees the finding and corrects it. Paste that part of the session
- [ ] `node check.mjs` passes

### Watch out for

- Print the JSON with `say` and nothing else on standard output, or Claude Code can't read it.
- Files that Blockbench or a script writes don't pass through `Edit` or `Write`. `orbo gate` still lints them.
- In an adopted mod, one edit can bring up old problems in that file. Until T510 adds the baseline, the text doesn't tell old from new. Say so in the pull request.

## T221 Rule: names the schemas leave out

| | |
| --- | --- |
| Story | As a modder, I want a wrong name to be found even in the few fields where neither the game nor its schemas say anything, so that my dungeon isn't empty without a reason |
| Spec | What each gate checks; How sure each part is |
| Needs | T201, T202, T203, T204, T207 |
| Owns | `orbo/scripts/lib/rules/unmarked.mjs`, `orbo/tests/samples/lint/unmarked/` |
| Edits | none |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **Why this rule exists.** T207 finds names through the schemas. In the fields below, the schema only says "text", and real 0.8.3 boots without a word when the name leads nowhere, also with `--validate-assets --validate-prefabs --validate-world-gen`. So they are listed by hand. Put this sentence at the top of the file, with the version.
2. **`rules/unmarked.mjs`**: `id: 'unmarked'`, `needs: ['schemas']`. It applies to a file whose `asset` starts with `Server/` and whose `ext` is `.json` or `.bson`. Return `[]` when the file can't be read (T205 reports it). For an Item and a BlockType use `namesOf(ctx, type)` from T207, so both rules agree on what exists. For the others, the names are the mod's own files in the folder from the table plus `ctx.game.ids(folder)`. They need no schema, and the sample schemas don't have them.
3. **The fields.** One table in the code, one row each. "Vanilla" is how often 0.8.3 uses the field, and how often its name leads nowhere:

| File | Field | Must be | Level | Vanilla |
| --- | --- | --- | --- | --- |
| `Server/Instances/**/instance.bson` | `WorldGen.WorldStructure`, when `WorldGen.Type` is `HytaleGenerator` | an asset below `Server/HytaleGenerator/WorldStructures/` | error | 49, 0 |
| `Server/PortalTypes/` | `InstanceId` | a folder below `Server/Instances/` that holds `instance.bson` | error | 7, 0 |
| `Server/PrefabList/` | `Prefabs[].Path`, when `RootDirectory` is `Asset` | a folder below `Server/Prefabs/`, or a file there without `.prefab.json` | error | 242, 0 |
| `Server/PrefabList/` | `Prefabs[].RootDirectory` | `Asset`. The others look in folders of the server, where a mod has nothing | warning | 242, 0 |
| `Server/Prefabs/**.prefab.json` | `blocks[].name`, `fluids[].name` | a BlockType, as T207 tests it | error | 109,813, 0 |
| `Server/Abilities/Elements/` | each key of `Reactions` | an Element | error | not used |
| `Server/Item/Items/` | in an object with `"Type": "ChangeState"`: each key and value of `Changes` | `default`, or a key of `BlockType.State.Definitions` in this item or an item it inherits from | error | 154, 0 |
| `Server/BarterShops/` | every `ItemId` | an Item | error | 60, 0 |
| `Server/NPC/Spawn/Markers/` | every `Name` | a role below `Server/NPC/Roles/` | error | 393, 0 |
| `Server/Item/` | `BenchRequirement[].Id` | the `Id` of a `Bench` in some item's `BlockType` | warning | 2,059, 78 |
| `Server/Item/` | `BenchRequirement[].Categories[]`, when the bench exists | a category of that bench: its own `Id`, or one in its `ItemCategories` | warning | 1,511, 50 |
| anywhere | `ItemId` in an object with `"Type": "LearnRecipe"` | an Item | error | 38, 0 |
| `Server/Entity/Effects/` | `StatusEffectIcon` | a file below `Common/` | warning | 74, 9 |
| anywhere | `ItemAnimationId` | a key of `Animations` in some file below `Server/Item/Animations/` | warning | 978, 14 |

   - Asset names ignore case, as in T207. Paths below `Common/` and `Server/Prefabs/` don't: a jar tells them apart.
   - A trailing `/` in `Path` doesn't matter. When a folder in `Path` holds prefabs only in its subfolders and `Recursive` isn't `true`, that is a **warning**: `Recursive is not set, and this folder itself holds no prefabs`.
   - `ChangeState` in its own file under `Server/Item/Interactions/` can't be checked, because any block may use it. Say so in the first comment.
   - A name in quotes in the mod's Java files, or a mod outside the group `Hytale` in the manifest's dependencies, turns an error into a warning, with the texts from T207.
4. **Messages** follow T207: `No WorldStructure is named "Canary_Wrld". Hytale won't tell you`, `No instance is named "..."`, `No prefab or folder Server/Prefabs/Moon/Ruin`, `This block has no state "Lt"`, and the fix `Closest names: ...` or null.
5. **One finding per name and prefab.** A prefab can hold one wrong block 5,000 times. Report it once: `No BlockType is named "Moon_Brik" (used 214 times)`, without a line.
6. **Without Hytale:** check what the mod's own files can answer (states of a block, prefab paths that the mod holds), and call `ctx.unchecked` once with T201's words for a missing game when some name was neither in the mod nor tested.

### Tests

Samples with a `game/` folder of your own files: one world structure, one instance, one element, one NPC role, one item with a block, one bench with a category, one item animation file.

- `good/`: each field once with the mod's own name and once with a name from `game/`. A prefab with a block that starts with `*`, `Water_Source`-like fluid from `game/`, a `PrefabList` with a folder and one with a single file, `ChangeState` between `default` and a state that comes from the `Parent`.
- `bad/world-structure`, `bad/portal`, `bad/prefab-path`, `bad/prefab-path-case`, `bad/prefab-root` (a warning), `bad/not-recursive` (a warning), `bad/prefab-block` (used 3 times, one finding), `bad/reaction`, `bad/change-state`, `bad/barter`, `bad/learn-recipe`, `bad/marker`, `bad/bench` (a warning), `bad/bench-category` (a warning), `bad/effect-icon` (a warning), `bad/animation-id` (a warning).

### Done when

- [ ] The sample tests from T201 pass for `unmarked`, and the pull request shows each bad sample getting through before
- [ ] On a computer with Hytale, a throwaway script runs the rule over vanilla and finds no error and about 151 warnings. T206 repeats this. A field that gives a false error becomes a warning or goes
- [ ] `node check.mjs` passes

### Watch out for

- A mod's prefab can be 50 MB. Parse one at a time and keep only the names.
- When a new Hytale version marks one of these fields in its schemas, T207 finds it too, and a mod gets two findings. Then take the row out here. `bump-engine` (T707) should look at this list.
- Never add a field from memory. Test it on vanilla first, and write the two numbers into the table.

## T220 Close step 2 as 0.4.0

| | |
| --- | --- |
| Story | As someone who uses Orbo, I want a version whose lint was proven on the whole game, so that I can trust it when it is quiet |
| Spec | Build order for the harness; How sure each part is; The orbo command; Manifest; Plugin architecture; Tool servers |
| Needs | T109, T206, T208, T209, T210, T211, T212, T213, T214, T215, T216, T217, T218, T219, T221 |
| Owns | none |
| Edits | `orbo/.claude-plugin/plugin.json` (version), `orbo/package.json` (version), `orbo/server/index.mjs` (version), `orbo/README.md` (what this version has, the command list, what has been tested), `orbo/scripts/lib/rules/` and `orbo/tests/samples/lint/` and `orbo/scripts/lib/schema-gaps.json` (only to correct a wrong error found in step 7) |
| Size | S |
| Proof | real Hytale |
| Status | todo |

### Build

1. **Find the places:** `grep -rn "0\.3\.1" orbo docs/spec.md README.md CONTRIBUTING.md`. Change each to `0.4.0`:

| File | Where |
| --- | --- |
| `orbo/.claude-plugin/plugin.json` | `version` |
| `orbo/package.json` | `version` |
| `orbo/server/index.mjs` | `serverInfo` |
| `docs/spec.md` | the printed manifest under "Manifest" |
| `docs/spec.md` | the "is built" paragraph, step 3 |

2. **`docs/spec.md`, "The orbo command":** the row `orbo lint` reads `Checks JSON, references, models, animations, textures, particles, sounds, screens, language files, Java, the manifest and the download size`.
3. **`docs/spec.md`, "Build order for the harness":** put a new paragraph before the one about step 1. It starts `**Step 2 is built** as Orbo 0.4.0.` `check.mjs` reads the version from the first such sentence, so this one must come first. Say:
   - what it adds: `orbo lint` with its rules, the hook that lints each edit, and the `lint` tool;
   - that one of "the two remaining hooks" is here, and `Stop` comes with `orbo gate` in step 3;
   - the number of rules, samples and tests, counted by the commands in step 6;
   - what ran on real Hytale 0.8.3 and on which system, and what ran only on samples.
4. **`docs/spec.md`, the counts:** in "Tool servers", `seven now, plus lint and gate` becomes `eight now, plus gate`. In "How sure each part is", update the number of tests, and add what vanilla proved about the art rules. In "Hooks", the sentence about "a test version of these scripts" is replaced by what the real hook does.
5. **`orbo/README.md`:** the paragraph "Orbo is being built in steps" says that files are now checked as they are written. Add `orbo lint` to the command list. Rewrite "What has been tested" from step 6.
6. **Prove the step's promise** ([plan](README.md#steps)): every rule fails its bad sample and passes its good one, and vanilla files pass. On a computer with Hytale, in a folder with a pin of 0.8.3:

```
node check.mjs
ls orbo/scripts/lib/rules | wc -l
find orbo/tests/samples/lint -name expect.json | wc -l
node orbo/scripts/orbo.mjs sync --schemas
node orbo/tests/real/vanilla.mjs
```

   Expect: ready to merge; at least 14 rules; at least one bad sample for each rule; 131 schemas; no error beyond the known gaps, in under 60 seconds.
7. **Lint something real.** Clone one public mod with an open licence outside this repository, run `orbo lint` in it, and read every finding. For each **error**, decide whether it is right. A wrong one is a bug: add its case to the rule's `good/` sample and fix the rule before closing. Put the counts in the pull request, not the mod's name or files.
8. **See the hook in Claude Code:** `/reload-plugins`, then ask for one item with a wrong reference, one 300-node model and one spawner with 900 particles. The first two come back as errors, the third as a warning. That is the claim in the spec's "Hooks" section.
9. **`docs/plan/`:** set the Status of T201 to T220 to `done` where that was missed. Move what the builders wrote under "could not check" into [engine facts](engine-facts.md).
10. After the owner merges: `git tag -a v0.4.0 -m "Orbo 0.4.0"`. The owner does the tagging and pushing.

### Tests

- `node check.mjs` fails after the first file of step 1 and passes after the last.
- Break one rule on purpose, by returning `[]` from its `check`. The sample test must fail and name the rule. Undo it.

### Done when

- [ ] `node check.mjs` passes, and `grep` for `0.3.1` finds only history
- [ ] The pull request has the output of every command in step 6 and the counts from step 7, and names the system they ran on
- [ ] The three cases of step 8 behaved as described
- [ ] `docs/spec.md` and `orbo/README.md` claim nothing that wasn't run

### Watch out for

- Merge this before `orbo gate` (T309) changes `orbo/server/index.mjs`.
- Windows may still be untested. Then the text says so.
- Two rules can report the same problem. If step 7 shows that, keep the finding of the rule that owns the subject and drop the other.
