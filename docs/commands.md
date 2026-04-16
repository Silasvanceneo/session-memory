# Commands Guide

## Overview

当前仓库的命令入口已经统一迁移到 `.claude/skills/session_*`。

这些命令在安装到 `~/.claude/skills/` 后，可以直接在 Claude Code 中全局使用。

## Navigation

### `/session_memory`
Shows command navigation, workflow hints, and parameter conventions.

## Project Session Data Commands

These commands operate on the current project's `.claude-plugin/data` by default.

### `/session_list [json:true|false]`
List session records for the current project.

### `/session_delete <session-id> [reason] [force:true|false] [json:true|false]`
Soft-delete a session record.

### `/session_restore <session-id> [json:true|false]`
Restore a previously deleted session record.

### `/session_alias_set <alias> <session-id> [json:true|false]`
Assign an alias to a session.

### `/session_alias_remove <alias> [json:true|false]`
Remove an alias.

### `/session_alias_resolve <value> [json:true|false]`
Resolve an alias to its target session id.

### `/session_pin <session-id> [json:true|false]`
Pin a session record.

### `/session_unpin <session-id> [json:true|false]`
Unpin a session record.

## Claude Session Index Command

### `/session_index_refresh [json:true|false]`
Refresh the current project's Claude session index cache.

## Important Distinction

There are two separate data paths in this project:

1. **Project plugin data path**
   - used by list/delete/restore/alias/pin commands
   - stored under `.claude-plugin/data`

2. **Claude session index path**
   - used by index refresh
   - built from Claude session directories in the user home

`/session_index_refresh` does not directly change what `/session_list` shows.

## Installation Note

If you want these commands globally available, install the repository skills with:

```bash
node ./scripts/install-global-skills.mjs
```

See also:
- `docs/global-skills-guide.md`
- `docs/plugin-guide.md`
