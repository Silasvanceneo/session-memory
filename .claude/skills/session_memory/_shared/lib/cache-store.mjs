import { readJsonFile, writeJsonFile } from './jsonl.mjs'
import { ensureCachePayload } from './validation.mjs'

const createEmptyCachePayload = () => ({
  generatedAt: new Date(0).toISOString(),
  sessions: [],
  projects: [],
  errors: [],
})

const readCacheStore = async (cacheFilePath, options = {}) => {
  const fallbackPayload = options.fallback == null ? createEmptyCachePayload() : ensureCachePayload(options.fallback)
  const cachePayload = await readJsonFile(cacheFilePath, { missingOk: true })
  if (cachePayload == null) return fallbackPayload
  return ensureCachePayload(cachePayload)
}

const writeCacheStore = async (cacheFilePath, payload) => {
  const normalizedPayload = ensureCachePayload(payload)
  await writeJsonFile(cacheFilePath, normalizedPayload)
  return normalizedPayload
}

const createCachePayload = ({ generatedAt = new Date().toISOString(), sessions = [], projects = [], errors = [] } = {}) => ensureCachePayload({
  generatedAt,
  sessions,
  projects,
  errors,
})

export { createCachePayload, createEmptyCachePayload, readCacheStore, writeCacheStore }
