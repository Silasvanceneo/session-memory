import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { createCachePayload, createEmptyCachePayload, readCacheStore, writeCacheStore } from '../scripts/lib/cache-store.mjs'
import { getPluginPaths, ensurePluginDataDirs } from '../scripts/lib/fs-paths.mjs'
import { appendJsonlFile, parseJsonl, readJsonFile, readJsonlFile, writeJsonFile, writeJsonlFile } from '../scripts/lib/jsonl.mjs'
import { parseSessionFile, summarizeRecords } from '../scripts/lib/session-parser.mjs'
import { createProjectSummaries, getProjectMatchScore, isProjectVisible, projectKeyToPath, projectPathToKey } from '../scripts/lib/session-projects.mjs'
import { buildSessionIndexPayload, findSessionById, getSessionIndex, refreshSessionIndex } from '../scripts/lib/session-indexer.mjs'
import { ensureCachePayload, ensureSessionSummary } from '../scripts/lib/validation.mjs'

const projectRoot = 'C:/workspace/agent-office'
const fixtureDir = path.resolve('C:/Users/10542/Desktop/code/Claude可视化前端/tests/fixtures')

const createTempHome = async () => mkdtemp(path.join(os.tmpdir(), 'session-memory-home-'))
const disposeTempDir = async dirPath => rm(dirPath, { recursive: true, force: true })

const seedSessionEnvironment = async homeDir => {
  const paths = await ensurePluginDataDirs({ homeDir, projectRoot })
  await copyFile(path.join(fixtureDir, 'session-alpha.jsonl'), path.join(paths.sessionsDir, 'ses_alpha.jsonl'))
  await copyFile(path.join(fixtureDir, 'session-beta.jsonl'), path.join(paths.sessionsDir, 'ses_beta.jsonl'))
  await copyFile(path.join(fixtureDir, 'session-invalid.jsonl'), path.join(paths.sessionsDir, 'ses_invalid.jsonl'))
  await copyFile(path.join(fixtureDir, 'session-actions.jsonl'), paths.sessionAuditLogPath)
  return paths
}

test('jsonl helpers support parse, read, write and append flows', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'session-memory-jsonl-'))

  try {
    const jsonPath = path.join(tempDir, 'sample.json')
    const jsonlPath = path.join(tempDir, 'sample.jsonl')

    assert.deepEqual(parseJsonl('{"a":1}\n{"b":2}\n'), [{ a: 1 }, { b: 2 }])

    await writeJsonFile(jsonPath, { ok: true })
    assert.deepEqual(await readJsonFile(jsonPath), { ok: true })
    assert.equal(await readJsonFile(path.join(tempDir, 'missing.json'), { missingOk: true }), null)

    await writeJsonlFile(jsonlPath, [{ a: 1 }])
    await appendJsonlFile(jsonlPath, { b: 2 })
    assert.deepEqual(await readJsonlFile(jsonlPath), [{ a: 1 }, { b: 2 }])
  } finally {
    await disposeTempDir(tempDir)
  }
})

test('project helpers encode path, score visibility and summarize sessions', () => {
  const alphaPath = 'C:/workspace/agent-office'
  const betaPath = 'C:/workspace/agent-office/sub'
  const projectKey = projectPathToKey(alphaPath)
  const summaries = createProjectSummaries([
    ensureSessionSummary({
      sessionId: 'ses_alpha',
      projectPath: alphaPath,
      updatedAt: '2026-04-15T09:00:00.000Z',
      isDeleted: false,
    }),
    ensureSessionSummary({
      sessionId: 'ses_beta',
      projectPath: alphaPath,
      updatedAt: '2026-04-15T10:00:00.000Z',
      isDeleted: true,
      deletedAt: '2026-04-15T10:10:00.000Z',
    }),
    ensureSessionSummary({
      sessionId: 'ses_gamma',
      projectPath: betaPath,
      updatedAt: '2026-04-15T11:00:00.000Z',
      isDeleted: false,
    }),
  ])

  assert.equal(projectKeyToPath(projectKey), alphaPath)
  assert.equal(getProjectMatchScore(alphaPath, alphaPath), 3)
  assert.equal(getProjectMatchScore(betaPath, alphaPath), 2)
  assert.equal(isProjectVisible(betaPath, alphaPath), true)
  assert.equal(isProjectVisible('C:/workspace/other', alphaPath), false)
  assert.equal(summaries.length, 2)
  assert.equal(summaries[0].projectPath, betaPath)
  assert.equal(summaries[1].activeSessionCount, 1)
  assert.equal(summaries[1].deletedSessionCount, 1)
})

