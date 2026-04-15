import test from 'node:test'
import assert from 'node:assert/strict'

import { createPinAuditEntry, listAliases, pinSession, removeAlias, resolveSessionId, setAlias, unpinSession } from '../scripts/lib/session-aliases.mjs'
import { deleteSession, gcDeletedSessions, listDeletedSessions, restoreSession } from '../scripts/lib/session-delete.mjs'
import {
  formatAliasTable,
  formatAuditTable,
  formatDeleteResult,
  formatDeletedSessionLine,
  formatGcResult,
  formatRestoreResult,
  formatSessionLine,
} from '../scripts/lib/output-formatters.mjs'
import { formatSessionSummary, summarizeSessions } from '../scripts/lib/session-summary.mjs'
import { readAllSessionRecords, readAuditEntries, readSessionRecord } from '../scripts/lib/session-storage.mjs'
import { createSessionRecord, createTempDataDir, disposeTempDataDir, seedSession } from './fixtures/session-test-helpers.mjs'

test('deleteSession moves session to trash and writes audit log', async () => {
  const dataDir = await createTempDataDir()

  try {
    await seedSession({
      dataDir,
      session: createSessionRecord({ id: 'session-delete', summary: 'delete me' }),
    })

    const result = await deleteSession({
      dataDir,
      sessionId: 'session-delete',
      actor: 'tester',
      reason: 'cleanup',
      deletedAt: '2026-04-15T12:30:00.000Z',
    })

    const activeSession = await readSessionRecord({ dataDir, sessionId: 'session-delete' })
    const deletedSessions = await listDeletedSessions(dataDir)
    const auditEntries = await readAuditEntries(dataDir)

    assert.equal(activeSession, null)
    assert.equal(deletedSessions.length, 1)
    assert.equal(deletedSessions[0].sessionId, 'session-delete')
    assert.equal(deletedSessions[0].reason, 'cleanup')
    assert.equal(auditEntries.length, 1)
    assert.equal(auditEntries[0].action, 'session.delete')
    assert.equal(auditEntries[0].details.reason, 'cleanup')
    assert.match(formatDeleteResult(result), /session-delete/)
  } finally {
    await disposeTempDataDir(dataDir)
  }
})

test('deleteSession blocks pinned session unless forced', async () => {
  const dataDir = await createTempDataDir()

  try {
    await seedSession({
      dataDir,
      session: createSessionRecord({ id: 'session-pinned', pinned: true }),
    })

    await assert.rejects(
      () => deleteSession({ dataDir, sessionId: 'session-pinned' }),
      /Pinned session cannot be deleted/
    )

    const result = await deleteSession({
      dataDir,
      sessionId: 'session-pinned',
      force: true,
      actor: 'tester',
      deletedAt: '2026-04-15T13:00:00.000Z',
    })

    assert.equal(result.session.pinned, true)
    assert.equal((await listDeletedSessions(dataDir)).length, 1)
  } finally {
    await disposeTempDataDir(dataDir)
  }
})

test('restoreSession puts deleted session back into active storage', async () => {
  const dataDir = await createTempDataDir()

  try {
    await seedSession({
      dataDir,
      session: createSessionRecord({ id: 'session-restore', summary: 'restore me' }),
    })

    await deleteSession({
      dataDir,
      sessionId: 'session-restore',
      deletedAt: '2026-04-15T13:10:00.000Z',
    })

    const result = await restoreSession({
      dataDir,
      sessionId: 'session-restore',
      actor: 'tester',
      restoredAt: '2026-04-15T13:20:00.000Z',
    })

    const restoredSession = await readSessionRecord({ dataDir, sessionId: 'session-restore' })
    const deletedSessions = await listDeletedSessions(dataDir)
    const auditEntries = await readAuditEntries(dataDir)

    assert.equal(restoredSession.id, 'session-restore')
    assert.equal(restoredSession.summary, 'restore me')
    assert.equal(restoredSession.deletedAt, undefined)
    assert.equal(deletedSessions.length, 0)
    assert.equal(auditEntries.at(-1).action, 'session.restore')
    assert.match(formatRestoreResult(result), /session-restore/)
  } finally {
    await disposeTempDataDir(dataDir)
  }
})

test('gcDeletedSessions removes only entries older than threshold', async () => {
  const dataDir = await createTempDataDir()

  try {
    await seedSession({ dataDir, session: createSessionRecord({ id: 'session-old' }) })
    await seedSession({ dataDir, session: createSessionRecord({ id: 'session-new', startedAt: '2026-04-15T12:05:00.000Z' }) })

    await deleteSession({ dataDir, sessionId: 'session-old', deletedAt: '2026-04-10T00:00:00.000Z' })
    await deleteSession({ dataDir, sessionId: 'session-new', deletedAt: '2026-04-15T00:00:00.000Z' })

    const result = await gcDeletedSessions({
      dataDir,
      actor: 'tester',
      olderThan: '2026-04-12T00:00:00.000Z',
      now: '2026-04-15T14:00:00.000Z',
    })

    const deletedSessions = await listDeletedSessions(dataDir)
    assert.equal(result.deletedCount, 1)
    assert.deepEqual(result.deletedSessionIds, ['session-old'])
    assert.equal(deletedSessions.length, 1)
    assert.equal(deletedSessions[0].sessionId, 'session-new')
    assert.equal(formatGcResult(result), 'Removed 1 deleted sessions')
  } finally {
    await disposeTempDataDir(dataDir)
  }
})

