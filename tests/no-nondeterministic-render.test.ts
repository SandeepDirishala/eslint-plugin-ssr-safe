import { RuleTester } from 'eslint'
import { describe, it } from 'node:test'
import rule from '../src/rules/no-nondeterministic-render'

RuleTester.describe = describe
RuleTester.it = it

const ruleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
})

ruleTester.run('no-nondeterministic-render', rule, {
  valid: [
    // Effects run only in the browser, after hydration.
    `
      function Clock() {
        useEffect(() => {
          setNow(Date.now())
        }, [])
        return <div />
      }
    `,
    // Event handlers run only in the browser.
    `
      function Button() {
        return <button onClick={() => console.log(Math.random())} />
      }
    `,
    // A fixed date renders identically in both environments.
    `
      function Post() {
        return <time>{new Date('2024-01-01').toISOString()}</time>
      }
    `,
    // A value handed in as a prop was decided somewhere stable.
    `
      function Post({ createdAt }) {
        return <time>{createdAt}</time>
      }
    `,
    // Not a component, so the call site is unknown.
    `
      function makeId() {
        return Math.random().toString(36)
      }
    `,
    // A local binding that happens to be named Math.
    `
      function Page({ Math }) {
        return <div>{Math.random()}</div>
      }
    `,
  ],

  invalid: [
    {
      code: `
        function Clock() {
          return <time>{Date.now()}</time>
        }
      `,
      errors: [
        { messageId: 'nondeterministic', data: { expression: 'Date.now()' } },
      ],
    },
    {
      code: `
        function Page() {
          const id = Math.random().toString(36)
          return <div id={id} />
        }
      `,
      errors: [
        { messageId: 'nondeterministic', data: { expression: 'Math.random()' } },
      ],
    },
    {
      code: `
        function Greeting() {
          return <span>{new Date().getHours() < 12 ? 'Morning' : 'Evening'}</span>
        }
      `,
      errors: [
        { messageId: 'nondeterministic', data: { expression: 'new Date()' } },
      ],
    },
    {
      code: `
        function Field() {
          const id = crypto.randomUUID()
          return <input id={id} />
        }
      `,
      errors: [
        {
          messageId: 'nondeterministic',
          data: { expression: 'crypto.randomUUID()' },
        },
      ],
    },
    // useMemo is still render, so the value is still computed on the server.
    {
      code: `
        function Page() {
          const seed = useMemo(() => Math.random(), [])
          return <div>{seed}</div>
        }
      `,
      errors: [
        { messageId: 'nondeterministic', data: { expression: 'Math.random()' } },
      ],
    },
    // Custom hooks render on the server too.
    {
      code: `
        function useNow() {
          return Date.now()
        }
      `,
      errors: [
        { messageId: 'nondeterministic', data: { expression: 'Date.now()' } },
      ],
    },
  ],
})
