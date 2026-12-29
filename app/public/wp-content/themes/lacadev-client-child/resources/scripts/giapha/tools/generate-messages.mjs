#!/usr/bin/env node
/**
 * Sinh src/lib/i18n/messages.ts (100% qua @wordpress/i18n),
 * tools/out/en_US.giapha.po (bản dịch tiếng Anh từ upstream) và
 * tools/out/giapha.pot (mọi msgid phía JS/TS của SPA gia phả).
 *
 * KHÔNG ghi đè trực tiếp theme/languages/en_US.po — việc gộp bảo toàn bản dịch
 * đã sửa tay thực hiện qua tools/sync-i18n.mjs (yarn i18n:giapha).
 */

import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const ts = require('typescript')

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const giaphaRoot = path.resolve(__dirname, '..')
const childThemeRoot = path.resolve(giaphaRoot, '../../..')
const repoRoot = path.resolve(childThemeRoot, '../../../../..')
const upstreamI18nDir = path.join(
  repoRoot,
  '.ai-workflow/upstream/giapha-os/lib/i18n'
)

const outMessagesTs = path.join(giaphaRoot, 'src/lib/i18n/messages.ts')
const outPoFragment = path.join(__dirname, 'out/en_US.giapha.po')
const outGiaphaPot = path.join(__dirname, 'out/giapha.pot')

function loadTsModule(filePath, mocks = {}) {
  const source = fs.readFileSync(filePath, 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true
    }
  })

  const mod = { exports: {} }
  const sandbox = {
    module: mod,
    exports: mod.exports,
    require: (id) => {
      if (Object.prototype.hasOwnProperty.call(mocks, id)) return mocks[id]
      throw new Error(`Unexpected import "${id}" in ${filePath}`)
    }
  }
  vm.runInNewContext(outputText, sandbox, { filename: filePath })
  return mod.exports
}

// 1. Load upstream globalErrorMessages & messages
const globalErrMod = loadTsModule(
  path.join(upstreamI18nDir, 'globalErrorMessages.ts')
)
const messagesMod = loadTsModule(path.join(upstreamI18nDir, 'messages.ts'), {
  './globalErrorMessages': globalErrMod,
  './interpolate': {
    interpolate: (s) => s,
    translateWith: (d, _l, k) => d[k]
  },
  './locales': {
    defaultLocale: 'vi',
    getLocale: (v) => (v === 'en' ? 'en' : 'vi'),
    locales: ['vi', 'en']
  }
})

// Các khoá upstream đã gỡ bỏ ở child theme (GP-05: gỡ dạng xem Bong bóng).
const excludedUpstreamKeys = new Set([
  'viewBubble',
  'bubbleTreeLabel',
  'bubbleNodeBorn'
])

