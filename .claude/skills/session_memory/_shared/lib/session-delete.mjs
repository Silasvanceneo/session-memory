import path from 'node:path'

import {
  appendAuditEntry,
  ensurePluginDataDirs,
  listJsonFiles,
  moveSessionToTrash,
  moveTrashToSession,
  readJsonFile,
  readSessionRecord,
  removeFile,
  writeJsonFile,
} from './session-storage.mjs'

const deleteActor = 'session-memory-plugin'
const deleteAction = 'session.delete'
const restoreAction = 'session.restore'
const gcAction = 'session.gc'

const getPinnedFlag = session => session?.pinned === true || session?.pin?.enabled === true
const createMissingSessionError = sessionId => new Error(`Session not found: ${sessionId}`)
const createPinnedSessionError = sessionId => new Error(`Pinned session cannot be deleted: ${sessionId}`)
const parseTrashName = filePath => path.basename(filePath, '.json').split('--')[0]
const byDeletedAtDesc = (left, right) => `${right.deletedAt ?? ''}`.localeCompare(`${left.deletedAt ?? ''}`)

export const deleteSession = async ({ dataDir, sessionId, reason = null, actor = deleteActor, force = false, deletedAt = new Date().toISOString() }) => {
  await ensurePluginDataDirs(dataDir)
  const session = await readSessionRecord({ dataDir, sessionId })

  if (!session) {
    throw createMissingSessionError(sessionId)
  }

  if (!force && getPinnedFlag(session)) {
    throw createPinnedSessionError(sessionId)
  }

  const deletedSession = {
    ...session,
    deletedAt,
    deletedBy: actor,
    deleteReason: reason,
    originalSessionId: session.id,
  }

  await writeJsonFile(path.join(dataDir, 'sessions', `${sessionId}.json`), deletedSession)
  const trashFilePath = await moveSessionToTrash({ dataDir, sessionId, deletedAt })
  const auditEntry = await appendAuditEntry({
    dataDir,
    action: deleteAction,
    actor,
    sessionId,
    occurredAt: deletedAt,
    details: {
      reason,
      force,
      trashFilePath,
      pinned: getPinnedFlag(session),
    },
  })

  return {
    sessionId,
    trashFilePath,
    deletedAt,
    auditEntry,
    session: deletedSession,
  }
}

export const listDeletedSessions = async dataDir => {
  const { trashDir } = await ensurePluginDataDirs(dataDir)
  const trashFilePaths = await listJsonFiles(trashDir)
  const deletedSessions = await Promise.all(trashFilePaths.map(async filePath => ({
    filePath,
    session: await readJsonFile(filePath, null),
  })))

  return deletedSessions
    .filter(entry => entry.session !== null)
    .map(entry => ({
      sessionId: entry.session.originalSessionId ?? entry.session.id ?? parseTrashName(entry.filePath),
      deletedAt: entry.session.deletedAt ?? null,
      deletedBy: entry.session.deletedBy ?? null,
      reason: entry.session.deleteReason ?? null,
      pinned: getPinnedFlag(entry.session),
      filePath: entry.filePath,
      session: entry.session,
    }))
    .sort(byDeletedAtDesc)
}

export const restoreSession = async ({ dataDir, sessionId, actor = deleteActor, restoredAt = new Date().toISOString() }) => {
  const deletedSessions = await listDeletedSessions(dataDir)
  const deletedSession = deletedSessions.find(entry => entry.sessionId === sessionId)

  if (!deletedSession) {
    throw createMissingSessionError(sessionId)
  }

  const restoredSession = {
    ...deletedSession.session,
    id: sessionId,
  }

  delete restoredSession.deletedAt
  delete restoredSession.deletedBy
  delete restoredSession.deleteReason
  delete restoredSession.originalSessionId

  await writeJsonFile(deletedSession.filePath, restoredSession)
  const restoredFilePath = await moveTrashToSession({ dataDir, trashFilePath: deletedSession.filePath, sessionId })
  const auditEntry = await appendAuditEntry({
    dataDir,
    action: restoreAction,
    actor,
    sessionId,
    occurredAt: restoredAt,
    details: {
      restoredFilePath,
      sourceTrashFilePath: deletedSession.filePath,
    },
  })

  return {
    sessionId,
    restoredAt,
    restoredFilePath,
    auditEntry,
    session: restoredSession,
  }
}

export const gcDeletedSessions = async ({ dataDir, actor = deleteActor, olderThan = null, now = new Date().toISOString() }) => {
  const deletedSessions = await listDeletedSessions(dataDir)
  const expiredSessions = olderThan === null
    ? deletedSessions
    : deletedSessions.filter(entry => `${entry.deletedAt ?? ''}` < olderThan)

  await Promise.all(expiredSessions.map(entry => removeFile(entry.filePath)))
  const auditEntry = await appendAuditEntry({
    dataDir,
    action: gcAction,
    actor,
    occurredAt: now,
    details: {
      olderThan,
      deletedCount: expiredSessions.length,
      sessionIds: expiredSessions.map(entry => entry.sessionId),
    },
  })

  return {
    deletedCount: expiredSessions.length,
    deletedSessionIds: expiredSessions.map(entry => entry.sessionId),
    auditEntry,
  }
}
