import test from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const projectRoot = path.resolve(__dirname, '..')
const installScriptPath = path.join(projectRoot, 'scripts', 'install-global-skills.mjs')
const sourceSkillsDir = path.join(projectRoot, '.claude', 'skills')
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

const runInstaller = ({ homeDir, sourceDir, targetDir } = {}) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [installScriptPath], {
    cwd: projectRoot,
    env: {
      ...process.env,
      HOME: homeDir,
      USERPROFILE: homeDir,
      SESSION_MEMORY_SOURCE_SKILLS_DIR: sourceDir,
      SESSION_MEMORY_TARGET_SKILLS_DIR: targetDir,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  let stdout = ''
  let stderr = ''

  child.stdout.on('data', chunk => {
    stdout += chunk.toString()
  })

  child.stderr.on('data', chunk => {
    stderr += chunk.toString()
  })

  child.on('error', reject)
  child.on('close', code => {
    resolve({ code, stdout, stderr })
  })
})

test('repository skills include all session skill directories and shared bridge files', async () => {
  for (const skillName of sessionSkillNames) {
    const skillPath = path.join(sourceSkillsDir, skillName, 'SKILL.md')
    const content = await readFile(skillPath, 'utf8')
    assert.match(content, /description:/)
  }

  const bridgePath = path.join(sourceSkillsDir, 'session_memory', '_shared', 'session-command-bridge.mjs')
  const cliPath = path.join(sourceSkillsDir, 'session_memory', '_shared', 'session-cli.mjs')
  const bridgeContent = await readFile(bridgePath, 'utf8')
  const cliContent = await readFile(cliPath, 'utf8')

  assert.match(bridgeContent, /const commandMap =/)
  assert.match(cliContent, /const defaultDataDir =/)
})

test('session skill markdown references shared script through CLAUDE_SKILL_DIR', async () => {
  const sessionListSkill = await readFile(path.join(sourceSkillsDir, 'session_list', 'SKILL.md'), 'utf8')
  const sessionDeleteSkill = await readFile(path.join(sourceSkillsDir, 'session_delete', 'SKILL.md'), 'utf8')
  const sessionPinSkill = await readFile(path.join(sourceSkillsDir, 'session_pin', 'SKILL.md'), 'utf8')

  assert.match(sessionListSkill, /\$\{CLAUDE_SKILL_DIR\}\/\.\.\/session_memory\/_shared\/session-command-bridge\.mjs/)
  assert.match(sessionDeleteSkill, /delete "\$1" "\$2" "\$3" "\$4"/)
  assert.match(sessionPinSkill, /pin "\$1" "\$2"/)
})

test('global skills installer copies session skills and removes legacy commands', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'session-skills-home-'))
  const legacyCommandsDir = path.join(homeDir, '.claude', 'commands')

  try {
    await mkdir(legacyCommandsDir, { recursive: true })
    await writeFile(path.join(legacyCommandsDir, 'session_list.md'), '# legacy list\n', 'utf8')
    await writeFile(path.join(legacyCommandsDir, 'session_delete.md'), '# legacy delete\n', 'utf8')

    const result = await runInstaller({ homeDir })
    const installedSkillPath = path.join(homeDir, '.claude', 'skills', 'session_list', 'SKILL.md')
    const installedSharedPath = path.join(homeDir, '.claude', 'skills', 'session_memory', '_shared', 'session-command-bridge.mjs')
    const installedSkillContent = await readFile(installedSkillPath, 'utf8')
    const installedSharedContent = await readFile(installedSharedPath, 'utf8')

    assert.equal(result.code, 0)
    assert.match(result.stdout, /Installed session-memory skills/)
    assert.match(installedSkillContent, /session_memory\/_shared\/session-command-bridge\.mjs/)
    assert.match(installedSharedContent, /Unsupported bridge action/)
    await assert.rejects(() => readFile(path.join(legacyCommandsDir, 'session_list.md'), 'utf8'))
    await assert.rejects(() => readFile(path.join(legacyCommandsDir, 'session_delete.md'), 'utf8'))
  } finally {
    await rm(homeDir, { recursive: true, force: true })
  }
})

test('global skills installer is idempotent and preserves unrelated skills', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'session-skills-home-'))
  const unrelatedSkillDir = path.join(homeDir, '.claude', 'skills', 'existing_skill')

  try {
    await mkdir(unrelatedSkillDir, { recursive: true })
    await writeFile(path.join(unrelatedSkillDir, 'SKILL.md'), '# existing\n', 'utf8')

    const firstRun = await runInstaller({ homeDir })
    const secondRun = await runInstaller({ homeDir })
    const unrelatedSkillContent = await readFile(path.join(unrelatedSkillDir, 'SKILL.md'), 'utf8')
    const installedSkillContent = await readFile(path.join(homeDir, '.claude', 'skills', 'session_restore', 'SKILL.md'), 'utf8')

    assert.equal(firstRun.code, 0)
    assert.equal(secondRun.code, 0)
    assert.equal(unrelatedSkillContent, '# existing\n')
    assert.match(installedSkillContent, /restore/)
  } finally {
    await rm(homeDir, { recursive: true, force: true })
  }
})

test('global skills installer fails fast when source skill directory is missing', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'session-skills-home-'))
  const tempSourceRoot = await mkdtemp(path.join(os.tmpdir(), 'session-skills-source-'))
  const tempSourceSkillsDir = path.join(tempSourceRoot, 'skills')

  try {
    await cp(sourceSkillsDir, tempSourceSkillsDir, { recursive: true })
    await rm(path.join(tempSourceSkillsDir, 'session_unpin'), { recursive: true, force: true })

    const result = await runInstaller({ homeDir, sourceDir: tempSourceSkillsDir })

    assert.equal(result.code, 1)
    assert.match(result.stderr, /Missing source skill directory: session_unpin/)
  } finally {
    await rm(tempSourceRoot, { recursive: true, force: true })
    await rm(homeDir, { recursive: true, force: true })
  }
})

test('global skills installer validates required shared runtime files', async () => {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), 'session-skills-home-'))
  const tempSourceRoot = await mkdtemp(path.join(os.tmpdir(), 'session-skills-source-'))
  const tempSourceSkillsDir = path.join(tempSourceRoot, 'skills')

  try {
    await cp(sourceSkillsDir, tempSourceSkillsDir, { recursive: true })
    await rm(path.join(tempSourceSkillsDir, 'session_memory', '_shared', 'session-command-bridge.mjs'), { force: true })

    const result = await runInstaller({ homeDir, sourceDir: tempSourceSkillsDir })

    assert.equal(result.code, 1)
    assert.match(result.stderr, /Installed skill is missing required file: session_memory\/_shared\/session-command-bridge\.mjs/)
  } finally {
    await rm(tempSourceRoot, { recursive: true, force: true })
    await rm(homeDir, { recursive: true, force: true })
  }
})
