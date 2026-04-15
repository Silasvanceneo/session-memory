import path from 'node:path'

const isPlainObject = value => Object.prototype.toString.call(value) === '[object Object]'
const isNonEmptyString = value => typeof value === 'string' && value.trim().length > 0
const sessionIdPattern = /^[a-z0-9][a-z0-9._-]*$/i

const ensureNonEmptyString = (value, fieldName) => {
  if (isNonEmptyString(value) === false) throw new TypeError(`${fieldName} 必须是非空字符串`)
  return value.trim()
}

const ensureAbsolutePath = (value, fieldName) => {
  const absolutePath = ensureNonEmptyString(value, fieldName)
  if (path.isAbsolute(absolutePath) === false) throw new TypeError(`${fieldName} 必须是绝对路径`)
  return path.resolve(absolutePath)
}

const ensureArray = (value, fieldName) => {
  if (Array.isArray(value) === false) throw new TypeError(`${fieldName} 必须是数组`)
  return value
}

const ensurePlainObject = (value, fieldName) => {
  if (isPlainObject(value) === false) throw new TypeError(`${fieldName} 必须是对象`)
  return value
}

const ensureBoolean = (value, fieldName) => {
  if (typeof value !== 'boolean') throw new TypeError(`${fieldName} 必须是布尔值`)
  return value
}

const ensureInteger = (value, fieldName) => {
  if (Number.isInteger(value) === false) throw new TypeError(`${fieldName} 必须是整数`)
  return value
}

const ensureOptionalInteger = (value, fieldName) => {
  if (value == null) return null
  return ensureInteger(value, fieldName)
}

const ensureIsoDateString = (value, fieldName) => {
  const dateText = ensureNonEmptyString(value, fieldName)
  const timestamp = Date.parse(dateText)
  if (Number.isNaN(timestamp)) throw new TypeError(`${fieldName} 必须是可解析的时间字符串`)
  return new Date(timestamp).toISOString()
}

const ensureOptionalIsoDateString = (value, fieldName) => {
  if (value == null) return null
  return ensureIsoDateString(value, fieldName)
}

const ensureSessionId = (value, fieldName = 'sessionId') => {
  const sessionId = ensureNonEmptyString(value, fieldName)
  if (sessionIdPattern.test(sessionId) === false) throw new TypeError(`${fieldName} 格式不合法`)
  return sessionId
}

const normalizeStringArray = (value, fieldName) => ensureArray(value, fieldName).map((item, index) => ensureNonEmptyString(item, `${fieldName}[${index}]`))

const ensureActionRecord = value => {
  const action = ensurePlainObject(value, 'actionRecord')
  return {
    type: ensureNonEmptyString(action.type, 'actionRecord.type'),
    sessionId: ensureSessionId(action.sessionId, 'actionRecord.sessionId'),
    at: ensureIsoDateString(action.at, 'actionRecord.at'),
    reason: action.reason == null ? null : ensureNonEmptyString(action.reason, 'actionRecord.reason'),
  }
}

