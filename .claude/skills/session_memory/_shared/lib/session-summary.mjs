const projectCounts = sessions => sessions.reduce((counts, session) => {
  const key = session.projectName ?? 'unknown'
  counts.set(key, (counts.get(key) ?? 0) + 1)
  return counts
}, new Map())

const latestSession = sessions => [...sessions].sort((left, right) => `${right.startedAt ?? ''}`.localeCompare(`${left.startedAt ?? ''}`))[0] ?? null
const topProjects = sessions => [...projectCounts(sessions).entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))

export const summarizeSessions = ({ sessions, deletedSessions = [], aliases = [] }) => {
  const pinnedCount = sessions.filter(session => session.pinned === true).length
  const latest = latestSession(sessions)

  return {
    totalSessions: sessions.length,
    pinnedSessions: pinnedCount,
    deletedSessions: deletedSessions.length,
    aliasCount: aliases.length,
    latestSessionId: latest?.id ?? null,
    latestStartedAt: latest?.startedAt ?? null,
    topProjects: topProjects(sessions).slice(0, 5).map(([projectName, count]) => ({ projectName, count })),
  }
}

export const formatSessionSummary = summary => {
  const lines = [
    `total_sessions: ${summary.totalSessions}`,
    `pinned_sessions: ${summary.pinnedSessions}`,
    `deleted_sessions: ${summary.deletedSessions}`,
    `alias_count: ${summary.aliasCount}`,
    `latest_session_id: ${summary.latestSessionId ?? '-'}`,
    `latest_started_at: ${summary.latestStartedAt ?? '-'}`,
  ]

  if (summary.topProjects.length > 0) {
    lines.push('top_projects:')
    for (const project of summary.topProjects) {
      lines.push(`- ${project.projectName}: ${project.count}`)
    }
  }

  return lines.join('\n')
}
