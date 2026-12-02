# no-dom-globals-in-render

Disallow browser-only globals where the server renderer will evaluate them.

## Why

`window`, `document`, `localStorage` and friends do not exist in Node. When the server renders a component that reads one, the render throws and the request fails. When the access is wrapped in a `try`/`catch` or a truthiness check, something worse happens: the server produces one tree, the browser produces another, and React discards the server HTML during hydration.

The second case is the reason this rule exists. It does not fail loudly in development, where everything already ran in a browser once.

## Examples

Incorrect:

```jsx
function Sidebar() {
  const width = window.innerWidth
  return <aside style={{ width }} />
}
```

```jsx
function Theme() {
  const theme = localStorage.getItem('theme')
  return <div className={theme} />
}
```

```js
// Runs as soon as the server imports this module.
const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches
```

Correct:

```jsx
function Sidebar() {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    setWidth(window.innerWidth)
  }, [])
  return <aside style={{ width }} />
}
```

```jsx
function Theme() {
  if (typeof window === 'undefined') return null
  return <div className={localStorage.getItem('theme')} />
}
```

Note that the second form renders nothing on the server. That is a deliberate trade: the markup matches because neither side renders the themed output on the first pass.

## Options

### `checkModuleScope`

Type: `boolean`. Default: `true`.

Also report globals read while the module is being imported. Set this to `false` in entry files that only ever load in a browser, so the render checks stay on:

```js
{
  rules: {
    'ssr-safe/no-dom-globals-in-render': ['error', { checkModuleScope: false }],
  },
}
```

### `additionalGlobals`

Type: `string[]`. Default: `[]`.

Extra names to treat as browser-only, for globals injected by your bundler or a third-party script:

```js
{
  rules: {
    'ssr-safe/no-dom-globals-in-render': [
      'error',
      { additionalGlobals: ['__ANALYTICS__', 'dataLayer'] },
    ],
  },
}
```

## What is not reported

- `useEffect` and `useLayoutEffect` callbacks, which never run on the server
- event handlers
- ordinary functions that are not components or hooks, because their call sites are unknown
- anything behind `typeof window !== 'undefined'`, including the early-return form
- `typeof window` itself, which is the one operator that tolerates an undeclared name
- TypeScript type positions such as `useRef<HTMLElement>(null)`, which are erased before the code runs
- a local variable that merely shares a global's name, such as a `location` prop

## When not to use it

If a file is only ever loaded in a browser and never imported by the server, prefer disabling the rule for that path in your ESLint config over scattering inline comments.
