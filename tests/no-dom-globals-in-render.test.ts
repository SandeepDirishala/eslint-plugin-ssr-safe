import { RuleTester } from 'eslint'
import { describe, it } from 'node:test'
import rule from '../src/rules/no-dom-globals-in-render'

RuleTester.describe = describe
RuleTester.it = it

const ruleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
})

ruleTester.run('no-dom-globals-in-render', rule, {
  valid: [
    // Effects only run in the browser.
    `
      function Page() {
        useEffect(() => {
          console.log(window.innerWidth)
        }, [])
        return <div />
      }
    `,
    // Event handlers only run in the browser.
    `
      function Page() {
        return <button onClick={() => localStorage.setItem('a', 'b')} />
      }
    `,
    // An explicit environment check.
    `
      function Page() {
        const width = typeof window !== 'undefined' ? window.innerWidth : 0
        return <div>{width}</div>
      }
    `,
    // The same check written as a statement.
    `
      function Page() {
        if (typeof window !== 'undefined') {
          document.title = 'hello'
        }
        return <div />
      }
    `,
    // Guarding on one global covers reading another.
    `
      function Page() {
        if (typeof window !== 'undefined') {
          return <div>{navigator.userAgent}</div>
        }
        return null
      }
    `,
    // An early return leaves the rest of the body browser-only.
    `
      function useWidth() {
        if (typeof window === 'undefined') return 0
        return window.innerWidth
      }
    `,
    // A local binding that merely shares a global's name.
    `
      function Page({ location }) {
        return <div>{location.pathname}</div>
      }
    `,
    `
      const location = { pathname: '/' }
      function Page() {
        return <div>{location.pathname}</div>
      }
    `,
    // A plain helper's call site is unknown, so it is left alone.
    `
      function readWidth() {
        return window.innerWidth
      }
    `,
    // Not a component by React's naming convention.
    `
      function helper() {
        return document.title
      }
    `,
    // A browser-only entry file opts out of the module-scope check.
    {
      code: `const appElement = document`,
      options: [{ checkModuleScope: false }],
    },
  ],

  invalid: [
    {
      code: `
        function Page() {
          return <div>{window.innerWidth}</div>
        }
      `,
      errors: [{ messageId: 'inRender', data: { name: 'window' } }],
    },
    {
      code: `
        const Page = () => {
          const theme = localStorage.getItem('theme')
          return <div>{theme}</div>
        }
      `,
      errors: [{ messageId: 'inRender', data: { name: 'localStorage' } }],
    },
    // useMemo runs during render, unlike useEffect.
    {
      code: `
        function Page() {
          const width = useMemo(() => window.innerWidth, [])
          return <div>{width}</div>
        }
      `,
      errors: [{ messageId: 'inRender', data: { name: 'window' } }],
    },
    // A lazy useState initializer also runs during render.
    {
      code: `
        function Page() {
          const [theme] = useState(() => localStorage.getItem('theme'))
          return <div>{theme}</div>
        }
      `,
      errors: [{ messageId: 'inRender', data: { name: 'localStorage' } }],
    },
    // Custom hooks render on the server too.
    {
      code: `
        function useViewport() {
          return document.documentElement.clientWidth
        }
      `,
      errors: [{ messageId: 'inRender', data: { name: 'document' } }],
    },
    // Module scope runs when the server imports the file.
    {
      code: `const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches`,
      errors: [{ messageId: 'atModuleScope', data: { name: 'window' } }],
    },
    // The guard covers the other branch, not this one.
    {
      code: `
        function Page() {
          if (typeof window === 'undefined') {
            return <div>{document.title}</div>
          }
          return null
        }
      `,
      errors: [{ messageId: 'inRender', data: { name: 'document' } }],
    },
    // Turning off the module-scope check leaves render checks in place.
    {
      code: `
        function Page() {
          return <div>{window.innerWidth}</div>
        }
      `,
      options: [{ checkModuleScope: false }],
      errors: [{ messageId: 'inRender', data: { name: 'window' } }],
    },
    // A global added by configuration.
    {
      code: `
        function Page() {
          return <div>{__BROWSER_FLAG__}</div>
        }
      `,
      options: [{ additionalGlobals: ['__BROWSER_FLAG__'] }],
      errors: [{ messageId: 'inRender', data: { name: '__BROWSER_FLAG__' } }],
    },
    // Array callbacks are invoked while rendering.
    {
      code: `
        function List({ items }) {
          return <ul>{items.map((item) => <li key={item}>{document.title}</li>)}</ul>
        }
      `,
      errors: [{ messageId: 'inRender', data: { name: 'document' } }],
    },
    // forwardRef keeps the component's identity.
    {
      code: `
        const Field = forwardRef((props, ref) => {
          return <input ref={ref} defaultValue={window.name} />
        })
      `,
      errors: [{ messageId: 'inRender', data: { name: 'window' } }],
    },
    {
      code: `
        function Page() {
          return <div>{window.innerWidth + document.title.length}</div>
        }
      `,
      errors: [
        { messageId: 'inRender', data: { name: 'window' } },
        { messageId: 'inRender', data: { name: 'document' } },
      ],
    },
  ],
})
