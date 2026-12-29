# How Orbo stays inside Hytale's terms

Read on 28 December 2026: the [EULA](https://hytale.com/eula) (version 2.3), the [Terms of Service](https://hytale.com/terms-of-service) and the [shared source licence](https://hytale.com/shared-source-license). This is a careful reading by a tool, not legal advice. Where the terms were unclear, Orbo takes the stricter reading.

| The terms say | So Orbo |
| --- | --- |
| No reverse engineering, decompiling or disassembling, except where the law allows it (EULA 4.1a, Terms 4.2a) | Never opens compiled code. It asks the Java compiler which public members exist, the way a build does. A hook blocks `javap` and decompilers |
| No extracting source code (Terms 4.2a), and the shared source is confidential (licence 6.1) | Never downloads or reads engine source. That includes the official sources jar, because no licence terms were found for it |
| Mods may not include or redistribute any part of the game (EULA 3.2a, 3.3) | `orbo terms` compares every file in the mod or jar with the game's own file list and reports copies |
| No bulk retrieval of content to build a database (Terms 7.2i) | Never crawls the docs. It searches your own installed `Assets.zip` live and saves no index or copy |
| No cheats, bots or unauthorised tools (EULA 4.1d, Terms 4.2b) | Never controls the game client |
| "Hytale" may be used to describe a mod, not to suggest endorsement (EULA 3.6) | Is not affiliated with or endorsed by Hypixel Studios |

The hook is a safety rail, not a sandbox. It catches the ordinary ways to break these rules, not every possible one.

## What it saves on your computer

In `.orbo` in your home folder: the official server jar from Hytale's Maven, a small record of its version and checksum, and your settings. With `--schemas`, also the schema files the server writes about its own asset formats.

## Questions the terms do not answer

Only Hypixel Studios can settle these.

1. May an AI assistant read the sources jar published on Hytale's Maven? Orbo assumes no.
2. May an AI assistant read individual game asset files, such as a vanilla item's JSON, as a reference while making a mod? Orbo assumes yes, because the main community guides have modders open these files and Orbo copies and saves nothing. The terms themselves don't say. If you would rather wait for an answer, don't use `asset show`.
3. Do simulated players on your own local test server count as bots? Orbo does not include any.
