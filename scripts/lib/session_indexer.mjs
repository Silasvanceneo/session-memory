import { existsSync, readdirSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { readJsonFile, readJsonLines, writeJsonFile } from './jsonl.mjs'
import { getClaudePaths } from './fs_paths.mjs'
import { get_project_match_score, normalize_project_path } from './session_projects.mjs'

const normalize_text = value => String(value ?? '').replace(/\s+/g, ' ').trim()
const normalize_session_id = value => String(value ?? '').trim()
const short_id_from_text = value => normalize_session_id(value).replace(/^ses_/, '').replace(/\.jsonl$/i, '').slice(0, 12)
const parse_time = value => {
  if (!value) return 0
  const epoch = typeof value === 'number' ? value : Date.parse(String(value))
  return Number.isFinite(epoch) ? epoch : 0
}

const build_history_groups = historyRecords => {
  const groups = new Map()

  for (const record of historyRecords) {
    const sessionId = normalize_session_id(record.sessionId)
    if (!sessionId) continue

    const currentGroup = groups.get(sessionId) ?? {
      id: sessionId,
      shortId: short_id_from_text(sessionId),
      source: 'history',
      projectPath: String(record.project ?? '').trim(),
      prompts: [],
      firstPromptAt: 0,
      lastPromptAt: 0,
    }

    const promptText = normalize_text(record.display)
    const promptAt = parse_time(record.timestamp)
    if (promptText) currentGroup.prompts.push({ text: promptText, timestamp: promptAt })
    if (!currentGroup.firstPromptAt || promptAt < currentGroup.firstPromptAt) currentGroup.firstPromptAt = promptAt
    if (promptAt > currentGroup.lastPromptAt) currentGroup.lastPromptAt = promptAt
    if (!currentGroup.projectPath && record.project) currentGroup.projectPath = String(record.project)
    groups.set(sessionId, currentGroup)
  }

  return groups
}

const build_active_session_map = sessionMetaRecords => {
  const sessions = new Map()

  for (const record of sessionMetaRecords) {
    const sessionId = normalize_session_id(record.sessionId)
    if (!sessionId) continue
    sessions.set(sessionId, {
      sessionId,
      cwd: String(record.cwd ?? '').trim(),
      startedAt: Number(record.startedAt ?? 0),
      pid: Number(record.pid ?? 0),
    })
  }

  return sessions
}

const build_transcript_outline = records => {
  let firstTimestamp = 0
  let lastTimestamp = 0
  let userMessageCount = 0
  let toolUseCount = 0
  let toolResultCount = 0
  const prompts = []
  const toolNames = new Set()
  const relatedSessionIds = new Set()

  for (const record of records) {
    const currentTime = parse_time(record.timestamp)
    if (!firstTimestamp || currentTime < firstTimestamp) firstTimestamp = currentTime
    if (currentTime > lastTimestamp) lastTimestamp = currentTime

    if (record.type === 'user') {
      userMessageCount += 1
      const promptText = normalize_text(record.content)
      if (promptText) prompts.push({ text: promptText, timestamp: currentTime })
    }

    if (record.type === 'tool_use') {
      toolUseCount += 1
      if (record.tool_name) toolNames.add(String(record.tool_name))
    }

    if (record.type === 'tool_result') {
      toolResultCount += 1
      const relatedId = normalize_session_id(record.tool_output?.sessionId ?? record.sessionId)
      if (relatedId) relatedSessionIds.add(relatedId)
    }
  }

  return {
    firstTimestamp,
    lastTimestamp,
    userMessageCount,
    toolUseCount,
    toolResultCount,
    prompts,
    firstUserPrompt: prompts[0]?.text ?? '',
    lastUserPrompt: prompts.at(-1)?.text ?? '',
    toolNames: [...toolNames],
    relatedSessionIds: [...relatedSessionIds],
  }
}

const get_prompt_match_score = (historyPrompt, transcriptPrompt) => {
  if (!historyPrompt || !transcriptPrompt) return 0
  if (historyPrompt === transcriptPrompt) return 4
  if (historyPrompt.includes(transcriptPrompt) || transcriptPrompt.includes(historyPrompt)) return 2
  return 0
}

const get_time_distance_score = (leftTime, rightTime) => {
  if (!leftTime || !rightTime) return 0
  const distanceMs = Math.abs(leftTime - rightTime)
  if (distanceMs <= 1000 * 60 * 2) return 3
  if (distanceMs <= 1000 * 60 * 10) return 2
  if (distanceMs <= 1000 * 60 * 30) return 1
  return 0
}

const match_history_group = (historyGroups, transcriptOutline) => {
  let bestGroup = null
  let bestScore = 0

  for (const group of historyGroups.values()) {
    let score = 0
    for (const historyPrompt of group.prompts) {
      for (const transcriptPrompt of transcriptOutline.prompts) {
        score += get_prompt_match_score(historyPrompt.text, transcriptPrompt.text)
        score += get_time_distance_score(historyPrompt.timestamp, transcriptPrompt.timestamp)
      }
    }

    if (score > bestScore) {
      bestScore = score
      bestGroup = group
    }
  }

  if (bestScore < 4) return null
  return bestGroup
}

const build_transcript_entries = historyGroups => {
  const paths = getClaudePaths()
  if (!existsSync(paths.transcriptsDir)) return []

  const entries = []
  for (const dirent of readdirSync(paths.transcriptsDir, { withFileTypes: true })) {
    if (!dirent.isFile()) continue
    if (!dirent.name.startsWith('ses_') || !dirent.name.endsWith('.jsonl')) continue

    const transcriptPath = join(paths.transcriptsDir, dirent.name)
    const records = readJsonLines(transcriptPath)
    const stats = statSync(transcriptPath)
    const outline = build_transcript_outline(records)
    const matchedHistory = match_history_group(historyGroups, outline)

    entries.push({
      id: matchedHistory?.id ?? short_id_from_text(dirent.name),
      shortId: matchedHistory?.shortId ?? short_id_from_text(dirent.name),
      filename: dirent.name,
      source: matchedHistory ? 'history+transcript' : 'transcript',
      sessionId: matchedHistory?.id ?? '',
      transcriptPath,
      projectPath: matchedHistory?.projectPath ?? '',
      firstPromptAt: matchedHistory?.firstPromptAt ?? outline.firstTimestamp,
      lastPromptAt: matchedHistory?.lastPromptAt ?? outline.lastTimestamp,
      linkedHistorySessionId: matchedHistory?.id ?? '',
      sizeBytes: stats.size,
      modifiedAt: stats.mtime.toISOString(),
      createdAt: stats.birthtime.toISOString(),
      ...outline,
    })
  }

  return entries
}

const merge_sources = ({ currentProject, historyGroups, activeSessions, transcriptEntries, includeDeleted }) => {
  const paths = getClaudePaths()
  const normalizedCurrentProject = normalize_project_path(currentProject)
  const tombstones = readJsonFile(paths.tombstonesFile, {})
  const merged = new Map()

  for (const group of historyGroups.values()) {
    merged.set(group.id, {
      id: group.id,
      shortId: group.shortId,
      filename: '',
      source: 'history',
      sessionId: group.id,
      transcriptPath: '',
      projectPath: group.projectPath,
      projectScore: get_project_match_score(group.projectPath, normalizedCurrentProject),
      firstPromptAt: group.firstPromptAt,
      lastPromptAt: group.lastPromptAt,
      createdAt: group.firstPromptAt ? new Date(group.firstPromptAt).toISOString() : '',
      modifiedAt: group.lastPromptAt ? new Date(group.lastPromptAt).toISOString() : '',
      sizeBytes: 0,
      userMessageCount: group.prompts.length,
      toolUseCount: 0,
      toolResultCount: 0,
      firstUserPrompt: group.prompts[0]?.text ?? '',
      lastUserPrompt: group.prompts.at(-1)?.text ?? '',
      toolNames: [],
      relatedSessionIds: [],
      prompts: group.prompts,
      isActive: activeSessions.has(group.id),
      deletedAt: '',
      deletedReason: '',
    })
  }

  for (const transcriptEntry of transcriptEntries) {
    const tombstone = tombstones[transcriptEntry.filename]
    if (tombstone && !includeDeleted) continue

    const current = merged.get(transcriptEntry.id)
    if (current) {
      merged.set(transcriptEntry.id, {
        ...current,
        ...transcriptEntry,
        source: transcriptEntry.source,
        projectPath: current.projectPath || transcriptEntry.projectPath,
        projectScore: get_project_match_score(current.projectPath || transcriptEntry.projectPath, normalizedCurrentProject),
        isActive: current.isActive,
        deletedAt: tombstone?.deletedAt ?? '',
        deletedReason: tombstone?.reason ?? '',
      })
      continue
    }

    merged.set(transcriptEntry.id, {
      ...transcriptEntry,
      projectScore: get_project_match_score(transcriptEntry.projectPath, normalizedCurrentProject),
      isActive: activeSessions.has(transcriptEntry.sessionId),
      deletedAt: tombstone?.deletedAt ?? '',
      deletedReason: tombstone?.reason ?? '',
    })
  }

  for (const activeSession of activeSessions.values()) {
    if (merged.has(activeSession.sessionId)) {
      const current = merged.get(activeSession.sessionId)
      merged.set(activeSession.sessionId, {
        ...current,
        projectPath: current.projectPath || activeSession.cwd,
        projectScore: get_project_match_score(current.projectPath || activeSession.cwd, normalizedCurrentProject),
        isActive: true,
        pid: activeSession.pid,
        startedAt: activeSession.startedAt,
      })
      continue
    }

    merged.set(activeSession.sessionId, {
      id: activeSession.sessionId,
      shortId: short_id_from_text(activeSession.sessionId),
      filename: '',
      source: 'active-session',
      sessionId: activeSession.sessionId,
      transcriptPath: '',
      projectPath: activeSession.cwd,
      projectScore: get_project_match_score(activeSession.cwd, normalizedCurrentProject),
      firstPromptAt: activeSession.startedAt,
      lastPromptAt: activeSession.startedAt,
      createdAt: activeSession.startedAt ? new Date(activeSession.startedAt).toISOString() : '',
      modifiedAt: activeSession.startedAt ? new Date(activeSession.startedAt).toISOString() : '',
      sizeBytes: 0,
      userMessageCount: 0,
      toolUseCount: 0,
      toolResultCount: 0,
      firstUserPrompt: '',
      lastUserPrompt: '',
      toolNames: [],
      relatedSessionIds: [],
      prompts: [],
      isActive: true,
      pid: activeSession.pid,
      startedAt: activeSession.startedAt,
      deletedAt: '',
      deletedReason: '',
    })
  }

  return [...merged.values()].sort((left, right) => {
    const rightTime = right.lastPromptAt || parse_time(right.modifiedAt)
    const leftTime = left.lastPromptAt || parse_time(left.modifiedAt)
    return rightTime - leftTime
  })
}

const read_session_meta_records = () => {
  const paths = getClaudePaths()
  if (!existsSync(paths.sessionsDir)) return []

  const records = []
  for (const dirent of readdirSync(paths.sessionsDir, { withFileTypes: true })) {
    if (!dirent.isFile() || !dirent.name.endsWith('.json')) continue
    const payload = readJsonFile(join(paths.sessionsDir, dirent.name), null)
    if (payload) records.push(payload)
  }
  return records
}

export const build_session_index = ({ currentProject, includeDeleted = false } = {}) => {
  const historyGroups = build_history_groups(readJsonLines(getClaudePaths().historyFile))
  const activeSessions = build_active_session_map(read_session_meta_records())
  const transcriptEntries = build_transcript_entries(historyGroups)
  return merge_sources({ currentProject, historyGroups, activeSessions, transcriptEntries, includeDeleted })
}

export const refresh_session_index = ({ currentProject, includeDeleted = false } = {}) => {
  const paths = getClaudePaths()
  const sessions = build_session_index({ currentProject, includeDeleted })
  writeJsonFile(paths.indexFile, {
    generatedAt: new Date().toISOString(),
    currentProject: normalize_project_path(currentProject),
    sessions,
  })
  return sessions
}

export const read_cached_session_index = () => {
  const paths = getClaudePaths()
  const indexPayload = readJsonFile(paths.indexFile, { sessions: [] })
  return Array.isArray(indexPayload.sessions) ? indexPayload.sessions : []
}

export const get_session_index = ({ currentProject, includeDeleted = false, refresh = false } = {}) => {
  if (refresh) return refresh_session_index({ currentProject, includeDeleted })
  const cachedSessions = read_cached_session_index()
  if (cachedSessions.length > 0) return cachedSessions
  return refresh_session_index({ currentProject, includeDeleted })
}

export const find_session_by_id = ({ sessionId, currentProject, includeDeleted = false, refresh = false }) => {
  const sessions = get_session_index({ currentProject, includeDeleted, refresh })
  const target = normalize_session_id(sessionId)
  return sessions.find(session => session.id === target || session.shortId === target || session.filename === target)
}

export const read_session_transcript = session => {
  if (!session?.transcriptPath) return []
  return readJsonLines(session.transcriptPath)
}

export const build_session_lookup = sessions => {
  const lookup = new Map()
  for (const session of sessions) {
    lookup.set(session.id, session)
    lookup.set(session.shortId, session)
    if (session.filename) lookup.set(session.filename, session)
    if (session.transcriptPath) lookup.set(basename(session.transcriptPath), session)
  }
  return lookup
}
