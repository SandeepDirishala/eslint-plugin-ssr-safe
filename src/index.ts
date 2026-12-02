import type { ESLint, Linter, Rule } from 'eslint'
import noDomGlobalsInRender from './rules/no-dom-globals-in-render'
import noImplicitLocaleInRender from './rules/no-implicit-locale-in-render'
import noNondeterministicRender from './rules/no-nondeterministic-render'

const rules: Record<string, Rule.RuleModule> = {
  'no-dom-globals-in-render': noDomGlobalsInRender,
  'no-implicit-locale-in-render': noImplicitLocaleInRender,
  'no-nondeterministic-render': noNondeterministicRender,
}

// Read rather than duplicated, so a release cannot ship a plugin that reports
// a different version than the package it came from. ESLint surfaces this in
// `--print-config` and in cache keys.
const { name, version } = require('../package.json') as {
  name: string
  version: string
}

const plugin = {
  meta: { name, version },
  rules,
  configs: {} as Record<string, Linter.Config>,
} satisfies ESLint.Plugin

plugin.configs.recommended = {
  name: 'ssr-safe/recommended',
  plugins: { 'ssr-safe': plugin },
  rules: {
    'ssr-safe/no-dom-globals-in-render': 'error',
    'ssr-safe/no-implicit-locale-in-render': 'error',
    'ssr-safe/no-nondeterministic-render': 'error',
  },
}

export = plugin
