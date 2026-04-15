import { appendFile, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

const jsonIndent = 2

const ensureJsonArray = value => Array.isArray(value) ? value : []
const toIsoString = value => value instanceof Date ? value.toISOString() : value
const sanitizeTimestamp = value => toIsoString(value).replaceAll(':', '-').replaceAll('.', '-')
const sortByName = entries => [...entries].sort((left, right) => left.name.localeCompare(right.name))

export const getPluginDataPaths = dataDir => ({
  dataDir,
  sessionsDir: path.join(dataDir, 'sessions'),
  trashDir: path.join(dataDir, 'trash'),
  aliasesFile: path.join(dataDir, 'aliases.json'),
  auditLogFile: path.join(dataDir, 'audit.log'),
})

export const ensurePluginDataDirs = async dataDir => {
  const paths = getPluginDataPaths(dataDir)
  await mkdir(paths.sessionsDir, { recursive: true })
  await mkdir(paths.trashDir, { recursive: true })
  return paths
}

export const readJsonFile = async (filePath, fallbackValue = null) => {
  try {
    const content = await readFile(filePath, 'utf8')
    return JSON.parse(content)
  } catch (error) {
    if (error.code === 'ENOENT') {
      return fallbackValue
    }

    throw error
  }
}

export const writeJsonFile = async (filePath, value) => {
  await mkdir(path.dirname(filePath), { recursive: true })
  await writeFile(filePath, `${JSON.stringify(value, null, jsonIndent)}\n`, 'utf8')
}

export const getSessionFilePath = (dataDir, sessionId) => path.join(getPluginDataPaths(dataDir).sessionsDir, `${sessionId}.json`)
export const getTrashFilePath = (dataDir, sessionId, deletedAt) => path.join(getPluginDataPaths(dataDir).trashDir, `${sessionId}--${sanitizeTimestamp(deletedAt)}.json`)

export const listJsonFiles = async directoryPath => {
  try {
    const entries = await readdir(directoryPath, { withFileTypes: true })
    return sortByName(entries)
      .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
      .map(entry => path.join(directoryPath, entry.name))
  } catch (error) {
    if (error.code === 'ENOENT') {
      return []
    }

    throw error
  }
}

export const readSessionRecord = async ({ dataDir, sessionId }) => readJsonFile(getSessionFilePath(dataDir, sessionId), null)
export const writeSessionRecord = async ({ dataDir, session }) => writeJsonFile(getSessionFilePath(dataDir, session.id), session)

export const readAllSessionRecords = async dataDir => {
  const { sessionsDir } = await ensurePluginDataDirs(dataDir)
  const filePaths = await listJsonFiles(sessionsDir)
  const sessions = await Promise.all(filePaths.map(filePath => readJsonFile(filePath, null)))
  return sessions.filter(session => session !== null)
}

export const readDeletedSessionRecords = async dataDir => {
  const { trashDir } = await ensurePluginDataDirs(dataDir)
  const filePaths = await listJsonFiles(trashDir)
  const sessions = await Promise.all(filePaths.map(filePath => readJsonFile(filePath, null)))
  return sessions.filter(session => session !== null)
}

export const moveSessionToTrash = async ({ dataDir, sessionId, deletedAt }) => {
  await ensurePluginDataDirs(dataDir)
  const sourceFilePath = getSessionFilePath(dataDir, sessionId)
  const targetFilePath = getTrashFilePath(dataDir, sessionId, deletedAt)
  await rename(sourceFilePath, targetFilePath)
  return targetFilePath
}

export const moveTrashToSession = async ({ dataDir, trashFilePath, sessionId }) => {
  await ensurePluginDataDirs(dataDir)
  const targetFilePath = getSessionFilePath(dataDir, sessionId)
  await rename(trashFilePath, targetFilePath)
  return targetFilePath
}

export const removeFile = async filePath => {
  await rm(filePath, { force: true })
}

export const readAliasEntries = async dataDir => {
  const { aliasesFile } = await ensurePluginDataDirs(dataDir)
  return ensureJsonArray(await readJsonFile(aliasesFile, []))
}

export const writeAliasEntries = async ({ dataDir, aliases }) => {
  const { aliasesFile } = await ensurePluginDataDirs(dataDir)
  await writeJsonFile(aliasesFile, aliases)
}

export const appendAuditEntry = async ({ dataDir, action, actor, sessionId = null, details = {}, occurredAt = new Date().toISOString() }) => {
  const { auditLogFile } = await ensurePluginDataDirs(dataDir)
  const entry = {
    action,
    actor,
    sessionId,
    details,
    occurredAt,
  }
  await appendFile(auditLogFile, `${JSON.stringify(entry)}\n`, 'utf8')
  return entry
}

export const readAuditEntries = async dataDir => {
  const { auditLogFile } = await ensurePluginDataDirs(dataDir)
  const content = await readFile(auditLogFile, 'utf8').catch(error => error.code === 'ENOENT' ? '' : Promise.reject(error))
  return content
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0)
    .map(line => JSON.parse(line))
}
