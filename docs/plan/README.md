# The build plan

This turns [the spec](../spec.md) into tasks that one agent can finish in one branch. The spec says what Orbo must do. This folder says how it gets built, in what order, and how each piece is proven.

| File | Holds |
| --- | --- |
| This page | Order of work, decisions, how to hand out tasks |
| [contracts.md](contracts.md) | Exact shapes shared between tasks: functions, files, output. Read it before writing code |
| [engine-facts.md](engine-facts.md) | What was measured on real Hytale 0.8.3 |
| `step-*.md` | The 101 tasks. Step 2 has two files |
| `coverage.md` | Every part of the spec and the task that builds it |

## Steps

Each step ends in something that works. A step's last task closes it: it raises the version, updates the spec and README, and runs the "finished when" check for real.

| Step | Builds | Version | Finished when |
| --- | --- | --- | --- |
| 1 | Repairs to what exists, and the shared parts every later task uses | 0.3.1 | `orbo sync --schemas` works on real Hytale, and the stand-in server behaves like 0.8.3 |
| 2 | `orbo lint` and its hook | 0.4.0 | Every rule fails its bad sample and passes its good one, and vanilla files pass |
| 3 | Mod template, `orbo new`, `boot`, `pack`, `gate`, the `Stop` hook and the canary mod | 0.5.0 | The empty mod boots clean, and a deliberate `setup()` crash fails the gate |
| 4 | The skills for a first feature: `engine-truth`, `java-core`, `items-and-spells`, `feature`, `playtest`, `new-mod` | 0.6.0 | One JSON-only staff works in the game |
| 5 | Scenarios, three agents, `adopt-mod`, team settings | 0.7.0 | A scenario catches a wrong mana cost, and a second person adds a feature to an existing mod from a clean clone |
| 6 | Blockbench, five art skills and `model-artist` | 0.8.0 | An original staff with its own cast effect passes your client check |
| 7 | The other skills, `orbo bump`, `release`, the log monitor | 0.9.0 | A trial move to a pre-release build lists the real breaks |
| 8 | Evals, the marketplace, clean installs on Windows and Mac | 1.0.0 | Orbo beats a plain Claude session on the eval set |

`new-mod` moved from step 7 to step 4, because the template from step 3 is no use without it.

## Hand out the work

`node docs/plan/plan.mjs` lists the tasks that can start now. Any tasks it lists together can run at the same time, because no two of them change the same file.

Give each agent one task and this prompt:

```text
Do task T204 from docs/plan. Read CLAUDE.md, docs/plan/README.md and docs/plan/contracts.md first,
then the task, then the spec sections it names. Work in your own git worktree, on a branch named after the task.
Open a pull request when every box under "Done when" is ticked. Don't merge it.
```

- Run each agent in its own worktree. Three to six at once is a good number. Tests compile Java, so more will slow one computer down.
- Finish a step before you start the next, unless `plan.mjs` says a later task is ready.
- Tasks marked `person` need you. They are listed under "What only you can do".
- Read each pull request with a fresh agent or `/code-review` before merging. The author can't be the reviewer.

## Rules for every task

1. **Read first:** `CLAUDE.md`, [contracts.md](contracts.md), the task, the spec sections it names, and the parts of [engine-facts.md](engine-facts.md) it uses.
2. **Change only your files.** A task may create or change what it lists under Owns, and make only the change described under Edits. If the work needs more, stop and say so in the pull request.
3. **`docs/spec.md` is shared.** Change only the sections your task names. Leave the version line, the "Step N is built" paragraph and the counts to the task that closes the step.
4. **See it fail.** Write the failing test or bad sample first, run it, and paste the failure into the pull request.
5. **Follow the contract.** If a contract turns out wrong, fix `contracts.md` in your branch, say so in the first line of the pull request, and check that no task in progress relies on the old shape.
6. **Look engine facts up.** Use `orbo api`, `orbo asset` and the schemas. If a fact can't be confirmed, write "could not check" in the pull request. Never fill a gap from memory.
7. **Run `node check.mjs`** before you say you are done.
8. **Try Claude Code without a person.** Where a task says "in Claude Code", run `claude -p "<question>" --plugin-dir <this checkout>/orbo` in a throwaway mod. What only works in an open session, such as `/reload-plugins` or `/tasks`, goes into the pull request as "not tried live", and the task that closes the step looks at it.
9. **Keep private addresses out of the history.** This repository is public, and an email in a commit stays there. Run `git config user.email` before your first commit. If it doesn't end in `@users.noreply.github.com`, commit with `git -c user.email="$(gh api user --jq '"\(.id)+\(.login)@users.noreply.github.com"')" commit`.
10. **Mark it.** Set the task's Status to `done` in the same branch.

### Fields in a task