// Chuỗi bổ sung riêng của child theme (U1–U3, GP-03, GP-04, GP-05), giữ nguyên khi chạy `yarn i18n:giapha`.
const localExtraVi = {
  siteHome: 'Trang chủ',
  backToSiteHome: 'Về trang chủ',
  spouseWifeIndex: 'Vợ {n}',
  spouseHusbandIndex: 'Chồng {n}',
  spousePartnerIndex: 'Bạn đời {n}',
  unknownMother: 'Chưa rõ mẹ',
  unknownFather: 'Chưa rõ cha',
  unknownOtherParent: 'Chưa rõ cha/mẹ',
  mindmapWithSpouse: 'Với {name}',
  mindmapWithSpouseLabeled: 'Với {name} ({label})',
  viewKinship: 'Xem cách xưng hô',
  kinshipShort: 'Xưng hô',
  quickCardDetails: 'Chi tiết',
  quickCardParents: 'Cha / Mẹ',
  quickCardSpouses: 'Vợ / Chồng',
  quickCardChildrenCount: '{count} con',
  quickCardGeneration: 'Đời thứ {n}',
  quickCardBirthOrder: 'Con thứ {n}',
  quickCardFirstChild: 'Con trưởng',
  quickCardLunarDeath: 'Giỗ âm: {date}',
  quickCardBirthDeath: '{birth} – {death}',
  kinshipModeAnchorBadge: 'Gốc',
  kinshipModePrompt:
    'Đang xem cách xưng hô với {name}. Bấm vào một người trên cây.',
  kinshipModeStop: 'Tắt xưng hô',
  kinshipModeExplain: 'Xem giải thích',
  kinshipModeNoRelation:
    'Chưa xác định được quan hệ giữa hai người trong dữ liệu hiện có.',
  kinshipModeChipLabel: '{shortName} gọi: {term}',
  kinshipModeCardTitle: 'Bấm để xem xưng hô với {name}',
  kinshipModeCardAria: '{name} — xem xưng hô với {anchor}',
  kinshipModeCalls: '{name} gọi {other} là: {term}',
  footerBuiltBy: 'Xây dựng bởi',
  aboutAppDescription:
    '{siteName} là ứng dụng gia phả trực tuyến giúp con cháu lưu giữ, tra cứu cây phả hệ, danh xưng dòng họ, lịch giỗ sự kiện và tư liệu ảnh của gia đình.',
  aboutPrivacyText:
    'Dữ liệu gia phả được lưu trữ trực tiếp trên máy chủ của dòng họ. Các thông tin liên hệ riêng tư (số điện thoại, nghề nghiệp, nơi ở hiện tại) chỉ hiển thị cho quản trị viên dòng họ.',
  aboutSiteContactIntro:
    'Mọi góp ý, bổ sung thông tin thành viên hoặc liên hệ ban liên lạc dòng họ, vui lòng trao đổi qua:',
  aboutContactEmailLabel: 'Email:',
  aboutContactPhoneLabel: 'Điện thoại:',
  guestMenuLabel: 'Menu điều hướng',
  guestLogin: 'Đăng nhập',
  guestRegister: 'Đăng ký',
  guestRegisterInvite: 'Là con cháu {siteName}?',
  guestRegisterInviteAction: 'Đăng ký để đóng góp thông tin.',
  pendingPublicBanner:
    'Tài khoản của bạn đang chờ duyệt — bạn đang xem với quyền khách.',
  lockedPublicBanner:
    'Tài khoản đã bị khoá — bạn đang xem với quyền khách.',
  redirectingToLogin: 'Đang chuyển đến trang đăng nhập…',
  memberFormRelationshipsTitle: 'Quan hệ trong gia phả',
  memberFormRelationshipsHint:
    'Chọn mối quan hệ với thành viên đã có để tự động nối vào cây và tính đời.',
  memberFormPersonIs: 'Người này là',
  memberFormOf: 'của',
  memberFormRoleFather: 'Cha',
  memberFormRoleMother: 'Mẹ',
  memberFormRoleParent: 'Cha/Mẹ',
  memberFormRoleChild: 'Con',
  memberFormRoleHusband: 'Chồng',
  memberFormRoleWife: 'Vợ',
  memberFormRoleSpouse: 'Vợ/Chồng',
  memberFormAddRelationship: 'Thêm quan hệ',
  memberFormRemoveRelationship: 'Xoá dòng quan hệ',
  memberFormChooseRelative: 'Chọn thành viên…',
  memberFormAlsoChildOf: 'Cũng là con của:',
  memberFormNoRelationshipSoftWarning:
    'Thành viên này chưa nối với ai trong gia phả.',
  memberFormDuplicateTargetError:
    'Không thể chọn trùng cùng một thành viên cho nhiều dòng quan hệ.',
  memberFormRelationshipRowError: 'Quan hệ với {name}: {error}',
  memberFormEditRelationshipsHint:
    'Các mối quan hệ gia đình được quản lý tại trang chi tiết thành viên.',
  memberFormManageRelationshipsLink: 'Quản lý quan hệ',
  memberFormGenerationAuto: 'Đời thứ {n} · tự tính từ quan hệ',
  memberFormGenerationSyncError:
    'Đã lưu thay đổi nhưng chưa cập nhật được đời tự động: {error}',
  tableColName: 'Họ tên',
  tableColLifeYears: 'Năm sinh – mất',
  tableColFamilyRel: 'Cha mẹ / vợ chồng',
  tableColRole: 'Vai trong họ',
  tableColStatus: 'Tình trạng',
  tableGenGroupHeader: 'Đời thứ {generation} · {count} người',
  tableUnknownGenHeader: 'Chưa rõ đời · {count} người',
  tableSummaryMembersGens: '{members} thành viên · {generations} đời',
  tableChildOf: 'Con {parents}',
  tableSpouseWifeOf: 'Vợ {name}',
  tableSpouseHusbandOf: 'Chồng {name}',
  tableSpousePartnerOf: 'Vợ/chồng {name}',
  tableSpouseRankedOf: '{rank} {name}',
  tableUnlinked: 'Chưa nối',
  tableStatusAlive: 'Còn sống',
  tableStatusDeceased: 'Đã mất',
  tableUnknownBirthYear: 'Chưa rõ năm sinh',
  emptyFamilyTitle: 'Gia phả chưa có thành viên nào',
  emptyFamilyDesc:
    'Bắt đầu từ cụ tổ xa nhất mà dòng họ còn ghi nhớ, rồi thêm dần con cháu.',
  addFirstMember: 'Thêm thành viên đầu tiên',
  loadFamilyErrorTitle: 'Không tải được gia phả',
  loadFamilyErrorDesc:
    'Mạng chập chờn hoặc máy chủ đang bận. Dữ liệu của bạn không bị mất.',
  detailBiographyTitle: 'Tiểu sử',
  detailLunarDeathFact: 'Giỗ {date} âm lịch',
  detailAgeFact: '{span} ({age} tuổi)',
  detailMoreChildren: '+{count} người',
  detailShowLessChildren: 'Thu gọn',
  detailAnnivThisYear: 'Giỗ năm nay: {date}',
  detailAnnivUpcoming: 'Giỗ sắp tới: {date}',
  detailAnnivToday: 'hôm nay',
  detailAnnivDaysLeft: 'còn {days} ngày',
  detailAnnivFirst: 'Giỗ đầu (giáp năm)',
  detailAnnivSecond: 'Giỗ hết (đại tường)',
  detailAnnivNth: 'Giỗ lần thứ {n}',
  detailAnnivRegular: 'Giỗ thường',
  detailAnnivMeta: 'Âm lịch {lunar} · {kind} · {left}',
  detailManageRelationships: 'Quản lý quan hệ',
  lineagePrintTitle: 'In gia phả',
  kinshipDescHalfSiblingsDiffMother: 'Anh/chị/em cùng cha khác mẹ',
  kinshipDescHalfSiblingsDiffFather: 'Anh/chị/em cùng mẹ khác cha',
  kinshipDescHalfSiblingsMissingMother: 'Anh/chị/em (chưa rõ mẹ)',
  kinshipDescHalfSiblingsMissingFather: 'Anh/chị/em (chưa rõ cha)',
  kinshipDescHalfSiblingsMissingParent: 'Anh/chị/em (chưa rõ cha/mẹ)',
  livedYearsOld: 'Thọ {count} tuổi',
  weekdaySun: 'Chủ Nhật',
  weekdayMon: 'Thứ Hai',
  weekdayTue: 'Thứ Ba',
  weekdayWed: 'Thứ Tư',
  weekdayThu: 'Thứ Năm',
  weekdayFri: 'Thứ Sáu',
  weekdaySat: 'Thứ Bảy',
  lunarMonthLeapSuffix: '{month} nhuận',
  canChiHourFormat: 'giờ {chi}'
}

