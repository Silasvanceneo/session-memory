# Global Skills Guide

## Overview

全局版面向 **personal skills** 场景，会把仓库里的 `session_*` skills 安装到：

- `~/.claude/skills/`

安装后你可以在所有项目里直接使用：

- `/session_memory`
- `/session_list`
- `/session_delete`
- `/session_restore`
- `/session_alias_set`
- `/session_alias_remove`
- `/session_alias_resolve`
- `/session_pin`
- `/session_unpin`
- `/session_index_refresh`

## Install

在仓库根目录执行：

```bash
node ./scripts/install-global-skills.mjs
```

这个安装脚本会：

1. 将仓库中的 `.claude/skills/session_*` 复制到 `~/.claude/skills/`
2. 校验关键 skill 文件是否完整
3. 删除旧的 `~/.claude/commands/session_*.md`

安装完成后请重开 Claude Code 会话。

## Repository Layout

```text
.claude/
└── skills/
    ├── session_memory/
    │   ├── SKILL.md
    │   └── _shared/
    ├── session_list/
    ├── session_delete/
    ├── session_restore/
    ├── session_index_refresh/
    ├── session_alias_set/
    ├── session_alias_remove/
    ├── session_alias_resolve/
    ├── session_pin/
    └── session_unpin/
```

## Shared Runtime

所有 `session_*` skills 都会通过 `CLAUDE_SKILL_DIR` 引用共享运行时：

- `session_memory/_shared/session-cli.mjs`
- `session_memory/_shared/session-command-bridge.mjs`

例如 `session_list` 最终会调用：

```bash
node "${CLAUDE_SKILL_DIR}/../session_memory/_shared/session-command-bridge.mjs" list "$1"
```

## Validation

运行安装器相关测试：

```bash
node --test tests/global-skills.test.mjs
```

## Notes

- 全局 skills 版是当前推荐使用方式
- 它适合“我想在所有项目里直接调用 `/session_*`”
- 它不依赖插件命名空间
