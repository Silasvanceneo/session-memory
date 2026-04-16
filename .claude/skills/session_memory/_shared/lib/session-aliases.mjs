import { appendAuditEntry, readAliasEntries, writeAliasEntries } from './session-storage.mjs'

const aliasActor = 'session-memory-plugin'
const aliasAction = 'session.alias.set'
const unaliasAction = 'session.alias.remove'
const pinAction = 'session.pin.set'
const unpinAction = 'session.pin.remove'

const sanitizeAlias = alias => alias.trim().toLowerCase()
const upsertEntry = ({ aliases, nextEntry }) => {
  const otherEntries = aliases.filter(entry => entry.alias !== nextEntry.alias)
  return [...otherEntries, nextEntry].sort((left, right) => left.alias.localeCompare(right.alias))
}

export const listAliases = async dataDir => readAliasEntries(dataDir)

export const setAlias = async ({ dataDir, alias, sessionId, actor = aliasActor, createdAt = new Date().toISOString() }) => {
  const normalizedAlias = sanitizeAlias(alias)
  const aliases = await readAliasEntries(dataDir)
  const nextEntry = {
    alias: normalizedAlias,
    sessionId,
    createdAt,
    createdBy: actor,
  }
  const nextAliases = upsertEntry({ aliases, nextEntry })
  await writeAliasEntries({ dataDir, aliases: nextAliases })
  const auditEntry = await appendAuditEntry({
    dataDir,
    action: aliasAction,
    actor,
    sessionId,
    occurredAt: createdAt,
    details: { alias: normalizedAlias },
  })

  return {
    alias: normalizedAlias,
    sessionId,
    auditEntry,
    aliases: nextAliases,
  }
}

export const removeAlias = async ({ dataDir, alias, actor = aliasActor, removedAt = new Date().toISOString() }) => {
  const normalizedAlias = sanitizeAlias(alias)
  const aliases = await readAliasEntries(dataDir)
  const removedEntry = aliases.find(entry => entry.alias === normalizedAlias) ?? null
  const nextAliases = aliases.filter(entry => entry.alias !== normalizedAlias)
  await writeAliasEntries({ dataDir, aliases: nextAliases })
  const auditEntry = await appendAuditEntry({
    dataDir,
    action: unaliasAction,
    actor,
    sessionId: removedEntry?.sessionId ?? null,
    occurredAt: removedAt,
    details: { alias: normalizedAlias, existed: removedEntry !== null },
  })

  return {
    alias: normalizedAlias,
    removed: removedEntry !== null,
    removedEntry,
    auditEntry,
    aliases: nextAliases,
  }
}

export const resolveSessionId = async ({ dataDir, value }) => {
  const aliases = await readAliasEntries(dataDir)
  const normalizedValue = sanitizeAlias(value)
  const aliasEntry = aliases.find(entry => entry.alias === normalizedValue)
  return aliasEntry?.sessionId ?? value
}

export const pinSession = async ({ session, actor = aliasActor, pinnedAt = new Date().toISOString() }) => ({
  ...session,
  pinned: true,
  pinnedAt,
  pinnedBy: actor,
})

export const unpinSession = async session => {
  const nextSession = { ...session, pinned: false }
  delete nextSession.pinnedAt
  delete nextSession.pinnedBy
  return nextSession
}

export const createPinAuditEntry = async ({ dataDir, sessionId, actor = aliasActor, pinned = true, occurredAt = new Date().toISOString() }) => appendAuditEntry({
  dataDir,
  action: pinned ? pinAction : unpinAction,
  actor,
  sessionId,
  occurredAt,
  details: { pinned },
})