const viMap = Object.fromEntries(
  Object.entries({ ...messagesMod.messages.vi, ...localExtraVi }).filter(
    ([k]) => !excludedUpstreamKeys.has(k)
  )
)
const enMap = Object.fromEntries(
  Object.entries(messagesMod.messages.en).filter(
    ([k]) => !excludedUpstreamKeys.has(k)
  )
)
const keys = Object.keys(viMap)

// 2. Detect plural pairs (key + key_one)
const pluralBaseKeys = new Set()
const pluralOneKeys = new Set()
for (const key of keys) {
  if (key.endsWith('_one')) {
    const base = key.slice(0, -4)
    if (Object.prototype.hasOwnProperty.call(viMap, base)) {
      pluralBaseKeys.add(base)
      pluralOneKeys.add(key)
    }
  }
}

// 3. Detect Vietnamese msgids that map to distinct English translations -> need _x()
const viToEnSet = new Map()
for (const key of keys) {
  const vi = viMap[key]
  const en = enMap[key] ?? vi
  if (!viToEnSet.has(vi)) viToEnSet.set(vi, new Set())
  viToEnSet.get(vi).add(en)
}
const ambiguousVi = new Set()
for (const [vi, enSet] of viToEnSet.entries()) {
  if (enSet.size > 1) ambiguousVi.add(vi)
}

