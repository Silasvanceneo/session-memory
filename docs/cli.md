# CLI Guide

## Overview

The local CLI entrypoint is:

```bash
node ./scripts/session-cli.mjs help
```

This CLI supports both human-readable output and JSON mode.

## Common Commands

### Records

```bash
node ./scripts/session-cli.mjs records list --json
node ./scripts/session-cli.mjs records get --session-id session-1 --json
node ./scripts/session-cli.mjs records delete --session-id session-1 --reason cleanup --json
node ./scripts/session-cli.mjs records restore --session-id session-1 --json
node ./scripts/session-cli.mjs records deleted --json
node ./scripts/session-cli.mjs records audit --json
node ./scripts/session-cli.mjs records gc --older-than 2026-04-01T00:00:00.000Z --json
```

### Aliases

```bash
node ./scripts/session-cli.mjs records aliases list --json
node ./scripts/session-cli.mjs records aliases set --alias latest --session-id session-1 --json
node ./scripts/session-cli.mjs records aliases remove --alias latest --json
node ./scripts/session-cli.mjs records aliases resolve --value latest --json
```

### Pinning

```bash
node ./scripts/session-cli.mjs records pin --session-id session-1 --json
node ./scripts/session-cli.mjs records unpin --session-id session-1 --json
```

### Index

```bash
node ./scripts/session-cli.mjs index refresh --json
```

## Default Path Resolution

If not explicitly provided, CLI defaults are:

- `data-dir` => current project `.claude-plugin/data`
- `home-dir` => current user home
- `project-root` => current working directory

## JSON Mode

Pass `--json` for machine-readable output.

Without `--json`, the CLI prints text optimized for humans.
