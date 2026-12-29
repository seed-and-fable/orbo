---
name: setup
description: Checks that every tool for making Hytale mods is installed at its minimum version, then helps install or update what is missing.
disable-model-invocation: true
---

# Set up this computer for Hytale modding

Get `orbo doctor` to finish with no FAIL lines. Change nothing without a yes.

## Steps

1. Ask what the user wants to make if they haven't said: code and JSON only, or models and animation too. Use `for: code` if they don't need Blockbench yet.
2. Call the orbo `doctor` tool. If it isn't available, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/orbo.mjs" doctor`.
3. Show a short list: what is fine, what is missing, what is too old. Don't repeat the whole report.
4. Fix one tool at a time, in the order of the report. For each one, say what it is for, show the exact command, and wait for a yes.
5. After each install, run the doctor again. A new tool may not be found until the terminal or Claude Code is restarted. Say so before calling it a failure.
6. When the FAIL lines are gone, sync the engine if the user is in a mod folder. Then finish with one line on what they can build now.

The minimum versions and install commands live in `${CLAUDE_PLUGIN_ROOT}/requirements.json`. Read them there. Don't quote them from memory.

## What to install yourself, and what to hand over

- **With a yes:** Java, Node, Git, Gradle and Blockbench, using the listed `winget` or `brew` command. Check first that `winget` or `brew` exists. If it doesn't, give the tool's official download page. Never install a package manager without asking.
- **The user does it:** installing Hytale and signing in to its launcher, and anything that asks for a password or an administrator prompt.
- **The user does it, inside Blockbench:** both plugins. Read out the menu path. The MCP plugin will ask for network permission. Explain that this lets Claude connect from the same computer.

## Take care

- Don't remove or replace a Java version the user already has. Versions can sit side by side. If the wrong one is found, use `orbo config --java "<JDK folder>"`.
- Use only the sources in `requirements.json` and each tool's official site.
- A package manager can offer an older Blockbench than the minimum. If the doctor still reports it as too old, send the user to https://www.blockbench.net/downloads.
- WARN lines don't block anything. Mention them once.
- If a version can't be read, say that. Don't assume it is new enough.
