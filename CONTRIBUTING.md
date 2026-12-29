# Working on Orbo

## Make a change

1. **Branch from `main`.** One change per branch: `git switch -c lint-particles`.
2. **Spec first.** If Orbo will behave differently, change `docs/spec.md` in the same branch.
3. **See it fail.** A new rule needs one sample it must reject and one it must accept. A bug needs a test that fails before the fix.
4. **Check it.** Run `node check.mjs`. Don't merge with a FAIL. Say in the pull request what was skipped.
5. **Try it.** Run `/reload-plugins` in Claude Code and use the change in a real mod.
6. **Get it read.** Someone other than the author reviews it. Working alone, read `git diff main...` in a fresh session before merging.

`main` always works. If it doesn't, fixing it comes before anything else.

## Who does what

One person can hold several roles.

| Role | Decides | Signs off |
| --- | --- | --- |
| Owner | What goes in the spec, and anything about Hytale's terms | Releases |
| Author | How to build the change | That `node check.mjs` passes |
| Reviewer | Whether it does what the spec says | The merge |
| Tester | Whether it works on their computer | Windows or Mac, with real Hytale |

Claude can write, test and review. A person owns every merge.

## This repository is public

- By contributing, you agree that your work is released under the [MIT licence](LICENSE).
- Add only what you wrote, or what its licence lets us share under MIT. Say where it came from. GPL code, Creative Commons text and anything without a licence stay out. Link to them instead.
- No passwords, keys, private paths or personal details, in files or in commit messages. The check looks for the common ones, but it can't catch everything.
- Reports and logs can contain your user name and folder paths. Trim them before posting an issue.

## Rules

- **No Hytale files,** even as test samples. The tests build their own stand-ins.
- **No decompiling,** and nothing else that `orbo/TERMS.md` rules out.
- **Say what was proven.** "Works on Mac with Hytale 0.8.3" and "passes with the stand-in" are different claims.
- **Minimum versions** live in `orbo/requirements.json`. The check compares the spec and the README with it.
- **Small commits** with a plain first line that says what changed: `Add particle limit to orbo lint`.

## Release

1. Raise the version in `orbo/.claude-plugin/plugin.json`, `orbo/package.json`, `orbo/server/index.mjs` and the spec. The check fails if they differ.
2. Run `orbo doctor` on one Windows and one Mac computer with Hytale installed.
3. Merge, then tag it: `git tag -a v<version> -m "Orbo <version>"`.
