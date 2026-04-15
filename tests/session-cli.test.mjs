import test from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

import { listAliases } from '../scripts/lib/session-aliases.mjs'
import { listDeletedSessions } from '../scripts/lib/session-delete.mjs'
import { getSessionIndex } from '../scripts/lib/session-indexer.mjs'
import { readAuditEntries, readAllSessionRecords, readSessionRecord, writeSessionRecord } from '../scripts/lib/session-storage.mjs'
import { createTempDataDir, createSessionRecord, disposeTempDataDir, seedSession } from './fixtures/session-test-helpers.mjs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const projectRoot = path.resolve(__dirname, '..')
const cliPath = path.join(projectRoot, 'scripts', 'session-cli.mjs')
const fixtureDir = path.join(projectRoot, 'tests', 'fixtures')

const runCli = ({ args = [], env = {}, cwd = projectRoot } = {}) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [cliPath, ...args], {
    cwd,
    env: {
      ...process.env,
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  let stdout = ''
  let stderr = ''

  child.stdout.on('data', chunk => {
    stdout += chunk.toString()
  })

  child.stderr.on('data', chunk => {
    stderr += chunk.toString()
  })

  child.on('error', reject)
  child.on('close', code => {
    resolve({ code, stdout, stderr })
  })
})

const createIndexProject = async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'session-cli-home-'))
  const tempProjectRoot = await mkdtemp(path.join(os.tmpdir(), 'session-cli-project-'))
  const normalizedProjectRoot = tempProjectRoot.replaceAll('\\', '/')
  const projectKey = Buffer.from(normalizedProjectRoot, 'utf8').toString('base64url')
  const sessionsDir = path.join(homeDir, '.claude', 'projects', projectKey, 'sessions')
  const auditDir = path.join(tempProjectRoot, '.claude-plugin', 'data', 'audit')

  await mkdir(sessionsDir, { recursive: true })
  await mkdir(auditDir, { recursive: true })

  return {
    homeDir,
    projectRoot: tempProjectRoot,
    sessionsDir,
    auditLogPath: path.join(auditDir, 'session-actions.jsonl'),
  }
}

test('records list prints active session lines from data dir', async () => {
  const dataDir = await createTempDataDir()

  try {
    await seedSession({ dataDir, session: createSessionRecord({ id: 'session-a', summary: 'alpha summary' }) })
    await seedSession({ dataDir, session: createSessionRecord({ id: 'session-b', summary: 'beta summary', pinned: true }) })

    const result = await runCli({ args: ['records', 'list', '--data-dir', dataDir] })

    assert.equal(result.code, 0)
    assert.match(result.stdout, /session-a \| agent-office \| 2026-04-15 12:00:00 \| no \| alpha summary/)
    assert.match(result.stdout, /session-b \| agent-office \| 2026-04-15 12:00:00 \| yes \| beta summary/)
    assert.equal(result.stderr, '')
  } finally {
    await disposeTempDataDir(dataDir)
  }
})

test('records list defaults data dir from current project and supports json', async () => {
  const tempProjectRoot = await mkdtemp(path.join(os.tmpdir(), 'session-cli-default-project-'))
  const dataDir = path.join(tempProjectRoot, '.claude-plugin', 'data')

  try {
    await seedSession({ dataDir, session: createSessionRecord({ id: 'session-default', summary: 'default project' }) })
    const result = await runCli({ args: ['records', 'list', '--json'], cwd: tempProjectRoot })

    assert.equal(result.code, 0)
    const payload = JSON.parse(result.stdout)
    assert.equal(payload.length, 1)
    assert.equal(payload[0].id, 'session-default')
  } finally {
    await rm(tempProjectRoot, { recursive: true, force: true })
  }
})

