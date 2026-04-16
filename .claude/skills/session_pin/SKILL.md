---
description: 置顶当前项目中的会话记录
argument-hint: <session-id> [json:true|false]
allowed-tools: Bash(node:*)
---

# Session Pin

执行安全桥接层，运行固定子命令 `records pin`。

```!
node "${CLAUDE_SKILL_DIR}/../session_memory/_shared/session-command-bridge.mjs" pin "$1" "$2"
```
