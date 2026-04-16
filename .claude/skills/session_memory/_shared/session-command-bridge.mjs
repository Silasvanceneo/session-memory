import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

const scriptRoot = path.dirname(fileURLToPath(import.meta.url))
const cliPath = path.join(scriptRoot, 'session-cli.mjs')

const trimValue = value => typeof value === 'string' ? value.trim() : ''
const hasValue = value => trimValue(value).length > 0
const pushBooleanFlag = (args, flag, value) => {
  if (trimValue(value).toLowerCase() === 'true') args.push(flag)
}

const commandMap = {
  list: argv => {
    const [json = '', extra] = argv
    if (hasValue(extra)) throw new Error(`Unexpected extra argument for list: ${extra}`)
    const args = ['records', 'list']
    pushBooleanFlag(args, '--json', json)
    return args
  },
  delete: argv => {
    const [sessionId, reason = '', force = '', json = '', extra] = argv
    if (hasValue(extra)) throw new Error(`Unexpected extra argument for delete: ${extra}`)
    if (hasValue(sessionId) === false) throw new Error('Missing required argument for delete: sessionId')

    const args = ['records', 'delete', '--session-id', trimValue(sessionId)]
    if (hasValue(reason)) args.push('--reason', trimValue(reason))
    pushBooleanFlag(args, '--force', force)
    pushBooleanFlag(args, '--json', json)
    return args
  },
  restore: argv => {
    const [sessionId, json = '', extra] = argv
    if (hasValue(extra)) throw new Error(`Unexpected extra argument for restore: ${extra}`)
    if (hasValue(sessionId) === false) throw new Error('Missing required argument for restore: sessionId')

    const args = ['records', 'restore', '--session-id', trimValue(sessionId)]
    pushBooleanFlag(args, '--json', json)
    return args
  },
  index_refresh: argv => {
    const [json = '', extra] = argv
    if (hasValue(extra)) throw new Error(`Unexpected extra argument for index_refresh: ${extra}`)
    const args = ['index', 'refresh']
    pushBooleanFlag(args, '--json', json)
    return args
  },
  alias_set: argv => {
    const [alias, sessionId, json = '', extra] = argv
    if (hasValue(extra)) throw new Error(`Unexpected extra argument for alias_set: ${extra}`)
    if (hasValue(alias) === false) throw new Error('Missing required argument for alias_set: alias')
    if (hasValue(sessionId) === false) throw new Error('Missing required argument for alias_set: sessionId')
    const args = ['records', 'aliases', 'set', '--alias', trimValue(alias), '--session-id', trimValue(sessionId)]
    pushBooleanFlag(args, '--json', json)
    return args
  },
  alias_remove: argv => {
    const [alias, json = '', extra] = argv
    if (hasValue(extra)) throw new Error(`Unexpected extra argument for alias_remove: ${extra}`)
    if (hasValue(alias) === false) throw new Error('Missing required argument for alias_remove: alias')
    const args = ['records', 'aliases', 'remove', '--alias', trimValue(alias)]
    pushBooleanFlag(args, '--json', json)
    return args
  },
  alias_resolve: argv => {
    const [value, json = '', extra] = argv
    if (hasValue(extra)) throw new Error(`Unexpected extra argument for alias_resolve: ${extra}`)
    if (hasValue(value) === false) throw new Error('Missing required argument for alias_resolve: value')
    const args = ['records', 'aliases', 'resolve', '--value', trimValue(value)]
    pushBooleanFlag(args, '--json', json)
    return args
  },
  pin: argv => {
    const [sessionId, json = '', extra] = argv
    if (hasValue(extra)) throw new Error(`Unexpected extra argument for pin: ${extra}`)
    if (hasValue(sessionId) === false) throw new Error('Missing required argument for pin: sessionId')
    const args = ['records', 'pin', '--session-id', trimValue(sessionId)]
    pushBooleanFlag(args, '--json', json)
    return args
  },
  unpin: argv => {
    const [sessionId, json = '', extra] = argv
    if (hasValue(extra)) throw new Error(`Unexpected extra argument for unpin: ${extra}`)
    if (hasValue(sessionId) === false) throw new Error('Missing required argument for unpin: sessionId')
    const args = ['records', 'unpin', '--session-id', trimValue(sessionId)]
    pushBooleanFlag(args, '--json', json)
    return args
  },
}

const run = async () => {
  const [action, ...argv] = process.argv.slice(2)
  if (hasValue(action) === false) throw new Error('Missing bridge action')

  const builder = commandMap[trimValue(action)]
  if (builder == null) throw new Error(`Unsupported bridge action: ${action}`)

  const cliArgs = builder(argv)
  const child = spawn(process.execPath, [cliPath, ...cliArgs], {
    stdio: 'inherit',
  })

  await new Promise((resolve, reject) => {
    child.on('error', reject)
    child.on('close', code => {
      process.exitCode = code ?? 1
      resolve()
    })
  })
}

run().catch(error => {
  process.stderr.write(`${error.message}\n`)
  process.exitCode = 1
})
