#!/usr/bin/env node
/**
 * Chuỗi cập nhật i18n đồng bộ cho site chỉ tiếng Việt (yarn i18n:giapha):
 * 1. Sinh src/lib/i18n/messages.ts + tools/out/giapha.pot từ upstream
 * 2. Cập nhật theme/languages/laca.pot (wp i18n make-pot + gộp giapha.pot qua msgcat)
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const giaphaRoot = path.resolve(__dirname, '..')
const childThemeRoot = path.resolve(giaphaRoot, '../../..')
const langDir = path.join(childThemeRoot, 'theme/languages')
const lacaPot = path.join(langDir, 'laca.pot')
const giaphaPot = path.join(__dirname, 'out/giapha.pot')
const tmpPhpPot = path.join(__dirname, 'out/php-and-js.pot')

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, {
    cwd: childThemeRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...opts
  })
}

function findWpCli() {
  const localWpCli =
    '/Applications/Local.app/Contents/Resources/extraResources/bin/wp-cli/wp-cli.phar'
  const localPhp =
    '/Users/lacadev/Library/Application Support/Local/lightning-services/php-8.5.12+0/bin/darwin-arm64/bin/php'
  if (fs.existsSync(localWpCli) && fs.existsSync(localPhp)) {
    return { cmd: localPhp, prefix: [localWpCli] }
  }
  if (fs.existsSync(localWpCli)) {
    return { cmd: 'php', prefix: [localWpCli] }
  }
  return null
}

// 1. Generate messages.ts + tools/out/giapha.pot
console.log('[1/2] generate-messages.mjs')
process.stdout.write(
  run(process.execPath, [path.join(__dirname, 'generate-messages.mjs')])
)

// 2. Update theme/languages/laca.pot (merge giapha.pot via msgcat)
console.log('[2/2] Updating theme/languages/laca.pot')
let makePotOk = false
const wpCli = findWpCli()
if (wpCli) {
  try {
    run(wpCli.cmd, [
      ...wpCli.prefix,
      'i18n',
      'make-pot',
      '.',
      tmpPhpPot,
      '--domain=laca',
      '--exclude=node_modules,dist,vendor,build,doc,resources/scripts/giapha/tools',
      '--allow-root'
    ])
    makePotOk = fs.existsSync(tmpPhpPot)
  } catch (err) {
    console.warn(
      'wp i18n make-pot skipped (sandbox or WP-CLI unavailable):',
      err?.message?.split('\n')[0] || err
    )
  }
}

if (makePotOk) {
  run('msgcat', ['--use-first', tmpPhpPot, giaphaPot, '-o', lacaPot])
} else if (fs.existsSync(lacaPot)) {
  run('msgcat', ['--use-first', lacaPot, giaphaPot, '-o', lacaPot])
} else {
  fs.copyFileSync(giaphaPot, lacaPot)
}