test('alias APIs normalize, resolve and remove aliases with audit log', async () => {
  const dataDir = await createTempDataDir()

  try {
    const setResult = await setAlias({
      dataDir,
      alias: ' Latest ',
      sessionId: 'session-a',
      actor: 'tester',
      createdAt: '2026-04-15T14:10:00.000Z',
    })
    const resolved = await resolveSessionId({ dataDir, value: 'latest' })
    const removed = await removeAlias({
      dataDir,
      alias: 'LATEST',
      actor: 'tester',
      removedAt: '2026-04-15T14:11:00.000Z',
    })
    const auditEntries = await readAuditEntries(dataDir)

    assert.equal(setResult.alias, 'latest')
    assert.equal(resolved, 'session-a')
    assert.equal(removed.removed, true)
    assert.equal((await listAliases(dataDir)).length, 0)
    assert.equal(auditEntries[0].action, 'session.alias.set')
    assert.equal(auditEntries[1].action, 'session.alias.remove')
    assert.match(formatAliasTable(setResult.aliases), /latest \| session-a/)
  } finally {
    await disposeTempDataDir(dataDir)
  }
})

test('pin helpers update session shape and write audit entries', async () => {
  const dataDir = await createTempDataDir()

  try {
    const session = createSessionRecord({ id: 'session-pin' })
    const pinnedSession = await pinSession({
      session,
      actor: 'tester',
      pinnedAt: '2026-04-15T14:20:00.000Z',
    })
    const unpinnedSession = await unpinSession(pinnedSession)
    await createPinAuditEntry({
      dataDir,
      sessionId: 'session-pin',
      actor: 'tester',
      pinned: true,
      occurredAt: '2026-04-15T14:20:00.000Z',
    })
    await createPinAuditEntry({
      dataDir,
      sessionId: 'session-pin',
      actor: 'tester',
      pinned: false,
      occurredAt: '2026-04-15T14:21:00.000Z',
    })

    const auditEntries = await readAuditEntries(dataDir)
    assert.equal(pinnedSession.pinned, true)
    assert.equal(pinnedSession.pinnedBy, 'tester')
    assert.equal(unpinnedSession.pinned, false)
    assert.equal(unpinnedSession.pinnedAt, undefined)
    assert.equal(auditEntries[0].action, 'session.pin.set')
    assert.equal(auditEntries[1].action, 'session.pin.remove')
  } finally {
    await disposeTempDataDir(dataDir)
  }
})

test('summary and formatter helpers generate readable output', async () => {
  const sessions = [
    createSessionRecord({ id: 'session-1', projectName: 'alpha', pinned: true, startedAt: '2026-04-15T09:00:00.000Z', summary: 'first' }),
    createSessionRecord({ id: 'session-2', projectName: 'alpha', startedAt: '2026-04-15T10:00:00.000Z', summary: 'second' }),
    createSessionRecord({ id: 'session-3', projectName: 'beta', startedAt: '2026-04-15T11:00:00.000Z', summary: 'third' }),
  ]
  const deletedSessions = [{ sessionId: 'session-x', deletedAt: '2026-04-15T08:00:00.000Z', deletedBy: 'tester', reason: 'cleanup', pinned: false }]
  const aliases = [{ alias: 'latest', sessionId: 'session-3', createdAt: '2026-04-15T11:01:00.000Z' }]
  const summary = summarizeSessions({ sessions, deletedSessions, aliases })
  const summaryText = formatSessionSummary(summary)
  const auditText = formatAuditTable([
    {
      occurredAt: '2026-04-15T15:00:00.000Z',
      action: 'session.delete',
      sessionId: 'session-1',
      actor: 'tester',
      details: { reason: 'cleanup' },
    },
  ])

  assert.equal(summary.totalSessions, 3)
  assert.equal(summary.pinnedSessions, 1)
  assert.equal(summary.deletedSessions, 1)
  assert.equal(summary.aliasCount, 1)
  assert.equal(summary.latestSessionId, 'session-3')
  assert.deepEqual(summary.topProjects, [
    { projectName: 'alpha', count: 2 },
    { projectName: 'beta', count: 1 },
  ])
  assert.match(summaryText, /total_sessions: 3/)
  assert.match(summaryText, /- alpha: 2/)
  assert.equal(formatSessionLine(sessions[0]), 'session-1 | alpha | 2026-04-15 09:00:00 | yes | first')
  assert.equal(formatDeletedSessionLine(deletedSessions[0]), 'session-x | 2026-04-15 08:00:00 | tester | no | cleanup')
  assert.match(auditText, /session.delete/)
})

test('readAllSessionRecords returns active sessions only after restore flow', async () => {
  const dataDir = await createTempDataDir()

  try {
    await seedSession({ dataDir, session: createSessionRecord({ id: 'session-a' }) })
    await seedSession({ dataDir, session: createSessionRecord({ id: 'session-b' }) })

    await deleteSession({ dataDir, sessionId: 'session-b', deletedAt: '2026-04-15T16:00:00.000Z' })
    assert.deepEqual((await readAllSessionRecords(dataDir)).map(session => session.id), ['session-a'])

    await restoreSession({ dataDir, sessionId: 'session-b', restoredAt: '2026-04-15T16:05:00.000Z' })
    assert.deepEqual((await readAllSessionRecords(dataDir)).map(session => session.id).sort(), ['session-a', 'session-b'])
  } finally {
    await disposeTempDataDir(dataDir)
  }
})
