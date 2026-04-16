---
description: 为当前项目中的会话设置别名
argument-hint: <alias> <session-id> [json:true|false]
allowed-tools: Bash(node:*)
---

# Session Alias Set

执行安全桥接层，运行固定子命令 `records aliases set`。

```!
node "${CLAUDE_SKILL_DIR}/../session_memory/_shared/session-command-bridge.mjs" alias_set "$1" "$2" "$3"
```