| Field | Means |
| --- | --- |
| Story | Who wants it and why |
| Spec | The sections it builds |
| Needs | Tasks that must be merged first |
| Owns | Files only this task creates or changes. A path ending in `/` covers the folder |
| Edits | Shared files, with the one change allowed in each |
| Size | S: under 150 lines. M: 150 to 400. L: 400 to 700. Tests count |
| Proof | `stand-in`: tests on this repository's own fixtures. `real Hytale`: also run on an installed game. `person`: someone has to look or decide |
| Status | `todo`, `doing` or `done` |

## Decisions already made

These settle questions the spec leaves open. Each is in the spec too, where it changes behaviour.

| Decision | Why |
| --- | --- |
| Each command is its own file in `orbo/scripts/commands/` | Several agents can add commands without editing the same file. Hooks load only the command they need |
| Each lint rule is its own file, found by listing the folder | Same reason, and a rule can't be forgotten in a list |
| Lint reads the server's own schemas, with our own small validator | The outside linter has no licence. Ours checks all of vanilla in under 5 seconds |
| Lint levels follow the engine: what 0.8.3 rejects is an error, what it only warns about is a warning | A linter stricter than the game gets ignored |
| The log decides whether a boot passed, never the exit code | A broken folder pack exits 0 |
| A boot problem counts only if it names the mod, its files or its assets | Vanilla alone logs about 700 warnings and errors |
| Evidence holds a fingerprint of the files, not only a commit | A committed file can't name its own commit |
| The `Stop` hook compares fingerprints and runs no gate | It has to be fast, and it must not hold a session that changed nothing |
| Skills list the engine names they rely on in `facts.json` | One command can then check every skill against a new Hytale version |
| No jar in the repository, so `orbo new` creates the Gradle wrapper | The repository check forbids jars |
| The MCP server gains only `lint` and `gate` | That makes nine tools, under the limit of ten |
| Orbo keeps its own list of names that neither the game nor its schemas check | The server boots clean with a portal that leads nowhere. All of vanilla passes the list |
| A missing reference is an error, also where the game stays silent | Otherwise the item simply does nothing in the game |
| Only a person at a terminal can sign gate 5 | Claude has no terminal there, so it can't sign for you |
| The `Stop` hook holds Claude once for each state of the files | Twice would be a circle, and a missing tool isn't Claude's to fix |
| Scenarios use creatures that cast for a player who isn't there | Hytale's terms prohibit bots, and a creature is none |
| Evals run without a shell | They can't prove that a mod builds. The proofs at the end of steps 4 to 6 do that |
| No skill uses `paths` | A new model has no file yet, so the skill would never load for it |
| `new` and `adopt` are commands | Copying a template and listing files must give the same result every time. The skills handle the conversation |

## What only you can do

| What | When | Task |
| --- | --- | --- |
| Send the five questions to Hypixel Studios. They are written, and nothing waits for the answer | Any time | T808 |
| Run Orbo on a Windows computer with Hytale: 30 minutes, then 45 | Step 1, and again at step 8 | T106, T806 |
| Tag and push each version after its closing task is merged. New mods pin the tag, so `v0.7.0` has to exist before anyone uses it. The trial with a second person needs `v0.7.0-beta.1` | The end of each step | T109, T220, T314, T408, T516, T517, T613, T711, T807 |
| Remove the old marketplace name on your computer and install again: it changes from `orbo-dev` to `seed-and-fable` | The end of step 1 | T109 |
| Install Gradle 9.1 or later (`brew install gradle` on a Mac) | Before step 3 ends | T307, T314 |
| Look at the canary mod in the game once. The release doesn't wait for it | Step 3 | T314 |
| Look at the staff in the game: 10 minutes each | Steps 4 and 6 | T407, T612 |
| Allow one trial of the mod workflow in a private repository | Step 5 | T514 |
| Bring a second person, or a second computer and a clean clone | Step 5 | T516 |
| Install the Blockbench MCP plugin | Before step 6 | T601 |
| Decide whether an experimental art tool may build and run somebody else's code | Step 6 | T610 |
| Play with a deliberately broken staff while Claude watches the log | Step 7 | T709 |
| Switch the launcher to pre-release for the trial move | Step 7 | T710 |
| Approve the cost of an eval run, once for a measured pair and once for the whole run | Step 8 | T805 |

## Risks

| Risk | Plan |
| --- | --- |
| A creature pays every cost twice on 0.8.3 | The scenario kit measures the factor at each start. T501 has the details |
| Gradle's own output is known only from its documentation | T307 is written from it, and T314 tries it for real |
| A saved world holds the computer's network name | T512 looks for another storage first, and refuses to save a world that holds the name |
| Hytale updates in the middle of the build | Pin 0.8.3 until step 7. T706 and T710 then handle the move |
| Windows behaves differently | Path logic takes the platform as an argument. T106 runs early to find surprises |
| The stand-in drifts from the real server again | T103 records its behaviour as data, and T105 compares that with the real `--help` |
| Skills hold wrong facts | `facts.json` is checked against the real engine. Anything it can't cover says where it came from |
