// Runs the compiled suites with an explicit file list.
//
// `node --test` takes a glob only on Node 21 and later, and shells differ on
// whether they expand one. Listing the files here keeps a single command
// working on every supported Node version and on Windows.
const { readdirSync } = require('node:fs')
const { join } = require('node:path')
const { spawnSync } = require('node:child_process')

const directory = join(__dirname, '..', '.build', 'tests')
const files = readdirSync(directory)
  .filter((name) => name.endsWith('.test.js'))
  .map((name) => join(directory, name))

if (files.length === 0) {
  console.error(`No compiled test files in ${directory}. Run the build first.`)
  process.exit(1)
}

const result = spawnSync(process.execPath, ['--test', ...files], {
  stdio: 'inherit',
})

process.exit(result.status ?? 1)
