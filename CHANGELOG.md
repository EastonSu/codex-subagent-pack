# Changelog

## 0.1.1 - 2026-07-10

### Added

- Added `init --root <path>` for explicitly selecting the project configuration directory.

### Fixed

- Prevented `init` from walking to an unrelated ancestor `package.json` and writing project-level files outside the intended project.
- Made project-root resolution prefer an existing installation within the current Git worktree, then the Git root, and finally the current directory outside Git.
- Added confirmation when the detected project root differs from the current directory.

### Changed

- Expanded the English and Chinese installation, usage, and generated-file documentation.

## 0.1.0 - 2026-07-10

### Added

- GPT-5.6 Model Catalog with Sol, Terra, and Luna.
- Per-Agent model and reasoning-effort routing in Subagent Packs.
- `models list`, `models info`, and `models recommend` commands.
- Global and per-Agent CLI model/effort overrides.
- GPT-5.4 compatibility Pack.
- Specialized GPT-5.3-Codex-Spark Pack.
- Manifest schema v3 model-routing metadata.
- Schema v2 Manifest migration support.

### Changed

- The active Codex model is described as the parent coordinator instead of hard-coding a model.
- The Standard Pack routes repeatable work to GPT-5.6 Luna and general coding work to GPT-5.6 Terra.
- Complex Review Pack work uses GPT-5.6 Sol.
- Templates use capability-driven `modelPolicy` instead of copying Model Catalog metadata.
- Full Pack installs each mature Template once.

Model availability still depends on the user's Codex account, workspace, provider, and rollout status.