test('index refresh prints indexed session summary from project fixtures', async () => {
  const tempProject = await createIndexProject()

  try {
    await cp(path.join(fixtureDir, 'session-alpha.jsonl'), path.join(tempProject.sessionsDir, 'ses_alpha.jsonl'))
    await cp(path.join(fixtureDir, 'session-beta.jsonl'), path.join(tempProject.sessionsDir, 'ses_beta.jsonl'))
    await writeFile(tempProject.auditLogPath, '', 'utf8')

    const result = await runCli({ args: ['index', 'refresh', '--home-dir', tempProject.homeDir, '--project-root', tempProject.projectRoot] })

    assert.equal(result.code, 0)
    assert.match(result.stdout, /total_sessions: 2/)
    assert.match(result.stdout, /latest_session_id: ses_beta/)
    assert.equal(result.stderr, '')
  } finally {
    await rm(tempProject.homeDir, { recursive: true, force: true })
    await rm(tempProject.projectRoot, { recursive: true, force: true })
  }
})

test('index refresh defaults home and project root and supports json', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'session-cli-default-home-'))
  const tempProjectRoot = await mkdtemp(path.join(os.tmpdir(), 'session-cli-default-project-'))
  const normalizedProjectRoot = tempProjectRoot.replaceAll('\\', '/')
  const projectKey = Buffer.from(normalizedProjectRoot, 'utf8').toString('base64url')
  const sessionsDir = path.join(homeDir, '.claude', 'projects', projectKey, 'sessions')

  try {
    await mkdir(sessionsDir, { recursive: true })
    await cp(path.join(fixtureDir, 'session-alpha.jsonl'), path.join(sessionsDir, 'ses_alpha.jsonl'))
    const result = await runCli({ args: ['index', 'refresh', '--json'], cwd: tempProjectRoot, env: { HOME: homeDir, USERPROFILE: homeDir } })

    assert.equal(result.code, 0)
    const payload = JSON.parse(result.stdout)
    assert.equal(payload.sessions.length, 1)
  } finally {
    await rm(homeDir, { recursive: true, force: true })
    await rm(tempProjectRoot, { recursive: true, force: true })
  }
})

test('records delete and restore complete trash lifecycle', async () => {
  const dataDir = await createTempDataDir()

  try {
    await seedSession({ dataDir, session: createSessionRecord({ id: 'session-delete', summary: 'delete target' }) })

    const deleteResult = await runCli({ args: ['records', 'delete', '--data-dir', dataDir, '--session-id', 'session-delete', '--reason', 'cleanup'] })
    const deletedResult = await runCli({ args: ['records', 'deleted', '--data-dir', dataDir] })
    const restoreResult = await runCli({ args: ['records', 'restore', '--data-dir', dataDir, '--session-id', 'session-delete'] })
    const sessions = await readAllSessionRecords(dataDir)
    const deletedSessions = await listDeletedSessions(dataDir)
    const auditEntries = await readAuditEntries(dataDir)

    assert.equal(deleteResult.code, 0)
    assert.match(deleteResult.stdout, /Deleted session session-delete/)
    assert.equal(deletedResult.code, 0)
    assert.match(deletedResult.stdout, /session-delete \| .* \| session-memory-cli \| no \| cleanup/)
    assert.equal(restoreResult.code, 0)
    assert.match(restoreResult.stdout, /Restored session session-delete/)
    assert.deepEqual(sessions.map(session => session.id), ['session-delete'])
    assert.equal(deletedSessions.length, 0)
    assert.deepEqual(auditEntries.map(entry => entry.action), ['session.delete', 'session.restore'])
  } finally {
    await disposeTempDataDir(dataDir)
  }
})

