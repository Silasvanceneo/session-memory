import path from 'node:path'

import {
  ensureAbsolutePath,
  ensureArray,
  ensureSessionSummary,
} from './validation.mjs'

const normalizeProjectPath = projectPath => path.resolve(ensureAbsolutePath(projectPath, 'projectPath')).replaceAll('\\', '/')
const projectPathToKey = projectPath => Buffer.from(normalizeProjectPath(projectPath), 'utf8').toString('base64url')
const projectKeyToPath = projectKey => Buffer.from(projectKey, 'base64url').toString('utf8')

const getProjectMatchScore = (sessionProjectPath, currentProjectPath) => {
  if (sessionProjectPath == null || currentProjectPath == null) return 0

  const sessionProject = normalizeProjectPath(sessionProjectPath)
  const currentProject = normalizeProjectPath(currentProjectPath)

  if (sessionProject === currentProject) return 3
  if (sessionProject.startsWith(`${currentProject}/`)) return 2
  if (currentProject.startsWith(`${sessionProject}/`)) return 2
  return 0
}

const isProjectVisible = (sessionProjectPath, currentProjectPath, allProjects = false) => {
  if (allProjects === true) return true
  return getProjectMatchScore(sessionProjectPath, currentProjectPath) > 0
}

const sortSessionsByActivity = sessions => {
  const sortedSessions = [...sessions]
  sortedSessions.sort((left, right) => {
    const leftTimestamp = left.updatedAt == null ? left.startedAt : left.updatedAt
    const rightTimestamp = right.updatedAt == null ? right.startedAt : right.updatedAt
    const leftTime = leftTimestamp == null ? Date.parse('1970-01-01T00:00:00.000Z') : Date.parse(leftTimestamp)
    const rightTime = rightTimestamp == null ? Date.parse('1970-01-01T00:00:00.000Z') : Date.parse(rightTimestamp)
    return rightTime - leftTime
  })
  return sortedSessions
}

const createProjectSummary = (projectPath, sessions) => {
  const normalizedProjectPath = normalizeProjectPath(projectPath)
  const normalizedSessions = sortSessionsByActivity(ensureArray(sessions, 'sessions').map(ensureSessionSummary))
  const activeSessions = normalizedSessions.filter(session => session.isDeleted !== true)
  const deletedSessions = normalizedSessions.filter(session => session.isDeleted === true)
  const latestSession = normalizedSessions[0]
  const lastActivityAt = latestSession == null ? null : latestSession.updatedAt == null ? latestSession.startedAt : latestSession.updatedAt

  return {
    projectKey: projectPathToKey(normalizedProjectPath),
    projectPath: normalizedProjectPath,
    sessionCount: normalizedSessions.length,
    activeSessionCount: activeSessions.length,
    deletedSessionCount: deletedSessions.length,
    lastActivityAt,
    sessionIds: normalizedSessions.map(session => session.sessionId),
  }
}

const groupSessionsByProject = sessions => {
  const grouped = new Map()

  for (const session of ensureArray(sessions, 'sessions')) {
    const normalizedSession = ensureSessionSummary(session)
    if (normalizedSession.projectPath == null) continue

    const projectPath = normalizeProjectPath(normalizedSession.projectPath)
    const currentSessions = grouped.get(projectPath)
    if (currentSessions == null) {
      grouped.set(projectPath, [normalizedSession])
      continue
    }

    currentSessions.push(normalizedSession)
  }

  return grouped
}

const createProjectSummaries = sessions => {
  const groupedSessions = groupSessionsByProject(sessions)
  const summaries = [...groupedSessions.entries()].map(([projectPath, projectSessions]) => createProjectSummary(projectPath, projectSessions))
  summaries.sort((left, right) => {
    const leftTime = left.lastActivityAt == null ? Date.parse('1970-01-01T00:00:00.000Z') : Date.parse(left.lastActivityAt)
    const rightTime = right.lastActivityAt == null ? Date.parse('1970-01-01T00:00:00.000Z') : Date.parse(right.lastActivityAt)
    return rightTime - leftTime
  })
  return summaries
}

export {
  createProjectSummaries,
  createProjectSummary,
  getProjectMatchScore,
  groupSessionsByProject,
  isProjectVisible,
  normalizeProjectPath,
  projectKeyToPath,
  projectPathToKey,
  sortSessionsByActivity,
}
