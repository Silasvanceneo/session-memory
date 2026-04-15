import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { ensurePluginDataDirs, writeSessionRecord } from '../../scripts/lib/session-storage.mjs'

export const createTempDataDir = async () => {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), 'session-memory-'))
  await ensurePluginDataDirs(dataDir)
  return dataDir
}

export const disposeTempDataDir = async dataDir => {
  await rm(dataDir, { recursive: true, force: true })
}

export const createSessionRecord = overrides => ({
  id: 'session-1',
  projectName: 'agent-office',
  startedAt: '2026-04-15T12:00:00.000Z',
  summary: 'default summary',
  pinned: false,
  ...overrides,
})

export const seedSession = async ({ dataDir, session }) => {
  await writeSessionRecord({ dataDir, session })
  return session
}
