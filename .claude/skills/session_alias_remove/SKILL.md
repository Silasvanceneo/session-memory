---
description: 删除当前项目中的会话别名
argument-hint: <alias> [json:true|false]
allowed-tools: Bash(node:*)
---

# Session Alias Remove

执行安全桥接层，运行固定子命令 `records aliases remove`。

```!
node "${CLAUDE_SKILL_DIR}/../session_memory/_shared/session-command-bridge.mjs" alias_remove "$1" "$2"
```
