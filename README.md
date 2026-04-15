# session-memory

> A Claude Code plugin for local session memory, aliasing, pinning, restore flows, and project-scoped session indexing.

`session-memory` 是一个面向 Claude Code 的本地插件，提供两类能力：

- **项目会话数据管理**：list / delete / restore / alias / pin
- **Claude 会话索引刷新**：为当前项目刷新会话索引缓存

它适合作为：
- 日常本地会话管理工具
- Claude Code 插件开发示例
- 后续继续扩展 hooks / skills / agents 的基础插件骨架

---

## Features

- Project-scoped session data management
- Alias set / remove / resolve
- Pin / unpin session records
- Restore deleted records
- JSON output for automation
- Safe command bridge instead of raw `$ARGUMENTS` passthrough
- Test coverage for commands, CLI, and bridge layer

---

## Quick Start

### Install dependencies

```bash
pnpm install
```

### Run tests

```bash
pnpm test
```

### Check CLI help

```bash
node ./scripts/session-cli.mjs help
```

---

## Slash Commands

### Navigation
- `/session_memory`

### Project session data
- `/session_list [json:true|false]`
- `/session_delete <session-id> [reason] [force:true|false] [json:true|false]`
- `/session_restore <session-id> [json:true|false]`
- `/session_alias_set <alias> <session-id> [json:true|false]`
- `/session_alias_remove <alias> [json:true|false]`
- `/session_alias_resolve <value> [json:true|false]`
- `/session_pin <session-id> [json:true|false]`
- `/session_unpin <session-id> [json:true|false]`

### Claude session index
- `/session_index_refresh [json:true|false]`

---

## Examples

```text
/session_list
/session_list true
/session_delete session-1 cleanup true true
/session_restore session-1
/session_alias_set latest session-1
/session_alias_resolve latest true
/session_pin session-1
/session_unpin session-1 true
/session_index_refresh
```

---

## Default Path Behavior

Slash commands are optimized for the **current project**:

- `data-dir` => current project `.claude-plugin/data`
- `home-dir` => current user home
- `project-root` => current working directory

If you need explicit paths, scripting, or lower-level operations, use the local CLI instead.

---

## Local CLI

```bash
node ./scripts/session-cli.mjs records list --json
node ./scripts/session-cli.mjs records delete --session-id session-1 --reason cleanup --json
node ./scripts/session-cli.mjs records aliases set --alias latest --session-id session-1 --json
node ./scripts/session-cli.mjs records pin --session-id session-1 --json
node ./scripts/session-cli.mjs index refresh --json
```

---

## Docs

Detailed docs have been moved out of the homepage README:

- [Commands Guide](docs/commands.md)
- [CLI Guide](docs/cli.md)
- [Security Notes](docs/security.md)
- [Development Guide](docs/development.md)

---

## Project Structure

```text
.
├── .claude-plugin/
│   └── plugin.json
├── commands/
├── scripts/
│   ├── session-cli.mjs
│   ├── session-command-bridge.mjs
│   └── lib/
├── tests/
├── README.md
└── package.json
```

---

## Safety Notes

Current safeguards include:

- fixed positional command arguments
- action whitelist in the bridge layer
- `spawn(argv)` execution instead of shell string concatenation
- sessionId and path validation in CLI

For stricter production hardening, future work may add:

- realpath + prefix whitelist checks
- stricter path boundary enforcement
- minimized / redacted JSON payloads

---

## Testing

Run all tests:

```bash
node --test tests/*.test.mjs
```

Current status:
- full test suite passing

---

## License

MIT
