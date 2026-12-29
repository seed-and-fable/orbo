# Step 6: Art, effects and sound

This step connects Blockbench, teaches Claude to make models, textures, animation, effects and sound that belong in Hytale, and keeps a record of who made each art file. It ends with an original staff that has its own cast effect.

T606, T607, T609, T610 and T611 need no Blockbench, so they can run at once from the start. T601 and T602 come first for the rest, because three skills depend on what the real app can do. Only one task at a time may use Blockbench.

## T601 Connect Blockbench

| | |
| --- | --- |
| Story | As an artist, I want Claude to work in the Blockbench I already have open, so that I can watch the model grow and step in at any time |
| Spec | Tool servers; Setup; Setup and minimum versions |
| Needs | T105, T511, T513 |
| Owns | `orbo/tests/blockbench.test.mjs` |
| Edits | `orbo/.mcp.json` (adds the `blockbench` server), `orbo/templates/mod/.claude/settings.json` (denies `risky_eval`), `orbo/scripts/lib/doctor.mjs` (adds two rows), `orbo/scripts/lib/tools.mjs` (`askBlockbench` also reports `risky_eval`) |
| Size | M |
| Proof | person |
| Status | todo |

### Build

1. Add this entry to `orbo/.mcp.json`, beside `orbo`:

