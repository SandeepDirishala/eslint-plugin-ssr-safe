import type { Rule } from 'eslint'
import {
  findGlobalReferences,
  getRenderPhase,
  isBrowserGuarded,
  isTypeofOperand,
} from '../util/render-scope'

type Node = Rule.Node

/**
 * Global methods whose result differs between the server render and the
 * browser render, keyed by the global they hang off.
 */
const NONDETERMINISTIC_METHODS = new Map<string, ReadonlySet<string>>([
  ['Math', new Set(['random'])],
  ['Date', new Set(['now'])],
  ['performance', new Set(['now'])],
  ['crypto', new Set(['randomUUID', 'getRandomValues'])],
])

const WATCHED_GLOBALS = new Set(NONDETERMINISTIC_METHODS.keys())

/** `Global.method()` where `reference` is the `Global` identifier. */
function readMethodCall(reference: Node): string | null {
  const member = reference.parent
  if (
    member?.type !== 'MemberExpression' ||
    (member.object as unknown) !== reference ||
    member.computed ||
    member.property.type !== 'Identifier'
  ) {
    return null
  }

  const call = (member as Node).parent
  if (call?.type !== 'CallExpression' || (call.callee as unknown) !== member) {
    return null
  }

  const name = (reference as unknown as { name: string }).name
  return NONDETERMINISTIC_METHODS.get(name)?.has(member.property.name)
    ? `${name}.${member.property.name}()`
    : null
}

/** `new Date()` with no arguments, which reads the current clock. */
function readClockConstruction(reference: Node): string | null {
  const parent = reference.parent
  if (
    (reference as unknown as { name: string }).name === 'Date' &&
    parent?.type === 'NewExpression' &&
    (parent.callee as unknown) === reference &&
    parent.arguments.length === 0
  ) {
    return 'new Date()'
  }
  return null
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'disallow values that differ between the server and the browser while rendering',
      recommended: true,
      url: 'https://github.com/SandeepDirishala/eslint-plugin-ssr-safe/blob/main/docs/rules/no-nondeterministic-render.md',
    },
    schema: [],
    messages: {
      nondeterministic:
        "'{{expression}}' returns a different value on the server than in the browser, so the markup will not match and React will discard the server HTML. Compute it in an effect, or pass it in from a stable source.",
    },
  },

  create(context) {
    return {
      'Program:exit'(program) {
        const references = findGlobalReferences(
          context.sourceCode,
          program as Node,
          WATCHED_GLOBALS
        )

        for (const reference of references) {
          if (isTypeofOperand(reference)) continue

          const expression =
            readMethodCall(reference) ?? readClockConstruction(reference)
          if (expression === null) continue

          // Only render output has to match between the two environments.
          if (getRenderPhase(reference) !== 'render') continue
          if (isBrowserGuarded(reference)) continue

          context.report({
            node: reference.parent as Node,
            messageId: 'nondeterministic',
            data: { expression },
          })
        }
      },
    }
  },
}

export default rule
