# Orbo

**Orbo is your complete, end-to-end Hytale development and modding harness.** It is a plugin for Claude Code. It checks engine classes and game assets in the exact Hytale version your mod targets, so Claude works from facts and not from memory. It never decompiles the engine and never copies game files. See [TERMS.md](TERMS.md).

Orbo is being built in steps. This version has the guided setup, the lookups, the terms guard and Orbo's voice. Checking files as they are written, test servers, and the Blockbench and effects skills come next.

## You need

To start: Windows or macOS (Linux also works), Claude Code 2.1.323 or later, and Node 20 or later. Orbo checks for the rest and helps you install it:

| Tool | Minimum | Needed for |
| --- | --- | --- |
| Java JDK | 25 | code |
| Git | 2.0 | code |
| Gradle | 9.1 | code |
| [Hytale](https://hytale.com) | 0.8.0 | code |
| [Blockbench](https://www.blockbench.net) | 5.2 | models |
| Hytale Models plugin | 0.12.0 | models |
| Blockbench MCP plugin | 1.11.0 | models |

The list lives in `requirements.json`. Change a minimum there and every check follows.

## Install

1. In Claude Code, run `/plugin marketplace add` followed by the path to this repository, the folder above this one.
2. Run `/plugin install orbo@orbo-dev`, then start a new session.

If you installed the earlier version, called HyForge, run `/plugin uninstall hyforge@hyforge-dev` first. You can then delete the `.hyforge` folder in your home folder.

## Set up your computer

Type `/orbo:setup`. Orbo checks every tool and its version, then goes through the gaps one at a time. It shows you each install command and waits for a yes. You install Hytale and the two Blockbench plugins yourself, with the steps in front of you.

To check again at any time, ask for the Orbo doctor. A tool that is missing or too old is a FAIL. A version Orbo can't read is a WARN, never a pass.

## First mod

In your mod's `gradle.properties`, pin one exact version:

```properties
hytale_version=0.8.3
patchline=release
```

The mod's build file can read the same two lines, so the version lives in one place.

Then ask Claude: "Run the Orbo doctor and fix what it reports." In a mod folder it also downloads the server jar from Hytale's Maven and checks the lookups.

## Orbo's voice

In your mod folder, run `/output-style orbo:orbo`. Claude then talks as Orbo in that folder only, and your other projects stay as they are. To turn it off, run `/output-style default`. The voice never goes into code, commits, error reports or your mod's own text.

To change the personality, edit `output-styles/orbo.md`.

## The orbo command

`orbo` is Orbo's own command. It is not part of Hytale. Claude runs it for you, so you never have to. To use it yourself in any terminal, install it once from the inner `orbo` folder:

```
npm install --global "<path to this folder>"
```

Then, in your mod folder:

```
orbo doctor
orbo doctor --for models
orbo sync
orbo api PluginBase#getTaskRegistry
orbo asset find frost staff
orbo terms build/libs/my-mod.jar
```

If Hytale is in an unusual place, run `orbo config --home "<folder that contains install>"` once.

## What has been tested

The tests build their own stand-in engine and asset archive, because the real ones can't be shared. They passed on Linux with Java 21 and 25. Orbo has not yet run on Windows or macOS, or against the real Hytale server. `orbo doctor` runs two lookups with known answers, so it will tell you if something doesn't hold on your machine. `sync --schemas` and reading the Blockbench version on Windows are the least certain parts.

To run every check, including the tests: `node check.mjs` in the folder above this one.

Orbo is not affiliated with or endorsed by Hypixel Studios.
