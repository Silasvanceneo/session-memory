import path from 'node:path'
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'

import { ensureArray, ensureNonEmptyString, ensurePlainObject } from './validation.mjs'

const parseJsonLine = (line, filePath, lineNumber) => {
  try {
    const parsed = JSON.parse(line)
    return ensurePlainObject(parsed, `${filePath}:${lineNumber}`)
  } catch (error) {
    throw new SyntaxError(`${filePath}:${lineNumber} JSON 解析失败，${error.message}`)
  }
}

const parseJsonl = (content, filePath = '<memory>') => {
  const text = typeof content === 'string' ? content : ''
  const lines = text.split(/\r?\n/)
  const records = []

  for (const [index, line] of lines.entries()) {
    const trimmedLine = line.trim()
    if (trimmedLine.length === 0) continue
    records.push(parseJsonLine(trimmedLine, filePath, index + 1))
  }

  return records
}

const stringifyJsonl = records => {
  const normalizedRecords = ensureArray(records, 'records').map(record => ensurePlainObject(record, 'jsonlRecord'))
  if (normalizedRecords.length === 0) return ''
  return `${normalizedRecords.map(record => JSON.stringify(record)).join('\n')}\n`
}

const ensureParentDir = async filePath => mkdir(path.dirname(filePath), { recursive: true })

const readJsonFile = async (filePath, options = {}) => {
  const resolvedPath = ensureNonEmptyString(filePath, 'filePath')
  const missingOk = options.missingOk === true

  try {
    const content = await readFile(resolvedPath, 'utf8')
    return JSON.parse(content)
  } catch (error) {
    if (missingOk === true && error.code === 'ENOENT') return null
    throw error
  }
}

const writeJsonFile = async (filePath, payload) => {
  const resolvedPath = ensureNonEmptyString(filePath, 'filePath')
  await ensureParentDir(resolvedPath)
  await writeFile(resolvedPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
  return payload
}

const readJsonlFile = async (filePath, options = {}) => {
  const resolvedPath = ensureNonEmptyString(filePath, 'filePath')
  const missingOk = options.missingOk === true

  try {
    const content = await readFile(resolvedPath, 'utf8')
    return parseJsonl(content, resolvedPath)
  } catch (error) {
    if (missingOk === true && error.code === 'ENOENT') return []
    throw error
  }
}

const writeJsonlFile = async (filePath, records) => {
  const resolvedPath = ensureNonEmptyString(filePath, 'filePath')
  await ensureParentDir(resolvedPath)
  const content = stringifyJsonl(records)
  await writeFile(resolvedPath, content, 'utf8')
  return records
}

const appendJsonlFile = async (filePath, record) => {
  const resolvedPath = ensureNonEmptyString(filePath, 'filePath')
  const normalizedRecord = ensurePlainObject(record, 'record')
  await ensureParentDir(resolvedPath)
  await appendFile(resolvedPath, `${JSON.stringify(normalizedRecord)}\n`, 'utf8')
  return normalizedRecord
}

export {
  appendJsonlFile,
  parseJsonl,
  readJsonFile,
  readJsonlFile,
  stringifyJsonl,
  writeJsonFile,
  writeJsonlFile,
}
