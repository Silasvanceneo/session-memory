const formatDateTime = value => value ? new Date(value).toISOString().replace('T', ' ').slice(0, 19) : '-'
const formatYesNo = value => value ? 'yes' : 'no'
const formatFallback = value => value ?? '-'

export const formatSessionLine = session => [
  session.id,
  formatFallback(session.projectName),
  formatDateTime(session.startedAt),
  formatYesNo(session.pinned),
  formatFallback(session.summary),
].join(' | ')

export const formatDeletedSessionLine = deletedSession => [
  deletedSession.sessionId,
  formatDateTime(deletedSession.deletedAt),
  formatFallback(deletedSession.deletedBy),
  formatYesNo(deletedSession.pinned),
  formatFallback(deletedSession.reason),
].join(' | ')

export const formatAliasTable = aliases => {
  if (aliases.length === 0) {
    return 'No aliases.'
  }

  const lines = ['alias | session_id | created_at']
  for (const alias of aliases) {
    lines.push([alias.alias, alias.sessionId, formatDateTime(alias.createdAt)].join(' | '))
  }
  return lines.join('\n')
}

export const formatAuditTable = entries => {
  if (entries.length === 0) {
    return 'No audit entries.'
  }

  const lines = ['occurred_at | action | session_id | actor | details']
  for (const entry of entries) {
    lines.push([
      formatDateTime(entry.occurredAt),
      entry.action,
      formatFallback(entry.sessionId),
      formatFallback(entry.actor),
      JSON.stringify(entry.details),
    ].join(' | '))
  }
  return lines.join('\n')
}

export const formatDeleteResult = result => `Deleted session ${result.sessionId} -> ${result.trashFilePath}`
export const formatRestoreResult = result => `Restored session ${result.sessionId} -> ${result.restoredFilePath}`
export const formatGcResult = result => `Removed ${result.deletedCount} deleted sessions`
