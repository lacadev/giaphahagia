#!/usr/bin/env node
/**
 * Đọc theme/languages/en_US.po (nguồn dịch duy nhất), lọc các msgid thuộc
 * tools/out/giapha.pot và sinh theme/languages/laca-en_US-giapha.json (định dạng Jed 1.x).
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const giaphaRoot = path.resolve(__dirname, '..')
const childThemeRoot = path.resolve(giaphaRoot, '../../..')

const poPath = path.join(childThemeRoot, 'theme/languages/en_US.po')
const potPath = path.join(__dirname, 'out/giapha.pot')
const outJedJson = path.join(
  childThemeRoot,
  'theme/languages/laca-en_US-giapha.json'
)

function unescapePo(str) {
  let out = ''
  for (let i = 0; i < str.length; i++) {
    if (str[i] === '\\' && i + 1 < str.length) {
      const next = str[i + 1]
      if (next === 'n') out += '\n'
      else if (next === 't') out += '\t'
      else if (next === 'r') out += '\r'
      else if (next === '"') out += '"'
      else if (next === '\\') out += '\\'
      else out += next
      i++
    } else {
      out += str[i]
    }
  }
  return out
}

function parsePo(content) {
  const entries = []
  let current = null
  let activeField = null
  let activePluralIndex = null

  const flush = () => {
    if (current && current.msgid !== undefined && !current.obsolete) {
      entries.push(current)
    }
    current = null
    activeField = null
    activePluralIndex = null
  }

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === '') {
      flush()
      continue
    }
    if (line.startsWith('#~')) {
      if (!current) current = { obsolete: true }
      current.obsolete = true
      continue
    }
    if (line.startsWith('#')) {
      if (!current) current = {}
      if (line.startsWith('#,') && line.includes('fuzzy')) {
        current.fuzzy = true
      }
      continue
    }

    if (!current) current = {}

    const quotedMatch = /^"(.*)"$/.exec(line)
    if (quotedMatch) {
      const piece = unescapePo(quotedMatch[1])
      if (activeField === 'msgstr_plural' && activePluralIndex !== null) {
        current.msgstr_plural[activePluralIndex] =
          (current.msgstr_plural[activePluralIndex] ?? '') + piece
      } else if (activeField) {
        current[activeField] = (current[activeField] ?? '') + piece
      }
      continue
    }

    const fieldMatch = /^(msgctxt|msgid_plural|msgid|msgstr(?:\[(\d+)\])?)\s+"(.*)"$/.exec(
      line
    )
    if (!fieldMatch) continue

    const [, keyword, idxStr, valRaw] = fieldMatch
    const val = unescapePo(valRaw)

    if (idxStr !== undefined) {
      activeField = 'msgstr_plural'
      activePluralIndex = Number(idxStr)
      if (!current.msgstr_plural) current.msgstr_plural = []
      current.msgstr_plural[activePluralIndex] = val
    } else {
      activeField = keyword
      activePluralIndex = null
      current[keyword] = val
    }
  }
  flush()
  return entries
}

const potEntries = parsePo(fs.readFileSync(potPath, 'utf8'))
const allowedKeys = new Set()
for (const e of potEntries) {
  if (e.msgid === '') continue
  const key = e.msgctxt ? `${e.msgctxt}\u0004${e.msgid}` : e.msgid
  allowedKeys.add(key)
}

const poEntries = parsePo(fs.readFileSync(poPath, 'utf8'))
const jedMessages = {
  '': {
    domain: 'laca',
    lang: 'en_US',
    'plural-forms': 'nplurals=2; plural=(n != 1);'
  }
}

let written = 0
for (const e of poEntries) {
  if (e.msgid === '' || e.fuzzy) continue
  const key = e.msgctxt ? `${e.msgctxt}\u0004${e.msgid}` : e.msgid
  if (!allowedKeys.has(key)) continue

  if (e.msgstr_plural && e.msgstr_plural.length > 0) {
    if (e.msgstr_plural.some((s) => s !== '')) {
      jedMessages[key] = e.msgstr_plural
      written++
    }
  } else if (typeof e.msgstr === 'string' && e.msgstr !== '') {
    jedMessages[key] = [e.msgstr]
    written++
  }
}

const nowIso = new Date().toISOString().replace(/\.\d+Z$/, '+0000')
const jedPayload = {
  'translation-revision-date': nowIso,
  generator: 'giapha-build-i18n-json',
  source: 'dist/giapha/app.js',
  domain: 'laca',
  locale_data: {
    laca: jedMessages
  }
}

fs.writeFileSync(outJedJson, JSON.stringify(jedPayload), 'utf8')
console.log(
  JSON.stringify({
    potKeys: allowedKeys.size,
    jedEntriesWritten: written,
    outJedJson
  })
)
