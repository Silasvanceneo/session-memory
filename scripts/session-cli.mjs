import os from 'node:os'
import path from 'node:path'
import process from 'node:process'

import { appendJsonlFile } from './lib/jsonl.mjs'
import { createPinAuditEntry, listAliases, removeAlias, resolveSessionId, setAlias } from './lib/session-aliases.mjs'
import {
  formatAliasTable,
  formatAuditTable,
  formatDeleteResult,
  formatDeletedSessionLine,
  formatGcResult,
  formatRestoreResult,
  formatSessionLine,
} from './lib/output-formatters.mjs'
import { deleteSession, gcDeletedSessions, listDeletedSessions, restoreSession } from './lib/session-delete.mjs'
import { ensurePluginDataDirs } from './lib/fs-paths.mjs'
import { refreshSessionIndex } from './lib/session-indexer.mjs'
import { formatSessionSummary } from './lib/session-summary.mjs'
import { readAllSessionRecords, readAuditEntries, readSessionRecord, writeSessionRecord } from './lib/session-storage.mjs'
import { ensureAbsolutePath, ensureSessionId } from './lib/validation.mjs'

const cliActor = 'session-memory-cli'
const defaultDataDir = () => path.resolve(process.cwd(), '.claude-plugin', 'data')
const defaultHomeDir = () => path.resolve(os.homedir())
const defaultProjectRoot = () => path.resolve(process.cwd())
const isJsonMode = flags => flags.get('json') === true

const printHelp = () => {
  process.stdout.write([
    'session-cli commands:',
    '  records list [--data-dir <dir>] [--json]',
    '  records get [--data-dir <dir>] --session-id <id> [--json]',
    '  records delete [--data-dir <dir>] --session-id <id> [--reason <text>] [--force] [--home-dir <dir> --project-root <dir>] [--json]',
    '  records restore [--data-dir <dir>] --session-id <id> [--home-dir <dir> --project-root <dir>] [--json]',
    '  records deleted [--data-dir <dir>] [--json]',
    '  records aliases list [--data-dir <dir>] [--json]',
    '  records aliases set [--data-dir <dir>] --alias <name> --session-id <id> [--json]',
    '  records aliases remove [--data-dir <dir>] --alias <name> [--json]',
    '  records aliases resolve [--data-dir <dir>] --value <text> [--json]',
    '  records pin [--data-dir <dir>] --session-id <id> [--home-dir <dir> --project-root <dir>] [--json]',
    '  records unpin [--data-dir <dir>] --session-id <id> [--home-dir <dir> --project-root <dir>] [--json]',
    '  records audit [--data-dir <dir>] [--json]',
    '  records gc [--data-dir <dir>] [--older-than <iso-time>] [--json]',
    '  index refresh [--home-dir <dir>] [--project-root <dir>] [--json]',
    '',
    'default paths:',
    `  data-dir => ${defaultDataDir()}`,
    `  home-dir => ${defaultHomeDir()}`,
    `  project-root => ${defaultProjectRoot()}`,
  ].join('\n'))
}

const parseArgs = argv => {
  const positionals = []
  const flags = new Map()

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index]
    if (value.startsWith('--') === false) {
      positionals.push(value)
      continue
    }

    const flagName = value.slice(2)
    const nextValue = argv[index + 1]
    if (nextValue == null || nextValue.startsWith('--')) {
      flags.set(flagName, true)
      continue
    }

    flags.set(flagName, nextValue)
    index += 1
  }

  return { positionals, flags }
}

