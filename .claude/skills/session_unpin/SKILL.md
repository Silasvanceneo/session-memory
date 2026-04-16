---
description: 取消置顶当前项目中的会话记录
argument-hint: <session-id> [json:true|false]
allowed-tools: Bash(node:*)
---

# Session Unpin

执行安全桥接层，运行固定子命令 `records unpin`。

```!
node "${CLAUDE_SKILL_DIR}/../session_memory/_shared/session-command-bridge.mjs" unpin "$1" "$2"
```