const pluralSigToEn = new Map()
for (const base of pluralBaseKeys) {
  const sig = `${viMap[`${base}_one`]}\u0000${viMap[base]}`
  const enSig = `${enMap[`${base}_one`] ?? viMap[`${base}_one`]}\u0000${enMap[base] ?? viMap[base]}`
  if (!pluralSigToEn.has(sig)) pluralSigToEn.set(sig, new Set())
  pluralSigToEn.get(sig).add(enSig)
}
const ambiguousPluralSigs = new Set()
for (const [sig, enSet] of pluralSigToEn.entries()) {
  if (enSet.size > 1) ambiguousPluralSigs.add(sig)
}

function escapeJs(str) {
  return JSON.stringify(str)
}

function escapePo(str) {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\t/g, '\\t')
    .replace(/\r/g, '')
    .replace(/\n/g, '\\n')
}

function formatPoString(keyword, str) {
  if (!str.includes('\n')) {
    return `${keyword} "${escapePo(str)}"`
  }
  const lines = str.split('\n')
  const parts = [`${keyword} ""`]
  lines.forEach((line, idx) => {
    const suffix = idx < lines.length - 1 ? '\\n' : ''
    parts.push(`"${escapePo(line)}${suffix}"`)
  })
  return parts.join('\n')
}

function hasPlaceholders(str) {
  return /\{\w+\}/.test(str)
}

// 4. Generate src/lib/i18n/messages.ts
const tsLines = [
  '/* eslint-disable @wordpress/i18n-translator-comments */',
  '// AUTO-GENERATED by tools/generate-messages.mjs from upstream giapha-os. Do not edit manually.',
  "import { __, _n, _nx, _x } from '@wordpress/i18n'",
  '',
  "import { interpolate, translateWith, type TranslationValues } from './interpolate'",
  "import { defaultLocale, getLocale, locales, type Locale } from './locales'",
  '',
  'export { defaultLocale, getLocale, interpolate, locales }',
  'export type { Locale, TranslationValues }',
  '',
  'export function getMessages() {',
  '  return {'
]

/** @type {Map<string, {msgctxt?: string, msgid: string, msgid_plural?: string, msgstr: string | [string, string], comment?: string}>} */
const upstreamPoEntries = new Map()
/** @type {Map<string, {msgctxt?: string, msgid: string, msgid_plural?: string, comment?: string}>} */
const potEntries = new Map()

function addUpstreamEntry({ msgctxt, msgid, msgid_plural, msgstr, comment }) {
  const mapKey = `${msgctxt ?? ''}\u0004${msgid}`
  if (!upstreamPoEntries.has(mapKey)) {
    upstreamPoEntries.set(mapKey, {
      msgctxt,
      msgid,
      msgid_plural,
      msgstr,
      comment
    })
  }
  if (!potEntries.has(mapKey)) {
    potEntries.set(mapKey, { msgctxt, msgid, msgid_plural, comment })
  }
}

for (const key of keys) {
  const vi = viMap[key]
  const en = enMap[key] ?? vi
  const needsCtx =
    ambiguousVi.has(vi) || pluralBaseKeys.has(key) || pluralOneKeys.has(key)

  if (hasPlaceholders(vi)) {
    tsLines.push('    /* translators: giữ nguyên các biến trong {ngoặc nhọn} */')
  }

  if (needsCtx) {
    tsLines.push(`    ${key}: _x(${escapeJs(vi)}, ${escapeJs(key)}, 'laca'),`)
    addUpstreamEntry({
      msgctxt: key,
      msgid: vi,
      msgstr: en,
      comment: hasPlaceholders(vi)
        ? 'giữ nguyên các biến trong {ngoặc nhọn}'
        : undefined
    })
  } else {
    tsLines.push(`    ${key}: __(${escapeJs(vi)}, 'laca'),`)
    addUpstreamEntry({
      msgid: vi,
      msgstr: en,
      comment: hasPlaceholders(vi)
        ? 'giữ nguyên các biến trong {ngoặc nhọn}'
        : undefined
    })
  }
}

tsLines.push('  }')
tsLines.push('}')
tsLines.push('')
tsLines.push('export type Messages = ReturnType<typeof getMessages>')
tsLines.push('export type TranslationKey = keyof Messages')
tsLines.push('')
tsLines.push(
  'export function getPluralMessage(key: string, count: number): string | undefined {'
)
tsLines.push('  switch (key) {')

