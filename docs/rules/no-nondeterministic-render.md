# no-nondeterministic-render

Disallow values that differ between the server and the browser while rendering.

## Why

Hydration works by assuming the browser will produce the same tree the server did. A value read from the clock or a random source breaks that assumption by definition: the server renders at one instant with one random seed, and the browser renders at a later instant with a different one.

React responds by throwing away the server HTML for that subtree and re-rendering on the client, which costs the performance the server render was supposed to buy, and logs a hydration warning that is hard to trace back to the line responsible.

Random identifiers are the most common form. If you need a stable id for accessibility attributes, React provides [`useId`](https://react.dev/reference/react/useId), which is consistent across both renders.

## Examples

Incorrect:

```jsx
function Greeting() {
  // The server's hour is not the user's hour.
  return <span>{new Date().getHours() < 12 ? 'Morning' : 'Evening'}</span>
}
```

```jsx
function Field() {
  const id = crypto.randomUUID()
  return <input id={id} />
}
```

```jsx
function Page() {
  // useMemo runs during render, so this is computed on the server too.
  const seed = useMemo(() => Math.random(), [])
  return <div data-seed={seed} />
}
```

Correct:

```jsx
function Field() {
  const id = useId()
  return <input id={id} />
}
```

```jsx
function Clock() {
  const [now, setNow] = useState(null)
  useEffect(() => {
    setNow(Date.now())
  }, [])
  return <time>{now ?? 'loading'}</time>
}
```

```jsx
function Post({ createdAt }) {
  // Decided once, upstream, and the same in both environments.
  return <time dateTime={createdAt}>{createdAt}</time>
}
```

## What is reported

`Math.random()`, `Date.now()`, `new Date()` with no arguments, `performance.now()`, `crypto.randomUUID()` and `crypto.getRandomValues()`, when they are evaluated during render.

`new Date('2024-01-01')` is not reported, because an explicit argument produces the same value everywhere.

## When not to use it

This rule only reports code that runs during render, so there is rarely a reason to disable it wholesale. If a component is deliberately client-only and never server-rendered, disable the rule for that path in your ESLint config.
