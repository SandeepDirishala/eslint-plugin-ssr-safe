import * as parser from '@typescript-eslint/parser'
import rule from '../src/rules/no-dom-globals-in-render'
import { createRuleTester } from './helpers/rule-tester'

const ruleTester = createRuleTester({ parser })

ruleTester.run('no-dom-globals-in-render (typescript)', rule, {
  valid: [
    // Type annotations are erased before the code runs.
    `type Props = { element: HTMLElement | null }`,
    `
      type Observer = {
        observer: IntersectionObserver
        elements: Map<Element, () => void>
      }
    `,
    `
      function Panel() {
        const ref = useRef<HTMLElement>(null)
        return <div ref={ref} />
      }
    `,
    `
      export function useIntersection<T extends Element>(options: { rootRef?: React.RefObject<HTMLElement | null> }) {
        return options
      }
    `,
    `
      function Page() {
        const handler = (event: MouseEvent): Document | null => null
        return <div onClick={handler} />
      }
    `,
  ],

  invalid: [
    // The same names used as runtime values are still reported.
    {
      code: `
        function Panel({ node }: { node: unknown }) {
          return <div>{node instanceof HTMLElement ? 'yes' : 'no'}</div>
        }
      `,
      errors: [{ messageId: 'inRender', data: { name: 'HTMLElement' } }],
    },
    {
      code: `
        function Page() {
          const width: number = window.innerWidth
          return <div>{width}</div>
        }
      `,
      errors: [{ messageId: 'inRender', data: { name: 'window' } }],
    },
  ],
})
