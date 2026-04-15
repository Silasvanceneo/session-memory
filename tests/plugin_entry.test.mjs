import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const projectRoot = path.resolve(__dirname, '..')
const bridgePath = path.join(projectRoot, 'scripts', 'session-command-bridge.mjs')

const readText = filePath => readFile(filePath, 'utf8')

const runBridge = args => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [bridgePath, ...args], {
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

test('plugin manifest keeps minimal valid metadata', async () => {
  const manifestPath = path.join(projectRoot, '.claude-plugin', 'plugin.json')
  const manifest = JSON.parse(await readText(manifestPath))

  assert.equal(manifest.name, 'session-memory')
  assert.equal(manifest.version, '0.1.0')
  assert.equal('commands' in manifest, false)
})

test('session_memory command documents separated data and index workflows', async () => {
  const commandPath = path.join(projectRoot, 'commands', 'session_memory.md')
  const content = await readText(commandPath)

  assert.match(content, /项目会话数据链路/)
  assert.match(content, /Claude 会话索引链路/)
  assert.match(content, /\/session_alias_resolve/)
  assert.match(content, /\/session_pin/)
  assert.match(content, /\/session_index_refresh/)
})

test('session_list command uses compact project-default arguments', async () => {
  const content = await readText(path.join(projectRoot, 'commands', 'session_list.md'))
  assert.match(content, /argument-hint: \[json:true\|false\]/)
  assert.match(content, /session-command-bridge\.mjs" list "\$1"/)
})

test('session_delete command uses project-default arguments', async () => {
  const content = await readText(path.join(projectRoot, 'commands', 'session_delete.md'))
  assert.match(content, /<session-id> \[reason\] \[force:true\|false\] \[json:true\|false\]/)
  assert.match(content, /session-command-bridge\.mjs" delete "\$1" "\$2" "\$3" "\$4"/)
})

test('session_restore command uses project-default arguments', async () => {
  const content = await readText(path.join(projectRoot, 'commands', 'session_restore.md'))
  assert.match(content, /session-command-bridge\.mjs" restore "\$1" "\$2"/)
})

test('session_index_refresh command uses default home and project root', async () => {
  const content = await readText(path.join(projectRoot, 'commands', 'session_index_refresh.md'))
  assert.match(content, /默认使用/)
  assert.match(content, /session-command-bridge\.mjs" index_refresh "\$1"/)
})

test('alias and pin commands exist with compact arguments', async () => {
  const setContent = await readText(path.join(projectRoot, 'commands', 'session_alias_set.md'))
  const removeContent = await readText(path.join(projectRoot, 'commands', 'session_alias_remove.md'))
  const resolveContent = await readText(path.join(projectRoot, 'commands', 'session_alias_resolve.md'))
  const pinContent = await readText(path.join(projectRoot, 'commands', 'session_pin.md'))
  const unpinContent = await readText(path.join(projectRoot, 'commands', 'session_unpin.md'))

  assert.match(setContent, /<alias> <session-id>/)
  assert.match(removeContent, /<alias>/)
  assert.match(resolveContent, /<value>/)
  assert.match(pinContent, /<session-id>/)
  assert.match(unpinContent, /<session-id>/)
})

test('bridge rejects unsupported action', async () => {
  const result = await runBridge(['hack'])
  assert.equal(result.code, 1)
  assert.match(result.stderr, /Unsupported bridge action: hack/)
})

test('bridge rejects extra list argument', async () => {
  const result = await runBridge(['list', 'true', 'oops'])
  assert.equal(result.code, 1)
  assert.match(result.stderr, /Unexpected extra argument for list: oops/)
})

test('bridge rejects missing delete session id', async () => {
  const result = await runBridge(['delete', '', '', ''])
  assert.equal(result.code, 1)
  assert.match(result.stderr, /Missing required argument for delete: sessionId/)
})

test('bridge accepts default list invocation without paths', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'bridge-default-'))
  try {
    const result = await runBridge(['list', 'true'])
    assert.equal(result.code, 0)
    assert.equal(result.stdout.trim(), '[]')
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
})

test('bridge accepts alias resolve action', async () => {
  const result = await runBridge(['alias_resolve', 'latest', 'true'])
  assert.equal(result.code, 0)
  const payload = JSON.parse(result.stdout)
  assert.equal(payload.value, 'latest')
})
