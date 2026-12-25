// Maps `bun:test` imports from copied upstream tests to Jest globals,
// including bun:test string matchers (`toStartWith`, `toEndWith`).
import { expect } from '@jest/globals'

declare module 'expect' {
  interface AsymmetricMatchers {
    toStartWith(prefix: string): void
    toEndWith(suffix: string): void
  }
  interface Matchers<R> {
    toStartWith(prefix: string): R
    toEndWith(suffix: string): R
  }
}

expect.extend({
  toStartWith(received: unknown, prefix: string) {
    const pass = typeof received === 'string' && received.startsWith(prefix)
    return {
      pass,
      message: () =>
        pass
          ? `expected ${JSON.stringify(
              received
            )} not to start with ${JSON.stringify(prefix)}`
          : `expected ${JSON.stringify(
              received
            )} to start with ${JSON.stringify(prefix)}`
    }
  },
  toEndWith(received: unknown, suffix: string) {
    const pass = typeof received === 'string' && received.endsWith(suffix)
    return {
      pass,
      message: () =>
        pass
          ? `expected ${JSON.stringify(
              received
            )} not to end with ${JSON.stringify(suffix)}`
          : `expected ${JSON.stringify(received)} to end with ${JSON.stringify(
              suffix
            )}`
    }
  }
})

export {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest as mock,
  test
} from '@jest/globals'