const ensureSessionSummary = value => {
  const summary = ensurePlainObject(value, 'sessionSummary')

  return {
    sessionId: ensureSessionId(summary.sessionId),
    sourcePath: summary.sourcePath == null ? null : ensureAbsolutePath(summary.sourcePath, 'sessionSummary.sourcePath'),
    projectKey: summary.projectKey == null ? null : ensureNonEmptyString(summary.projectKey, 'sessionSummary.projectKey'),
    projectPath: summary.projectPath == null ? null : ensureAbsolutePath(summary.projectPath, 'sessionSummary.projectPath'),
    startedAt: ensureOptionalIsoDateString(summary.startedAt, 'sessionSummary.startedAt'),
    updatedAt: ensureOptionalIsoDateString(summary.updatedAt, 'sessionSummary.updatedAt'),
    endedAt: ensureOptionalIsoDateString(summary.endedAt, 'sessionSummary.endedAt'),
    status: summary.status == null ? null : ensureNonEmptyString(summary.status, 'sessionSummary.status'),
    title: summary.title == null ? null : ensureNonEmptyString(summary.title, 'sessionSummary.title'),
    preview: summary.preview == null ? null : ensureNonEmptyString(summary.preview, 'sessionSummary.preview'),
    userMessageCount: ensureOptionalInteger(summary.userMessageCount, 'sessionSummary.userMessageCount'),
    assistantMessageCount: ensureOptionalInteger(summary.assistantMessageCount, 'sessionSummary.assistantMessageCount'),
    toolUseCount: ensureOptionalInteger(summary.toolUseCount, 'sessionSummary.toolUseCount'),
    toolResultCount: ensureOptionalInteger(summary.toolResultCount, 'sessionSummary.toolResultCount'),
    toolNames: summary.toolNames == null ? [] : normalizeStringArray(summary.toolNames, 'sessionSummary.toolNames'),
    relatedSessionIds: summary.relatedSessionIds == null ? [] : normalizeStringArray(summary.relatedSessionIds, 'sessionSummary.relatedSessionIds'),
    isDeleted: summary.isDeleted == null ? false : ensureBoolean(summary.isDeleted, 'sessionSummary.isDeleted'),
    deletedAt: ensureOptionalIsoDateString(summary.deletedAt, 'sessionSummary.deletedAt'),
    deletedReason: summary.deletedReason == null ? null : ensureNonEmptyString(summary.deletedReason, 'sessionSummary.deletedReason'),
    isPinned: summary.isPinned == null ? false : ensureBoolean(summary.isPinned, 'sessionSummary.isPinned'),
    pinnedAt: ensureOptionalIsoDateString(summary.pinnedAt, 'sessionSummary.pinnedAt'),
    lastActionAt: ensureOptionalIsoDateString(summary.lastActionAt, 'sessionSummary.lastActionAt'),
  }
}

const ensureProjectSummary = value => {
  const summary = ensurePlainObject(value, 'projectSummary')

  return {
    projectKey: ensureNonEmptyString(summary.projectKey, 'projectSummary.projectKey'),
    projectPath: ensureAbsolutePath(summary.projectPath, 'projectSummary.projectPath'),
    sessionCount: ensureInteger(summary.sessionCount, 'projectSummary.sessionCount'),
    activeSessionCount: ensureInteger(summary.activeSessionCount, 'projectSummary.activeSessionCount'),
    deletedSessionCount: ensureInteger(summary.deletedSessionCount, 'projectSummary.deletedSessionCount'),
    lastActivityAt: ensureOptionalIsoDateString(summary.lastActivityAt, 'projectSummary.lastActivityAt'),
    sessionIds: normalizeStringArray(summary.sessionIds, 'projectSummary.sessionIds'),
  }
}

const ensureCachePayload = value => {
  const payload = ensurePlainObject(value, 'cachePayload')
  const sessions = ensureArray(payload.sessions, 'cachePayload.sessions').map(ensureSessionSummary)
  const projects = ensureArray(payload.projects, 'cachePayload.projects').map(ensureProjectSummary)
  const errors = ensureArray(payload.errors, 'cachePayload.errors').map((error, index) => ensurePlainObject(error, `cachePayload.errors[${index}]`))

  return {
    generatedAt: ensureIsoDateString(payload.generatedAt, 'cachePayload.generatedAt'),
    sessions,
    projects,
    errors,
  }
}

export {
  ensureAbsolutePath,
  ensureActionRecord,
  ensureArray,
  ensureBoolean,
  ensureCachePayload,
  ensureInteger,
  ensureIsoDateString,
  ensureNonEmptyString,
  ensureOptionalInteger,
  ensureOptionalIsoDateString,
  ensurePlainObject,
  ensureProjectSummary,
  ensureSessionId,
  ensureSessionSummary,
  isNonEmptyString,
  isPlainObject,
}
