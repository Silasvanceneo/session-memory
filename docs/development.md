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

- `commands/` => user-facing slash commands
- `scripts/session-cli.mjs` => local CLI backend
- `scripts/session-command-bridge.mjs` => safe bridge for slash commands
- `scripts/lib/` => core logic
- `tests/` => automated tests

## Suggested future work

- add more plugin commands for get/deleted/audit/gc
- add stricter path boundary enforcement
- add JSON output levels
- add GitHub Actions
- add release automation