const getRequiredFlag = (flags, name) => {
  const value = flags.get(name)
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Missing required flag --${name}`)
  }
  return value.trim()
}

const getOptionalFlag = (flags, name) => {
  const value = flags.get(name)
  if (typeof value !== 'string' || value.trim().length === 0) {
    return null
  }
  return value.trim()
}

const getDataDir = flags => {
  const dataDir = getOptionalFlag(flags, 'data-dir')
  if (dataDir == null) return ensureAbsolutePath(defaultDataDir(), 'dataDir')
  return ensureAbsolutePath(dataDir, 'dataDir')
}

const getHomeDir = flags => {
  const homeDir = getOptionalFlag(flags, 'home-dir')
  if (homeDir == null) return ensureAbsolutePath(defaultHomeDir(), 'homeDir')
  return ensureAbsolutePath(homeDir, 'homeDir')
}

const getProjectRoot = flags => {
  const projectRoot = getOptionalFlag(flags, 'project-root')
  if (projectRoot == null) return ensureAbsolutePath(defaultProjectRoot(), 'projectRoot')
  return ensureAbsolutePath(projectRoot, 'projectRoot')
}

const getSessionId = flags => ensureSessionId(getRequiredFlag(flags, 'session-id'))

const getIndexOptions = flags => {
  const homeDir = getOptionalFlag(flags, 'home-dir')
  const projectRoot = getOptionalFlag(flags, 'project-root')

  if ((homeDir == null) !== (projectRoot == null)) {
    throw new Error('Flags --home-dir and --project-root must be provided together')
  }

  return {
    homeDir: getHomeDir(flags),
    projectRoot: getProjectRoot(flags),
  }
}

const appendIndexAction = async ({ flags, type, sessionId, reason = null, at }) => {
  const paths = await ensurePluginDataDirs(getIndexOptions(flags))
  return appendJsonlFile(paths.sessionAuditLogPath, {
    type,
    sessionId,
    at,
    reason,
  })
}

const writeLines = lines => {
  const normalizedLines = Array.isArray(lines) ? lines : [String(lines)]
  process.stdout.write(`${normalizedLines.join('\n')}\n`)
}

const writeJson = payload => {
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`)
}

const writePayload = (flags, payload, textWriter) => {
  if (isJsonMode(flags)) {
    writeJson(payload)
    return
  }
  textWriter(payload)
}

const runRecordsList = async flags => {
  const sessions = await readAllSessionRecords(getDataDir(flags))
  writePayload(flags, sessions, value => {
    if (value.length === 0) {
      writeLines('No sessions.')
      return
    }
    writeLines(value.map(formatSessionLine))
  })
}

const runRecordsGet = async flags => {
  const sessionId = getSessionId(flags)
  const session = await readSessionRecord({ dataDir: getDataDir(flags), sessionId })
  if (session == null) throw new Error(`Session not found: ${sessionId}`)
  writePayload(flags, session, value => writeJson(value))
}

const runRecordsDelete = async flags => {
  const dataDir = getDataDir(flags)
  const sessionId = getSessionId(flags)
  const reasonValue = flags.get('reason')
  const reason = typeof reasonValue === 'string' ? reasonValue : null
  const force = flags.get('force') === true
  const deletedAt = new Date().toISOString()
  const result = await deleteSession({ dataDir, sessionId, reason, force, actor: cliActor, deletedAt })
  await appendIndexAction({ flags, type: 'delete', sessionId, reason, at: deletedAt })
  writePayload(flags, result, value => writeLines(formatDeleteResult(value)))
}

const runRecordsRestore = async flags => {
  const dataDir = getDataDir(flags)
  const sessionId = getSessionId(flags)
  const restoredAt = new Date().toISOString()
  const result = await restoreSession({ dataDir, sessionId, actor: cliActor, restoredAt })
  await appendIndexAction({ flags, type: 'restore', sessionId, at: restoredAt })
  writePayload(flags, result, value => writeLines(formatRestoreResult(value)))
}

const runRecordsDeleted = async flags => {
  const deletedSessions = await listDeletedSessions(getDataDir(flags))
  writePayload(flags, deletedSessions, value => {
    if (value.length === 0) {
      writeLines('No deleted sessions.')
      return
    }
    writeLines(value.map(formatDeletedSessionLine))
  })
}

const runAliasesList = async flags => {
  const aliases = await listAliases(getDataDir(flags))
  writePayload(flags, aliases, value => writeLines(formatAliasTable(value)))
}

const runAliasesSet = async flags => {
  const dataDir = getDataDir(flags)
  const alias = getRequiredFlag(flags, 'alias')
  const sessionId = getSessionId(flags)
  const result = await setAlias({ dataDir, alias, sessionId, actor: cliActor })
  writePayload(flags, result, value => writeLines(formatAliasTable(value.aliases)))
}

const runAliasesRemove = async flags => {
  const dataDir = getDataDir(flags)
  const alias = getRequiredFlag(flags, 'alias')
  const result = await removeAlias({ dataDir, alias, actor: cliActor })
  writePayload(flags, result, value => writeLines(formatAliasTable(value.aliases)))
}

