import { describe, expect, test } from 'bun:test'

import { translate } from '@/lib/i18n/messages'
import type { Translate } from '@/utils/dateHelpers'

import { describeKinship, describePathStep } from './kinshipText'

const vi: Translate = (key, values) => translate('vi', key, values)

describe('kinship text', () => {
  test('vietnamese keeps the original wording', () => {
    expect(
      describeKinship(
        { kind: 'cousins', side: 'paternal', commonAncestor: 'An' },
        vi
      )
    ).toBe('Anh em họ Nội (Tổ tiên chung: An)')
    expect(
      describePathStep(
        { kind: 'generations', name: 'Bình', ancestor: 'An', depth: 2 },
        vi
      )
    ).toBe('Bình cách An 2 đời.')
    expect(
      describeKinship(
        { kind: 'coParentsInLaw', childA: 'Bình', childB: 'Chi' },
        vi
      )
    ).toBe(
      'Thông gia (còn gọi sui gia, ông sui/bà sui): con hai bên Bình và Chi là vợ chồng'
    )
    expect(
      describePathStep({ kind: 'childOf', name: 'Bình', parent: 'An' }, vi)
    ).toBe('Bình là con của An.')
  })

  test('every path line is a sentence: a period, no capital mid-sentence', () => {
    const steps = [
      { kind: 'generations', name: 'Bo', ancestor: 'Cy', depth: 2 },
      { kind: 'spouses', nameA: 'Bo', nameB: 'Cy' },
      { kind: 'childOf', name: 'Bo', parent: 'Cy' },
      { kind: 'spouseOf', name: 'Bo', spouse: 'Cy', spouseRole: 'husband' },
      { kind: 'spouseOf', name: 'Bo', spouse: 'Cy', spouseRole: 'wife' },
      { kind: 'spouseOf', name: 'Bo', spouse: 'Cy', spouseRole: 'spouse' }
    ] as const
    for (const step of steps) {
      const text = describePathStep(step, vi)
      expect(text).toEndWith('.')
      const rest = text.replace(/^Bo /, '').replace(/Bo|Cy/g, '')
      expect(rest).not.toMatch(/\p{Lu}/u)
    }
    expect(
      describePathStep(
        { kind: 'spouseOf', name: 'Bình', spouse: 'An', spouseRole: 'husband' },
        vi
      )
    ).toBe('Bình là chồng của An.')
  })
})
