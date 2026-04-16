# Development Guide

## Requirements

- Node.js >= 18
- pnpm

## Install

```bash
pnpm install
```

## Run tests

```bash
pnpm test
```

Or directly:

```bash
node --test tests/*.test.mjs
```

## Local development entrypoints

### CLI

```bash
pnpm session -- help
```

### Bridge layer

The bridge lives in:

```text
scripts/session-command-bridge.mjs
```

It maps fixed command actions to CLI subcommands.

## Repository areas

- `.claude/skills/` => user-facing global session skills
- `.claude-plugin/plugin.json` => plugin package manifest
- `scripts/session-cli.mjs` => local CLI backend
- `scripts/session-command-bridge.mjs` => safe bridge for slash commands and skills
- `scripts/install-global-skills.mjs` => installer for `~/.claude/skills`
- `scripts/lib/` => core logic
- `tests/` => automated tests

## Two distribution modes

### Plugin mode

插件模式保留 `.claude-plugin/plugin.json` 作为插件包入口，适合继续扩展 hooks、agents、bin 和后续分发。

See:
- `docs/plugin-guide.md`

### Global skills mode

全局模式通过 `.claude/skills/session_*` 暴露命令，并用安装脚本同步到 `~/.claude/skills/`。

See:
- `docs/global-skills-guide.md`

## Suggested future work

- add more plugin commands for get/deleted/audit/gc
- add stricter path boundary enforcement
- add JSON output levels
- add GitHub Actions
- add release automation
