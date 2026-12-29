# Coverage

Every heading, table row and numbered item in the spec, and the task that builds it. `node docs/plan/plan.mjs check` fails when one is missing.

| Part of the spec | Built by |
| --- | --- |
| Summary | T804 |
| Summary > 1 | Built in 0.3.0. T401 |
| Summary > 2 | T304, T305, T309, T402, T403, T404, T407 |
| Summary > 3 | T219, T311 |
| Summary > 4 | T108 |
| Summary > 5 | T601, T602, T603, T610 |
| Summary > 6 | T405 |
| What Hytale modding allows today | T710, T711 |
| What Hytale modding allows today > Engine version | T105, T109 |
| What Hytale modding allows today > Toolchain | T304, T307 |
| What Hytale modding allows today > Reading engine code | Built in 0.3.0 |
| What Hytale modding allows today > Asset reference | T101, T606, T607 |
| What Hytale modding allows today > Custom screens | T704 |
| What Hytale modding allows today > World generation | T705 |
| What Hytale modding allows today > Visual scripting | Nothing to build: Orbo doesn't depend on it |
| What Hytale modding allows today > Networking | T217, T710 |
| What Hytale modding allows today > Mod listing | T708 |
| Why the usual starting points aren’t enough | No work needed: background |
| Plugin architecture | T202, T203 |
| Plugin files | T102, T103, T108, T301, T302, T303, T304, T305, T306, T307, T308, T309, T310, T311, T601, T603, T604, T605, T606, T607, T608, T613, T709 |
| Manifest | T108, T109, T314, T408, T613, T711 |
| Orbo’s voice | Built in 0.3.0. T310 |
| Mod repository | T104, T210, T217, T304, T305, T406, T502, T503, T508, T513, T514, T604, T609 |
| Build file | T304, T307, T314 |
| The orbo command | T102, T107, T201, T303, T305, T306, T309, T314, T408, T503, T508, T510, T512, T514, T515, T706, T708, T709, T711 |
| The orbo command > orbo doctor | T105, T106, T513 |
| The orbo command > orbo config | Built in 0.3.0 |
| The orbo command > orbo sync | T101 |
| The orbo command > orbo api <Class#member> | Built in 0.3.0 |
| The orbo command > orbo asset find\|show\|refs | Built in 0.3.0. T104, T202, T401 |
| The orbo command > orbo terms | Built in 0.3.0 |
| The orbo command > orbo new <folder> | T305 |
| The orbo command > orbo adopt | T508 |
| The orbo command > orbo lint | T201, T202, T203, T204, T205, T206, T207, T208, T209, T210, T211, T212, T213, T214, T215, T216, T217, T218, T219, T220, T221 |
| The orbo command > orbo boot | T303 |
| The orbo command > orbo test | T503, T512 |
| The orbo command > orbo gate | T309, T311, T510, T514 |
| The orbo command > orbo bump <version> | T706 |
| The orbo command > orbo pack | T306, T708 |
| Setup and minimum versions | T105, T106, T406, T806 |
| Setup and minimum versions > Claude Code | Built in 0.3.0 |
| Setup and minimum versions > Node | Built in 0.3.0 |
| Setup and minimum versions > Java JDK | Built in 0.3.0 |
| Setup and minimum versions > Git | Built in 0.3.0 |
| Setup and minimum versions > Gradle | Built in 0.3.0. T305, T307, T314 |
| Setup and minimum versions > Hytale | T101, T105 |
| Setup and minimum versions > Orbo’s MCP server | Built in 0.3.0 |
| Setup and minimum versions > Blockbench | Built in 0.3.0. T601 |
| Setup and minimum versions > Hytale Models plugin | Built in 0.3.0. T601, T602 |
| Setup and minimum versions > Blockbench MCP plugin | Built in 0.3.0. T601, T602 |
| Skills | T401, T402, T403, T404, T405, T406, T408, T509, T603, T604, T605, T606, T607, T701, T702, T703, T704, T705, T707, T708, T711 |
| Skills > setup (you type it) | Built in 0.3.0 |
| Skills > new-mod (you type it) | T406 |
| Skills > adopt-mod (you type it) | T509 |
| Skills > bump-engine (you type it) | T707 |
| Skills > release (you type it) | T708 |
| Skills > feature | T404 |
| Skills > playtest | T405, T709 |
| Skills > engine-truth | T401 |
| Skills > java-core | T402 |
| Skills > persistence | T701 |
| Skills > items-and-spells | T403 |
| Skills > blocks | T702 |
| Skills > npcs | T703 |
| Skills > vfx | T606 |
| Skills > audio | T607 |
| Skills > ui-and-text | T704 |
| Skills > worldgen-and-structures | T705 |
| Skills > models | T603 |
| Skills > textures | T604 |
| Skills > animation | T605 |
| Rules for writing the skills | T108, T401, T603, T604, T605, T606, T607, T707 |
| Agents, hooks and tool servers | T309, T310, T311 |
| Agents | T108, T505, T506, T507, T608 |
| Agents > engine-scout | T505 |
| Agents > model-artist | T608 |
| Agents > playtester | T506 |
| Agents > mod-reviewer | T507 |
| Hooks | T219, T310, T311 |
| Hooks > SessionStart | T102, T310, T311, T515 |
| Hooks > PreToolUse | T102 |
| Hooks > PostToolUse | T219, T510 |
| Hooks > Stop | T311 |
| Tool servers | T219, T304, T309, T314, T513, T601, T611 |
| Tool servers > orbo (yours) | T102, T108, T219, T309 |
| Tool servers > Blockbench MCP desktop plugin, localhost:3000/bb-mcp | T601, T602 |
| Tool servers > Blockbench MCP headless mode | T611 |
| Tool servers > hytale-prefab-mcp | T611 |
| Tool servers > Particle Workbench | T611 |
| Art, effects and sound | T603, T604, T605, T606, T607, T613 |
| Setup | T601, T602 |
| Model rules the linter enforces | T211, T603 |
| Model rules the linter enforces > Shapes | T211, T603 |
| Model rules the linter enforces > Nodes | T211, T603 |
| Model rules the linter enforces > Density | T211, T213, T603 |
| Model rules the linter enforces > Texture size | T213, T603, T604 |
| Model rules the linter enforces > Box size | T211, T603 |
| Model rules the linter enforces > Stretch | T211, T603 |
| Model rules the linter enforces > Face area on the texture | T211, T603, T604 |
| Model rules the linter enforces > Shading per node | T211, T603 |
| Model rules the linter enforces > Textures per model | T211, T603, T604 |
| Animation rules | T212, T605 |
| Modelling loop | T603, T608 |
| Modelling loop > 1 | T603 |
| Modelling loop > 2 | T603 |
| Modelling loop > 3 | T603 |
| Modelling loop > 4 | T603 |
| Modelling loop > 5 | T603, T604 |
| Modelling loop > 6 | T603, T605 |
| Modelling loop > 7 | T603 |
| Modelling loop > 8 | T211, T212, T213, T603, T612 |
| Texture rules | T213, T604 |
| Visual effects | T214, T606 |
| Visual effects > Core | T606 |
| Visual effects > Body | T606 |
| Visual effects > Sparks | T606 |
| Visual effects > Warp | T606 |
| Sound | T215, T607 |
| Routes that don’t need the desktop app | T610, T611 |
| Routes that don’t need the desktop app > voxel-bpy (MIT) | T610, T611 |
| Routes that don’t need the desktop app > Myrlin Studio | T611 |
| Routes that don’t need the desktop app > Blockbench MCP headless | T611 |
| Asset budget | T218 |
| Mod engineering | Only a heading. See the parts below it |
| Fantasy content and the systems behind it | T312, T403, T404, T407, T702, T703, T705 |
| Fantasy content and the systems behind it > Spell or enchanted weapon | T312, T403, T404, T407 |
| Fantasy content and the systems behind it > Elements that react | T312, T403, T404 |
| Fantasy content and the systems behind it > Curse, blessing, poison | T312, T403, T404 |
| Fantasy content and the systems behind it > Creature or boss | T312, T404, T703 |
| Fantasy content and the systems behind it > Merchant or quest giver | T312, T404, T703 |
| Fantasy content and the systems behind it > Ritual altar or magic bench | T312, T404, T702 |
| Fantasy content and the systems behind it > Dungeon | T312, T404, T705 |
| Fantasy content and the systems behind it > World event | T312, T404, T705 |
| Fantasy content and the systems behind it > Biome | T312, T404, T705 |
| Fantasy content and the systems behind it > Recipes and loot | T312, T403, T404, T702, T703 |
| Plugin lifecycle | T402 |
| Plugin lifecycle > 1 | T402 |
| Plugin lifecycle > 2 | T402 |
| Plugin lifecycle > 3 | T402 |
| Plugin lifecycle > 4 | T402 |
| Threads and the entity store | T217, T402 |
| Choosing an event route | T402 |
| Choosing an event route > React to an item or block being used | T402 |
| Choosing an event route > React to something happening to an entity | T402 |
| Choosing an event route > React to server, world or player connection changes | T402 |
| Choosing an event route > React to a place in the world | T402 |
| Choosing an event route > Let your features, or other mods, react to yours | T402 |
| Custom event pattern | T217, T402 |
| Saved data | T217, T701 |
| Text and screens | T209, T216, T704 |
| Update 8 traps | T217, T402, T403, T706, T707, T710 |
| Update 8 traps > HytaleServer.SCHEDULED_EXECUTOR, World.scheduleAfter | T217, T402 |
| Update 8 traps > Creature identity read from NPCEntity | T217, T402, T703 |
| Update 8 traps > Block interactions without a grid | T217, T402, T702 |
| Update 8 traps > World#stopIndividualWorld() without arguments | T217, T402 |
| Update 8 traps > Entity.isCollidable | T217, T402 |
| Update 8 traps > Player.getWorldMapTracker() | T217, T402 |
| Update 8 traps > Permission provider without getUsersInGroup | T217, T402 |
| Update 8 traps > Interaction chains that loop back | T207, T217, T302, T313, T403 |
| Update 8 traps > getUITypeRegistry() | T217, T402, T704 |
| Verification | T201, T206, T307, T309, T311 |
| What each gate checks | T302, T307, T309, T313, T405, T503, T511, T512, T514 |
| What each gate checks > 1. Lint | T201, T203, T204, T205, T207, T208, T209, T210, T211, T212, T213, T214, T215, T216, T217, T218, T221, T309, T313, T511, T609 |
| What each gate checks > 2. Build and unit tests | T307, T309, T313 |
| What each gate checks > 3. Server boot | T302, T303, T309, T313, T512 |
| What each gate checks > 4. Scenarios | T309, T502, T503, T504 |
| What each gate checks > 5. Client check | T309, T405, T612 |
| Headless server commands | T101, T103, T105, T301, T303 |
| Reading the boot log | T103, T302, T303, T313, T405, T709 |
| Reading the boot log > Failed to setup plugin <id>, Failed to start <id> | T302, T313, T405 |
| Reading the boot log > Failed to load plugin <path> | T302, T306, T405 |
| Reading the boot log > Asset pack <id> failed to load | T302, T405 |
| Reading the boot log > Failed to decode asset, Failed to find parent | T205, T207, T302, T313, T405 |
| Reading the boot log > Failed to validate asset | T302, T313, T405 |
| Reading the boot log > Unused key(s) in, has incorrect format! Expected: | T205, T208, T302, T313, T405 |
| Reading the boot log > targets server version range | T210, T302, T313, T405 |
| Reading the boot log > Hytale Server Booted! | T302, T405 |
| Example scenario | T501, T502, T503, T504 |
| Evidence | T308, T309, T405, T510, T514 |
| How Orbo tests itself | T103, T108, T312, T313, T401, T706 |
| How Orbo tests itself > node check.mjs in Orbo’s repository | T108 |
| How Orbo tests itself > Known answers in orbo doctor | T105 |
| How Orbo tests itself > Good and bad samples | T201, T205, T207, T208, T209, T210, T211, T212, T213, T214, T215, T216, T217, T218 |
| How Orbo tests itself > A canary mod with one of each kind of content | T312, T313, T504 |
| How Orbo tests itself > Evals | T801, T802, T803, T805 |
| Working method and build order | Only a heading. See the parts below it |
| How a feature moves through the harness | T404, T405, T407, T505, T507 |
| How a feature moves through the harness > 1 | T404 |
| How a feature moves through the harness > 2 | T404, T505 |
| How a feature moves through the harness > 3 | T404 |
| How a feature moves through the harness > 4 | T404 |
| How a feature moves through the harness > 5 | T404, T507 |
| How a feature moves through the harness > 6 | T404, T405, T407 |
| How a feature moves through the harness > 7 | T404 |
| Three ways to start | T406, T508, T509, T510, T511, T512, T701, T707, T804, T806 |
| Three ways to start > A new mod | T305, T406 |
| Three ways to start > A mod you already have | T104, T508, T509, T510, T701 |
| Three ways to start > Someone else’s mod | T508, T509 |
| Working as a team | T106, T107, T201, T208, T209, T308, T309, T310, T404, T513, T514, T515, T516, T707, T804 |
| Working as a team > Designer | T515 |
| Working as a team > Programmer | T507, T514, T515 |
| Working as a team > Artist | T513, T515, T608, T609 |
| Working as a team > Tester | T309, T514, T515, T516 |
| Feature spec template | T304, T310, T404 |
| Build order for the harness | T109, T314, T407, T408, T710, T711 |
| Build order for the harness > 1 | T101, T102, T103, T104, T105, T106, T107, T108, T109 |
| Build order for the harness > 2 | T201, T202, T203, T204, T205, T206, T207, T208, T209, T210, T220 |
| Build order for the harness > 3 | T303, T304, T305, T309, T312, T313, T314 |
| Build order for the harness > 4 | T407, T408 |
| Build order for the harness > 5 | T504, T516, T517 |
| Build order for the harness > 6 | T612, T613 |
| Build order for the harness > 7 | T710, T711 |
| Build order for the harness > 8 | T801, T802, T803, T804, T805, T806, T807, T808 |
| Proving the plugin helps | T801, T805 |
| Proving the plugin helps > 1 | T802 |
| Proving the plugin helps > 2 | T802 |
| Proving the plugin helps > 3 | T802 |
| Proving the plugin helps > 4 | T802 |
| Proving the plugin helps > 5 | T802 |
| Proving the plugin helps > 6 | T803 |
| Proving the plugin helps > 7 | T803 |
| Proving the plugin helps > 8 | T801 |
| Proving the plugin helps > 9 | T803 |
| Proving the plugin helps > 10 | T803 |
| Release | T708 |
| Release > 1 | T708 |
| Release > 2 | T306, T708 |
| Release > 3 | T304, T305, T306, T708 |
| Release > 4 | T708 |
| Release > 5 | T708 |
| Legal and platform rules | T708, T711, T808 |
| Legal and platform rules > The EULA lets you make, share and sell mods, but not redistribute game files | T306, T313, T708 |
| Legal and platform rules > The EULA prohibits decompiling, disassembling and reverse engineering, except where the law allows it | Built in 0.3.0 |
| Legal and platform rules > You may say “mod for Hytale” but not imply endorsement | T708, T804 |
| Legal and platform rules > The Terms of Service prohibit systematic retrieval of content to build a database | T808 |
| Legal and platform rules > The EULA and Terms of Service prohibit cheats, bots and unauthorised third-party tools | T808 |
| Legal and platform rules > The shared source licence makes that code confidential. It doesn’t mention AI tools | Built in 0.3.0 |
| Legal and platform rules > Mod sites have their own AI rules. One October 2026 summary says Modrinth bans AI images and CurseForge requires a disclaimer on misleading AI showcase images | T609, T708 |
| Legal and platform rules > A 2026 CurseForge contest banned AI-made art | T609, T708 |
| Open questions and confidence | T807 |
| To settle next | T610, T613, T807, T808 |
| To settle next > 1 | T808 |
| To settle next > 2 | T808 |
| To settle next > 3 | T101, T203, T205, T206 |
| To settle next > 4 | Settled on 0.8.3, no work needed |
| To settle next > 5 | T203, T205, T207 |
| To settle next > 6 | T808 |
| To settle next > 7 | T511 |
| To settle next > 8 | T303, T808 |
| To settle next > 9 | T501, T504 |
| How sure each part is | T313, T314, T408, T710, T711, T807 |
| How sure each part is > Plugin manifest, hooks, agents, skills | T806 |
| How sure each part is > The orbo lookups (step 1) | T105, T106, T109 |
| How sure each part is > Model and animation formats | T211, T212, T220, T602, T613 |
| How sure each part is > Particle fields and limits | T214, T220, T612, T613 |
| How sure each part is > Update 8 breaking changes | T217, T220, T710 |
| How sure each part is > Build setup | T314 |
| How sure each part is > Thread and event rules | T408 |
| How sure each part is > Saved-data rules | T701 |
| How sure each part is > Headless commands and log wording | T103, T106, T313, T314 |
| How sure each part is > Server scenarios | T501, T504 |
| How sure each part is > Team workflow and adopting existing mods | T516, T517 |
| How sure each part is > Quality of AI-made models | T612, T613 |
| Sources | No work needed: a list of links |