for (const base of Array.from(pluralBaseKeys).sort()) {
  const viOne = viMap[`${base}_one`]
  const viPlural = viMap[base]
  const enOne = enMap[`${base}_one`] ?? viOne
  const enPlural = enMap[base] ?? viPlural
  const sig = `${viOne}\u0000${viPlural}`
  const needsCtx = ambiguousPluralSigs.has(sig) || viToEnSet.has(viOne)
  const pluralCtx = `${base}__plural`

  tsLines.push(`    case ${escapeJs(base)}:`)
  if (hasPlaceholders(viOne) || hasPlaceholders(viPlural)) {
    tsLines.push(
      '      /* translators: giữ nguyên các biến trong {ngoặc nhọn} */'
    )
  }

  if (needsCtx) {
    tsLines.push(
      `      return _nx(${escapeJs(viOne)}, ${escapeJs(viPlural)}, count, ${escapeJs(pluralCtx)}, 'laca')`
    )
    addUpstreamEntry({
      msgctxt: pluralCtx,
      msgid: viOne,
      msgid_plural: viPlural,
      msgstr: [enOne, enPlural],
      comment:
        hasPlaceholders(viOne) || hasPlaceholders(viPlural)
          ? 'giữ nguyên các biến trong {ngoặc nhọn}'
          : undefined
    })
  } else {
    tsLines.push(
      `      return _n(${escapeJs(viOne)}, ${escapeJs(viPlural)}, count, 'laca')`
    )
    addUpstreamEntry({
      msgid: viOne,
      msgid_plural: viPlural,
      msgstr: [enOne, enPlural],
      comment:
        hasPlaceholders(viOne) || hasPlaceholders(viPlural)
          ? 'giữ nguyên các biến trong {ngoặc nhọn}'
          : undefined
    })
  }
}

tsLines.push('    default:')
tsLines.push('      return undefined')
tsLines.push('  }')
tsLines.push('}')
tsLines.push('')
tsLines.push('export function translate(')
tsLines.push('  locale: Locale,')
tsLines.push('  key: TranslationKey,')
tsLines.push('  values?: TranslationValues')
tsLines.push(') {')
tsLines.push(
  '  return translateWith(getMessages(), locale, key, values, getPluralMessage)'
)
tsLines.push('}')
tsLines.push('')

fs.mkdirSync(path.dirname(outMessagesTs), { recursive: true })
fs.writeFileSync(outMessagesTs, tsLines.join('\n'), 'utf8')

// 5. Scan src/**/*.ts(x) (excluding messages.ts) for direct @wordpress/i18n calls -> add to giapha.pot
function walkTsFiles(dir, result = []) {
  if (!fs.existsSync(dir)) return result
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walkTsFiles(full, result)
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.test.tsx') &&
      full !== outMessagesTs
    ) {
      result.push(full)
    }
  }
  return result
}

function extractDirectI18nCalls(filePath) {
  const source = fs.readFileSync(filePath, 'utf8')
  const sf = ts.createSourceFile(
    filePath,
    source,
    ts.ScriptTarget.ES2022,
    true,
    filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )

  const getStr = (node) => {
    if (!node) return null
    if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node)
    ) {
      return node.text
    }
    return null
  }

  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const fn = node.expression.text
      const args = node.arguments
      if (fn === '__' && args.length >= 2 && getStr(args[1]) === 'laca') {
        const msgid = getStr(args[0])
        if (msgid) {
          const mapKey = `\u0004${msgid}`
          if (!potEntries.has(mapKey)) potEntries.set(mapKey, { msgid })
        }
      } else if (
        fn === '_x' &&
        args.length >= 3 &&
        getStr(args[2]) === 'laca'
      ) {
        const msgid = getStr(args[0])
        const msgctxt = getStr(args[1])
        if (msgid && msgctxt) {
          const mapKey = `${msgctxt}\u0004${msgid}`
          if (!potEntries.has(mapKey))
            potEntries.set(mapKey, { msgctxt, msgid })
        }
      } else if (
        fn === '_n' &&
        args.length >= 4 &&
        getStr(args[3]) === 'laca'
      ) {
        const msgid = getStr(args[0])
        const msgid_plural = getStr(args[1])
        if (msgid && msgid_plural) {
          const mapKey = `\u0004${msgid}`
          if (!potEntries.has(mapKey))
            potEntries.set(mapKey, { msgid, msgid_plural })
        }
      } else if (
        fn === '_nx' &&
        args.length >= 5 &&
        getStr(args[4]) === 'laca'
      ) {
        const msgid = getStr(args[0])
        const msgid_plural = getStr(args[1])
        const msgctxt = getStr(args[3])
        if (msgid && msgid_plural && msgctxt) {
          const mapKey = `${msgctxt}\u0004${msgid}`
          if (!potEntries.has(mapKey))
            potEntries.set(mapKey, { msgctxt, msgid, msgid_plural })
        }
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(sf)
}

