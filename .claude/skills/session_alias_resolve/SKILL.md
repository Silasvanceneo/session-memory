---
description: 解析当前项目中的会话别名
argument-hint: <value> [json:true|false]
allowed-tools: Bash(node:*)
---

# Session Alias Resolve

执行安全桥接层，运行固定子命令 `records aliases resolve`。

```!
node "${CLAUDE_SKILL_DIR}/../session_memory/_shared/session-command-bridge.mjs" alias_resolve "$1" "$2"
```
