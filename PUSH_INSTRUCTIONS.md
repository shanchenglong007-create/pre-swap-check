# Push instructions — pre-swap-check (one-shot, after the repo exists)

Repo to create (public, no README init — the repo already contains README.md):
- Name: `pre-swap-check`
- Owner: `shanchenglong007-create`
- Description: `Pre-swap Check — Solana token safety in plain language. Submission for Superteam Earn Long Tail: Consumer Apps with Coingecko Data.`
- Visibility: Public

## Why this file exists

Creating the repo was attempted from this machine and failed, so the
repo does NOT exist yet. Do not push before it exists — `git push` will
fail with "repository not found".

- GitHub connector (`/opt/hatch/bin/github`, account
  `shanchenglong007-create`, status connected): `create_repository`
  returned `403 Resource not accessible by integration` on
  2026-12-03. The GitHub App installation has no repo-creation
  permission, so the connector cannot create repos.
- `gh` CLI: not logged in (`gh auth status`: not logged into any
  GitHub hosts). No token is stored on this machine and none will be
  guessed.
- Remaining way to create it: open https://github.com/new in a
  browser, sign in with Google as shanchenglong007@gmail.com, create
  the public repo with the name and description above, no README /
  .gitignore / licence init (all already in the local repo).

## Local repo state (v2 — committed, push after the repo exists)

- Local git repo initialised, branch `main` (verify the latest commit
  with `git log --oneline -1` before pushing — the hash changes as
  the pack is updated, so no hash is hard-coded here).
- **v2 is committed (9749c8d) plus reviewer-A round-2 fixes (fa50c5b); verify with `git log --oneline -1` before pushing**
  (`git add` the intended files only — never `git add -A` from the
  repo root without checking `git status`, so test frames or a
  half-built demo.mp4 can never slip in; `screenshots/` must contain
  only real captures plus CAPTURE.md).
- No remote configured yet (deliberately — the remote does not exist).
- No secrets in tracked files (checked 2026-12-03, re-checked
  2026-12-05 UTC: no API keys, no `.env` file; `.env` is in `.gitignore`).
- `npm test`: 10/10 pass (v2, 2026-12-05 UTC).

## Push commands (run after the repo exists)

```bash
cd ~/workspace/superteam-earn/long-tail-consumer-apps-pre-swap-check
git remote add origin https://github.com/shanchenglong007-create/pre-swap-check.git
git push -u origin main
```

Then verify in a browser: https://github.com/shanchenglong007-create/pre-swap-check
must open as a public repo and show README.md rendered.
