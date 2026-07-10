# Releasing

[简体中文](../zh/maintainers/releasing.md)

Real publishing, tagging, pushing, and GitHub Release creation require explicit maintainer authorization.

## Preconditions

Confirm the working tree and target commit are correct, the changelog matches the intended package contents, and the version in `package.json` is intentional. Do not create a formal tag before `npm publish` has succeeded.

## Automated checks

```bash
npm ci
npm run lint
npm test
npm run build
```

## Package dry run

```bash
npm pack --dry-run
npm publish --dry-run
```

## Real tarball smoke test

Capture the tarball name from npm rather than hard-coding a version:

```bash
TARBALL="$(pwd)/$(npm pack --silent)"
SMOKE_DIR="$(mktemp -d)"
HOME_DIR="$(mktemp -d)"
(cd "$SMOKE_DIR" && npm init -y && npm install "$TARBALL")
```

Run the smoke in a temporary project using the installed package. Cover CLI help; `models list`, `models info`, and `models recommend`; the default Standard Pack; `review`; `spark-fast`; `compatibility-gpt-5.4`; global `--model` and `--reasoning-effort`; per-Agent `--model-map` and `--effort-map`; `doctor`; `test-prompts`; `remove`; `provider add --home "$HOME_DIR" --yes`; and `doctor --include-user --home "$HOME_DIR"`. Do not use Spark for visual work.

## Package content verification

Inspect the tarball and confirm it includes `registry/models/openai.yaml`, the Registry, built `dist/`, and public documentation. Remove the temporary tarball and temporary directories after the smoke test.

## Manual release approval

Before any real publish, a maintainer must confirm npm name availability and ownership; GitHub repository URL and ownership; configured `NPM_TOKEN`; the current `package.json` version; matching `v<version>` tag; clean workspace; target commit; changelog alignment; and explicit approval to run `npm publish`.

## Publish and tag

Only after approval and a successful smoke test may a maintainer run the real publish and create/push the matching tag and GitHub Release. Do not make these actions default automation behavior.

## Post-release verification

Verify the npm package page and published version, inspect the published tarball, run a fresh npm-install CLI smoke, and confirm the Git tag and GitHub Release align with `package.json` and the changelog.

## Rollback or failed release handling

If a check fails before publishing, fix the issue and repeat the checks. If `npm publish` did not occur, do not create a formal tag. If npm publishing succeeds but tagging fails, do not republish the same version; repair the tag/release workflow separately. Once a version is public, prefer a corrective release rather than assuming it can safely be overwritten or deleted.
