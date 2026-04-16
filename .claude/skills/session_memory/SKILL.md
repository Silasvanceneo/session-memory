---
description: 查看会话记忆命令导航
allowed-tools: []
---

# Session Memory

这是 `session-memory` 全局技能的导航入口。

## 可用命令
- `/session_list [json:true|false]`
- `/session_delete <session-id> [reason] [force:true|false] [json:true|false]`
- `/session_restore <session-id> [json:true|false]`
- `/session_alias_set <alias> <session-id> [json:true|false]`
- `/session_alias_remove <alias> [json:true|false]`
- `/session_alias_resolve <value> [json:true|false]`
- `/session_pin <session-id> [json:true|false]`
- `/session_unpin <session-id> [json:true|false]`
- `/session_index_refresh [json:true|false]`

## 数据范围
- `records *` 默认读写当前项目 `.claude-plugin/data`
- `index refresh` 默认读取当前用户 home 下 Claude 会话目录，并使用当前工作目录作为项目根

## 示例
- `/session_list`
- `/session_delete session-1 cleanup true true`
- `/session_restore session-1`
- `/session_alias_set latest session-1 true`
- `/session_pin session-1`
- `/session_index_refresh`
