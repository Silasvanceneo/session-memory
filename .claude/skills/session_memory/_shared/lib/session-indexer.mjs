import path from 'node:path'
import { readdir } from 'node:fs/promises'

import { readCacheStore, writeCacheStore } from './cache-store.mjs'
import { getPluginPaths, ensurePluginDataDirs } from './fs-paths.mjs'
import { readJsonlFile } from './jsonl.mjs'
import { parseSessionFile } from './session-parser.mjs'
import { createProjectSummaries, sortSessionsByActivity } from './session-projects.mjs'
import { ensureActionRecord, ensureSessionId, ensureSessionSummary } from './validation.mjs'

const listSessionFiles = async sessionsDir => {
  try {
    const entries = await readdir(sessionsDir, { withFileTypes: true })
    return entries
      .filter(entry => entry.isFile() && entry.name.endsWith('.jsonl'))
      .map(entry => path.join(sessionsDir, entry.name))
      .sort((left, right) => left.localeCompare(right))
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

const parseAuditActions = async auditLogPath => {
  const records = await readJsonlFile(auditLogPath, { missingOk: true })
  const actions = []
  const errors = []

  for (const record of records) {
    try {
      actions.push(ensureActionRecord(record))
    } catch (error) {
      errors.push({
        type: 'invalid_audit_record',
        message: error.message,
        record,
      })
    }
  }

  actions.sort((left, right) => Date.parse(left.at) - Date.parse(right.at))
  return { actions, errors }
}

const applyActionToSession = (session, action) => {
  const nextSession = { ...session }
  nextSession.lastActionAt = action.at

  if (action.type === 'session.delete' || action.type === 'delete') {
    nextSession.isDeleted = true
    nextSession.deletedAt = action.at
    nextSession.deletedReason = action.reason
  }

  if (action.type === 'session.restore' || action.type === 'restore') {
    nextSession.isDeleted = false
    nextSession.deletedAt = null
    nextSession.deletedReason = null
  }

  if (action.type === 'session.pin' || action.type === 'pin') {
    nextSession.isPinned = true
    nextSession.pinnedAt = action.at
  }

  if (action.type === 'session.unpin' || action.type === 'unpin') {
    nextSession.isPinned = false
    nextSession.pinnedAt = null
  }

  return ensureSessionSummary(nextSession)
}

const applyActionsToSessions = (sessions, actions) => {
  const sessionMap = new Map(sessions.map(session => [session.sessionId, ensureSessionSummary(session)]))

  for (const action of actions) {
    const currentSession = sessionMap.get(action.sessionId)
    if (currentSession == null) continue
    sessionMap.set(action.sessionId, applyActionToSession(currentSession, action))
  }

  return sortSessionsByActivity([...sessionMap.values()])
}

const buildSessionIndexPayload = async options => {
  const paths = getPluginPaths(options)
  const sessionFilePaths = await listSessionFiles(paths.sessionsDir)
  const parsedSessions = []
  const errors = []

  for (const sessionFilePath of sessionFilePaths) {
    try {
      parsedSessions.push(await parseSessionFile(sessionFilePath, {
        projectKey: paths.projectKey,
        projectPath: paths.projectRoot,
      }))
    } catch (error) {
      errors.push({
        type: 'invalid_session_file',
        filePath: sessionFilePath,
        message: error.message,
      })
    }
  }

  const { actions, errors: actionErrors } = await parseAuditActions(paths.sessionAuditLogPath)
  const sessions = applyActionsToSessions(parsedSessions, actions)
  const projects = createProjectSummaries(sessions)

  return {
    generatedAt: new Date().toISOString(),
    sessions,
    projects,
    errors: [...errors, ...actionErrors],
  }
}

const refreshSessionIndex = async options => {
  const paths = await ensurePluginDataDirs(options)
  const payload = await buildSessionIndexPayload(options)
  await writeCacheStore(paths.sessionIndexCachePath, payload)
  return payload
}

const readSessionIndex = async options => {
  const paths = getPluginPaths(options)
  return readCacheStore(paths.sessionIndexCachePath)
}

const getSessionIndex = async options => {
  const refresh = options?.refresh === true
  if (refresh === true) return refreshSessionIndex(options)

  const paths = getPluginPaths(options)
  const cachePayload = await readCacheStore(paths.sessionIndexCachePath)
  if (cachePayload.sessions.length > 0 || cachePayload.projects.length > 0 || cachePayload.errors.length > 0) return cachePayload
  return refreshSessionIndex(options)
}

const findSessionById = async (sessionId, options) => {
  const normalizedSessionId = ensureSessionId(sessionId)
  const payload = await getSessionIndex(options)
  return payload.sessions.find(session => session.sessionId === normalizedSessionId) ?? null
}

export {
  applyActionToSession,
  applyActionsToSessions,
  buildSessionIndexPayload,
  findSessionById,
  getSessionIndex,
  listSessionFiles,
  parseAuditActions,
  readSessionIndex,
  refreshSessionIndex,
}