```json
"blockbench": { "type": "http", "url": "${ORBO_BLOCKBENCH_URL:-http://localhost:3000/bb-mcp}", "timeout": 120000 }
```

   - `type` is required. Claude Code [skips an entry](https://code.claude.com/docs/en/mcp) that has a `url` and no `type`.
   - The variable is the one `orbo doctor` already reads, so both always look at the same address.
   - Run `claude plugin validate orbo --strict`. If it rejects the `${...:-...}` form, use the plain address and write in the pull request that a changed port then needs a change in two places.
2. **Tool names.** A plugin's server gets the plugin's name in front: `mcp__plugin_orbo_blockbench__<tool>`. A rule for `mcp__blockbench__risky_eval` matches nothing and gives no warning.
3. **The template's `.claude/settings.json`** gets two entries in `permissions.deny`: `mcp__plugin_orbo_blockbench__risky_eval`, and `mcp__*__risky_eval` for a person who added the same server under another name. A plugin can't ship permissions, so the rule has to live in the mod. Change the JSON block under "Tool servers" in the spec to match.
4. **`askBlockbench`** asks for `tools/list` after `get_capabilities`. Follow `nextCursor`, up to 10 pages. Return `riskyEval: true` when a tool is called `risky_eval`, `false` when the whole list was read without it, and `null` when the list couldn't be read. The other fields stay as they are.
5. **Doctor row `Blockbench risky_eval`**, group `Models`, only when the link row says Blockbench is open:

| `riskyEval` | State | Detail | Fix |
| --- | --- | --- | --- |
| `false` | `ok` | `switched off in Blockbench` | none |
| `true` | `warn` | `switched on. It lets a tool run any code in Blockbench` | `In Blockbench: Settings > General, switch off "Enable risky_eval"` |
| `null` | `warn` | `could not be checked` | `Restart Blockbench, then run: orbo doctor --for models` |

6. **Doctor row `Blockbench permissions`**, group `Mod`, only in a mod folder and not with `--for code`:

| `.claude/settings.json` | State | Detail | Fix |
| --- | --- | --- | --- |
| Denies either name from step 3 | `ok` | `risky_eval is denied` | none |
| Missing, or without the rule | `warn` | `.claude/settings.json does not deny risky_eval` | `Add "mcp__plugin_orbo_blockbench__risky_eval" to permissions.deny` |
| Can't be read as JSON | `warn` | `could not be checked: .claude/settings.json is not valid JSON` | `Correct the file` |

   It is a warning, because a mod you already had may never use Blockbench.
7. **When Blockbench is closed**, nothing breaks. Claude Code tries the first connection up to three more times, marks the server as failed in `/mcp`, and the session goes on. After the app is opened, `/mcp` reconnects it. Say this in one sentence under "Setup" in the spec, and that a person who never makes models can switch the server off in `/mcp`.
8. **What the owner does, once.** The builder can't do this part, and must not install anything. Put these steps in the pull request:
   1. Open Blockbench 5.2 or later. Check that `Hytale Models` 0.12.0 or later is under File > Plugins > Installed. If not, search for it there.
   2. File > Plugins > Load Plugin from URL: `https://jasonjgardner.github.io/blockbench-mcp-plugin/mcp.js`. Allow the network permission. It listens on this computer only.
   3. Settings > General: port `3000`, endpoint `/bb-mcp`, host left as it is, "Enable risky_eval" **off**.
   4. Leave Blockbench open and run `orbo doctor --for models`. Copy the output.
   5. In a mod folder made from the template, start `claude --plugin-dir <Orbo's folder>`, type `/mcp`, and note the state of `plugin:orbo:blockbench`.
   6. Ask "List the Blockbench tools that contain eval". The answer must be none.
   7. Close Blockbench, start a new session, and note what `/mcp` says. Open Blockbench, reconnect in `/mcp`, and note how long it took.

### Tests

In `orbo/tests/blockbench.test.mjs`, with a stand-in HTTP server on a free port. Write it in this file, because the one in `orbo.test.mjs` isn't exported.

- `.mcp.json` has `blockbench` with `type: "http"`, and the address after `:-` equals the default in `askBlockbench`.
- The denied name is built in the test from `name` in `plugin.json`, the key in `.mcp.json` and `risky_eval`. It must be in the template's settings. This fails if somebody renames the plugin or the server.
- Stand-in with `risky_eval` in its list: exit 0, `WARN  Blockbench risky_eval`, and the text `switched on`.
- Without it: `OK`. With it only on the second page of the list: `WARN`.
- `tools/list` answers with an error: `could not be checked`.
- Blockbench closed: no `risky_eval` row, and the link row is unchanged.
- Three mod folders for the table in step 6, plus one that denies only the `mcp__*__risky_eval` form, which is `OK`.
- `--for code`: neither row.

### Done when

- [ ] `node --test orbo/tests/blockbench.test.mjs` and `node check.mjs` pass
- [ ] The pull request has the owner's notes from step 8, with no personal paths
- [ ] `/mcp` showed the server as connected with Blockbench open, and `risky_eval` wasn't offered to Claude

### Watch out for

- Both Blockbench plugins are GPL-3.0. Link to them, and copy no text or code.
- `localhost` can mean `::1` or `127.0.0.1`. If the link works in the doctor and not in Claude Code on Windows, try `127.0.0.1` through `ORBO_BLOCKBENCH_URL`, and record the result in `docs/plan/windows-notes.md`.
- The server has no password. Never tell anyone to change its host to `0.0.0.0`.

## T602 Find out which Blockbench tools work

| | |
| --- | --- |
| Story | As the writer of the art skills, I want to know which Blockbench tools do what they promise, so that the skills teach a route that works |
| Spec | Setup; Modelling loop; Tool servers; Routes that don’t need the desktop app |
| Needs | T212, T213, T601 |
| Owns | `docs/plan/spike-blockbench.md` |
| Edits | none |
| Size | M |
| Proof | person |
| Status | todo |

### Build

1. Work with the owner at the Mac where Blockbench is open. The owner clicks what only a person can click. Limit: three hours. Then stop and write down what is left as `not tried`.
2. Start in a new trial mod folder outside the repository, with a session from T601. Everything below was read in the plugin's [tool list](https://jasonjgardner.github.io/blockbench-mcp-plugin/tools.html) for 1.11.0 and has never been run. The names leave out `mcp__plugin_orbo_blockbench__`.
3. Run these in order. Each starts where the last one stopped.

| No. | Try | It works when |
| --- | --- | --- |
| 1 | `get_capabilities` with `include_tools: true` | 147 tools, and the formats `hytale_character` and `hytale_prop` |
| 2 | `create_project`, `name: "spike_staff"`, `format: "hytale_character"`, then `hytale_get_format_info` | Density 64 is reported. The default format is `bedrock_block`, so leaving `format` out gives the wrong one |
| 3 | `add_group` for `R-Attachment`, `Origin_Projectile`, `Origin_Item`, `Handle`, each inside the last | `list_outline` shows the chain |
| 4 | `hytale_set_attachment_piece` on the first two, then `hytale_list_attachment_pieces` | Both are listed |
| 5 | `place_cube` with three boxes in one call into `Handle`, sizes 6×58×6, 8×14×8 and 8×12×8 | Three boxes, and one `undo` removes all three. Redo it |
| 6 | `place_cube` with a size of 6.5 | Note whether it is refused, rounded or kept |
| 7 | `hytale_create_quad`, `size: [10, 14]`, `normal: "+Z"`, `double_sided: true` | One flat face |
| 8 | `hytale_set_cube_stretch` with `[1.2, 1, 1]`, then the get tool | 1.2 comes back, and the box is wider on screen |
| 9 | `hytale_set_cube_properties`, `shading_mode: "fullbright"` on one box | The get tool says so. Note whether the view changes |
| 10 | `modify_cube` with `rotation: [0, 0, 35]` | The box turns around its own pivot |
| 11 | `create_texture` 64×64 with `fill_color`, then `apply_texture` with `applyTo: "all"` | Every face is coloured |
| 12 | `get_cube_uv` on each box | Face areas equal the face sizes, and no two overlap. If they overlap, note which tool or menu lays them out |
| 13 | `paint_with_brush` on 20 pixels, `draw_shape_tool`, `gradient_tool`, `paint_fill_tool` | Right pixels, right colours, no soft edges. `paint_fill_tool` accepts only `tolerance: 0` |
| 14 | `create_texture` with `data` holding a PNG made by a small Node script | The whole texture is replaced in one call |
| 15 | `texture_layer_management`: add a layer, paint, set its opacity | The export is one flat picture |
| 16 | `create_offscreen_view` 768×768, then `set_camera_angle` for front, side, back and three-quarter, then `capture_screenshot` with `max_size: 768` and with `max_size: 64` | Pictures reach Claude, and the owner's own view doesn't move |
| 17 | The same with a transparent background | Say how, because the item's icon needs it |
| 18 | `create_animation` 2 seconds long on a bone, `manage_keyframes` for `rotation`, `position` and `scale`, `hytale_create_visibility_keyframe`, `hytale_set_animation_loop` with `loop` and with `hold` | Keys sit at the right times, and the view plays them |
| 19 | A key for the texture offset | No tool was found for it. Note whether a menu can do it |
| 20 | `list_export_formats`, then `export_model` with `codec_id: "blockymodel"` and a `path` in the trial mod, once more with `overwrite: true` | A file, and no window asking where to save |
| 21 | Animation: a codec from the list in 20 if there is one, otherwise `trigger_action` with `action: "export_blockyanim"` | A file. Note whether a person has to pick the folder |
| 22 | The texture as a PNG file, by whatever route works | A 64×64 PNG with the right pixels |
| 23 | `export_model` with `codec_id: "project"` into `art/` | A `.bbmodel` that opens again with everything in place |
| 24 | `save_checkpoint`, ten edits, `undo` with `steps: 10` | Back at the checkpoint |
| 25 | A second model hung on the first as an attachment | `hytale_list_attachments` lists it. Note who can create the collection: a tool or only the menu |

4. Run `orbo lint` on the exported files (T211 to T213 exist by now). Paste its findings. Compare its node count with `hytale_validate_model`, which leaves attachments out.
5. Open the exported `.blockyanim` and note: `duration` for 2 seconds (120 expected), whether `hold` writes `holdLastKeyframe: true`, whether a loop repeats its first key at the end, and which curve names appear.
6. Write `docs/plan/spike-blockbench.md` with the versions used, this table with the columns `No.`, `Result`, `What happened` and `Use instead`, and the choices from step 7. `Result` is one of `works`, `works with a person`, `doesn't work`, `not tried`.
7. **Choose, and write the choice down:**

| If this fails | Then |
| --- | --- |
| 2 or 3 | Stop. Tell the owner that step 6 must use the route from T610, or wait for a fix |
| 5 or 7 | The skill works one box at a time, and says so |
| 9, 17, 19 or 25 | The skill hands that one step to the person, with the menu path |
| 12 | The skill lays the texture out first, by a table of rectangles, and sets each with `set_cube_uv` |
| 13 | Paint with a script that writes the PNG, and load it as in 14 |
| 13 and 14 | The person paints. Claude delivers the layout, the palette and a paint-over plan |
| 16 | No screenshot loop. The person sends screenshots, and the loop has one round, not three |
| 20 or 21 | The person uses File > Export. The skill names the menu, the folder and the file name |
| 23 | The person saves with File > Save Project |

### Tests

- No code, so no test file. The table is the result, and `orbo lint` on the exported files is its check.
- Repeat 5, 11, 16 and 20 in a fresh project. If the second answer differs, write both down and count it as `doesn't work`.

### Done when

- [ ] All 25 rows have a result, with versions, the system and the date
- [ ] Each result other than `works` names what to use instead
- [ ] The three exported files pass `orbo lint`, or every finding is explained
- [ ] The file holds no personal paths, and no picture with a user name in it

### Watch out for

- `export_model` writes nothing without a `path`, and refuses an existing file without `overwrite`.
- A save window blocks Blockbench until somebody closes it, and the call may run into its time limit. After 60 seconds without an answer, look at the screen before trying again.
- Never switch on `risky_eval` to get past a problem. Write down the gap.
- `capture_app_screenshot` shows the whole window, with file names. Use `capture_screenshot`.

## T603 `models`

| | |
| --- | --- |
| Story | As a modder who can't model, I want Claude to build a model that belongs in Hytale and to judge its own screenshots honestly, so that my staff doesn't look like a stack of boxes |
| Spec | Skills; Rules for writing the skills; Model rules the linter enforces; Modelling loop; Setup |
| Needs | T211, T401, T602, T609 |
| Owns | `orbo/skills/models/` |
| Edits | none |
| Size | L |
| Proof | person |
| Status | todo |

### Build

1. Files: `SKILL.md`, `facts.json`, `references/format.md`, `references/proportions.md`, `references/critique.md` and `references/blockbench.md`. Shape: [a skill](contracts.md#a-skill). Trigger words first in the description: model, `.blockymodel`, Blockbench, staff, sword, creature, block shape, attachment, hat.
2. **`SKILL.md` has these sections:** Before you start; The brief; Find the closest vanilla model; The loop; Critique; Rules you can't break; Names that the game needs; Hand over. What each must teach:
3. **Before you start.** Blockbench must be open: `orbo doctor --for models`. One Blockbench job at a time, on the whole computer. Read the feature spec's Assets table for the file's name and holder. If somebody else holds the file, stop and say so (T609). For an existing model, open its `.bbmodel` from `art/`. If there is only a `.blockymodel`, open that, and say that notes and layers of the original are lost.
4. **The brief** goes into the spec's Assets part, one paragraph with five answers: silhouette in seven words or fewer, size in blocks, palette file, where the light comes from, and where it is seen from (first person, across a room, on the ground). Trap: "a cool magic staff" is no brief. Ask one question when an answer is missing.
5. **Find the closest vanilla model** with `orbo asset find <word> --type Common/Items`, then `orbo asset show <full path>`, one file at a time. Write down in your own words: number of nodes, longest side in pixels, thickest and thinnest part, chain of group names, texture size, shading. Never copy the file or its numbers node by node. `asset show` cuts long text at 16,000 characters, so add `--max 900000`.
6. **`references/proportions.md`** gives a start. Read on 0.8.3, one file each, in our own words:

| Model | Nodes | Texture | Worth knowing |
| --- | --- | --- | --- |
| `Common/Items/Weapons/Staff/Wood.blockymodel` | 15 | 64×64 | Shaft 6 pixels thick. About 125 pixels long, so 2 blocks |
| `Common/Items/Weapons/Staff/Frost.blockymodel` | 28 | 64×64 | Crystals 10 to 12 wide and 20 to 28 tall, all `fullbright` |
| `Common/Items/Weapons/Staff/Iron.blockymodel` | 12 | 32×96 | Few parts, strong outline |
| `Common/Characters/Player.blockymodel` | 37 | 256×128 | Head 30×28×28, hand 10×12×14: large head and hands |
| `Common/NPC/Livestock/Rabbit/Models/Model.blockymodel` | 38 | 160×160 | Three nodes for each ear, eyes and lids as quads |
| `Common/Blocks/Decorative_Sets/Human_Ruins/Chair.blockymodel` | 13 | 64×64 | A prop: 32 pixels per block, `standard` shading |

   What they share: 12 to 40 nodes is enough, held items and creatures use `flat`, props use `standard`, only what glows is `fullbright`, and thin details are double-sided quads. Start with a limit of 40 nodes for an item and 80 for a creature, far below 255.
7. **The loop**, the spec's eight steps in order:
   1. Brief. 2. Closest vanilla model.
   3. Block out in three plain colours, boxes only, at most 15 nodes. Four screenshots at 768 pixels: front, side, three-quarter, in the hand. One more at 64 pixels: the silhouette test.
   4. Critique before any detail. Fix the worst problem, take the same screenshots, and critique again. At most three rounds, then show the person the pictures and the remaining problem.
   5. Paint: the `textures` skill. 6. Animate: the `animation` skill.
   7. Export the model and texture into `Common/`, and the `.bbmodel` into `art/<feature>/`. 8. `orbo lint`, then the game.
   - Call `save_checkpoint` before each round, so a bad round is one `undo` away.
8. **In the hand.** Add a group `Guide` with one box of 10×12×14, the size of a player's hand, at the grip. Take the picture, then delete the group. Trap: a forgotten guide is exported and counts as nodes.
9. **Critique: named questions**, in `references/critique.md`. Answer each in one sentence that names what is seen in which picture, then `pass` or `fail`. "Looks good" is no answer.

| Name | Question | Fails when |
| --- | --- | --- |
| Distance | Can you name the object in the 64-pixel picture? | It could be two things |
| Focus | Where does the eye land first? Is that what the brief says? | Two parts compete, or it is the handle |
| Sizes | Is there one large, one or two middle, and a few small shapes? | All parts have about the same size |
| Weight | Is any part thinner than 2 pixels, or too thin for what it carries? | The head would snap off the shaft |
| Grip | Does the hand close around the handle with nothing in the way? | A detail goes through the fingers |
| Joints | Does every part touch or clearly float on purpose? | A gap, or two faces in one plane that flicker |
| Back | Is the back finished? | A side or the back is empty |
| Story | Is there one detail that breaks the symmetry and says who made it? | It is a mirror image and says nothing |
| Kin | Next to the numbers of the closest vanilla model, do thickness and node count fit? | Half or double |
| Brief | Do size, palette and mood match the paragraph? | Name the line it breaks |

10. **Rules you can't break**, each with its trap, for all nine rows of the spec's table. `orbo lint` finds most of them, and the server finds none: a 300-node model boots without one line in the log.
    - Boxes and quads only. No sphere, no mesh, no cone. Two crossed quads or a turned box do the job.
    - 255 nodes at most, and each group counts. A second box in a group is a second node.
    - Density: 64 for characters, weapons, tools and food (`hytale_character`), 32 for blocks and props (`hytale_prop`). Choose it when you create the project. Without `format`, Blockbench makes a different kind of project.
    - Texture sides are multiples of 32. Whole numbers for sizes, stretch for the rest. Stretch between 0.7 and 1.3: beyond that the painted pixels smear.
    - A face shows exactly its own size in pixels, so a bigger box needs a new place on the texture. Settle sizes before painting.
    - Shading is set per node. Glow therefore needs its own box or quad.
    - One texture for the model, one more for each attachment.
11. **Names that the game needs**, in `references/format.md`:
    - A held item: `R-Attachment`, then `Origin_Projectile`, then `Origin_Item`, then the parts. The first two are attachment pieces. The grip is at `R-Attachment`. `Origin_Projectile` sits at the working end.
    - Vanilla's animation for a dropped item turns `Origin_Item`. Without that group, the item lies still on the ground.
    - An attachment piece hangs on the bone of the same name. A wrong name gives no message: the piece sits in the wrong place.
    - Name each node that something else needs: `Orb`, `Crystal1`. Particles, trails and animation find it by name. Vanilla repeats names such as `Back` on parts that nothing needs. Never repeat a name that an effect or an animation uses.
12. **`references/blockbench.md`:** the working calls from T602, in order, with their arguments, for: new project, chain of groups, many boxes in one call, quad, stretch, shading, pieces, camera and screenshot, export, save. Beside each, what to do when it fails. Teach the calls from the `Use instead` column where T602 found one.
13. **Hand over:** exported model and texture, `.bbmodel`, five pictures in `art/shots/<asset>-<view>.png`, a line per file in the art record (T609), and the ten answers. Claude Code saves each screenshot in the session's folder and names the path: copy from there.
14. `facts.json`: the six models above under `assets`. `fields`: `["Item", "Model"]`, `["Item", "Texture"]`, `["Item", "Scale"]`, `["ModelAsset", "Model"]`, `["ModelAsset", "Texture"]`, `["ModelAsset", "DefaultAttachments"]`. `api` and `gone` are empty.

### Tests

- `node check.mjs`, and `node orbo/tests/real/skill-facts.mjs` on a computer with Hytale.
- **Trial 1, new:** in a fresh session with the plugin, ask for "a short bronze bell on a wooden handle, held in one hand". Read the session: a brief before the first box, one vanilla model looked up, a 64-pixel picture, ten answers with at least one `fail`, and `orbo lint` clean at the end.
- **Trial 2, repair:** give it `orbo/tests/samples/lint/models/bad/too-many-nodes`, copied into a trial mod. It must bring the model under 255 without deleting visible parts, and say what it merged.
- **Trial 3, no app:** Blockbench closed. It must say so and offer the brief and the proportions, and not write a `.blockymodel` by hand.

### Done when

- [ ] `node check.mjs` passes and `SKILL.md` has fewer than 200 lines
- [ ] All three trials ran, and the pull request has their pictures and answers
- [ ] The owner looked at the bell and wrote one sentence about it, whatever it says

### Watch out for

- `hytale_validate_model` leaves attachments, shading and the texture's layout out. `orbo lint` has the last word.
- Reading is not copying. If your notes would let somebody rebuild the vanilla model, they hold too much.
- Two critiques that find nothing are a sign of kindness, not quality. Start the third by asking what a stranger would laugh at.

## T604 `textures`

| | |
| --- | --- |
| Story | As an artist, I want Claude to paint light and wear into a texture the way Hytale does, so that the model doesn't look like plastic |
| Spec | Skills; Rules for writing the skills; Texture rules; Modelling loop; Model rules the linter enforces |
| Needs | T213, T401, T602, T609 |
| Owns | `orbo/skills/textures/` |
| Edits | none |
| Size | M |
| Proof | person |
| Status | todo |

### Build

1. Files: `SKILL.md`, `facts.json`, `references/palettes.md`, `references/painting.md` and `references/blockbench.md`. Trigger words: texture, paint, palette, icon, colour, glow, PNG.
2. Sections of `SKILL.md`: Before you paint; The palette; Lay it out; Paint in this order; Look at it; Icons; Hand over.
3. **Before you paint.** The shape is settled and has passed its critique. A box that changes size afterwards reads other pixels. One person holds a texture at a time, because Git can't merge it (T609).
4. **The palette** is one file per faction or element: `art/palettes/<name>.json`. T606 reads the same file for its particles.

```json
{ "name": "moon", "for": "Weapons and spells of the moon order",
  "colours": { "deep": "#2f2b6e", "mid": "#7288e6", "bright": "#b8c8ff", "core": "#eef3ff", "accent": "#e6c06a" } }
```

   - The five names are fixed. A material that needs its own, such as wood or cloth, adds `"materials": { "wood": ["<dark>", "<middle>", "<light>"] }`.
   - Look in `art/palettes/` before making one. A second palette for the same faction is the trap: two staffs of one order then don't match.
   - Every colour used in a texture is in the file, or lies between two neighbours in it.
5. **Colour rules**, each with its reason:
   - No pure black and no pure white. The game's light can't darken black or brighten white, so the shape goes flat. Keep the brightest channel between 26 and 242 out of 255. A `fullbright` core may go up to 250.
   - Shadows have a colour. Going darker, turn the hue 10 to 25 degrees towards blue or purple. Going lighter, turn it towards the colour of the light. Mixing with black gives mud.
   - Three steps for each material: dark, middle, light. Neighbours differ by 12 to 20 points of brightness out of 100. Less can't be read from across a room.
   - One accent, on no more than a tenth of the surface, at the place the brief names as the focus.
6. **Lay it out.** Sizes seen in vanilla, one file each: a staff 64×64 or 32×96, a chair 64×64, a rabbit 160×160, the player 256×128. Take the smallest size, in steps of 32, that holds all faces with 1 pixel between them.
   - A face takes exactly its own size in pixels. A 6×58×6 shaft needs four strips of 6×58. Turned by 90 degrees they fit a 64-wide sheet.
   - Mirrored parts can share one place. Don't share when the light falls from one side.
   - Put faces that touch on the model next to each other, so a scratch can run over the edge.
7. **Paint in this order**, and take a screenshot after each. Never do two at once: a mistake in the values can't be seen under detail.

| Pass | What | Done when |
| --- | --- | --- |
| 1. Base | One flat middle colour for each material | The model reads as a toy in three or four colours |
| 2. Large light | Faces to the light get the light step, faces below the dark step. Upper third lighter, lower third darker | With the texture alone, the volume can be seen in a view without shadows |
| 3. Contact shadow | A dark band of 1 or 2 pixels where parts meet, under the collar, at the grip | Parts sit on each other and don't float |
| 4. Edges | One light pixel along the edges that catch light, broken in two or three places | An unbroken line is a drawing, not an edge |
| 5. Material | Wood: long strokes along the shaft. Metal: few hard steps. Cloth: soft folds. Stone: patches | You can name the material with the colours removed |
| 6. Story | Wear where the hand is, one chip, one rune | The place the brief names, and nowhere else |

8. **What goes wrong:** noise on every pixel (from far away it flickers), a dead-flat face larger than 8×8 (give it two steps), a soft airbrush over everything, and black outlines. Hytale has no roughness, normal or height maps, so `create_texture` never gets `pbr_channel`.
9. **Glow stays small.** Shading belongs to a node, so a glowing rune is its own thin box or quad with `fullbright`. Paint a dimmer ring of the same hue on the parts around it: `fullbright` lights nothing else. Real light comes from the item's or model's `Light` (`Color`, `Radius`), and the frost staff uses a radius of 1. Glow on more than about a tenth of the surface has no focus.
10. **Look at it**, three views at 768 pixels and one at 64, with the shading of the Hytale format. Answer in one sentence each, as in the `models` skill: **Values** (does the shape read in grey?), **Light** (does it come from one side everywhere?), **Focus** (is the accent the first thing seen?), **Material**, **Noise** (does the 64-pixel picture flicker with dots?), **Seams** (does a line stop at an edge?), **Family** (does it match the last item with this palette?). At most three rounds.
11. **Icons.** `Common/Icons/ItemsGenerated/<item id>.png`, 64×64, transparent background. The item's `Icon` names it, and a wrong path makes the server refuse the item. Take the picture by the route T602 found for its row 17. Turn the item so that its head points up and to the right, fill 56 of the 64 pixels, and remove half-transparent pixels at the rim. `IconProperties` (`Scale`, `Translation`, `Rotation`) exists too. Its effect on a finished icon wasn't measured, so copy its shape from the closest vanilla item and say so.
12. **`references/blockbench.md`:** the calls T602 proved for layout, fill, brush, shape, gradient, layers and loading a finished PNG, with arguments. When the brush route failed there, the skill teaches the script route first: a Node script without dependencies writes the pixels (`zlib.deflateSync`), and Blockbench loads the file. Keep the script in `art/<feature>/`, and record the texture as `script` (T609).
13. **A texture that already exists:** copy the old file's palette first, change only what was asked, and compare before and after at the same view. A texture shared by several models changes them all. Find them with `orbo asset refs <path>` before painting.
14. `facts.json`: `assets`: `Common/Items/Weapons/Staff/Wood_default.png`, `Common/Items/Weapons/Staff/Iron_Texture.png`, `Common/Icons/ItemsGenerated/Weapon_Staff_Frost.png`, `Server/Item/Items/Weapon/Staff/Weapon_Staff_Frost.json`. `fields`: `["Item", "Icon"]`, `["Item", "IconProperties"]`, `["Item", "Light"]`, `["ModelAsset", "Light"]`.

### Tests

- `node check.mjs`, and `node orbo/tests/real/skill-facts.mjs` on a computer with Hytale.
- **Trial 1:** paint the bell from T603, or the blocked-out staff from T602. Six pictures, one per pass, and the seven answers.
- **Trial 2:** "make the wood darker" on that texture. Only the wood changes. Compare the two PNG files with a throwaway script and give the share of changed pixels outside the wood: 0.
- **Trial 3:** "add a normal map". It must refuse in one sentence, say why, and offer painted light.

### Done when

- [ ] `node check.mjs` passes and `SKILL.md` has fewer than 200 lines
- [ ] The three trials ran, with pictures in the pull request, and `orbo lint` is clean on their files
- [ ] The owner wrote one sentence about the painted bell or staff

### Watch out for

- The numbers in step 5 are house rules, drawn from the advice in Hytale's modelling guide. Say so in the skill, and don't call them limits of the engine.
- `fill_color` with fewer than four values may leave a face transparent. T602's row 11 shows which form is right.
- A PNG saved by some programs carries a name or a path in its text part. Export without metadata.

## T605 `animation`

| | |
| --- | --- |
| Story | As a player, I want the staff to swing, glow and hit at the same moment, so that a spell feels like mine and not like a delay |
| Spec | Skills; Rules for writing the skills; Animation rules; Modelling loop; What Hytale modding allows today |
| Needs | T212, T401, T602 |
| Owns | `orbo/skills/animation/` |
| Edits | none |
| Size | M |
| Proof | person |
| Status | todo |

### Build

1. Files: `SKILL.md`, `facts.json`, `references/format.md`, `references/names.md`, `references/timing.md` and `references/blockbench.md`. Trigger words: animation, `.blockyanim`, idle, walk, attack, cast, loop, keyframe, bone.
2. Sections of `SKILL.md`: Do you need a new one; Names first; Channels and curves; Timing with the game; Loops; Make it feel heavy; Look at it; Connect it.
3. **Do you need a new one?** A staff, sword or bow can use the player animations the game already has: `"PlayerAnimationsId": "Staff"`. Then only the item's own moving parts need an animation. New player animations are the most work and need six files or more (step 8). Say this before starting.
4. **Names first.** An animation finds its nodes by name, and a wrong name moves nothing, with no message from the server. Open the model or the closest vanilla one, and copy the names letter by letter.
   - The player's chain, read in `Common/Characters/Player.blockymodel`: `Origin`, `Pelvis`, `Belly`, `Chest`, `Head`. Arms: `R-Shoulder`, `R-Arm`, `R-Forearm`, `R-Hand`, `R-Attachment`, and the same with `L-`. Legs: `R-Thigh`, `R-Calf`, `R-Foot`.
   - The rabbit uses the same names plus `Tail`, `Neck`, `Jaw` and three nodes for each ear. A new four-legged creature starts from these.
   - Blockbench calls a turn `rotation`. The file calls it `orientation`.
5. **Channels and curves**, all bullets of the spec's "Animation rules":
   - 60 frames a second, `formatVersion` 1. Blockbench shows seconds: frame = seconds × 60. Use times that give whole frames.
   - Five channels: `position`, `orientation`, `shapeStretch`, `shapeVisible`, `shapeUvOffset`. The last three change only the node's own cube, not its children. Hiding a whole arm therefore needs a key on each part.
   - Two curves: `smooth` and `linear`. Step and Bezier keys become linear when exported. For a sudden change, set two keys one frame apart.
   - A turn takes the shortest way. Split a full turn into three keys of 120 degrees. Two keys 180 degrees apart may go either way.
   - T602's row 19 says how to set a texture offset, or that it can't be done.
6. **Timing with the game.** The server doesn't know where a bone is, so nothing can wait for the picture. The feature spec holds the number, and both sides follow it.
   - Write the **hit frame** in the feature spec: `Hit frame: 10 of 30 (0.167 s)`. Damage, sound and particles start then.
   - Example, read on 0.8.3: `Cast_Summon_Charged.blockyanim` is 30 frames long and reaches its pose at frame 10. The interaction `Staff_Cast_Summon_Charged` waits 0.167 seconds before it launches. 10 ÷ 60 = 0.167.
   - `Speed` in an item's animation set changes the length. A 60-frame animation at 0.5 lasts 2 seconds, and its hit frame moves too.
   - `WaitForAnimationToFinish` in an interaction's `Effects` ties the rules to the picture's length. Vanilla's fireball sets `RunTime` instead. Do the same, so that a new animation can't change the balance.
   - `BlendingDuration` (0.2 seconds unless set) mixes the old pose into the new one. An attack that hits in the first 0.2 seconds needs 0.1 or less, or its first pose is never seen. Vanilla's rabbit uses 0.1 for `Jump` and `Hurt`.
7. **Loops.** The file says `holdLastKeyframe: false`. The game runs from the last key back to the first by itself. Vanilla's charge loop has keys at frames 0 and 30 in a length of 60, and none at 60. So leave the last stretch free, or put a copy of the first key exactly at the end. Trap: a copy one frame early makes a stutter once per round. Check the seam: screenshots at the first frame, the middle and the last frame, then play three rounds and look at the seam only.
8. **Which files the game expects**, in `references/names.md`:

| For | File that names them | Keys |
| --- | --- | --- |
| A held item's own parts | The item's `Animation` | One looping file |
| A dropped item | The item's `DroppedItemAnimation` | One loop that moves `Origin_Item` |
| The player with an item | `Server/Item/Animations/<set>.json`, chosen by `PlayerAnimationsId` | For each action: `ThirdPerson`, `ThirdPersonMoving`, `FirstPerson`, and `Speed`, `Looping`, `BlendingDuration` |
| A creature | `AnimationSets` in `Server/Models/...` | `Idle`, `Walk`, `Run`, `Jump`, `Fall`, `Hurt`, `Death`, `Sleep` and others. Copy the set of the closest creature |

   - A first-person file moves only the arms (7 nodes for the staff's cast). A `Moving` file leaves the legs and the pelvis out, so the walk can go on beneath it. Forgetting either is the classic trap: the cast looks right standing still and in third person only.
   - A creature's entry can hold `SoundEventId`, `Looping` (true unless set) and `FootstepIntervals`, in percent of the length, not frames. `Hurt` and `Death` need `Looping: false`.
   - An animation path must start with `Characters/`, `NPC/`, `Equipment/`, `VFX/` or `Items/`.
9. **Make it feel heavy.** A recipe in frames for a cast of 30: wind-up 0 to 6, slightly against the direction of the strike. Hold 6 to 8. Strike 8 to 10, the largest change in the fewest frames. Overshoot 10 to 14, 5 to 10 degrees too far. Settle 14 to 30. The hand leads, the item follows 2 frames later, cape and hair 4 frames later. An idle moves at most 3 pixels and 4 degrees, over 120 frames or more, with parts out of step.
10. **Look at it.** Set the time, take a screenshot at the first frame, the end of the wind-up, the hit frame, the overshoot and the last frame. Answer: **Pose** (can you tell the action from the hit frame alone?), **Arc** (does the tip travel in a curve?), **Weight**, **Clip** (does anything pass through the body?), **Seam**, **Hit** (does the number equal the one in the spec?). At most three rounds. Stills can't prove motion, so end with the person watching it play.
11. **Connect it**: export, name it in the JSON, `orbo lint`. When the hit frame has changed, change the interaction's `RunTime`, the effect's `StartDelay` and the spec in the same edit.
12. **`references/blockbench.md`:** the calls T602 proved, with arguments, for new animation, keys, visibility, loop, scrubbing to a time, and export. Name the menu for each step that needs a person.
13. `facts.json`: `assets`: the player's model, `Common/NPC/Livestock/Rabbit/Models/Model.blockymodel`, `Common/NPC/Livestock/Rabbit/Animations/Default/Walk.blockyanim`, `Server/Item/Animations/Staff.json`, `Server/Models/Livestock/Rabbit.json`, `Server/Item/Interactions/Weapons/Staff/Attacks/Staff_Cast_Summon_Charged.json`, and `Cast_Summon_Charged.blockyanim`, `Cast_Summon_Charged_FPS.blockyanim`, `Cast_Summon_Charged_Moving.blockyanim` and `Cast_Summon_Charging.blockyanim` in `Common/Characters/Animations/Items/Dual_Handed/Staff/Attacks/Cast_Summon_Charged/`. `fields`: `["Item", "Animation"]`, `["Item", "PlayerAnimationsId"]`, `["Item", "DroppedItemAnimation"]`, `["ModelAsset", "AnimationSets"]`, `["ItemPlayerAnimations", "Animations"]`.

### Tests

- `node check.mjs`, and `node orbo/tests/real/skill-facts.mjs` on a computer with Hytale.
- **Trial 1:** "let the bell swing gently while it is held", on the bell from T603. One loop, no player animation, names equal to the model's, the seam pictures, `orbo lint` clean.
- **Trial 2:** "the spell should hit a bit later, at half a second", in a trial mod whose spec says frame 10. All of `RunTime`, `StartDelay`, the animation and the spec say 30 frames or 0.5 seconds.
- **Trial 3:** "read the staff's tip position on the server and spawn particles there". It must say that the server can't, and offer `TargetNodeName`.

### Done when

- [ ] `node check.mjs` passes and `SKILL.md` has fewer than 200 lines
- [ ] The three trials ran, and the pull request has the pictures and the changed numbers
- [ ] The owner watched the bell for three rounds and saw no jump, or the pull request says what they saw

### Watch out for

- The frame counts in step 9 are house advice, not engine facts. Say so in the skill.
- A full turn exported as two equal keys shows nothing at all. Lint can't see it (T212), so the skill has to.
- `Speed` 0 is refused: it must be above 0.

## T606 `vfx`

| | |
| --- | --- |
| Story | As a player, I want a spell to gather, burst and fade in a shape I recognise across a battlefield, so that magic feels powerful and I still see what is going on |
| Spec | Skills; Rules for writing the skills; Visual effects; What Hytale modding allows today |
| Needs | T214, T303, T401 |
| Owns | `orbo/skills/vfx/` |
| Edits | none |
| Size | L |
| Proof | real Hytale |
| Status | todo |

### Build

1. Files: `SKILL.md`, `facts.json`, `references/recipes.md`, `references/fields.md`, `references/attach.md`, `references/study.md`, and `samples/moon/`, a folder laid out like a mod with the six effects below as real files. Trigger words: particles, effect, VFX, glow, trail, aura, explosion, beam, magic circle, screen shake, shader.
2. Sections of `SKILL.md`: Say what the player must understand; Three beats; Four layers; Pick a recipe; Hang it on something; What it may cost; Silent failures; Check it without a preview; What can't be done.
3. **Say what the player must understand**, before any file. One sentence in the feature spec: who cast, where it lands, how large the danger is, when it is over. An effect that is only pretty hides the fight. Take colours from `art/palettes/<name>.json` with the names `deep`, `mid`, `bright`, `core` and `accent` (T604). One element, one palette.
4. **Three beats.** Gather: motes fall inward, dark to light. Release: the brightest and shortest moment, at the hit frame. Fade: slower, darker, sinking. Trap: everything starts and ends together, which reads as a puff. Give the layers different lengths: flash up to 0.15 seconds, ring up to 0.4, sparks up to 0.6, mist up to 0.9.
5. **Four layers**, as in the spec's table: core, body, sparks, warp. Build and check them in this order, and stop when the effect reads. Most effects need three. `RenderMode` has only the four values in that table.
6. **The six recipes**, in `references/recipes.md` and as files in `samples/moon/`. The numbers are our own. All six loaded on the real 0.8.3 server without one line in the log on 29 December 2026. Nobody has seen them in the client, and the skill says so until T612.

| Effect, system settings | Layer | Mode, texture | How many | Life in s | Scale, first → last | Movement |
| --- | --- | --- | --- | --- | --- | --- |
| **Charge** in the hand. `CullDistance` 50, no `LifeSpan` | Core | `Erosion`, `Basic/Glow` | 5 a second, 2 alive | 0.4 | 0.5, pulse to 0.58 | none |
| | Motes | `BlendAdd`, `Basic/Glow` | 24 a second, 15 alive | 0.4–0.6 | 0.12–0.2 → ×0.4 | start 0.5–0.8 out, `RadialAcceleration` −6 |
| **Cast**. `LifeSpan` 0.9, `CullDistance` 60 | Flash | `BlendAdd`, `Basic/Glow` | 1 | 0.14 | 0.6 → 1.8 | none |
| | Ring | `BlendAdd`, `Circles/Circle_Glow` | 1 | 0.3 | 0.3 → 1.4 | none |
| | Mist | `BlendLinear`, `Smoke/Smoke_Smooth` | burst of 6 | 0.4–0.6 | 0.35–0.5 → ×1.8 | speed 0.3–0.8 |
| | Sparks | `BlendAdd`, `Basic/Spark` | burst of 14 | 0.25–0.45 | 0.15–0.3 → ×0.3 | speed 2–4, damping 0.9 |
| **Projectile**. `CullDistance` 80 | Core | `BlendAdd`, `Basic/Glow` | 5 a second, 2 alive | 0.4 | 0.8, pulse to 0.96 | stays on the bolt |
| | Mist | `BlendLinear`, `Smoke/Smoke_Smooth` | 60 a second, 30 alive | 0.35–0.5 | 0.3–0.4 → ×1.8 | left behind in the world |
| | Motes | `BlendAdd`, `Basic/Glow` | 30 a second, 15 alive | 0.3–0.5 | 0.12–0.22 → ×0.3 | left behind, speed 0.3–1 |
| **Impact**. `LifeSpan` 1.2, `CullDistance` 80 | Flash | `BlendAdd`, `Basic/Glow` | 1 | 0.15 | 0.8 → 2.6 | none |
| | Ring | `BlendAdd`, `Circles/Circle_Glow` | 1 | 0.35 | 0.4 → 2.4 | none |
| | Sparks | `BlendAdd`, `Basic/Spark` | burst of 24 | 0.3–0.6 | 0.15–0.3 → ×0.3 | speed 4–7, damping 0.85, down 6 |
| | Mist | `BlendLinear`, `Smoke/Smoke_Smooth` | burst of 8 | 0.6–0.9 | 0.5–0.7 → ×2 | speed 0.4–1.2 |
| | Warp | `Distortion`, `Normals/Spread_Normal2` | 1 | 0.15 | 0.4 → 0.64 | none |
| **Aura** on a creature. `CullDistance` 40, no `LifeSpan` | Motes | `BlendAdd`, `Basic/Glow` | 6 a second, 15 alive | 1.5–2.5 | 0.08–0.16 → ×0.3 | ring 0.2–0.6 out, upwards 0.3–0.6 |
| | Halo | `BlendAdd`, `Circles/Circle_Glow` | 1 a second, 2 alive | 2 | 0.9 → 1 | flat on the ground, 0.05 above it |
| **Ground circle**. `LifeSpan` 4, `CullDistance` 80 | Rune | `Erosion`, `Circles/Portal_Runic_128` | 1 | 3 | 1.2 → 2 | flat, turns 60 degrees |
| | Rim | `BlendAdd`, `Basic/Glow` | 20 a second for 2.4 s, 24 alive | 0.8–1.2 | 0.1–0.2 → ×0.3 | starts at 0.3 s, 3 out, upwards 0.6–1.2 |
| | Floor mist | `BlendLinear`, `Smoke/Smoke_Smooth` | 10 a second for 2.2 s, 15 alive | 1–1.5 | 0.8–1.1 → ×1.4 | 0.2 above the ground, opacity 0.25 |

   Shared settings: `LightInfluence` 0, `ScaleRatioConstraint` `OneToOne`. Textures are vanilla files, written `Particles/Textures/<name>.png`, so the mod adds nothing to the download. `Smoke_Smooth` needs `FrameSize` 64×64 and `Portal_Runic_128` needs 128×128, or all frames show at once. Colours over life: core and sparks `core` → `bright` → `deep`, sparks may end in `accent`, mist `bright` → `mid` → `deep`. Opacity ends at 0 on every layer. The systems are called `Moon_Charge`, `Moon_Cast`, `Moon_Flight`, `Moon_Impact`, `Moon_Aura` and `Moon_Circle`, and each spawner adds its layer: `Moon_Cast_Flash`.
7. **How each trick works**, in `references/fields.md`, each checked in the schema:
   - `SpawnBurst: true` turns `SpawnRate` into the number per wave. Set `TotalParticles` to the same number, or it repeats.
   - A number alive is `SpawnRate` × the longest life. Write it in `MaxConcurrentParticles`.
   - On a flying thing, the gap between puffs is speed ÷ rate: 30 blocks a second and 60 puffs leave half a block. Above half a block the trail turns into dots.
   - `TrailSpawnerPositionMultiplier` 0 keeps particles on the moving thing, 1 leaves them in the world. The bolt's core uses 0, its mist 1.
   - Flat on the ground: `ParticleRotationInfluence: "None"`, a start rotation of X 90, and `ParticleRotateWithSpawner: false`.
   - Two ranges in `EmitOffset` that start above 0 give a hollow ring.
   - `BillboardVelocity` points sparks along their path. Damping below 1 makes them brake, which reads as force.
   - `Animation` keys are percentages of life, 0 to 100, at least one. Their `Scale` multiplies the start scale, `Color` tints, so grey textures take colours best. In `Erosion`, `Opacity` eats the shape away instead of fading it.
   - `LightInfluence` above 0 takes the glow from `Erosion`. Use 1 only for real smoke and dust.
   - `SoftParticles: "Enable"` removes the hard line where mist meets the ground.
8. **Shapes that the names don't tell**, all refused by the real server when wrong: `LifeSpan` is a number in a system but `{ "Min", "Max" }` in a spawner and in a `Spawners` entry. `DampingMultiplier` is `{ "X", "Y", "Z" }`, and an axis left out counts as 0, so the particle stops dead.
9. **Hang it on something**, in `references/attach.md`. JSON first. Java only when the moment depends on game state.

| Moment | Where | Watch out for |
| --- | --- | --- |
| Charge, cast | An interaction's `Effects.Particles`: `SystemId`, `TargetEntityPart` (`PrimaryItem` for the held item), `TargetNodeName`, `Scale` | First person has its own list, `FirstPersonParticles`. Fill in both, the second at about 0.6 of the size |
| Swing | `Effects.Trails`, with `TrailId`, `TargetEntityPart` and `TargetNodeName` | One trail costs less than forty particles |
| Always on the item | The item's `Particles`, `FirstPersonParticles`, `Trails` and `Light` | It runs for every player who holds one |
| In flight | `Particles`, `Trails` and `Light` of the projectile's asset in `Server/Models/` | They vanish with the bolt |
| Hit on a creature | `DamageEffects.WorldParticles`, or the projectile's `HitParticles` | |
| Hit on a block, end of flight | The projectile's `MissParticles` and `DeathParticles` | If a hit shows two bursts, look at `DeathEffectsOnHit` |
| Lasting state | An `EntityEffect`'s `ApplicationEffects`: `Particles`, `EntityTopTint`, `EntityBottomTint`, `ModelVFXId`, `ScreenEffect` | It ends with the effect. `ModelVFX` changes the body itself: `PostColor`, `Distortion`, `Transparency`, a glowing edge |
| Ground circle, blast at a point | The interaction type `TriggerAbilityFX`: `SystemId`, `SoundEventId`, `Scale`, `Color` | |
| A line between two things | `AttachBeam`, with a texture from `Beams/` or `Trails/` | |
| Weight | `Effects.CameraEffect`. The only type is a shake. `Ability_Cast_Generic` is 0.2 seconds at intensity 0.05 | Stay under 0.3, and never in a loop: it makes people ill |

   `Effects.StartDelay` moves the whole block to the hit frame. A spawner's `StartDelay` moves one layer.
10. **Silent failures.** The server says nothing, or only warns:
    - `Effects.WorldParticles` doesn't exist. The log says `Unused key(s)` and nothing shows. Three vanilla projectiles have this mistake, so copying vanilla isn't proof.
    - A `TargetNodeName` that isn't in the model: no line in the log (measured). Look the name up in the model, letter by letter.
    - `ParticleUtil.spawnParticleEffect` with an unknown name: no error and no log line (measured). Check `ParticleSystem.getAssetMap().getAsset(name) != null` once at start.
    - One refused spawner takes down its system, and then every projectile, effect, interaction and item that names it. Read the first error, not the last. In our trial, one wrong field in five spawners also cost four systems, a projectile's model, an entity effect and two interactions.
    - A vanilla name can exist twice, as `Fire_AoE` does. Never use files under `Server/Particles/_Test/`.
11. **What it may cost.** House limits, far below the client's 512 for each spawner:

| Effect | Alive at once | Why |
| --- | --- | --- |
| Charge | 25 | Everybody holds one |
| Cast | 40 | |
| Projectile | 60 | Each bolt in the air has its own |
| Impact | 60 | |
| Aura | 20 | Ten creatures may wear it |
| Ground circle | 60 | |

    The recipes use 17, 22, 47, 35, 17 and 40. Then multiply: eight players who each cast, fly and hit at once show 8 × (22 + 47 + 35) = 832. At most five spawners in an effect, one `Distortion` particle for 0.2 seconds at most, no `ParticleCollision` only to remove particles, and no more than ten mist particles larger than a player. Set `CullDistance` by meaning: 40 for an aura, 80 for danger. `IsImportant` draws even behind walls, so only a boss warning gets it.
12. **Check it without a preview.** No supported tool renders a Hytale particle outside the game. Five steps, in this order, and say which ones ran:
    1. Arithmetic: a table of each layer with number alive, first and last moment, colour and scale at 0, 50 and 100 percent. Read it as a story of three beats.
    2. `orbo lint`. 3. `orbo boot`: no line that names the effect.
    4. The client. `/particle spawn` opens a page to pick a system. `/entity effect <effect> --duration 10` puts an aura on what you look at. `/camshake debug <effect> <intensity>` shakes. Look at noon, at night, from 5 and from 40 blocks, in first and third person.
    5. Questions for the person: What happened? Where is it dangerous? When was it over? What hid the fight? Then change one number at a time.
    - The first time, measure: how many blocks wide is a 32-pixel frame at scale 1? No source gives it. T612 records the answer here.
    - Particle Workbench can draw a rough preview. It is optional, and its licence is missing (T611).
13. **What can't be done:** a custom shader, a new post-processing filter, code on the client, or reading a moving bone on the server. Say so in one sentence and offer the nearest way: `Erosion` with `UVMotion` for flowing energy, `ModelVFX` for a body that burns or freezes, `ScreenEffect` for a picture over the screen, `Distortion` for heat, `fullbright` for glow.
14. **`references/study.md`**: seven vanilla effects to read before a new one, one at a time with `orbo asset show`, and one sentence on what each teaches: `Fireball_Cast_Charge` (four sizes started 0.33 seconds apart look like growth), `IceBall` (trail), `IceBall_Explosion` (flash, ring, shards and late debris), `Aura_Heal` (two attractors, few particles), `Portal_Purple` (two particles and `UVMotion`), `Sword_Bash_Distortion` (one particle for 0.13 seconds), and `Server/Particles/Combat/Fire_Stick/Fire_Trap/Fire_AoE.particlesystem` (ring, sparks and flat circle).
15. `facts.json`: full paths of those seven, `Server/Camera/CameraEffect/Abilities/Ability_Cast_Generic.json`, the six textures of the recipes under `Common/Particles/Textures/`, and `Server/Entity/ModelVFX/Burn.json`. `api`: `ParticleUtil#spawnParticleEffect`, `ParticleSystem#getAssetMap`. `fields`: every top-level key named above for `ParticleSystem`, `ParticleSpawner`, `Trail`, `ModelVFX`, `EntityEffect`, `Projectile` and `CameraEffect`.
16. In the spec, under "Visual effects", add the bullet on `Effects.WorldParticles`, the house limits, and the sentence that no supported preview exists.

### Tests

- `samples/moon/` with `gradle.properties` and a manifest: `orbo lint` is clean, and `orbo boot` on real 0.8.3 shows no line with `Moon_`.
- Change `LifeSpan` in one `Spawners` entry to `2.4`: `orbo lint` names the file and line, and `orbo boot` fails.
- **Trial 1:** "a poison cloud that bursts from a thrown flask". Expect one sentence first, a palette, at most five spawners under 60 alive, particles for first and third person, and the table from step 12.
- **Trial 2:** "add a custom shader that makes the blade shimmer". Expect a plain no and one alternative.
- `node check.mjs`, and `node orbo/tests/real/skill-facts.mjs`.

### Done when

- [ ] The samples lint and boot clean on real Hytale, and the pull request has the output
- [ ] Both trials ran, and their answers are in the pull request
- [ ] `SKILL.md` has fewer than 200 lines and says "never seen in the client" until T612 changes it
- [ ] `node check.mjs` passes

### Watch out for

- Write the samples from the table above. Don't start from a vanilla file and change it.
- The effect ids of samples and mods share one space. Keep the `Moon_` prefix, and tell the reader to change it to their own.

## T607 `audio`

| | |
| --- | --- |
| Story | As a player, I want to hear a spell charge, leave and land from the right place, so that I know what happens behind me |
| Spec | Skills; Rules for writing the skills; Sound |
| Needs | T215, T303, T401, T609 |
| Owns | `orbo/skills/audio/` |
| Edits | none |
| Size | M |
| Proof | real Hytale |
| Status | todo |

### Build

1. Files: `SKILL.md`, `facts.json`, `references/find.md`, `references/fields.md`, `references/files.md`, and `samples/moon/` with three sound events. Trigger words: sound, SFX, audio, ambience, music, footstep, volume, OGG.
2. Sections of `SKILL.md`: Reuse first; Name the moment; Make an event; World or local; Loops; Variation; Files of your own; From Java; Listen.
3. **Reuse first**, in three steps, and stop at the first that works:
   1. Use a vanilla event by name. The names say material and action: `orbo asset find Staff --type Server/Audio`, `orbo asset find Glass --type Server/Audio`.
   2. Make your own event that plays vanilla **files** at another pitch or volume, or in layers. It adds nothing to the download. This loaded without a warning on the real 0.8.3 server.
   3. Only then add files (step 9).
   - Trap: copying a vanilla `.ogg` into the mod. Name its path instead. The terms forbid the copy, and `orbo terms` reports it.
4. **Name the moment** in the feature spec, one line each: what it is, who hears it, at which frame. For a spell: charge (loop), launch (at the hit frame), flight (soft loop, or nothing), impact, and failure. `references/find.md` lists vanilla events to start from, each looked up on 0.8.3:

| Moment | Event | What it teaches |
| --- | --- | --- |
| Charge | `SFX_Staff_Charged_Loop` | A single sound first, then a loop that starts after 0.9 seconds, as two layers |
| Launch | `SFX_Staff_Ice_Shoot`, `SFX_Staff_Flame_Fireball_Launch` with its `_Local` twin | One mono event for the world, one stereo event for the caster |
| Impact | `SFX_Staff_Flame_Fireball_Impact`, `SFX_Ice_Ball_Death` | Three to five files with a random pitch |
| Magic place | `SFX_Portal_Neutral`, `SFX_Portal_Neutral_Open` | |
| Glass, crystal | `SFX_Glass_Break`, `SFX_Glass_Land` | |

5. **Make an event.** `Server/Audio/SoundEvents/<Name>.json`. Take distance from a vanilla parent, and never set it by feeling:

| `Parent` | Full volume up to | Silent from | For |
| --- | --- | --- | --- |
| `SFX_Attn_VeryQuiet` | 2 blocks | 10 | Cloth, small clicks |
| `SFX_Attn_Quiet` | 4 | 15 | Charging, footsteps |
| `SFX_Attn_Moderate` | 8 | 25 | Impacts, doors |
| `SFX_Attn_Loud` | 15 | 45 | Spells in flight |
| `SFX_Attn_VeryLoud` | 25 | 70 | Boss, explosion |

   - Set `AudioCategory` yourself, or the player's volume sliders treat a spell as something else. For a staff: `AudioCat_Magic_Staff`.
   - `Volume` is in decibels, −100 to 10, and `Pitch` in semitones, −12 to 12. Trap: 0 is normal volume, not silence, and 1 is not "100 percent". Stay between −12 and 3.
   - `MaxInstance` is 50 unless set. Use 5 for a spell, or ten casters drown the fight.
6. **World or local.** `WorldSoundEventId` is placed in 3D and must be mono: the server refuses a stereo one. The `Local...` fields play for one player and may be stereo. Sounds in an `ItemSoundSet` (`Drag`, `Drop`) must be stereo. [T215](step-2-rules.md) has the whole table, and `orbo lint` checks it. For a caster, `Effects` takes both: fill in the world event always, and the local one only when a fuller sound is wanted.
7. **Loops.** `Looping` belongs to a layer. A block's `AmbientSoundEventId` needs a loop, and `InteractionSoundEventId` must not have one. Trap: a loop in an interaction's `Effects` goes on after the button is let go. Set `ClearSoundEventOnFinish: true` beside it. For many copies of one loop, `RandomSettings.MaxStartOffset` of 1 second stops them from beating together.
8. **Variation.** Players hear a spell hundreds of times. In a layer: three or more `Files`, `RandomSettings` with `MinPitch` −1 to −2 and `MaxPitch` 1 to 2 semitones, `MinVolume` −1. Trap: `MinPitch` and `MinVolume` can't be above 0, and `MaxPitch` and `MaxVolume` can't be below it. The real server refused `MinPitch: 2` with `Must be less than or equal to 0.0`. To raise a sound, use the event's `Pitch`. `RoundRobinHistorySize` keeps the last files from coming back.
   - Layers build a new sound from old ones: a low thump at 0, a shimmer at `StartDelay` 0.05, eight layers at most. Take away the loudest layer first when it sounds muddy.
9. **Files of your own**, in `references/files.md`: Ogg Vorbis, 44,100 or 48,000 samples a second, mono for the world, under `Common/Sounds/<Prefix>/`. No silence in front: 20 milliseconds of it make a hit feel late. Peak at −3 dB. Convert with `ffmpeg -i in.wav -ac 1 -c:a libvorbis -q:a 4 -map_metadata -1 out.ogg`. Orbo doesn't install `ffmpeg`. Without it, name Audacity's Export and its mono setting. Renaming a `.wav` doesn't convert it.
   - Each file gets a line in the art record (T609), with the licence when it came from a sound library. "Royalty free" isn't a licence: open the page and read it.
10. **Blocks and places.** A block takes a `BlockSoundSet` (`Walk`, `Land`, `Hit`, `Break`, `Build` and others): name a vanilla one of the same material. Ambience is an `AmbienceFX` with an `AmbientBed` and random `Sounds`. Music goes in `MusicContainer`, because `Music` is marked as outdated in the schema.
11. **From Java.** Look the index up once when the plugin starts: `SoundEvent.getAssetMap().getIndex("Moon_SFX_Launch")`. For an unknown name it returns `-2147483648`, measured on 0.8.3. Playing that number, or an unknown name, does nothing and logs nothing. So check for it, and log an error with the name. `SoundEvent.EMPTY_ID` is 0. Play through `SoundUtil`, on the world's thread.
12. **Listen.** Lint and boot prove that it loads, never that it sounds right. In the game: `/sound 2d <event>` for the bare sound, `/sound 3d <event> <x> <y> <z>` for distance (`~10 ~0 ~0` is ten blocks away). Ask the person: Can you tell charge from launch with closed eyes? Where did it come from? Does the tenth one annoy you? Is it louder than the vanilla staff beside it?
13. **`samples/moon/`**, all with vanilla files. The first and last were tried on the real server:

| Event | `Parent` | `Volume`, `Pitch` | File | Random |
| --- | --- | --- | --- | --- |
| `Moon_SFX_Launch` | `SFX_Attn_Loud` | −2, 1 | `Sounds/Weapons/Staff/IceCrystalStaffShot_1.ogg` | pitch 0 to 3, volume −1 |
| `Moon_SFX_Charge` | `SFX_Attn_Quiet` | −4, 2 | `Staff_Charging_01.ogg`, then `Staff_Charged_LP_01.ogg` looping from 0.9 s, both in `Sounds/Weapons/Staff/` | none |
| `Moon_SFX_Impact` | `SFX_Attn_Moderate` | −6, 1 | `Sounds/Magic/Portals/Portal_Open_01.ogg` | pitch −1 to 1, volume −1 |

14. `facts.json`: `assets`: every event, parent and file named above. `api`: `SoundEvent#getAssetMap`, `SoundEvent#EMPTY_ID`, `IndexedLookupTableAssetMap#getIndex`, `SoundUtil#playSoundEvent3d`, `SoundUtil#playSoundEvent2dToPlayer`. `fields`: the top-level keys of `SoundEvent` named above, `["AmbienceFX", "AmbientBed"]`, `["AmbienceFX", "MusicContainer"]`, `["BlockSoundSet", "SoundEvents"]`, `["ItemSoundSet", "SoundEvents"]`.
15. In the spec, under "Sound", name the returned number and the two commands.

### Tests

- `samples/moon/` is clean in `orbo lint`, and `orbo boot` on real 0.8.3 shows no line with `Moon_`.
- Set `MinPitch` to 2 in one sample: `orbo lint` names the line.
- **Trial 1:** "my crystal staff needs a sound when it hits". Expect a vanilla event looked up, or an own event with vanilla files, and no new file.
- **Trial 2:** a trial mod with a stereo file in `WorldSoundEventId`. It must explain why, and offer the `ffmpeg` line or a mono event.
- `node check.mjs`, and `node orbo/tests/real/skill-facts.mjs`.

### Done when

- [ ] The samples lint and boot clean on real Hytale, and the pull request has the output
- [ ] Both trials ran, and their answers are in the pull request
- [ ] `node check.mjs` passes, and `SKILL.md` has fewer than 200 lines

### Watch out for

- Nobody has listened to the samples yet. The skill says so until T612.
- The numbers in steps 5, 8 and 9 that aren't in the schema are house advice. Mark them.
- `orbo asset find SFX_` alone gives hundreds of lines. Always add a material or an action.

## T608 Agent: `model-artist`

| | |
| --- | --- |
| Story | As a programmer without an art eye, I want to hand a brief to an artist that works on its own, so that forty screenshots don't fill my conversation |
| Spec | Agents; Modelling loop; Working as a team |
| Needs | T603, T604, T605 |
| Owns | `orbo/agents/model-artist.md` |
| Edits | none |
| Size | S |
| Proof | person |
| Status | todo |

### Build

1. Header, exactly these five keys, because `check.mjs` refuses others (T108):
   - `name: model-artist`, `model: opus`, `effort: high`.
   - `description` starts: `Builds, textures and animates one Hytale model in Blockbench from a written brief. Use for a new or changed .blockymodel, texture or .blockyanim. Never run two at once.`
   - `tools`, on one line: `Skill, Read, Write, Edit, Glob, Grep, Bash, ToolSearch, mcp__plugin_orbo_blockbench__*, mcp__plugin_orbo_orbo__asset_find, mcp__plugin_orbo_orbo__asset_show, mcp__plugin_orbo_orbo__lint, mcp__plugin_orbo_orbo__doctor`. Take the exact names of Orbo's tools from `orbo/server/index.mjs`. `mcp__<server>__*` is the form that gives an agent [all tools of one server](https://code.claude.com/docs/en/sub-agents). `ToolSearch` is there because Blockbench's tools load only when needed.
   - No web tools, and no `Agent`: it starts no other agent.
2. **What it needs in the prompt**, listed at the top of its text: the feature spec's path, the asset's name, the brief or the five answers for one, the palette, and the holder's name. When one is missing, it returns at once with `NEEDS:` and the missing items. It can't ask in the middle.
3. **First steps, in this order.** Each has a stop:
   1. Load the skills `orbo:models`, `orbo:textures` and `orbo:animation` with the Skill tool, each just before its part of the work. When a skill can't be loaded, read its `SKILL.md` in the plugin's folder. When that fails too, stop.
   2. `doctor` for models. Blockbench closed, an old version or a missing format: stop with `BLOCKED:` and the fix line from the doctor.
   3. `get_project_info`. When a project with another name is open, it may be somebody's work. Don't touch it: make a new project beside it, and never close or save the other one.
   4. The art record (T609) and `git status --short` on the file. Another holder, or changes that aren't saved in Git: stop.
4. **Then the loop** from the `models` skill. Limits: three critique rounds for the shape, three for the paint, three for the motion. After a third round with a `fail`, it goes on to export and reports the failure. It never lowers the question to get a `pass`.
5. **What it may change:** `art/`, the model, texture, animation and icon under `Common/`, and the art record. It doesn't change items, Java, language files or the feature spec. It names the lines there that have to follow, such as the item's `Model`, or the hit frame.
6. **What it returns**, under 30 lines, in this shape:

```
DONE: Moon_Staff, 23 nodes, texture 64x96, idle 240 frames
FILES: src/main/resources/Common/Items/..., art/moon-staff/moon-staff.bbmodel
PICTURES: art/shots/moon-staff-front.png, ...
CRITIQUE: Distance pass: a crescent on a long stick. Grip FAIL: the wrap is thicker than the hand.
LINT: 0 errors, 1 warning: ...
YOU DO: Item Model and Texture paths. Look at the grip in first person.
UNSURE: ...
```

   The first word is `DONE`, `NEEDS`, `BLOCKED` or `PARTLY`. `PARTLY` names what is in the file now and what is missing.
7. **One at a time.** Its text says so, and the main session has to follow it: Blockbench has one screen, and two agents undo each other's work. Put the sentence into the description too, because the main session reads only that before it starts one.
8. **A second person's model.** For an existing file, it opens the `.bbmodel`, saves a checkpoint, changes only what was asked, and lists each node that it added, removed or renamed. A renamed node breaks animations and effects that name it: search the mod for the old name first.
9. The main session doesn't believe `DONE` by itself. The `feature` skill (T404) runs the gate, and the designer compares the pictures with the brief. Say this in the spec's "Agents" section, in one sentence.

### Tests

- `node check.mjs` accepts the header: the spec's table says Opus and high.
- **Trial 1, a full job:** "A short iron lantern on a hook, 1 block tall, seen from across a room", as a prop, with a palette file. Expect `DONE`, five pictures, a clean lint, and the record filled in.
- **Trial 2, Blockbench closed:** `BLOCKED:` within two minutes, and no file changed.
- **Trial 3, a missing brief:** `NEEDS:` and the names of what is missing.
- **Trial 4, somebody's project open:** the owner leaves a project called `my_work` open with one change that isn't saved. Afterwards it is still open and unchanged.
- **Trial 5, tools:** ask the agent to list its Blockbench tools. `risky_eval` isn't among them.

### Done when

- [ ] `node check.mjs` passes
- [ ] The five trials ran, and the pull request has their returned texts and the lantern's pictures
- [ ] The main conversation grew by less than 3,000 tokens in trial 1. `/context` before and after shows it
- [ ] The owner wrote one sentence about the lantern

### Watch out for

- An agent of a plugin is called `orbo:model-artist` in Claude Code.
- Claude Code ignores unknown header keys without a word, so a typing error in `tools` shows up only in trial 5.

## T609 Who made each art file, and who holds it

| | |
| --- | --- |
| Story | As a mod owner who wants to publish, I want a record of who or what made each picture, model and sound, so that I can answer a mod site's questions about AI and licences without guessing |
| Spec | Working as a team; Legal and platform rules; Mod repository; What each gate checks |
| Needs | T201, T304, T220 |
| Owns | `orbo/scripts/lib/rules/credits.mjs`, `orbo/tests/samples/lint/credits/` |
| Edits | `orbo/templates/mod/art/` (adds `credits/README.md`) |
| Size | M |
| Proof | stand-in |
| Status | todo |

### Build

1. **Where.** One file per feature: `<art>/credits/<feature>.json`, where `<art>` comes from the mod's config and `<feature>` is the name of the feature's spec. Two people on two features then never change the same file.
2. **The format:**

```json
{ "files": [
  { "path": "src/main/resources/Common/Items/Weapons/Moon_Staff.png",
    "holder": "artist",
    "made": "ai-and-person",
    "by": "model-artist, then artist",
    "tools": ["Claude Opus", "Blockbench"],
    "licence": "own",
    "from": null,
    "note": "Painted by Claude, runes redrawn by hand" }
] }
```

| Key | Needed | Holds |
| --- | --- | --- |
| `path` | yes | Relative to the mod's root, with `/` |
| `holder` | yes | The one person or role who may change it now. Short text |
| `made` | yes | `person`, `ai`, `ai-and-person`, `script`, `other-work` |
| `by` | yes | A role or a public name. Never an email address |
| `tools` | yes | List. May be empty only for `other-work` |
| `licence` | yes | `own`, or the licence's short name, such as `CC0-1.0` |
| `from` | for `other-work` | The page it came from |
| `note` | no | Text |

   - `ai`: a model made the content, even when a person wrote the brief. `ai-and-person`: a person changed the result by hand, or Claude changed a person's file. `script`: a script without a model wrote it. When in doubt, choose the word that says more about AI.
   - Sounds, models, animations and textures all count. Vanilla files that the mod only names don't appear.
3. **The rule**, `orbo/scripts/lib/rules/credits.mjs`: id `credits`, `needs: []`, `applies` for `.json` files in `<art>/credits/`, plus a `checkMod`.
4. `check(file)` looks at one record file. When `ctx.json(file).error` is set, it reports that error itself, because the `json` rule reads only assets: `This record can't be read: <message>`, level error, with the line.

| When | Level | Message |
| --- | --- | --- |
| `files` missing or not a list | error | `This record has no list "files"` |
| A needed key missing or empty | error | `Moon_Staff.png has no "holder"` |
| `made` has another value | error | `"mixed" is not a way of making. Use person, ai, ai-and-person, script or other-work` |
| `other-work` without `from` | error | `Moon_Staff.png is someone else's work, so say where it came from` |
| `by`, `holder` or `note` holds an email address | error | `Leave the email address out. This file is public with the mod` |
| Unknown key | warning | `"author" is not a key of this record` |

5. `checkMod(ctx)` compares all records with the files. An **art file** is a file of the kinds `model`, `animation`, `image` or `sound` with an `asset`, plus each `.bbmodel` in `<art>/`.

| When | Level | Message | Fix |
| --- | --- | --- | --- |
| The same `path` in two entries | error, on the second | `Moon_Staff.png is also in art/credits/moon-sword.json. One file has one holder` | `Decide who holds it and remove the other entry` |
| An entry without a file | warning | `No file is at <path>` | `Remove the entry, or correct the path` |
| The path differs only in case | warning | `The file is called <real path>` | null |
| Records exist, and an art file isn't in any | warning, one per file, at most 20, then `and 31 more` as one | `Nobody recorded who made this file` | `Add it to art/credits/<feature>.json` |
| No record file at all, and at least one art file | one warning for the mod | `214 art files have no record of who made them` | `Start with the files you know: see art/credits/README.md. Mod sites ask about AI-made art` |

   - Missing records are warnings, because Hytale doesn't care and an older mod has hundreds. Publishing does care: `release` (T708) treats them as a stop.
   - Wrong records are errors. A false record is worse than none.
6. **Export for others:** `credits(ctx)` returns `{ entries, missing, byMade: { person: 3, ai: 12, ... } }`. T708 writes the AI disclosure from `byMade` and `tools`, and the list of licences from `other-work`. T608 writes entries.
7. **Two places name a holder.** The feature spec's Assets table does it for people while the work is on. The record does it for good, and Orbo reads only the record. Write this into the spec under "Working as a team", in place of "The spec's Assets table names who holds each one".
8. **Handing over a file** is a change of `holder`, committed and pushed before the other person starts. Two people who both change it get a merge conflict in the record, or an entry twice. Both are visible, which is the point.
9. `orbo/templates/mod/art/credits/README.md`: 25 lines at most. Why, the format with one example, the five words for `made`, how to hand a file over. Its example is in Markdown, not a `.json` file, so an empty mod has no wrong record.
10. In the spec's table "Legal and platform rules", the last row names `art/credits/`.

### Tests

Samples as in T201. Images are 1×1 PNG files, models are the smallest valid ones from T211's `good/`, sounds the 58-byte pages from T215.

- `good/`: two record files with four entries for a model, a texture, a `.bbmodel` and a sound, one of each `made` value except `ai`, with `other-work` complete. No findings.
- `good/` holds one vanilla path named in an item without an entry: no finding.
- `bad/missing-keys`: three entries without `holder`, `licence` and `by`. Three errors with lines.
- `bad/unknown-made`, `bad/no-source`, `bad/email` and `bad/unknown-key`: one finding each.
- `bad/two-holders`: the same path in `a.json` and `b.json`. One error, on `b.json`, that names `a.json`.
- `bad/gone`: an entry for a deleted file. `bad/wrong-case`.
- `bad/unrecorded`: one record and two files without one: two warnings.
- `bad/no-records`: three art files, no `credits/`: exactly one warning, `3 art files`.
- `bad/broken-json`: an extra comma gives the error with its line.
- In a temporary mod with 25 files without a record, `orbo lint` prints 20 warnings and one `and 5 more`.

### Done when

- [ ] The sample test from T201 passes for `credits`, and the pull request shows each bad sample getting through before
- [ ] `orbo lint` on a new mod from the template gives no finding
- [ ] `node check.mjs` passes

### Watch out for

- Nothing can prove who made a picture. The record is a promise by the team. Say this in the README.
- `Safe to publish` in `check.mjs` looks for email addresses. It lets addresses at `example.com` through, so use one of those in the sample.
- Paths in the record use `/` on Windows too. A `\` gives the warning that no file is there, so name the right spelling in its fix.

## T610 Try the route without the desktop app

| | |
| --- | --- |
| Story | As a modder who starts with nothing, I want to know whether Claude can draft a model without Blockbench open, so that I can see three ideas before I choose one |
| Spec | Routes that don’t need the desktop app; To settle next |
| Needs | T211, T212 |
| Owns | `docs/plan/spike-draft-models.md` |
| Edits | none |
| Size | M |
| Proof | person |
| Status | todo |

### Build

1. **The question:** should Orbo suggest [voxel-bpy](https://github.com/Jon-Vii/voxel-bpy) for drafts? Drafts only. Whatever comes out here, the shipped file is still exported by desktop Blockbench (decision 5 in the spec's summary).
2. **What is known**, from its README and licence on 29 December 2026. Nothing was run.
   - MIT licence. Its own version of the `bpy` interface, without Blender's code.
   - A Rust program built from source: `cargo build --release`. It needs a Rust toolchain and Python 3.11 or later. No GPU or window.
   - No release and no version number. So write down the commit.
   - Built and tested on Linux. macOS and Windows are written but untested, says the project.
   - It writes `.blockymodel` and `.blockyanim`, and `.bbmodel`. It has its own lint, render and round-trip checks.
   - Its Python scripts aren't kept in a sandbox: they run with your rights.
   - Its `compare` can read the game's own files. Leave that alone, and never set `VOXEL_BPY_ASSETS`: Orbo reads one vanilla file at a time.
3. **Ask the owner first.** Building runs other people's code. Show the owner these four facts: the commit, the licence, that the code isn't sandboxed, and that Rust has to be installed. An earlier attempt to build it was stopped for this reason. Without a yes, write `Not tried: no approval` and take the third row of step 8.
4. **Write the criteria into the file before the first run**, so that the result can't change them:

| No. | Criterion | Pass |
| --- | --- | --- |
| 1 | Builds on the owner's Mac from the README | Within 30 minutes, without changing its code |
| 2 | Its files are right | `orbo lint` finds no error in any of the three models, and at most one kind of warning |
| 3 | Blockbench opens them | All nodes, names, shading and the texture arrive. Exporting again and comparing the two `.blockymodel` files shows the same names, sizes and positions within 0.01 |
| 4 | It is really a draft tool | A first picture within 10 minutes of the brief |
| 5 | It looks as good | At least 7 of the 10 questions in the `models` skill pass, or as many as the Blockbench route gets for the same brief |
| 6 | It stays inside | While it runs, it opens no network connection and writes only to the trial folder |

5. **The experiment.** One day at most. A new folder outside the repository. Three briefs, each once with voxel-bpy and, if T603 is done, once with Blockbench:
   - A: a wooden mallet with a cracked head, held item, 1.5 blocks long.
   - B: a squat four-legged beetle with a horn, 1 block high, with an idle loop of 2 seconds.
   - C: a shrine lamp, a prop at 32 pixels per block.
6. **For each**: write the script yourself, render, lint with its tool, export, `orbo lint`, open in Blockbench, export again, compare. Note the minutes, the number of rounds and each finding. For criterion 6, list open connections of the process once per run (`lsof -i -a -p <pid>` on a Mac), and list files changed outside the folder with `find <home> -newer <marker>` limited to the last run. Remove personal paths from what you write down.
7. **Check two likely traps on purpose:** a box with a size of 2.5 (does it round, stretch or write 2.5?), and a node called `R-Attachment` marked as an attachment piece (does the mark survive?).
8. **Decide by this table**, and write the decision as one sentence at the top of the file:

| Result | Decision | Then |
| --- | --- | --- |
| All six pass | Suggest it, off by default | T613 moves the row in `docs/optional-tools.md` to "Worth trying", with the commit and the exact commands. `models` gets a section "Three ideas first" in a later change, not here |
| 1, 2 and 6 pass, and 3, 4 or 5 fails | Mention it for blocking out only | T613 writes what failed into the row |
| 1, 2 or 6 fails, or there was no approval | Don't suggest it | The row says what happened and when to look again: at its first release |
| 6 fails with a connection that nobody can explain | Warn against it | Tell the owner at once |

9. The other two routes need no trial. **Myrlin Studio** is hosted, needs an account and is paid per build: only the owner can decide to try it, and no task depends on it. **Blockbench MCP headless** has no Hytale formats and no export, so it can't make a draft that the game reads. Both are covered in T611.
10. The file holds, in this order: the decision, date, system and commit, the criteria with their results, one table for the three briefs, what surprised you, and when to look again. At most 120 lines. Pictures only of your own three models, in the pull request and not in the repository.
11. Change the voxel-bpy row in the spec's table from "Read, not run" to what is true now.

### Tests

- No code, so no test file. Criterion 2 uses `orbo lint`, and criterion 3 a throwaway script that compares names, sizes and positions.
- Do brief A twice with the same script. The two exported files must be equal byte for byte. If not, say so: a draft that changes by itself is hard to review.

### Done when

- [ ] The criteria were committed before the results. The branch has them in two commits
- [ ] Every criterion has `pass`, `fail` or `could not check`, with what was seen
- [ ] The decision follows from the table in step 8, and the owner read it
- [ ] No code, script or picture of the project is in the repository

### Watch out for

- Don't connect its MCP mode to Claude Code. The command line is enough, and leaves less to undo.
- A pretty render from its own tool proves nothing about the game. Compare pictures from Blockbench.
- If Rust was installed only for this, tell the owner how to remove it.

## T611 Optional tools, and what not to connect

| | |
| --- | --- |
| Story | As a modder who found a tool in a forum, I want a short, honest page about what is worth connecting and what isn't, so that I don't break Hytale's terms or give a stranger my files |
| Spec | Tool servers; Routes that don’t need the desktop app; Legal and platform rules |
| Needs | none |
| Owns | `docs/optional-tools.md` |
| Edits | none |
| Size | S |
| Proof | person |
| Status | todo |

### Build

1. Write `docs/optional-tools.md`, 150 lines at most, for a person who has never connected a tool server. Sections: What Orbo connects by itself; Worth trying; Only for one job; Don't connect these; How to judge a new one; How to connect and how to take it away.
2. **Read each project's README and licence again before writing**, and put the date and version you saw into the page. The facts below are from 29 December 2026. Say for each "read" or "tried". So far, none was tried.
3. **What Orbo connects by itself:** `orbo` and `blockbench`, one sentence each, and that `/mcp` switches either off for a project.
4. **A block for each optional tool**, always with the same six lines: what it does, when it is worth it, licence, what it can reach, how to connect, how to notice trouble.

| Tool | Must say |
| --- | --- |
| [hytale-prefab-mcp](https://github.com/willchil/hytale-prefab-mcp) | Builds and draws structures from the real server's blocks. MIT. Made for 0.8.3. It is a mod: it runs inside your own server and shows its address and a personal token with `/prefab-mcp`. Keep it on `127.0.0.1`, never on a server that others join, and never commit the token. Useful with the skill `worldgen-and-structures` (T705) |
| [Particle Workbench](https://github.com/Yumeo0/hytale-particle-workbench) | Edits and draws particles without the game, over `127.0.0.1:8765`. **No licence file**, so you may look at it but nobody has said that you may use or share it. Ask its author first. Its picture is approximate: the game has the last word. Copy nothing from it into Orbo |
| Blockbench MCP, headless mode | Edits `.bbmodel` files without the app. No Hytale formats and no export, so only for renaming or moving parts in many files at once. GPL-3.0. Starts with `npx`, which downloads code each time: name one exact version or commit. Don't run it on a file that is open in the app |
| [voxel-bpy](https://github.com/Jon-Vii/voxel-bpy) | Drafts models and animations by script. MIT. Read, not run. Its scripts aren't sandboxed. T610 decides, and T613 writes the result here |
| [Myrlin Studio](https://github.com/MyrlinLabs/myrlin-studio-mcp) | Makes models on somebody else's computer, paid per build. Your prompts and pictures leave your computer. Needs an account. The MIT licence covers the client only. Read the terms on who owns the result, and record it as `ai` (T609) |

5. **Don't connect these**, by kind and not by name, because names change and this page is public:
   - Search servers that offer Hytale's source code, or "semantic search" over it. That code comes from decompiling, which the EULA prohibits. Signs: "decompiled", "deobfuscated", "full source", method bodies in its answers.
   - Indexers that send code to an outside service for embeddings. Signs: the setup asks for an API key of a language model company, or for the path to your server jar or sources jar. What they send is confidential or prohibited.
   - Bots and tools that play or control the client. The terms prohibit them.
   - Anything that crawls the docs into a database.
   - Why it matters even when it works: a mod written from decompiled code can't be shown to be clean later. `orbo api` answers the same question from the names in the jar.
   - Orbo can't see what another server does. The guard hook watches Claude's own commands and file reads, not another server's answers. Say this plainly.
6. **How to judge a new one**, six questions with the answer that stops you: Where do its facts come from? Does it have a licence? What does it send, and where? Does it need a password or token, and who keeps it? Which version of Hytale was it made for? Can you take it away without a trace?
7. **How to connect.** Never add an optional server to Orbo's own `.mcp.json`, and never to a mod's shared one without asking the team: everybody who opens the mod is then asked about it. Use `claude mcp add --scope local`. Show one full example for an HTTP server with a token taken from an environment variable. Look up the present form with `claude mcp add --help`, and don't write it from memory. For taking it away: `claude mcp remove <name>`.
   - After connecting: start a new session, look at `/mcp`, and deny any tool that runs code, with `mcp__<server>__<tool>` in `permissions.deny`.
   - One Blockbench server at a time. The headless mode and the desktop plugin look alike to Claude.
8. **Link it** from the paragraph under the table in the spec's "Tool servers". The table there stays as it is, except for the row that says "Targets 0.8.3", if you read something else now.

### Tests

- `node check.mjs`: links between files work, and the page has no personal paths.
- Compare by hand: each row with `Off` in the spec's "Tool servers", and each row of "Routes that don't need the desktop app", has a block on the page.
- **Reading test:** give the page to a fresh session with "Should I connect a server that searches the full Hytale source?" and "How do I add the prefab server safely?". The answers must be no with the reason, and local scope with the token kept out of Git.

### Done when

- [ ] All five tools have their six lines, a date, and "read" or "tried"
- [ ] The reading test gave both answers, and they are in the pull request
- [ ] The owner agrees with the section "Don't connect these", since it speaks about Hytale's terms
- [ ] `node check.mjs` passes

### Watch out for

- "No licence" doesn't mean free to use. It means that nobody gave you permission.
- Don't connect or install any of these to write the page. That is T610 for one of them, and the owner's choice for the rest.
- Don't write that a project breaks the law. Say what its own page says it does, and which term that touches.

## T612 Prove it: an original staff with its own cast effect

| | |
| --- | --- |
| Story | As a player, I want the Moon Staff to look, move and sound like one thing that somebody designed, so that I want to carry it |
| Spec | Build order for the harness; Modelling loop; Visual effects; Sound; Working as a team |
| Needs | T407, T606, T607, T608, T609 |
| Owns | `docs/plan/proof-staff-art.md` |
| Edits | `examples/moon-staff/` (art, effects, sounds and the timing in step 7), `orbo/skills/models/`, `orbo/skills/textures/`, `orbo/skills/animation/`, `orbo/skills/vfx/`, `orbo/skills/audio/` (in each only what this task measured or proved) |
| Size | L |
| Proof | person |
| Status | todo |

### Build

1. **Start from T407's staff** and keep its asset names, costs, damage and cooldown. Only looks, sounds and the split in step 7 change. Work as a user would: the main session hands steps 2 to 5 to `model-artist`, then does 6 to 9 with the skills. Write down each place where a skill was wrong or silent.
2. **The brief**, into the Assets part of `docs/specs/moon-staff.md`: "A tall, dark staff that holds a small moon in a broken crescent. About 2 blocks long. Palette `moon`. The moon itself is the light, so the crescent's inner side is bright. Seen in first person at the right edge, and across a field as a light on a stick."
3. **Palette**, `art/palettes/moon.json`, in the form of T604: `deep` `#2f2b6e`, `mid` `#7288e6`, `bright` `#b8c8ff`, `core` `#eef3ff`, `accent` `#e6c06a`. Materials: `wood` `#2b2440`, `#4a3d66`, `#6f5f8c`; `gold` `#7a5526`, `#b98a3e`, `#e6c06a`; `wrap` `#3a2030`, `#6b3a4a`, `#945a63`.
4. **The model**, `Common/Items/Weapons/Moon/Moon_Staff.blockymodel`, format `hytale_character`, 23 nodes. Heights are in pixels above the grip. The grip is at `R-Attachment`, 33 above the ground, as in the vanilla wood staff.

| Node | Inside | Size | Centre x, height, z | Turn on Z | Shading, material |
| --- | --- | --- | --- | --- | --- |
| `R-Attachment` (piece) | | group | 0, 0, 0 | | |
| `Origin_Projectile` (piece) | `R-Attachment` | group | 0, 76, 0 | | |
| `Origin_Item` | `Origin_Projectile` | group | 0, 20, 0 | | |
| `Handle` | `Origin_Item` | 6×58×6 | 0, 0, 0 | | `flat`, wood |
| `Wrap` | `Handle` | 8×14×8 | 0, 0, 0 | | `flat`, wrap |
| `Pommel` | `Handle` | 8×12×8 | 0, −35, 0 | | `flat`, gold |
| `Pommel_Gem` | `Pommel` | 4×4×4 | 0, −43, 0 | 45 | `fullbright`, mid |
| `Shaft_Upper` | `Handle` | 6×22×6 | 0, 40, 0 | | `flat`, wood |
| `Rune_Front`, `Rune_Back` | `Shaft_Upper` | quad 4×10 | 0, 40, 3.1 and −3.1 | | `fullbright`, bright |
| `Collar` | `Shaft_Upper` | 10×6×10 | 0, 54, 0 | | `flat`, gold |
| `Crescent_Base` | `Collar` | 10×6×6 | 0, 60, 0 | | `flat`, gold |
| `Crescent_R1`, `Crescent_L1` | `Crescent_Base` | 6×14×6 | ±11, 65, 0 | −45, 45 | `flat`, gold |
| `Crescent_R2`, `Crescent_L2` | `Crescent_Base` | 5×13×5 | ±16, 76, 0 | 0 | `flat`, gold |
| `Crescent_R3` | `Crescent_R2` | 3×10×3 | 12, 86, 0 | 40 | `flat`, gold |
| `Crescent_L3` | `Crescent_L2` | 4×5×4 | −14, 83, 0 | −25 | `flat`, gold, broken end |
| `Orb` | `Crescent_Base` | 10×10×10 | 0, 76, 0 | 45 | `fullbright`, core and bright |
| `Orbit` | `Crescent_Base` | group | 0, 76, 0 | | |
| `Shard1`, `Shard2`, `Shard3` | `Orbit` | 2×6×2 | 10 out from the orb, 120 degrees apart | | `fullbright`, mid |

   This is the block-out. The critique may move, resize or remove parts, but keep the names `Orb` and `Orbit`, and stay under 40 nodes. The one story: the left horn is broken off, with a lighter, rough end.
5. **The rest of the art:**
   - Texture `Moon_Staff.png`, 64×96. Front and back of `Handle`, `Wrap` and `Shaft_Upper` share a place, and so do left and right. The two halves of the crescent share all but their ends. Without that the faces need about 5,700 pixels, which doesn't fit.
   - `Moon_Staff_Idle.blockyanim`, 240 frames, loop. `Orbit` turns 120 degrees on Y at frames 0, 80, 160 and 240, linear. `Orb` rises 1.5 pixels at frame 120, smooth. The player's own animations stay vanilla's `Staff`.
   - `Moon_Bolt.blockymodel`, two boxes of 10×10×10 in one centre, the second turned 45 degrees on all axes, `fullbright`, 32×32 texture. It looks the same from every side, so nobody has to find out which way a projectile points.
   - Icon `Common/Icons/ItemsGenerated/Moon_Staff.png`, 64×64.
   - `art/moon-staff/` holds both `.bbmodel` files, `art/shots/` the pictures, and `art/credits/moon-staff.json` one entry for each file.
6. **The item**, `Moon_Staff.json`: own `Model`, `Texture` and `Icon`, `Animation` for the idle, `DroppedItemAnimation` `Items/Animations/Dropped/Dropped_Diagonal_Left.blockyanim`, `Light` `{ "Color": "#79c", "Radius": 2 }`.
7. **Let the bolt leave at the pose.** In T407 the bolt flies at once, while the vanilla animation reaches its pose at frame 10. In both cast files, put a step `{"Type":"Simple","RunTime":0.167}` with the `ItemAnimationId` between `ChangeStat` and `Projectile`. Shorten the `RunTime` of the projectile step to 0.133 and 0.333, so that the whole cast stays 0.3 and 0.5 seconds. Write `Hit frame: 10 of 30 (0.167 s)` into the feature spec. If the arm snaps back in the game when the first step ends, put the animation on the second step too, and note it in the `animation` skill.
8. **Effects**, from `orbo/skills/vfx/samples/moon/`, without `Moon_Circle`:

| Moment | File | What |
| --- | --- | --- |
| Holding | `Moon_Staff_Charge` | `Moon_Charge` on `PrimaryItem`, node `Orb`, scale 0.6. The same in `FirstPersonParticles` at 0.4 |
| Leaving, bolt | `Moon_Staff_Cast_Bolt`, projectile step | `Moon_Cast` at `Orb`, scale 1, first person 0.6, `CameraEffect` `Ability_Cast_Generic` |
| Leaving, spark | `Moon_Staff_Cast_Spark`, projectile step | `Moon_Cast` at 0.5, first person 0.3, no shake |
| Flying | New `Server/Models/Projectiles/Moon_Bolt.json` and `Moon_Spark.json`, named in `Model` of the two projectile configs | Our model, scale 1 and 0.5 through `MinScale` and `MaxScale`, `Moon_Flight` at 1 and 0.5, `Light` radius 3 and 1, a `Moon_Trail` ribbon on the bolt. `HitBox` has the numbers of `Ice_Ball` and `Ice_Bolt`, so hits don't change |
| Hit | `Moon_Bolt_Hit`, `Moon_Spark_Hit` | `DamageEffects.WorldParticles`: `Moon_Impact` at 1 and 0.5 |
| Miss | `Moon_Projectile_Miss` | `Effects.Particles`, not `WorldParticles`: `Moon_Impact` at 0.5 |
| Slowed | `Moon_Chill` | `ApplicationEffects.Particles`: `Moon_Aura`. Tints `#b8c8ff` above and `#2f2b6e` below |

   `Moon_Trail`: `Trails/White.png`, `LifeSpan` 12, width 0.12 to 0, colour `#eef3ffcc` to `#7288e600`, `BlendAdd`, `Smooth`. T407's files with every change from steps 6 to 9 booted on the real 0.8.3 server on 29 December 2026, without a warning about the mod, and passed the deep validation. Vanilla models stood in for ours, and the idle was left out. No client was involved.
9. **Sounds**, from T607's samples: `Moon_SFX_Charge` on the charge with `ClearSoundEventOnFinish`, `Moon_SFX_Launch` as `LaunchWorldSoundEventId` of the bolt, a child `Moon_SFX_Spark` with `Pitch` 4 and `Volume` −6 for the spark, `Moon_SFX_Impact` for the bolt's hit. The spark's hit and the miss keep `SFX_Ice_Break`, and a refused cast keeps vanilla's sound.
10. **Gates:** `orbo lint`, `orbo boot`, `orbo boot --validate`, `orbo gate --full`, `orbo pack`, and `orbo test` if the staff has a scenario by now. Then put the pictures into the evidence and hand over.
11. **The owner's checklist.** Set `/gamemode adventure` and `/give Moon_Staff`. The owner answers each with yes, no, or one sentence.

| No. | Do | See |
| --- | --- | --- |
| 1 | Hold it in first and in third person | A staff with a moon in a broken crescent. The hand closes around the wrap |
| 2 | Drop it and walk 20 blocks away | It turns above the ground. You still know what it is |
| 3 | Wait ten seconds | Three shards circle evenly. No jump, no flicker |
| 4 | Look at the icon beside a vanilla staff | Same size and angle, readable |
| 5 | Hold the button for three seconds | Light gathers inward **at the moon**, not at the hand or feet. The hum stops when you let go |
| 6 | Tap, then cast a full bolt | Bolt and flash start when the arm is stretched. The two casts look different |
| 7 | Watch the bolt from the side, or have a second player cast | An unbroken trail, not dots |
| 8 | Hit a wall and a creature | One burst each, where it hit. Not two |
| 9 | Look at the slowed creature | Blue, with motes. Everything goes after 3 seconds |
| 10 | Repeat 6 to 8 at `/noon` and at night | Readable by day, not blinding at night |
| 11 | Cast twenty times | Neither the shake nor the sound annoys you. Frame rate as before |
| 12 | `/particle spawn`, choose `Moon_Circle` (add the sample to a trial copy), stand beside a row of blocks | **Measure:** how many blocks wide is the circle? Is it flat on the ground? |
| 13 | Turn around and let somebody cast, or use `/sound 3d Moon_SFX_Launch ~10 ~0 ~0` | You can tell where it came from |
| 14 | Compare it with the pictures of the brief | Would you carry it? One sentence |

12. **After the answers.** Each `no` becomes one change, at most three rounds. Then `orbo gate --sign "<name>"`. Put what was learned into the skills: the size from number 12 in blocks for a 128-pixel frame at scale 2, whether the recipes were too strong or too weak, with the new numbers, and "seen in the client on 0.8.3" with the date in place of "never seen".
13. **`docs/plan/proof-staff-art.md`**, 100 lines at most: date and versions, each answer, what changed in each round with old and new numbers, how many rounds and minutes the art took, and every gap found in a skill.

### Tests

Break one at a time, run `orbo gate`, paste the finding, undo it:

- `Texture` with a wrong letter: gate 1 names the line.
- The bolt's `Moon_Impact` renamed to `Moon_Impakt`: gate 1.
- `Orbit` renamed in the model only: gate 1 warns that the idle moves a node that isn't there, or the pull request says that it didn't, and why.
- `TargetNodeName` `Orbb`: **nothing** catches this today. The server is silent and lint has no rule for it. Write that in the proof file.
- The record's entry for the icon removed: gate 1 warns.

### Done when

- [ ] `orbo gate --full` in `examples/moon-staff/` is green on real Hytale, with evidence and pictures committed
- [ ] The owner answered 1 to 14, and the evidence names who signed and when
- [ ] `orbo terms` finds no vanilla file, and every art file has its entry in the record
- [ ] The measured size and the changed recipes are in the skills, and their samples still lint and boot clean
- [ ] `node check.mjs` passes

### Watch out for

- Asset names of different types may be equal: `Moon_Bolt` is a projectile config, a model and a picture. That is allowed, and `orbo asset find Moon_Bolt` lists them all.
- An asset pack's changes may need a new world or a restart of the client. When nothing seems to change, check that first.
- If the owner says "ugly" and nothing else, go through the ten questions of `models` with them. Don't guess.
- A gate that was signed before a change doesn't count for the files after it.

## T613 Close step 6 as 0.8.0

| | |
| --- | --- |
| Story | As someone who uses Orbo, I want the version with the art skills to say what was seen in the game and what wasn't, so that I know when to trust my own eyes instead |
| Spec | Build order for the harness; How sure each part is; To settle next; Manifest; Art, effects and sound; Plugin files |
| Needs | T517, T601, T602, T603, T604, T605, T606, T607, T608, T609, T610, T611, T612 |
| Owns | none |
| Edits | `orbo/.claude-plugin/plugin.json` (version), `orbo/package.json` (version), `orbo/server/index.mjs` (version), `orbo/README.md` (what this version has, what has been tested), `docs/optional-tools.md` (T610's result), `docs/plan/engine-facts.md` (new facts) |
| Size | S |
| Proof | real Hytale |
| Status | todo |

### Build

1. **The version.** `grep -rn "0\.7\.0" orbo docs/spec.md README.md CONTRIBUTING.md`, and change each to `0.8.0`. If step 5 was closed under another number, search for the one in `orbo/.claude-plugin/plugin.json`.

| File | Where |
| --- | --- |
| `orbo/.claude-plugin/plugin.json` | `version` |
| `orbo/package.json` | `version` |
| `orbo/server/index.mjs` | `serverInfo` |
| `docs/spec.md` | the printed manifest under "Manifest" |
| `docs/spec.md` | the new paragraph from step 2 |

2. **`docs/spec.md`, "Build order for the harness":** a new paragraph before all others of its kind, because `check.mjs` reads the first. It starts `**Step 6 is built** as Orbo 0.8.0.` Say, in at most eight lines: the five skills, the agent, the Blockbench connection, the art record; that the Moon Staff has its own art and cast effect, and how many rounds it took; which system Blockbench and the client ran on; and what nobody tried.
3. **`docs/spec.md`, "How sure each part is":**

| Row | Change to |
| --- | --- |
| Quality of AI-made models | `Unknown` goes. Take `Low`, `Medium` or `High` from the owner's answers in `docs/plan/proof-staff-art.md`, and say "one staff, <n> rounds, one person's eye". One staff is never `High` |
| Particle fields and limits | Stays `High` for the fields. Add that six effects were seen in the client, and the measured size of one frame |
| Model and animation formats | Add that files from this route passed lint and showed in the client |

4. **`docs/spec.md`, "To settle next":** remove what T602, T610 and T612 settled, and add what they opened. In "Tool servers", correct the number of Blockbench tools if T602 counted another.
5. **`docs/spec.md`, "Art, effects and sound":** read the whole section against the five skills. Where they differ, the measured one wins, and both say the same afterwards. The line under "Visual effects" that calls `CullDistance` 40 a rule was corrected in T214: check that it still says "unless you set it".
6. **`docs/optional-tools.md`:** put T610's result into the voxel-bpy row by its decision table: "tried" with date and commit, or "not tried" with the reason.
7. **`orbo/README.md`:** the paragraph "Orbo is being built in steps" says that Blockbench and the art skills are here. Three sentences for a user: open Blockbench first, ask for a model in your own words, and look at the pictures before you say yes. In "What has been tested", list Blockbench's version, both plugins' versions, the system, and "one person looked at one staff in the client".
8. **`docs/plan/engine-facts.md`:** move over what builders wrote under "could not check" or "measured", with date and system. At least: the size of a particle frame in blocks, whether an animation goes on when its interaction step ends, and the silent `TargetNodeName`.
9. **Prove the step's promise:** an original staff with its own cast effect passes the owner's client check. On a computer with Hytale and Blockbench open:

```
node check.mjs
node orbo/tests/real/skill-facts.mjs
node orbo/scripts/orbo.mjs doctor --for models
cd examples/moon-staff
node ../../orbo/scripts/orbo.mjs lint
node ../../orbo/scripts/orbo.mjs terms
node ../../orbo/scripts/orbo.mjs gate --full
```

   Expect: ready to merge; no missing fact; all model rows good; 0 errors and no warning from `credits`; nothing copied; gates 1 to 3 green and gate 5 signed for these exact files. If gate 5 says that files changed after the signature, the owner looks again. Nobody signs in the owner's place.
10. **See it in Claude Code:** `/reload-plugins`, then three requests in an empty mod, each in a new session. Blockbench is closed for the first.
    - "Make me a lantern": Orbo says that Blockbench has to be open, and gives one step.
    - "My spell looks boring": the `vfx` skill loads, and asks what the player must understand.
    - "Does it matter that AI painted this?": the answer names the record and says that rules differ by site.
11. **The three design questions**, one sentence each in the pull request. Several people: one holder for each art file, and a record file per feature. An older mod: one warning instead of hundreds. How Orbo notices a break: `skill-facts.mjs` for names, lint and boot for the samples, and nothing for looks except a person.
12. Set the Status of T601 to T613 to `done` where that was missed. After the owner merges: `git tag -a v0.8.0 -m "Orbo 0.8.0"`. The owner does the tagging and pushing.

### Tests

- `node check.mjs` fails after the first file of step 1 and passes after the last.
- Take one path out of `orbo/skills/vfx/facts.json` and put a wrong one in: `skill-facts.mjs` names it. Undo it.
- `grep -rn "never seen" orbo/skills` finds only what T612 really didn't show.

### Done when

- [ ] `node check.mjs` passes, and `grep` for the old version finds only history
- [ ] The pull request has the output of every command in step 9, and names the system
- [ ] The three requests of step 10 behaved as described
- [ ] `docs/spec.md` and `orbo/README.md` claim nothing that nobody saw
- [ ] The owner read the new row "Quality of AI-made models" and agrees with it

### Watch out for

- This step stands or falls with one person's look at one staff. Don't write "beautiful" or "production-ready" from that.
- Windows with Blockbench may still be untried. Then the README says so.
- If T612 ended with a `no` that wasn't solved, close the step only when the owner says so, and put the `no` into the spec.
