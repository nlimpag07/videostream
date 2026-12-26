# CLAUDE.md

## Golden rules

1. **Always branch out from `main` before implementing changes.**
   Before touching any file, run `git fetch origin`, make sure local `main` matches
   `origin/main`, and create the new branch from it:
   `git switch -c <type>/<short-description> origin/main`.
2. **Changes are always applied in their own branch.**
   One branch per feature or fix. Never commit to `main` directly, and never reuse a
   branch whose pull request has already been merged.

### Branch naming

- `feature/<ticket>-<short-description>`: new functionality (e.g. `feature/vs-2-phase1-ux`)
- `fix/<ticket>-<short-description>`: bug fixes
- `chore/<short-description>`: tooling, docs, config

Check the current branch (`git status -sb`) before every commit.
