# 发布流程

[English](../../maintainers/releasing.md)

真实发布、创建 tag、推送以及创建 GitHub Release 都需要维护者明确授权。

## 发布前提

确认工作区和目标 commit 正确，changelog 与预期 package 内容一致，且 `package.json` 中的 version 是有意设置的。在 `npm publish` 成功之前，不要创建正式 tag。

## 自动检查

```bash
npm ci
npm run lint
npm test
npm run build
```

## 包发布预检查

```bash
npm pack --dry-run
npm publish --dry-run
```

## 真实 Tarball 冒烟测试

从 npm 捕获 tarball 名称，而不是写死 version：

```bash
TARBALL="$(pwd)/$(npm pack --silent)"
SMOKE_DIR="$(mktemp -d)"
HOME_DIR="$(mktemp -d)"
(cd "$SMOKE_DIR" && npm init -y && npm install "$TARBALL")
```

在临时项目中使用已安装 package 执行冒烟测试。覆盖 CLI help；`models list`、`models info` 和 `models recommend`；默认 Standard Pack；`review`；`spark-fast`；`compatibility-gpt-5.4`；全局 `--model` 和 `--reasoning-effort`；逐 Agent `--model-map` 和 `--effort-map`；`doctor`；`test-prompts`；`remove`；`provider add --home "$HOME_DIR" --yes`；以及 `doctor --include-user --home "$HOME_DIR"`。不要将 Spark 用于视觉任务。

## 包内容验证

检查 tarball，并确认其包含 `registry/models/openai.yaml`、Registry、构建后的 `dist/` 和公开文档。冒烟测试完成后，删除临时 tarball 和临时目录。

## 人工发布确认

执行真实发布前，维护者必须确认 npm 名称可用性和 ownership；GitHub 仓库 URL 和 ownership；已配置的 `NPM_TOKEN`；当前 `package.json` version；对应的 `v<version>` tag；干净工作区；目标 commit；changelog 一致性；以及执行 `npm publish` 的明确授权。

## 发布与标签

只有在获得授权且冒烟测试成功后，维护者才可执行真实发布，并创建/推送匹配 tag 与 GitHub Release。这些操作不得作为自动化默认行为。

## 发布后验证

确认 npm package 页面和已发布 version，检查已发布 tarball，运行一次全新的 npm 安装后 CLI 冒烟测试，并确认 Git tag 与 GitHub Release 和 `package.json`、changelog 一致。

## 失败与回滚处理

如果发布前检查失败，修复后重新执行检查。若 `npm publish` 未发生，不要创建正式 tag。若 npm 发布成功但 tag 失败，不要重复发布相同 version；应单独修复 tag/release 流程。version 一旦公开，应优先发布修复 version，而不是假设可安全覆盖或删除。
