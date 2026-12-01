import type { Rule } from 'eslint'
import { BROWSER_ONLY_GLOBALS } from '../util/globals'
import {
  findGlobalReferences,
  getRenderPhase,
  isBrowserGuarded,
  isTypeofOperand,
} from '../util/render-scope'

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'disallow browser-only globals where the server renderer will evaluate them',
      recommended: true,
      url: 'https://github.com/SandeepDirishala/eslint-plugin-ssr-safe/blob/main/docs/rules/no-dom-globals-in-render.md',
    },
    schema: [
      {
        type: 'object',
        properties: {
          additionalGlobals: {
            type: 'array',
            items: { type: 'string' },
          },
          checkModuleScope: {
            type: 'boolean',
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      inRender:
        "'{{name}}' does not exist while the server renders this component. Read it in an effect, or guard it with `typeof window !== 'undefined'`.",
      atModuleScope:
        "'{{name}}' does not exist when the server imports this module. Move the access inside a function, or guard it with `typeof window !== 'undefined'`.",
    },
  },

  create(context) {
    const options = context.options[0] as
      | { additionalGlobals?: string[]; checkModuleScope?: boolean }
      | undefined

    // Entry files that only ever load in a browser still read globals at
    // module scope on purpose. Teams with such files turn this off rather than
    // give up the render checks.
    const checkModuleScope = options?.checkModuleScope ?? true

    const names = new Set(BROWSER_ONLY_GLOBALS)
    for (const extra of options?.additionalGlobals ?? []) {
      names.add(extra)
    }

    return {
      'Program:exit'(program) {
        const references = findGlobalReferences(
          context.sourceCode,
          program as Rule.Node,
          names
        )

        for (const reference of references) {
          if (isTypeofOperand(reference)) continue
          if (isBrowserGuarded(reference)) continue

          const phase = getRenderPhase(reference)
          if (phase === null) continue
          if (phase === 'module' && !checkModuleScope) continue

          context.report({
            node: reference,
            messageId: phase === 'render' ? 'inRender' : 'atModuleScope',
            data: { name: (reference as { name?: string }).name ?? 'global' },
          })
        }
      },
    }
  },
}

export default rule