test('records aliases commands manage alias lifecycle and json output', async () => {
  const dataDir = await createTempDataDir()

  try {
    await seedSession({ dataDir, session: createSessionRecord({ id: 'session-alias', summary: 'alias target' }) })

    const setResult = await runCli({ args: ['records', 'aliases', 'set', '--data-dir', dataDir, '--alias', 'Latest', '--session-id', 'session-alias', '--json'] })
    const listResult = await runCli({ args: ['records', 'aliases', 'list', '--data-dir', dataDir, '--json'] })
    const resolveResult = await runCli({ args: ['records', 'aliases', 'resolve', '--data-dir', dataDir, '--value', 'latest', '--json'] })
    const removeResult = await runCli({ args: ['records', 'aliases', 'remove', '--data-dir', dataDir, '--alias', 'latest', '--json'] })
    const aliases = await listAliases(dataDir)
    const auditEntries = await readAuditEntries(dataDir)

    assert.equal(JSON.parse(setResult.stdout).alias, 'latest')
    assert.equal(JSON.parse(listResult.stdout)[0].alias, 'latest')
    assert.equal(JSON.parse(resolveResult.stdout).sessionId, 'session-alias')
    assert.equal(JSON.parse(removeResult.stdout).removed, true)
    assert.equal(aliases.length, 0)
    assert.deepEqual(auditEntries.map(entry => entry.action), ['session.alias.set', 'session.alias.remove'])
  } finally {
    await disposeTempDataDir(dataDir)
  }
})

test('records pin and unpin update session and support json output', async () => {
  const dataDir = await createTempDataDir()

  try {
    await seedSession({ dataDir, session: createSessionRecord({ id: 'session-pin', summary: 'pin target' }) })

    const pinResult = await runCli({ args: ['records', 'pin', '--data-dir', dataDir, '--session-id', 'session-pin', '--json'] })
    const unpinResult = await runCli({ args: ['records', 'unpin', '--data-dir', dataDir, '--session-id', 'session-pin', '--json'] })
    const session = await readSessionRecord({ dataDir, sessionId: 'session-pin' })
    const auditEntries = await readAuditEntries(dataDir)

    assert.equal(JSON.parse(pinResult.stdout).pinned, true)
    assert.equal(JSON.parse(unpinResult.stdout).pinned, false)
    assert.equal(session.pinned, false)
    assert.deepEqual(auditEntries.map(entry => entry.action), ['session.pin.set', 'session.pin.remove'])
  } finally {
    await disposeTempDataDir(dataDir)
  }
})

test('records delete and pin can feed index audit actions', async () => {
  const dataDir = await createTempDataDir()
  const tempProject = await createIndexProject()

  try {
    await seedSession({ dataDir, session: createSessionRecord({ id: 'session-index', summary: 'index target' }) })
    await writeSessionRecord({ dataDir, session: createSessionRecord({ id: 'session-index', summary: 'index target', pinned: false }) })
    await cp(path.join(fixtureDir, 'session-alpha.jsonl'), path.join(tempProject.sessionsDir, 'session-index.jsonl'))

    const deleteResult = await runCli({ args: ['records', 'delete', '--data-dir', dataDir, '--session-id', 'session-index', '--home-dir', tempProject.homeDir, '--project-root', tempProject.projectRoot] })
    const restoreResult = await runCli({ args: ['records', 'restore', '--data-dir', dataDir, '--session-id', 'session-index', '--home-dir', tempProject.homeDir, '--project-root', tempProject.projectRoot] })
    const pinResult = await runCli({ args: ['records', 'pin', '--data-dir', dataDir, '--session-id', 'session-index', '--home-dir', tempProject.homeDir, '--project-root', tempProject.projectRoot] })
    const payload = await getSessionIndex({ homeDir: tempProject.homeDir, projectRoot: tempProject.projectRoot, refresh: true })
    const indexedSession = payload.sessions.find(session => session.sessionId === 'ses_alpha')

    assert.equal(deleteResult.code, 0)
    assert.equal(restoreResult.code, 0)
    assert.equal(pinResult.code, 0)
    assert.match(pinResult.stdout, /Pinned session session-index/)
    assert.equal(payload.errors.length, 0)
    assert.equal(indexedSession?.isDeleted, false)
    assert.equal(indexedSession?.isPinned, false)
  } finally {
    await disposeTempDataDir(dataDir)
    await rm(tempProject.homeDir, { recursive: true, force: true })
    await rm(tempProject.projectRoot, { recursive: true, force: true })
  }
})
