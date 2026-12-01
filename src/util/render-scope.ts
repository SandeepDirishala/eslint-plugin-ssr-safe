import type { Rule, Scope, SourceCode } from 'eslint'
import { ENVIRONMENT_PROBE_GLOBALS } from './globals'

type Node = Rule.Node

/**
 * Where a piece of code runs relative to server rendering.
 *
 * `null` means the code is deferred to the browser, or that its timing cannot
 * be determined. Both are treated the same way: not reported. Deciding not to
 * report when the answer is unclear keeps the rules usable on real codebases,
 * where a single false positive costs more trust than several missed bugs.
 */
export type RenderPhase =
  /** Runs when the module is imported, which the server does. */
  | 'module'
  /** Runs while a component or hook is rendering, which the server does. */
  | 'render'

const FUNCTION_TYPES = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
])

/**
 * Callbacks these hooks receive are invoked during render, not after it, so a
 * browser global inside one still runs on the server. The numbers are the
 * argument positions that are called eagerly.
 */
const EAGER_HOOK_ARGUMENTS = new Map<string, readonly number[]>([
  ['useMemo', [0]],
  ['useState', [0]],
  ['useReducer', [2]],
])

/** Array methods that invoke their callback immediately. */
const EAGER_ARRAY_METHODS = new Set([
  'map',
  'filter',
  'forEach',
  'reduce',
  'reduceRight',
  'flatMap',
  'some',
  'every',
  'find',
  'findLast',
  'findIndex',
  'findLastIndex',
  'sort',
  'toSorted',
])

/** Wrappers that preserve a component's identity for naming purposes. */
const COMPONENT_WRAPPERS = new Set(['memo', 'forwardRef'])

function isFunction(node: Node): boolean {
  return FUNCTION_TYPES.has(node.type)
}

function getCalleeName(callee: Node | Rule.Node['parent']): string | null {
  if (!callee || typeof callee !== 'object' || !('type' in callee)) return null
  if (callee.type === 'Identifier') return callee.name
  if (callee.type === 'MemberExpression' && callee.property.type === 'Identifier') {
    return callee.property.name
  }
  return null
}

/**
 * The name a function is bound to, looking through `memo` and `forwardRef`.
 * React's naming convention is what tells us a function is a component, so an
 * anonymous function that is never bound to a name is not treated as one.
 */
