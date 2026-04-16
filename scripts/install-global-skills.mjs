#!/usr/bin/env node

import { cp, mkdir, readdir, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const projectRoot = path.resolve(__dirname, '..')
const sourceSkillsDir = process.env.SESSION_MEMORY_SOURCE_SKILLS_DIR == null
  ? path.join(projectRoot, '.claude', 'skills')
  : path.resolve(process.env.SESSION_MEMORY_SOURCE_SKILLS_DIR)
const targetSkillsDir = process.env.SESSION_MEMORY_TARGET_SKILLS_DIR == null
  ? path.join(os.homedir(), '.claude', 'skills')
  : path.resolve(process.env.SESSION_MEMORY_TARGET_SKILLS_DIR)
const sessionSkillNames = [
  'session_memory',
  'session_list',
  'session_delete',
  'session_restore',
  'session_index_refresh',
  'session_alias_set',
  'session_alias_remove',
  'session_alias_resolve',
  'session_pin',
  'session_unpin',
]
const requiredFilesBySkill = {
  session_memory: ['SKILL.md', '_shared/session-cli.mjs', '_shared/session-command-bridge.mjs'],
  session_list: ['SKILL.md'],
  session_delete: ['SKILL.md'],
  session_restore: ['SKILL.md'],
  session_index_refresh: ['SKILL.md'],
  session_alias_set: ['SKILL.md'],
  session_alias_remove: ['SKILL.md'],
  session_alias_resolve: ['SKILL.md'],
  session_pin: ['SKILL.md'],
  session_unpin: ['SKILL.md'],
}

const ensureDir = dirPath => mkdir(dirPath, { recursive: true })

const ensureSourceSkill = async skillName => {
  const skillPath = path.join(sourceSkillsDir, skillName)
  const info = await stat(skillPath).catch(() => null)
  if (info == null || info.isDirectory() === false) throw new Error(`Missing source skill directory: ${skillName}`)
  return skillPath
}

const installSkill = async skillName => {
  const sourcePath = await ensureSourceSkill(skillName)
  const targetPath = path.join(targetSkillsDir, skillName)

  await rm(targetPath, { recursive: true, force: true })
  await cp(sourcePath, targetPath, { recursive: true })
  return targetPath
}

const removeLegacyCommand = async skillName => {
  const legacyPath = path.join(os.homedir(), '.claude', 'commands', `${skillName}.md`)
  await rm(legacyPath, { force: true })
}

const verifyRequiredFiles = async (skillName, skillPath) => {
  const requiredFiles = requiredFilesBySkill[skillName] ?? []
  for (const requiredFile of requiredFiles) {
    const requiredPath = path.join(skillPath, requiredFile)
    const info = await stat(requiredPath).catch(() => null)
    if (info == null) throw new Error(`Installed skill is missing required file: ${skillName}/${requiredFile}`)
  }
}

const verifySkillInstalled = async skillName => {
  const targetPath = path.join(targetSkillsDir, skillName)
  const entries = await readdir(targetPath)
  if (entries.length === 0) throw new Error(`Installed skill is empty: ${skillName}`)
  await verifyRequiredFiles(skillName, targetPath)
}

const run = async () => {
  await ensureDir(targetSkillsDir)

  for (const skillName of sessionSkillNames) {
    await installSkill(skillName)
    await verifySkillInstalled(skillName)
    await removeLegacyCommand(skillName)
  }

  process.stdout.write([
    'Installed session-memory skills to ~/.claude/skills:',
    ...sessionSkillNames.map(skillName => `- ${skillName}`),
    '',
    'Legacy ~/.claude/commands/session_*.md files were removed.',
    'Restart Claude Code or open a new session to reload skills.',
  ].join('\n') + '\n')
}

run().catch(error => {
  process.stderr.write(`${error.message}\n`)
  process.exitCode = 1
})

