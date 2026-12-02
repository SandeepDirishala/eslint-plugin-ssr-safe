import { createRequire } from 'node:module'
import { describe, it } from 'node:test'
import { ESLint, RuleTester } from 'eslint'
import type { Linter } from 'eslint'

/**
 * ESLint 8 ships the flat-config rule tester under an unstable entry point,
 * and promoted it to `RuleTester` in 9. Resolving it here lets the suites be
 * written once against flat config and run on every supported major, so the
 * version range in `package.json` is something CI proves rather than claims.
 */
function resolveRuleTester(): typeof RuleTester {
  const major = Number.parseInt(ESLint.version.split('.')[0] ?? '', 10)
  if (major >= 9) return RuleTester

  const unstable = createRequire(__filename)('eslint/use-at-your-own-risk') as {
    FlatRuleTester: typeof RuleTester
  }
  return unstable.FlatRuleTester
}

const Tester = resolveRuleTester()
Tester.describe = describe
Tester.it = it

export function createRuleTester(
  languageOptions: Linter.LanguageOptions = {}
): RuleTester {
  return new Tester({
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      ...languageOptions,
    },
  })
}
