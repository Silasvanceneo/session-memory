# session-memory

> A Claude Code plugin for local session memory, aliasing, pinning, restore flows, and project-scoped session indexing.

`session-memory` 当前同时维护两种分发形态：

- **插件版**：保留 `.claude-plugin/plugin.json`，适合继续作为 Claude Code plugin 包演进
- **全局 skills 版**：通过 `.claude/skills/session_*` 安装到 `~/.claude/skills/`，适合在所有项目里直接使用 `/session_*`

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

### Install global Claude skills

```bash
node ./scripts/install-global-skills.mjs
```

安装后会把仓库里的 `session_*` skills 同步到 `~/.claude/skills/`，并删除旧的 `~/.claude/commands/session_*.md`。安装完成后重开 Claude Code 会话即可直接使用 `/session_list`、`/session_restore` 等全局命令。

### Check CLI help

```bash
node ./scripts/session-cli.mjs help
```

---

## Distribution Modes

### Plugin mode

适合：
- 要保留正式插件包形态
- 后续继续扩展 hooks / agents / bin
- 接受插件安装与插件分发流程

See:
- [Plugin Guide](docs/plugin-guide.md)

### Global skills mode

适合：
- 想在所有项目里直接使用 `/session_*`
- 不想依赖插件命名空间
- 希望通过 `~/.claude/skills/` 统一管理个人命令

See:
- [Global Skills Guide](docs/global-skills-guide.md)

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

- [Plugin Guide](docs/plugin-guide.md)
- [Global Skills Guide](docs/global-skills-guide.md)
- [Commands Guide](docs/commands.md)
- [CLI Guide](docs/cli.md)
- [Security Notes](docs/security.md)
- [Development Guide](docs/development.md)

---

## Project Structure

```text
.
├── .claude/
│   └── skills/
│       ├── session_memory/
│       │   ├── SKILL.md
│       │   └── _shared/
│       ├── session_list/
│       ├── session_delete/
│       ├── session_restore/
│       ├── session_index_refresh/
│       ├── session_alias_set/
│       ├── session_alias_remove/
│       ├── session_alias_resolve/
│       ├── session_pin/
│       └── session_unpin/
├── .claude-plugin/
│   └── plugin.json
├── docs/
├── scripts/
│   ├── install-global-skills.mjs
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

Global skills installer coverage:

```bash
node --test tests/global-skills.test.mjs
```

Current status:
- full test suite passing

---

## License

MIT