function getBindingName(node: Node): string | null {
  if (
    (node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression') &&
    node.id
  ) {
    return node.id.name
  }

  const parent = node.parent
  if (!parent) return null

  switch (parent.type) {
    case 'VariableDeclarator':
      return parent.id.type === 'Identifier' ? parent.id.name : null
    case 'Property':
      return parent.key.type === 'Identifier' ? parent.key.name : null
    case 'AssignmentExpression':
      return parent.left.type === 'Identifier' ? parent.left.name : null
    case 'CallExpression': {
      const wrapper = getCalleeName(parent.callee as Node)
      return wrapper && COMPONENT_WRAPPERS.has(wrapper)
        ? getBindingName(parent as Node)
        : null
    }
    default:
      return null
  }
}

export function isComponentName(name: string): boolean {
  return /^[A-Z]/.test(name)
}

export function isHookName(name: string): boolean {
  return /^use[A-Z]/.test(name)
}

function isComponentOrHook(fn: Node): boolean {
  const name = getBindingName(fn)
  return name !== null && (isComponentName(name) || isHookName(name))
}

/** Whether `fn` is called synchronously while its enclosing scope renders. */
function runsDuringRender(fn: Node): boolean {
  const parent = fn.parent
  if (!parent || parent.type !== 'CallExpression') return false

  // An immediately invoked function runs right where it is written.
  if ((parent.callee as unknown) === fn) return true

  let index = -1
  for (let i = 0; i < parent.arguments.length; i++) {
    if ((parent.arguments[i] as unknown) === fn) {
      index = i
      break
    }
  }
  if (index === -1) return false

  const name = getCalleeName(parent.callee as Node)
  if (name === null) return false

  if (EAGER_HOOK_ARGUMENTS.get(name)?.includes(index)) return true

  return (
    index === 0 &&
    parent.callee.type === 'MemberExpression' &&
    EAGER_ARRAY_METHODS.has(name)
  )
}

/**
 * Determines whether `node` executes on the server.
 *
 * Walks outward from the node. Crossing into a function whose timing is not
 * known to be render-time stops the walk and yields `null`, so effects, event
 * handlers and ordinary helpers are left alone.
 */
export function getRenderPhase(node: Node): RenderPhase | null {
  let current: Node | null = node.parent as Node | null

  while (current) {
    if (isFunction(current)) {
      if (isComponentOrHook(current)) return 'render'
      if (!runsDuringRender(current)) return null
    }
    current = (current.parent as Node | null) ?? null
  }

  return 'module'
}

/**
 * Whether the reference is the operand of `typeof`, as in
 * `typeof window !== 'undefined'`. That is the one operator that tolerates an
 * undeclared name, so such a reference is safe and is usually the guard itself.
 */
export function isTypeofOperand(node: Node): boolean {
  const parent = node.parent
  return (
    parent?.type === 'UnaryExpression' &&
    parent.operator === 'typeof' &&
    (parent.argument as unknown) === node
  )
}

type GuardVerdict = 'browser' | 'server'

/**
 * Reads an environment check such as `typeof window !== 'undefined'` and
 * reports which environment the test passing implies.
 */
function readGuard(test: Node): GuardVerdict | null {
  if (test.type === 'UnaryExpression' && test.operator === '!') {
    const inner = readGuard(test.argument as Node)
    if (inner === 'browser') return 'server'
    if (inner === 'server') return 'browser'
    return null
  }

  if (test.type === 'LogicalExpression' && test.operator === '&&') {
    return readGuard(test.left as Node) ?? readGuard(test.right as Node)
  }

  if (test.type !== 'BinaryExpression') return null

  const { operator, left, right } = test
  if (
    left.type !== 'UnaryExpression' ||
    left.operator !== 'typeof' ||
    left.argument.type !== 'Identifier' ||
    !ENVIRONMENT_PROBE_GLOBALS.has(left.argument.name) ||
    right.type !== 'Literal'
  ) {
    return null
  }

  const value = right.value
  if (operator === '!==' || operator === '!=') {
    return value === 'undefined' ? 'browser' : null
  }
  if (operator === '===' || operator === '==') {
    if (value === 'undefined') return 'server'
    if (value === 'object' || value === 'function') return 'browser'
  }
  return null
}

/** Whether a statement always leaves its enclosing function. */
function alwaysExits(statement: Node | null | undefined): boolean {
  if (!statement) return false
  if (statement.type === 'ReturnStatement' || statement.type === 'ThrowStatement') {
    return true
  }
  if (statement.type === 'BlockStatement') {
    return statement.body.some((child) => alwaysExits(child as Node))
  }
  return false
}

/**
 * Whether the node only runs in a browser, because of either a surrounding
 * environment check or a preceding early return such as
 * `if (typeof window === 'undefined') return null`.
 */
export function isBrowserGuarded(node: Node): boolean {
  let child: Node = node
  let current: Node | null = (node.parent as Node | null) ?? null

  while (current) {
    if (current.type === 'IfStatement' || current.type === 'ConditionalExpression') {
      const verdict = readGuard(current.test as Node)
      if (verdict === 'browser' && (current.consequent as unknown) === child) return true
      if (verdict === 'server' && (current.alternate as unknown) === child) return true
    }

    if (
      current.type === 'LogicalExpression' &&
      current.operator === '&&' &&
      (current.right as unknown) === child &&
      readGuard(current.left as Node) === 'browser'
    ) {
      return true
    }

    if (current.type === 'BlockStatement' || current.type === 'Program') {
      const body = current.body as unknown as Node[]
      const index = body.indexOf(child)
      for (let i = 0; i < index; i++) {
        const statement = body[i]
        if (
          statement?.type === 'IfStatement' &&
          !statement.alternate &&
          readGuard(statement.test as Node) === 'server' &&
          alwaysExits(statement.consequent as Node)
        ) {
          return true
        }
      }
    }

    child = current
    current = (current.parent as Node | null) ?? null
  }

  return false
}

/**
 * TypeScript's scope manager records type annotations as references. Those
 * names are erased before the code ever runs, so `useRef<HTMLElement>(null)`
 * must not be mistaken for touching the DOM. The flags are absent when the
 * parser is plain JavaScript, where every reference is a value reference.
 */
function isValueReference(reference: Scope.Reference): boolean {
  const flags = reference as unknown as {
    isTypeReference?: boolean
    isValueReference?: boolean
  }
  if (flags.isTypeReference === true) return false
  return flags.isValueReference !== false
}

/**
 * Every reference to one of `names` that resolves to a global rather than to a
 * local binding, so that a variable the user named `location` is left alone.
 */
export function findGlobalReferences(
  sourceCode: SourceCode,
  programNode: Node,
  names: ReadonlySet<string>
): Node[] {
  let scope: Scope.Scope = sourceCode.getScope(programNode)
  while (scope.upper) scope = scope.upper

  const found: Node[] = []

  for (const reference of scope.through) {
    if (names.has(reference.identifier.name) && isValueReference(reference)) {
      found.push(reference.identifier as unknown as Node)
    }
  }

  for (const name of names) {
    const variable = scope.set.get(name)
    // A variable with definitions is the user's own, not the environment's.
    if (!variable || variable.defs.length > 0) continue
    for (const reference of variable.references) {
      if (isValueReference(reference)) {
        found.push(reference.identifier as unknown as Node)
      }
    }
  }

  return found
}
