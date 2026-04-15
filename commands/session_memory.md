---
description: 查看会话记忆插件导航
allowed-tools: []
---

# Session Memory

这是 `session-memory` 插件的导航入口。

## 两条能力链路

### 1. 项目会话数据链路
这条链路直接读写当前项目下 `.claude-plugin/data`：

- `/session_list [json:true|false]`
- `/session_delete <session-id> [reason] [force:true|false] [json:true|false]`
- `/session_restore <session-id> [json:true|false]`
- `/session_alias_set <alias> <session-id> [json:true|false]`
- `/session_alias_remove <alias> [json:true|false]`
- `/session_alias_resolve <value> [json:true|false]`
- `/session_pin <session-id> [json:true|false]`
- `/session_unpin <session-id> [json:true|false]`

### 2. Claude 会话索引链路
这条链路刷新当前项目对应的 Claude 会话索引缓存：

- `/session_index_refresh [json:true|false]`

注意：
- `/session_index_refresh` 不会直接影响 `/session_list`
- 前者面向索引缓存，后者面向插件 data 目录

## 推荐用法

### 查看和整理当前项目插件数据
1. `/session_list`
2. 需要时再执行 delete / restore / alias / pin

### 刷新当前项目 Claude 会话索引
1. `/session_index_refresh`

## JSON 输出

所有执行型命令都支持最后传一个可选参数：
- `true` 表示输出 JSON
- 不传或传 `false` 表示输出人类可读文本

例如：
- `/session_list true`
- `/session_delete session-1 cleanup true true`
- `/session_alias_set latest session-1 true`
