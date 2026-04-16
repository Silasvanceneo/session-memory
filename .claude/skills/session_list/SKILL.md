---
description: 列出当前项目的会话记忆记录
argument-hint: [json:true|false]
allowed-tools: Bash(node:*)
---

# Session List

执行安全桥接层，运行固定子命令 `records list`。

默认读取当前项目下 `.claude-plugin/data`。

```!
node "${CLAUDE_SKILL_DIR}/../session_memory/_shared/session-command-bridge.mjs" list "$1"
```