for (const tsFile of walkTsFiles(path.join(giaphaRoot, 'src'))) {
  extractDirectI18nCalls(tsFile)
}

// 6. Write tools/out/en_US.giapha.po and tools/out/giapha.pot
const nowIso = new Date().toISOString().replace(/\.\d+Z$/, '+0000')

const poHeader = [
  '# English (US) upstream translations for Gia Phả OS',
  '# Copyright (c) 2026 HomieLab',
  'msgid ""',
  'msgstr ""',
  '"Project-Id-Version: La Cà Dev - Client Child 1.0.0\\n"',
  `"POT-Creation-Date: ${nowIso}\\n"`,
  `"PO-Revision-Date: ${nowIso}\\n"`,
  '"Language: en_US\\n"',
  '"MIME-Version: 1.0\\n"',
  '"Content-Type: text/plain; charset=UTF-8\\n"',
  '"Content-Transfer-Encoding: 8bit\\n"',
  '"Plural-Forms: nplurals=2; plural=(n != 1);\\n"',
  '"X-Domain: laca\\n"',
  ''
]

const poBody = [...poHeader]
for (const entry of upstreamPoEntries.values()) {
  if (entry.comment) poBody.push(`#. translators: ${entry.comment}`)
  if (entry.msgctxt) poBody.push(formatPoString('msgctxt', entry.msgctxt))
  poBody.push(formatPoString('msgid', entry.msgid))
  if (entry.msgid_plural !== undefined) {
    poBody.push(formatPoString('msgid_plural', entry.msgid_plural))
    poBody.push(formatPoString('msgstr[0]', entry.msgstr[0]))
    poBody.push(formatPoString('msgstr[1]', entry.msgstr[1]))
  } else {
    poBody.push(formatPoString('msgstr', entry.msgstr))
  }
  poBody.push('')
}

const potHeader = [
  '# POT template for Gia Phả OS SPA (domain: laca)',
  '# Copyright (c) 2026 HomieLab / La Cà Dev',
  'msgid ""',
  'msgstr ""',
  '"Project-Id-Version: La Cà Dev - Client Child 1.0.0\\n"',
  `"POT-Creation-Date: ${nowIso}\\n"`,
  '"MIME-Version: 1.0\\n"',
  '"Content-Type: text/plain; charset=UTF-8\\n"',
  '"Content-Transfer-Encoding: 8bit\\n"',
  '"X-Domain: laca\\n"',
  ''
]

const potBody = [...potHeader]
for (const entry of potEntries.values()) {
  if (entry.comment) potBody.push(`#. translators: ${entry.comment}`)
  if (entry.msgctxt) potBody.push(formatPoString('msgctxt', entry.msgctxt))
  potBody.push(formatPoString('msgid', entry.msgid))
  if (entry.msgid_plural !== undefined) {
    potBody.push(formatPoString('msgid_plural', entry.msgid_plural))
    potBody.push('msgstr[0] ""')
    potBody.push('msgstr[1] ""')
  } else {
    potBody.push('msgstr ""')
  }
  potBody.push('')
}

fs.mkdirSync(path.dirname(outPoFragment), { recursive: true })
fs.writeFileSync(outPoFragment, poBody.join('\n'), 'utf8')
fs.writeFileSync(outGiaphaPot, potBody.join('\n'), 'utf8')

console.log(
  JSON.stringify({
    keys: keys.length,
    pluralPairs: pluralBaseKeys.size,
    upstreamPoEntries: upstreamPoEntries.size,
    giaphaPotEntries: potEntries.size,
    outMessagesTs,
    outPoFragment,
    outGiaphaPot
  })
)
