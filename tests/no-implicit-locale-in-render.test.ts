import { RuleTester } from 'eslint'
import { describe, it } from 'node:test'
import rule from '../src/rules/no-implicit-locale-in-render'

RuleTester.describe = describe
RuleTester.it = it

const ruleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
})

ruleTester.run('no-implicit-locale-in-render', rule, {
  valid: [
    // An explicit locale renders the same everywhere.
    `
      function Price({ amount }) {
        return <span>{amount.toLocaleString('en-US')}</span>
      }
    `,
    `
      function Post({ date }) {
        return <time>{date.toLocaleDateString('en-GB', { timeZone: 'UTC' })}</time>
      }
    `,
    `
      function Price({ amount }) {
        const format = new Intl.NumberFormat('en-US')
        return <span>{format.format(amount)}</span>
      }
    `,
    // Effects run only in the browser, where the user's locale is correct.
    `
      function Post({ date }) {
        useEffect(() => {
          setLabel(date.toLocaleDateString())
        }, [date])
        return <time />
      }
    `,
    // Event handlers likewise.
    `
      function Copy({ date }) {
        return <button onClick={() => navigator.clipboard.writeText(date.toLocaleString())} />
      }
    `,
    // Not a component, so the call site is unknown.
    `
      function formatDate(date) {
        return date.toLocaleDateString()
      }
    `,
  ],

  invalid: [
    {
      code: `
        function Post({ date }) {
          return <time>{date.toLocaleDateString()}</time>
        }
      `,
      errors: [
        {
          messageId: 'implicitLocale',
          data: { method: 'toLocaleDateString()' },
        },
      ],
    },
    {
      code: `
        function Price({ amount }) {
          return <span>{amount.toLocaleString()}</span>
        }
      `,
      errors: [
        { messageId: 'implicitLocale', data: { method: 'toLocaleString()' } },
      ],
    },
    {
      code: `
        function Clock({ date }) {
          return <time>{date.toLocaleTimeString()}</time>
        }
      `,
      errors: [
        {
          messageId: 'implicitLocale',
          data: { method: 'toLocaleTimeString()' },
        },
      ],
    },
    {
      code: `
        function Post({ date }) {
          const format = new Intl.DateTimeFormat()
          return <time>{format.format(date)}</time>
        }
      `,
      errors: [
        { messageId: 'implicitLocale', data: { method: 'Intl.DateTimeFormat' } },
      ],
    },
    // useMemo runs during render.
    {
      code: `
        function Price({ amount }) {
          const label = useMemo(() => amount.toLocaleString(), [amount])
          return <span>{label}</span>
        }
      `,
      errors: [
        { messageId: 'implicitLocale', data: { method: 'toLocaleString()' } },
      ],
    },
    // Custom hooks render on the server too.
    {
      code: `
        function useLabel(date) {
          return date.toLocaleDateString()
        }
      `,
      errors: [
        {
          messageId: 'implicitLocale',
          data: { method: 'toLocaleDateString()' },
        },
      ],
    },
  ],
})
