# no-implicit-locale-in-render

Require an explicit locale when formatting values that are rendered on the server.

## Why

`toLocaleDateString()` and the `Intl` formatters fall back to the host's locale and time zone when you do not pass one. The host is a data centre during the server render and the user's laptop during hydration, so the two renders disagree.

This is the most deceptive bug in this plugin's scope, because it passes every local check. A developer in the same region as the deployment sees matching output. The mismatch appears only for users in another time zone or locale, which means it reaches production, and then presents as an intermittent hydration warning that nobody can reproduce.

A date near midnight is the worst case: `toLocaleDateString()` can render a different calendar day on the server than in the browser.

## Examples

Incorrect:

```jsx
function Post({ date }) {
  return <time>{date.toLocaleDateString()}</time>
}
```

```jsx
function Price({ amount }) {
  return <span>{amount.toLocaleString()}</span>
}
```

```jsx
function Post({ date }) {
  const format = new Intl.DateTimeFormat()
  return <time>{format.format(date)}</time>
}
```

Correct:

```jsx
function Post({ date }) {
  return <time>{date.toLocaleDateString('en-GB', { timeZone: 'UTC' })}</time>
}
```

```jsx
function Price({ amount }) {
  return <span>{amount.toLocaleString('en-US')}</span>
}
```

If the output genuinely has to follow the viewer's own locale, format it after hydration:

```jsx
function Post({ date }) {
  const [label, setLabel] = useState(null)
  useEffect(() => {
    setLabel(date.toLocaleDateString())
  }, [date])
  return <time>{label ?? date.toISOString().slice(0, 10)}</time>
}
```

## What is reported

`toLocaleString()`, `toLocaleDateString()`, `toLocaleTimeString()`, and the `Intl` formatters `DateTimeFormat`, `NumberFormat`, `RelativeTimeFormat`, `ListFormat`, `PluralRules` and `Collator`, when they are called during render with no arguments.

Passing any argument is treated as evidence that the author considered the question, so the rule stays quiet. It does not try to decide whether the options you passed are sufficient.

## Limitations

The rule matches on method name alone, because knowing the receiver's type would require type information. A method of your own named `toLocaleString` would be reported. This is rare enough to be worth the simpler setup, and type-aware linting is not required to use this plugin.

## When not to use it

If your application renders for a single known locale and time zone and you set both on the server process, the mismatch cannot occur, and the rule mostly adds noise.
