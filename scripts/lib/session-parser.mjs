import path from 'node:path'

import { readJsonlFile } from './jsonl.mjs'
import { ensurePlainObject, ensureSessionSummary } from './validation.mjs'

const timestampFields = ['timestamp', 'createdAt', 'updatedAt', 'startedAt', 'endedAt', 'at']
const sessionIdFields = ['sessionId', 'session_id']
const projectPathFields = ['projectPath', 'project', 'cwd', 'worktreePath']
const toolNameFields = ['toolName', 'tool_name', 'name']

const getNestedValue = (value, pathSegments) => {
  let currentValue = value
  for (const pathSegment of pathSegments) {
    if (currentValue == null) return null
    if (typeof currentValue !== 'object') return null
    currentValue = currentValue[pathSegment]
  }
  return currentValue == null ? null : currentValue
}

const getFirstString = (record, fieldPaths) => {
  for (const fieldPath of fieldPaths) {
    const value = getNestedValue(record, fieldPath.split('.'))
    if (typeof value === 'string' && value.trim().length > 0) return value.trim()
  }
  return null
}

const getFirstTimestamp = record => {
  const timestamp = getFirstString(record, [
    'timestamp',
    'createdAt',
    'updatedAt',
    'startedAt',
    'endedAt',
    'at',
    'meta.timestamp',
    'meta.createdAt',
    'meta.updatedAt',
  ])
  if (timestamp == null) return null
  const parsedValue = Date.parse(timestamp)
  if (Number.isNaN(parsedValue)) return null
  return new Date(parsedValue).toISOString()
}

const extractTextFromContent = content => {
  if (typeof content === 'string') return content.trim()
  if (Array.isArray(content)) {
    const chunks = content
      .map(item => extractTextFromContent(item))
      .filter(item => item != null && item.length > 0)
    if (chunks.length === 0) return null
    return chunks.join(' ')
  }
  if (content == null) return null
  if (typeof content !== 'object') return null

  if (typeof content.text === 'string' && content.text.trim().length > 0) return content.text.trim()
  if (typeof content.content === 'string' && content.content.trim().length > 0) return content.content.trim()
  if (Array.isArray(content.content)) return extractTextFromContent(content.content)
  return null
}

const summarizeRecords = records => {
  let sessionId = null
  let projectPath = null
  let startedAt = null
  let updatedAt = null
  let endedAt = null
  let status = null
  let title = null
  let preview = null
  let userMessageCount = 0
  let assistantMessageCount = 0
  let toolUseCount = 0
  let toolResultCount = 0
  const toolNames = new Set()
  const relatedSessionIds = new Set()

  for (const record of records) {
    const normalizedRecord = ensurePlainObject(record, 'sessionRecord')

    if (sessionId == null) sessionId = getFirstString(normalizedRecord, sessionIdFields.concat(['meta.sessionId', 'session.id']))
    if (projectPath == null) projectPath = getFirstString(normalizedRecord, projectPathFields.concat(['meta.projectPath', 'meta.cwd', 'context.cwd']))

    const recordTimestamp = getFirstTimestamp(normalizedRecord)
    if (recordTimestamp != null && startedAt == null) startedAt = recordTimestamp
    if (recordTimestamp != null) updatedAt = recordTimestamp

    const recordType = getFirstString(normalizedRecord, ['type', 'event.type'])
    const role = getFirstString(normalizedRecord, ['role', 'message.role'])
    const content = extractTextFromContent(normalizedRecord.content)

    if (role === 'user' || recordType === 'user') {
      userMessageCount += 1
      if (title == null && content != null) title = content.slice(0, 80)
      if (preview == null && content != null) preview = content.slice(0, 120)
    }

    if (role === 'assistant' || recordType === 'assistant') assistantMessageCount += 1

    if (recordType === 'tool_use') {
      toolUseCount += 1
      const toolName = getFirstString(normalizedRecord, toolNameFields.concat(['tool.name']))
      if (toolName != null) toolNames.add(toolName)
    }

    if (recordType === 'tool_result') {
      toolResultCount += 1
      const relatedSessionId = getFirstString(normalizedRecord, ['sessionId', 'tool_input.sessionId', 'tool_output.sessionId'])
      if (relatedSessionId != null) relatedSessionIds.add(relatedSessionId)
    }

    if (recordType === 'session_end' || recordType === 'session_completed') {
      status = 'completed'
      if (recordTimestamp != null) endedAt = recordTimestamp
    }

    if (recordType === 'session_error' || recordType === 'error') {
      status = 'error'
      if (recordTimestamp != null) endedAt = recordTimestamp
    }
  }

  if (status == null) {
    if (endedAt != null) status = 'completed'
    else status = 'active'
  }

  return {
    sessionId,
    projectPath,
    startedAt,
    updatedAt,
    endedAt,
    status,
    title,
    preview,
    userMessageCount,
    assistantMessageCount,
    toolUseCount,
    toolResultCount,
    toolNames: [...toolNames],
    relatedSessionIds: [...relatedSessionIds],
  }
}

const fallbackSessionIdFromPath = filePath => path.basename(filePath).replace(/\.jsonl$/i, '')

const parseSessionFile = async (filePath, metadata = {}) => {
  const sourcePath = path.resolve(filePath)
  const records = await readJsonlFile(sourcePath)
  const summary = summarizeRecords(records)
  const summarySessionId = summary.sessionId == null ? fallbackSessionIdFromPath(sourcePath) : summary.sessionId

  return ensureSessionSummary({
    sessionId: summarySessionId,
    sourcePath,
    projectKey: metadata.projectKey == null ? null : metadata.projectKey,
    projectPath: metadata.projectPath == null ? summary.projectPath : metadata.projectPath,
    startedAt: summary.startedAt,
    updatedAt: summary.updatedAt,
    endedAt: summary.endedAt,
    status: summary.status,
    title: summary.title,
    preview: summary.preview,
    userMessageCount: summary.userMessageCount,
    assistantMessageCount: summary.assistantMessageCount,
    toolUseCount: summary.toolUseCount,
    toolResultCount: summary.toolResultCount,
    toolNames: summary.toolNames,
    relatedSessionIds: summary.relatedSessionIds,
  })
}

export {
  extractTextFromContent,
  parseSessionFile,
  summarizeRecords,
  timestampFields,
}
