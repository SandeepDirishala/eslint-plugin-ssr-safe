# eslint-plugin-ssr-safe

ESLint rules that catch server-side rendering and hydration bugs in React and Next.js before they reach the browser.

Hydration mismatches are hard to debug because the symptom appears far from the cause: React logs a warning in production, discards the server HTML, and re-renders on the client. The code that caused it looks perfectly ordinary. These rules find that code while you are writing it.

## Install

```sh
npm install --save-dev eslint-plugin-ssr-safe
```

Requires ESLint 8.57 or newer, including ESLint 9 and 10.

## Usage

```js
// eslint.config.js
import ssrSafe from 'eslint-plugin-ssr-safe'

export default [ssrSafe.configs.recommended]
```

Or enable rules individually:

```js
import ssrSafe from 'eslint-plugin-ssr-safe'

export default [
  {
    plugins: { 'ssr-safe': ssrSafe },
    rules: {
      'ssr-safe/no-dom-globals-in-render': 'error',
      'ssr-safe/no-nondeterministic-render': 'error',
      'ssr-safe/no-implicit-locale-in-render': 'error',
    },
  },
]
```

## Rules

### [`no-dom-globals-in-render`](docs/rules/no-dom-globals-in-render.md)

Browser globals do not exist while the server renders. Reading one throws, and reading it conditionally produces markup the client cannot reproduce.

```jsx
function Sidebar() {
  const width = window.innerWidth // error
  return <aside style={{ width }} />
}
```

Options:

- `checkModuleScope` (default `true`) — also report globals read when the module is imported. Set to `false` in entry files that only ever load in a browser.
- `additionalGlobals` — extra names to treat as browser-only.

### [`no-nondeterministic-render`](docs/rules/no-nondeterministic-render.md)

`Date.now()`, `new Date()`, `Math.random()` and `crypto.randomUUID()` return a different value on the server than in the browser, so the two renders disagree.

```jsx
function Greeting() {
  // error: the server's hour is not the user's hour
  return <span>{new Date().getHours() < 12 ? 'Morning' : 'Evening'}</span>
}
```

### [`no-implicit-locale-in-render`](docs/rules/no-implicit-locale-in-render.md)

`toLocaleDateString()` and friends fall back to the host's locale and time zone. A server in UTC and a browser in Asia/Kolkata format the same date differently, so this breaks only for users outside the deployment's region — which is why it survives review.

```jsx
function Post({ date }) {
  return <time>{date.toLocaleDateString()}</time> // error
}

function Post({ date }) {
  return <time>{date.toLocaleDateString('en-GB', { timeZone: 'UTC' })}</time> // ok
}
```

## What counts as "during render"

The rules report a problem only where the server will actually evaluate the code. Starting from the reference, they walk outward and stop at the first function whose timing is not known to be render-time.

Reported, because these all run while rendering:

- a component or hook body
- a `useMemo` callback
- a lazy `useState` or `useReducer` initializer
- an array callback such as `.map()`, evaluated to build the output

Not reported:

- `useEffect` and `useLayoutEffect`, which never run on the server
- event handlers
- ordinary functions, whose call sites are unknown
- anything behind `typeof window !== 'undefined'`, including the early-return form

TypeScript type positions are ignored, so `useRef<HTMLElement>(null)` and `root: Element | null` are not mistaken for touching the DOM.

## Relationship to `eslint-plugin-ssr-friendly`

[`eslint-plugin-ssr-friendly`](https://github.com/kopiro/eslint-plugin-ssr-friendly) covers the same first rule. It has not published a release since November 2023 and does not support ESLint 9 or 10. This plugin supports current ESLint, adds the nondeterminism and locale rules, understands `useMemo` and lazy initializers as render-time, and ignores TypeScript type positions.

## License

MIT
