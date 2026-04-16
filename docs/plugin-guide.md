# Plugin Guide

## Overview

插件版面向 **Claude Code plugin** 场景，保留仓库中的 `.claude-plugin/plugin.json` 结构，适合做成可安装、可分发、可继续扩展 hooks / agents / bin 的插件包。

当前插件版的核心能力仍然来自本仓库的本地脚本：

- `scripts/session-cli.mjs`
- `scripts/session-command-bridge.mjs`
- `scripts/lib/*`

## Use Case

适合以下场景：

- 你要继续维护一个正式的 Claude Code 插件包
- 你未来要加 `hooks/`、`agents/`、`bin/`
- 你接受插件命令最终可能是命名空间形式
- 你希望插件结构和版本发布保持独立

## Current Repository Layout

```text
.claude-plugin/
└── plugin.json

scripts/
├── session-cli.mjs
├── session-command-bridge.mjs
└── lib/
```

## Important Distinction

插件版在这个仓库里主要表示：

- 保留插件清单与插件形态
- CLI / bridge / data model 继续作为插件能力底层
- 不再依赖仓库根目录 `commands/` 目录暴露命令

现在仓库中的命令暴露入口已经切换为 `.claude/skills/session_*`。

如果你要直接在所有项目里使用 `/session_*`，请看：
- `docs/global-skills-guide.md`

## Development Workflow

### Run CLI directly

```bash
node ./scripts/session-cli.mjs help
```

### Run bridge directly

```bash
node ./scripts/session-command-bridge.mjs list true
```

### Run tests

```bash
node --test tests/*.test.mjs
```

## Notes

- 插件版和全局 skills 版共用同一套底层脚本逻辑
- 插件版偏向“分发形态”
- 全局 skills 版偏向“直接在所有项目里使用 `/session_*` 命令”
