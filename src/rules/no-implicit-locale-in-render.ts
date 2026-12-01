import type { Rule } from 'eslint'
import {
  findGlobalReferences,
  getRenderPhase,
  isBrowserGuarded,
  isTypeofOperand,
} from '../util/render-scope'

type Node = Rule.Node

/**
 * Formatting methods that fall back to the host's locale and time zone when
 * called without arguments. A server in UTC and a browser in Asia/Kolkata
 * disagree, which is a hydration mismatch that only shows up for users outside
 * the deployment's region.
 */
const LOCALE_METHODS = new Set([
  'toLocaleString',
  'toLocaleDateString',
  'toLocaleTimeString',
])

/** `Intl` constructors that default to the host locale. */
const INTL_FORMATTERS = new Set([
  'DateTimeFormat',
  'NumberFormat',
  'RelativeTimeFormat',
  'ListFormat',
  'PluralRules',
  'Collator',
])

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'require an explicit locale when formatting values that are rendered on the server',
      recommended: true,
      url: 'https://github.com/SandeepDirishala/eslint-plugin-ssr-safe/blob/main/docs/rules/no-implicit-locale-in-render.md',
    },
    schema: [],
    messages: {
      implicitLocale:
        "'{{method}}' without an explicit locale uses the host's locale and time zone, which differ between your server and your users' browsers. Pass a locale such as 'en-US', and a timeZone when formatting dates.",
    },
  },

  create(context) {
    const sourceCode = context.sourceCode

    function reportIfUnsafe(node: Node, method: string) {
      if (getRenderPhase(node) !== 'render') return
      if (isBrowserGuarded(node)) return
      context.report({ node, messageId: 'implicitLocale', data: { method } })
    }

    return {
      CallExpression(node) {
        const callee = node.callee
        if (
          callee.type !== 'MemberExpression' ||
          callee.computed ||
          callee.property.type !== 'Identifier' ||
          !LOCALE_METHODS.has(callee.property.name)
        ) {
          return
        }

        // An explicit locale means the author already considered this.
        if (node.arguments.length > 0) return

        reportIfUnsafe(node as Node, `${callee.property.name}()`)
      },

      'Program:exit'(program) {
        const references = findGlobalReferences(
          sourceCode,
          program as Node,
          new Set(['Intl'])
        )

        for (const reference of references) {
          if (isTypeofOperand(reference)) continue

          const member = reference.parent
          if (
            member?.type !== 'MemberExpression' ||
            member.computed ||
            member.property.type !== 'Identifier' ||
            !INTL_FORMATTERS.has(member.property.name)
          ) {
            continue
          }

          const call = (member as Node).parent
          if (
            (call?.type !== 'CallExpression' && call?.type !== 'NewExpression') ||
            (call.callee as unknown) !== member ||
            call.arguments.length > 0
          ) {
            continue
          }

          reportIfUnsafe(call as Node, `Intl.${member.property.name}`)
        }
      },
    }
  },
}

export default rule
