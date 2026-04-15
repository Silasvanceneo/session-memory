import { existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const getClaudeHome = () => {
  const customHome = String(process.env.CLAUDE_HOME ?? '').trim()
  if (customHome) return resolve(customHome)
  return join(homedir(), '.claude')
}

export const getPluginDataRoot = () => {
  const customRoot = String(process.env.CLAUDE_PLUGIN_DATA ?? '').trim()
  if (customRoot) return resolve(customRoot)
  return join(getClaudeHome(), 'plugins', 'data', 'session-memory', 'runtime')
}

export const ensureDir = dirPath => {
  if (!existsSync(dirPath)) mkdirSync(dirPath, { recursive: true })
  return dirPath
}

export const getClaudePaths = () => {
  const claudeHome = getClaudeHome()
  const pluginDataRoot = getPluginDataRoot()

  return {
    claudeHome,
    historyFile: join(claudeHome, 'history.jsonl'),
    transcriptsDir: join(claudeHome, 'transcripts'),
    sessionsDir: join(claudeHome, 'sessions'),
    pluginDataRoot,
    indexesDir: join(pluginDataRoot, 'indexes'),
    indexFile: join(pluginDataRoot, 'indexes', 'sessions.json'),
    cacheDir: join(pluginDataRoot, 'cache'),
    summariesDir: join(pluginDataRoot, 'cache', 'summaries'),
    aliasesFile: join(pluginDataRoot, 'aliases', 'aliases.json'),
    pinsFile: join(pluginDataRoot, 'pins', 'pins.json'),
    trashDir: join(pluginDataRoot, 'trash'),
    trashTranscriptsDir: join(pluginDataRoot, 'trash', 'transcripts'),
    trashManifestsDir: join(pluginDataRoot, 'trash', 'manifests'),
    tombstonesFile: join(pluginDataRoot, 'trash', 'tombstones.json'),
    auditDir: join(pluginDataRoot, 'audit'),
    auditLogFile: join(pluginDataRoot, 'audit', 'delete-log.jsonl'),
  }
}

export const ensurePluginDataDirs = () => {
  const paths = getClaudePaths()
  ensureDir(paths.pluginDataRoot)
  ensureDir(paths.indexesDir)
  ensureDir(paths.cacheDir)
  ensureDir(paths.summariesDir)
  ensureDir(paths.trashDir)
  ensureDir(paths.trashTranscriptsDir)
  ensureDir(paths.trashManifestsDir)
  ensureDir(paths.auditDir)
  ensureDir(dirname(paths.aliasesFile))
  ensureDir(dirname(paths.pinsFile))
  return paths
}
