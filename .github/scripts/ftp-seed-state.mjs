#!/usr/bin/env node
/**
 * Sinh file trạng thái đồng bộ khớp từng byte định dạng & thuật toán SHA-256 của
 * SamKirkland/FTP-Deploy-Action@v4.3.4 (SHA 8a24039354ee91000cb948cb4a1dbdf1a1b94a3c),
 * đồng thời xuất danh sách file để đóng gói zip thủ công khớp tuyệt đối với state.
 *
 * Chỉ dùng thư viện chuẩn Node.js (fs, path, crypto) — không cần cài package.
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const SYNC_FILE_VERSION = '1.0.0'
const SYNC_FILE_DESCRIPTION =
  'DO NOT DELETE THIS FILE. This file is used to keep track of which files have been synced in the most recent deployment. If you delete this file a resync will need to be done (which can take a while) - read more: https://github.com/SamKirkland/FTP-Deploy-Action'

function parseArgs(argv) {
  const out = {
    localDir: '',
    outState: '',
    excludeFile: '',
    outFilelist: '',
    prefix: ''
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--local-dir') out.localDir = argv[++i] ?? ''
    else if (arg === '--out-state') out.outState = argv[++i] ?? ''
    else if (arg === '--exclude-file') out.excludeFile = argv[++i] ?? ''
    else if (arg === '--out-filelist') out.outFilelist = argv[++i] ?? ''
    else if (arg === '--prefix') out.prefix = argv[++i] ?? ''
    else {
      throw new Error(`Tham số không hợp lệ: ${arg}`)
    }
  }
  if (!out.localDir || !out.outState) {
    throw new Error(
      'Cách dùng: node .github/scripts/ftp-seed-state.mjs --local-dir <dir> --out-state <json> [--exclude-file <file>] [--out-filelist <file>] [--prefix <prefix>]'
    )
  }
  return out
}

/**
 * Chuyển 1 glob pattern (kiểu minimatch của multimatch { matchBase: true, dot: true })
 * sang RegExp. Hỗ trợ **, *, ?, !negation và matchBase khi pattern không chứa '/'.
 */
function globSegmentToRegex(segment) {
  let re = ''
  for (let i = 0; i < segment.length; i++) {
    const ch = segment[i]
    if (ch === '*') {
      re += '[^/]*'
    } else if (ch === '?') {
      re += '[^/]'
    } else if ('\\^$.|+()[]{}'.includes(ch)) {
      re += `\\${ch}`
    } else {
      re += ch
    }
  }
  return re
}

function compilePattern(rawPattern) {
  const negated = rawPattern.startsWith('!')
  const pattern = negated ? rawPattern.slice(1) : rawPattern

  // matchBase: true → pattern không chứa '/' khớp với tên mục (kể cả thư mục có '/' cuối).
  if (!pattern.includes('/')) {
    const baseRe = new RegExp(`^${globSegmentToRegex(pattern)}/?$`)
    return {
      negated,
      test(targetPath) {
        const trimmed = targetPath.endsWith('/')
          ? targetPath.slice(0, -1)
          : targetPath
        const base = trimmed.includes('/')
          ? trimmed.slice(trimmed.lastIndexOf('/') + 1)
          : trimmed
        return baseRe.test(base)
      }
    }
  }

  // Pattern có '/': tách theo '/' và xử lý globstar '**'.
  const parts = pattern.split('/')
  let regexStr = '^'
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]
    const isLast = i === parts.length - 1
    if (part === '**') {
      if (isLast) {
        // 'foo/**' khớp cả 'foo/' lẫn mọi thứ bên trong 'foo/...'
        regexStr += '.*'
      } else {
        // '**/foo' khớp 'foo' ở gốc hoặc '.../foo' ở mọi cấp sâu
        regexStr += '(?:.+/)?'
      }
    } else if (part === '' && isLast) {
      // Dấu '/' cuối pattern (vd '.git/') khớp đúng thư mục có '/' cuối
      regexStr += '/'
    } else {
      regexStr += globSegmentToRegex(part)
      if (!isLast) regexStr += '/'
    }
  }
  // Cho phép khớp cả thư mục có '/' cuối khi pattern kết thúc bằng tên (vd '**/.git*')
  if (!pattern.endsWith('/') && !pattern.endsWith('/**')) {
    regexStr += '/?'
  }
  regexStr += '$'
  const re = new RegExp(regexStr)
  return {
    negated,
    test(targetPath) {
      return re.test(targetPath)
    }
  }
}

function createExcludeMatcher(rawPatterns) {
  const compiled = rawPatterns
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .map(compilePattern)

  return function shouldInclude(relPath, isDir) {
    if (compiled.length === 0) return true
    const pathWithSlash = isDir ? `${relPath}/` : relPath
    let excluded = false
    for (const rule of compiled) {
      if (rule.test(pathWithSlash)) {
        excluded = !rule.negated
      }
    }
    return !excluded
  }
}

function sha256File(absPath) {
  const hash = crypto.createHash('sha256')
  const data = fs.readFileSync(absPath)
  hash.update(data)
  return hash.digest('hex')
}

function walkLocalDir(rootDir, shouldInclude) {
  const records = []

  function visit(currentAbs, currentRel) {
    const entries = fs
      .readdirSync(currentAbs, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))

    for (const entry of entries) {
      const rel = currentRel ? `${currentRel}/${entry.name}` : entry.name
      const abs = path.join(currentAbs, entry.name)

      if (entry.isSymbolicLink()) {
        console.warn(`Bỏ qua symlink (FTP-Deploy-Action không hỗ trợ): ${rel}`)
        continue
      }

      if (entry.isDirectory()) {
        if (!shouldInclude(rel, true)) {
          // Bỏ qua cả thư mục bị exclude (khớp readdir-enhanced filter của action).
          continue
        }
        records.push({
          type: 'folder',
          name: rel
        })
        visit(abs, rel)
      } else if (entry.isFile()) {
        if (!shouldInclude(rel, false)) continue
        const stat = fs.statSync(abs)
        records.push({
          type: 'file',
          name: rel,
          size: stat.size,
          hash: sha256File(abs)
        })
      }
    }
  }

  visit(rootDir, '')
  return records
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const rootDir = path.resolve(args.localDir)
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    throw new Error(`Không tìm thấy thư mục local-dir: ${rootDir}`)
  }

  const patterns = args.excludeFile
    ? fs.readFileSync(args.excludeFile, 'utf8').split(/\r?\n/)
    : []
  const shouldInclude = createExcludeMatcher(patterns)
  const records = walkLocalDir(rootDir, shouldInclude)

  const state = {
    description: SYNC_FILE_DESCRIPTION,
    version: SYNC_FILE_VERSION,
    generatedTime: Date.now(),
    data: records
  }

  fs.mkdirSync(path.dirname(path.resolve(args.outState)), { recursive: true })
  fs.writeFileSync(args.outState, JSON.stringify(state, undefined, 4), 'utf8')

  const files = records.filter((r) => r.type === 'file')
  const folders = records.filter((r) => r.type === 'folder')

  if (args.outFilelist) {
    fs.mkdirSync(path.dirname(path.resolve(args.outFilelist)), {
      recursive: true
    })
    const lines = files.map((f) => `${args.prefix}${f.name}`)
    fs.writeFileSync(
      args.outFilelist,
      lines.length > 0 ? `${lines.join('\n')}\n` : '',
      'utf8'
    )
  }

  console.log(
    JSON.stringify({
      localDir: args.localDir,
      outState: args.outState,
      files: files.length,
      folders: folders.length,
      totalRecords: records.length
    })
  )
}

main()
