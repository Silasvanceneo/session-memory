# Security Notes

## Current Safeguards

The repository currently includes these safety measures:

1. **Fixed positional arguments in plugin commands**
   - slash commands no longer forward raw `$ARGUMENTS`

2. **Bridge action whitelist**
   - only known actions are mapped to CLI subcommands

3. **Bridge executes with `spawn(argv)`**
   - avoids shell string concatenation inside the bridge

4. **CLI validation**
   - sessionId validation
   - absolute path validation
   - paired path argument validation where required

## Remaining Hardening Opportunities

The current implementation is oriented toward usability. For stricter production hardening, consider adding:

- `realpath` + prefix whitelist checks
- stronger path boundary rules
- minimized / redacted JSON payloads by default
- narrower path access for plugin-managed data

## Data Boundary Reminder

This plugin operates on local filesystem data. Review what you expose through `--json` if you plan to integrate it with other automation layers.