const runAliasesResolve = async flags => {
  const dataDir = getDataDir(flags)
  const value = getRequiredFlag(flags, 'value')
  const sessionId = await resolveSessionId({ dataDir, value })
  writePayload(flags, { value, sessionId }, result => writeLines(result.sessionId))
}

const updatePinnedState = async ({ flags, pinned }) => {
  const dataDir = getDataDir(flags)
  const sessionId = getSessionId(flags)
  const session = await readSessionRecord({ dataDir, sessionId })
  if (session == null) throw new Error(`Session not found: ${sessionId}`)

  const occurredAt = new Date().toISOString()
  const nextSession = pinned
    ? { ...session, pinned: true, pinnedAt: occurredAt, pinnedBy: cliActor }
    : { ...session, pinned: false }

  if (pinned === false) {
    delete nextSession.pinnedAt
    delete nextSession.pinnedBy
  }

  await writeSessionRecord({ dataDir, session: nextSession })
  await createPinAuditEntry({ dataDir, sessionId, actor: cliActor, pinned, occurredAt })
  await appendIndexAction({ flags, type: pinned ? 'pin' : 'unpin', sessionId, at: occurredAt })
  writePayload(flags, nextSession, () => writeLines(`${pinned ? 'Pinned' : 'Unpinned'} session ${sessionId}`))
}

const runRecordsAudit = async flags => {
  const entries = await readAuditEntries(getDataDir(flags))
  writePayload(flags, entries, value => writeLines(formatAuditTable(value)))
}

const runRecordsGc = async flags => {
  const olderThanValue = flags.get('older-than')
  const olderThan = typeof olderThanValue === 'string' ? olderThanValue : null
  const result = await gcDeletedSessions({ dataDir: getDataDir(flags), olderThan, actor: cliActor })
  writePayload(flags, result, value => writeLines(formatGcResult(value)))
}

const runIndexRefresh = async flags => {
  const payload = await refreshSessionIndex(getIndexOptions(flags))
  writePayload(flags, payload, value => writeLines(formatSessionSummary({
    totalSessions: value.sessions.length,
    pinnedSessions: value.sessions.filter(session => session.isPinned === true).length,
    deletedSessions: value.sessions.filter(session => session.isDeleted === true).length,
    aliasCount: 0,
    latestSessionId: value.sessions[0]?.sessionId ?? null,
    latestStartedAt: value.sessions[0]?.startedAt ?? null,
    topProjects: value.projects.map(project => ({
      projectName: project.projectPath,
      count: project.sessionCount,
    })).slice(0, 5),
  })))
}

const run = async () => {
  const { positionals, flags } = parseArgs(process.argv.slice(2))
  const [scope, action, subaction] = positionals

  if (scope == null || scope === 'help' || flags.get('help') === true) {
    printHelp()
    return
  }

  if (scope === 'records' && action === 'list') return runRecordsList(flags)
  if (scope === 'records' && action === 'get') return runRecordsGet(flags)
  if (scope === 'records' && action === 'delete') return runRecordsDelete(flags)
  if (scope === 'records' && action === 'restore') return runRecordsRestore(flags)
  if (scope === 'records' && action === 'deleted') return runRecordsDeleted(flags)
  if (scope === 'records' && action === 'audit') return runRecordsAudit(flags)
  if (scope === 'records' && action === 'gc') return runRecordsGc(flags)
  if (scope === 'records' && action === 'pin') return updatePinnedState({ flags, pinned: true })
  if (scope === 'records' && action === 'unpin') return updatePinnedState({ flags, pinned: false })
  if (scope === 'records' && action === 'aliases' && subaction === 'list') return runAliasesList(flags)
  if (scope === 'records' && action === 'aliases' && subaction === 'set') return runAliasesSet(flags)
  if (scope === 'records' && action === 'aliases' && subaction === 'remove') return runAliasesRemove(flags)
  if (scope === 'records' && action === 'aliases' && subaction === 'resolve') return runAliasesResolve(flags)
  if (scope === 'index' && action === 'refresh') return runIndexRefresh(flags)

  throw new Error(`Unknown command: ${positionals.join(' ')}`)
}

run().catch(error => {
  process.stderr.write(`${error.message}\n`)
  process.exitCode = 1
})
