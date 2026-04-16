---
description: 恢复当前项目中的会话记忆记录
argument-hint: <session-id> [json:true|false]
allowed-tools: Bash(node:*)
---

# Session Restore

执行安全桥接层，运行固定子命令 `records restore`。

默认写入当前项目下 `.claude-plugin/data`。

```!
node "${CLAUDE_SKILL_DIR}/../session_memory/_shared/session-command-bridge.mjs" restore "$1" "$2"
```
