---
description: 刷新当前项目的 Claude 会话索引
argument-hint: [json:true|false]
allowed-tools: Bash(node:*)
---

# Session Index Refresh

执行安全桥接层，运行固定子命令 `index refresh`。

默认使用：
- `home-dir` => 当前用户 home
- `project-root` => 当前工作目录

```!
node "${CLAUDE_SKILL_DIR}/../session_memory/_shared/session-command-bridge.mjs" index_refresh "$1"
```