test('fs path helpers build Claude project paths from project root', async () => {
  const homeDir = await createTempHome()

  try {
    const paths = await ensurePluginDataDirs({ homeDir, projectRoot })
    assert.equal(paths.projectRoot, projectRoot)
    assert.equal(paths.projectKey, projectPathToKey(projectRoot))
    assert.equal(getPluginPaths({ homeDir, projectRoot }).sessionsDir, paths.sessionsDir)
    assert.match(paths.sessionIndexCachePath, /session-index\.json$/)
    assert.match(paths.sessionAuditLogPath, /session-actions\.jsonl$/)
  } finally {
    await disposeTempDir(homeDir)
  }
})

test('session parser extracts summary from transcript fixtures', async () => {
  const alphaSummary = await parseSessionFile(path.join(fixtureDir, 'session-alpha.jsonl'), {
    projectKey: projectPathToKey(projectRoot),
    projectPath: projectRoot,
  })
  const betaSummary = await parseSessionFile(path.join(fixtureDir, 'session-beta.jsonl'))
  const recordSummary = summarizeRecords(await readJsonlFile(path.join(fixtureDir, 'session-beta.jsonl')))

  assert.equal(alphaSummary.sessionId, 'ses_alpha')
  assert.equal(alphaSummary.status, 'completed')
  assert.equal(alphaSummary.toolUseCount, 1)
  assert.deepEqual(alphaSummary.relatedSessionIds, ['ses_linked'])
  assert.equal(betaSummary.status, 'error')
  assert.equal(betaSummary.preview, '查看 beta 状态 并输出结果')
  assert.deepEqual(recordSummary.toolNames, ['Grep'])
  assert.deepEqual(recordSummary.relatedSessionIds, ['ses_alpha'])
})

test('cache store reads and writes normalized payloads', async () => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'session-memory-cache-'))

  try {
    const cachePath = path.join(tempDir, 'cache', 'session-index.json')
    const emptyPayload = await readCacheStore(cachePath)
    const payload = createCachePayload({
      generatedAt: '2026-04-15T12:00:00.000Z',
      sessions: [ensureSessionSummary({ sessionId: 'ses_alpha', projectPath: projectRoot })],
      projects: [],
      errors: [],
    })

    assert.deepEqual(emptyPayload, createEmptyCachePayload())
    await writeCacheStore(cachePath, payload)
    assert.deepEqual(await readCacheStore(cachePath), payload)
    assert.deepEqual(ensureCachePayload(payload), payload)
  } finally {
    await disposeTempDir(tempDir)
  }
})

test('session indexer builds payload, applies actions and caches result', async () => {
  const homeDir = await createTempHome()

  try {
    const paths = await seedSessionEnvironment(homeDir)
    const payload = await buildSessionIndexPayload({ homeDir, projectRoot })

    assert.equal(payload.sessions.length, 2)
    assert.equal(payload.projects.length, 1)
    assert.equal(payload.errors.length, 2)
    assert.equal(payload.sessions[0].sessionId, 'ses_beta')
    assert.equal(payload.sessions[0].isDeleted, true)
    assert.equal(payload.sessions[0].deletedReason, 'cleanup')
    assert.equal(payload.sessions[1].isPinned, true)
    assert.equal(payload.projects[0].sessionCount, 2)

    const refreshedPayload = await refreshSessionIndex({ homeDir, projectRoot })
    const cachedText = await readFile(paths.sessionIndexCachePath, 'utf8')
    const cachedPayload = await getSessionIndex({ homeDir, projectRoot })
    const targetSession = await findSessionById('ses_alpha', { homeDir, projectRoot })

    assert.equal(refreshedPayload.sessions.length, 2)
    assert.match(cachedText, /ses_alpha/)
    assert.equal(cachedPayload.sessions.length, 2)
    assert.equal(targetSession?.sessionId, 'ses_alpha')
  } finally {
    await disposeTempDir(homeDir)
  }
})
