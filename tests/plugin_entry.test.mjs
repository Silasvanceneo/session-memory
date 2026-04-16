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

test('plugin guide explains plugin packaging path without root commands directory', async () => {
  const guidePath = path.join(projectRoot, 'docs', 'plugin-guide.md')
  const content = await readText(guidePath)

  assert.match(content, /\.claude-plugin\/plugin\.json/)
  assert.match(content, /不再依赖仓库根目录 `commands\/` 目录暴露命令/)
  assert.match(content, /docs\/global-skills-guide\.md/)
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

