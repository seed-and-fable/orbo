# Orbo

Orbo is a complete, end-to-end harness for developing Hytale mods with Claude Code. This repository holds the plugin and the plan for it.

| Where | What |
| --- | --- |
| [docs/spec.md](docs/spec.md) | The spec: what Orbo does, why, and the build order. This is the master copy |
| [orbo/](orbo/README.md) | The plugin itself, with its tests |
| [orbo/TERMS.md](orbo/TERMS.md) | Hytale's rules and how Orbo keeps to them |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How we work on Orbo, alone or together |
| [check.mjs](check.mjs) | One command that checks everything |

## Start

In Claude Code, using the path to this folder:

```
/plugin marketplace add <path to this folder>
/plugin install orbo@orbo-dev
```

Start a new session and type `/orbo:setup`. After you change the plugin's files, run `/reload-plugins`.

## Licence

[MIT](LICENSE). Orbo contains no Hytale code or assets. Hytale, Blockbench and the other tools it works with have their own terms.

Orbo is not affiliated with or endorsed by Hypixel Studios.
