import os from 'node:os'
import path from 'node:path'
import { mkdir } from 'node:fs/promises'

import { normalizeProjectPath, projectPathToKey } from './session-projects.mjs'
import { ensureAbsolutePath } from './validation.mjs'

const resolveHomeDir = homeDir => {
  if (homeDir == null) return path.resolve(os.homedir())
  return ensureAbsolutePath(homeDir, 'homeDir')
}

const resolveProjectRoot = projectRoot => {
  if (projectRoot == null) return path.resolve(process.cwd())
  return ensureAbsolutePath(projectRoot, 'projectRoot')
}

const getPluginPaths = options => {
  const homeDir = options?.homeDir
  const projectRoot = options?.projectRoot
  const resolvedHomeDir = normalizeProjectPath(resolveHomeDir(homeDir))
  const resolvedProjectRoot = normalizeProjectPath(resolveProjectRoot(projectRoot))
  const pluginRoot = path.join(resolvedProjectRoot, '.claude-plugin')
  const dataDir = path.join(pluginRoot, 'data')
  const cacheDir = path.join(dataDir, 'cache')
  const auditDir = path.join(dataDir, 'audit')
  const projectKey = projectPathToKey(resolvedProjectRoot)
  const claudeProjectsDir = path.join(resolvedHomeDir, '.claude', 'projects')
  const claudeProjectDir = path.join(claudeProjectsDir, projectKey)
  const sessionsDir = path.join(claudeProjectDir, 'sessions')

  return {
    projectRoot: resolvedProjectRoot,
    homeDir: resolvedHomeDir,
    projectKey,
    pluginRoot,
    dataDir,
    cacheDir,
    auditDir,
    claudeProjectsDir,
    claudeProjectDir,
    sessionsDir,
    sessionIndexCachePath: path.join(cacheDir, 'session-index.json'),
    sessionAuditLogPath: path.join(auditDir, 'session-actions.jsonl'),
  }
}

const ensurePluginDataDirs = async options => {
  const paths = getPluginPaths(options)
  await mkdir(paths.cacheDir, { recursive: true })
  await mkdir(paths.auditDir, { recursive: true })
  await mkdir(paths.sessionsDir, { recursive: true })
  return paths
}

export { ensurePluginDataDirs, getPluginPaths, resolveHomeDir, resolveProjectRoot }
